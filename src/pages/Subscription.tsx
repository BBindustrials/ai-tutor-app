/* eslint-disable no-mixed-operators */
/* eslint-disable @typescript-eslint/no-unused-vars */
/* eslint-disable react-hooks/exhaustive-deps */
import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../services/supabase';
import './subscription.css';

interface SubscriptionPlan {
  id: string;
  name: string;
  display_name: string;
  price: number;
  price_ngn: number;
  description: string;
  features: string[];
  courses_limit: number;
  theory_marked_limit: number;
  access_days: number;
  has_unlimited_mcq: boolean;
  has_heatmap: boolean;
  has_priority_marking: boolean;
  popular?: boolean;
  referral_bonus_days?: number;
  referral_bonus_courses?: number;
}

interface UserProfile {
  id: string;
  credits: number;
  subscription_tier: string;
  referral_code: string;
  total_referrals: number;
  referral_credits_earned: number;
  name?: string;
  phone?: string;
  referred_by?: string;
  subscription_expiry?: string;
  courses_limit?: number;
  theory_marked_limit?: number;
}

declare global {
  interface Window {
    PaystackPop: any;
  }
}

const Subscription: React.FC = () => {
  const navigate = useNavigate();
  
  // User states
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [userEmail, setUserEmail] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  
  // Subscription states
  const [plans, setPlans] = useState<SubscriptionPlan[]>([]);
  const [selectedPlan, setSelectedPlan] = useState<string | null>(null);
  const [isPurchasing, setIsPurchasing] = useState(false);
  
  // Referral states
  const [referralCode, setReferralCode] = useState('');
  const [showReferralInput, setShowReferralInput] = useState(false);
  const [referralSuccess, setReferralSuccess] = useState('');
  const [referralBonusInfo, setReferralBonusInfo] = useState<string>('');
  const [isGeneratingCode, setIsGeneratingCode] = useState(false);
  const [referralValidation, setReferralValidation] = useState<{ valid: boolean; message: string }>({ valid: false, message: '' });

  // Refs to store current values for callbacks
  const currentTransactionRef = useRef<string>('');
  const currentPlanRef = useRef<SubscriptionPlan | null>(null);
  const currentUserIdRef = useRef<string>('');

  // Paystack public key
  const PAYSTACK_PUBLIC_KEY = process.env.REACT_APP_PAYSTACK_PUBLIC_KEY || 'pk_test_8154af6fd890da09bee0adb5e03c792f73431803';

  useEffect(() => {
    loadUserData();
    loadSubscriptionPlans();
    loadPaystackScript();
  }, []);

  const loadPaystackScript = () => {
    if (window.PaystackPop) {
      console.log('Paystack already loaded');
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://js.paystack.co/v1/inline.js';
    script.async = true;
    script.onload = () => {
      console.log('Paystack script loaded successfully');
    };
    script.onerror = () => {
      console.error('Failed to load Paystack script');
      setError('Failed to load payment system. Please refresh the page.');
    };
    document.body.appendChild(script);
  };

  // Generate a unique verifiable referral code
  const generateUniqueReferralCode = async (userId: string, name: string): Promise<string> => {
    // Get first 4 characters of user ID
    const userIdPart = userId.substring(0, 4).toUpperCase();
    // Get first 3 characters of name (or 'USE' if no name)
    const namePart = (name || 'USER').substring(0, 3).toUpperCase();
    // Generate timestamp-based component for uniqueness
    const timestamp = Date.now().toString(36).slice(-4).toUpperCase();
    
    let attempts = 0;
    let isUnique = false;
    let finalCode = '';
    
    while (!isUnique && attempts < 10) {
      // Generate random 4 characters
      const randomPart = Math.random().toString(36).substring(2, 6).toUpperCase();
      
      // Combine components
      finalCode = `${namePart}${userIdPart}${timestamp}${randomPart}`;
      
      // Check if code is unique in database
      const { data: existing, error: checkError } = await supabase
        .from('profiles')
        .select('referral_code')
        .eq('referral_code', finalCode)
        .single();
      
      if (checkError || !existing) {
        isUnique = true;
      }
      
      attempts++;
    }
    
    // If still not unique after 10 attempts, add a counter
    if (!isUnique) {
      const counter = Math.floor(Math.random() * 1000);
      finalCode = `${finalCode}${counter}`;
    }
    
    return finalCode;
  };

  // Ensure user has a unique referral code
  const ensureReferralCode = async (userId: string, userName?: string) => {
    try {
      // First check if user already has a referral code
      const { data: profile, error: fetchError } = await supabase
        .from('profiles')
        .select('referral_code')
        .eq('id', userId)
        .single();

      if (fetchError) throw fetchError;

      // If user has a valid referral code, return it
      if (profile?.referral_code && profile.referral_code !== '' && profile.referral_code !== 'null') {
        console.log('User already has referral code:', profile.referral_code);
        return profile.referral_code;
      }

      // Generate new unique referral code
      setIsGeneratingCode(true);
      console.log('Generating new referral code for user:', userId);
      
      const newReferralCode = await generateUniqueReferralCode(userId, userName || 'USER');
      
      // Update user's profile with the new referral code
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ 
          referral_code: newReferralCode,
          updated_at: new Date().toISOString()
        })
        .eq('id', userId);

      if (updateError) throw updateError;

      console.log('Successfully generated referral code:', newReferralCode);
      return newReferralCode;
    } catch (err) {
      console.error('Error ensuring referral code:', err);
      return null;
    } finally {
      setIsGeneratingCode(false);
    }
  };

  // Verify referral code (checks if code exists and is valid)
  const verifyReferralCode = async (code: string): Promise<{ valid: boolean; referrerId?: string; message?: string }> => {
    if (!code || code.trim() === '') {
      return { valid: false, message: 'Please enter a referral code' };
    }

    const cleanCode = code.trim().toUpperCase();

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        return { valid: false, message: 'User not authenticated' };
      }

      // Check if user already has a referrer
      const { data: currentProfile } = await supabase
        .from('profiles')
        .select('referred_by')
        .eq('id', user.id)
        .single();

      if (currentProfile?.referred_by && currentProfile.referred_by !== 'null') {
        return { valid: false, message: 'You have already used a referral code' };
      }

      // Find the referrer by referral code
      const { data: referrer, error: referrerError } = await supabase
        .from('profiles')
        .select('id, name, referral_code')
        .eq('referral_code', cleanCode)
        .single();

      if (referrerError || !referrer) {
        // Try case-insensitive search as fallback
        const { data: referrerCaseInsensitive } = await supabase
          .from('profiles')
          .select('id, name, referral_code')
          .ilike('referral_code', cleanCode)
          .single();
          
        if (!referrerCaseInsensitive) {
          return { valid: false, message: 'Invalid referral code. Please check and try again.' };
        }
        
        if (referrerCaseInsensitive.id === user.id) {
          return { valid: false, message: 'You cannot use your own referral code' };
        }
        
        return { valid: true, referrerId: referrerCaseInsensitive.id, message: '✅ Valid referral code!' };
      }

      if (referrer.id === user.id) {
        return { valid: false, message: 'You cannot use your own referral code' };
      }

      return { valid: true, referrerId: referrer.id, message: '✅ Valid referral code!' };
    } catch (err: any) {
      console.error('Error verifying referral code:', err);
      return { valid: false, message: 'Error verifying code: ' + err.message };
    }
  };

  // Validate referral code with real-time feedback
  const handleReferralCodeChange = async (code: string) => {
    const upperCode = code.toUpperCase();
    setReferralCode(upperCode);
    
    if (upperCode.length >= 6) {
      const validation = await verifyReferralCode(upperCode);
      setReferralValidation({
        valid: validation.valid,
        message: validation.message || ''
      });
    } else {
      setReferralValidation({ valid: false, message: '' });
    }
  };

  const loadUserData = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        navigate('/login');
        return;
      }

      setUserEmail(user.email || '');
      currentUserIdRef.current = user.id;

      const { data: profile, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      if (error) throw error;

      // Ensure user has a unique referral code
      if (!profile.referral_code || profile.referral_code === '' || profile.referral_code === 'null') {
        console.log('No referral code found, generating one...');
        const newCode = await ensureReferralCode(user.id, profile.name);
        if (newCode) {
          profile.referral_code = newCode;
          setSuccess(`✨ Your unique referral code has been generated: ${newCode}`);
          setTimeout(() => setSuccess(''), 5000);
        } else {
          console.error('Failed to generate referral code');
        }
      }

      setUserProfile(profile);
      
      // Load referral bonuses
      await loadReferralBonuses(user.id);
      
    } catch (err: any) {
      console.error('Error loading user data:', err);
      setError('Failed to load user data: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadReferralBonuses = async (userId: string) => {
    try {
      const { data: bonuses, error } = await supabase
        .from('referral_bonuses')
        .select('*')
        .eq('referrer_id', userId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      if (bonuses && bonuses.length > 0) {
        const totalBonusDays = bonuses.reduce((sum, b) => 
          b.bonus_type === 'extra_days' ? sum + b.bonus_value : sum, 0);
        const totalBonusCourses = bonuses.reduce((sum, b) => 
          b.bonus_type === 'extra_courses' ? sum + b.bonus_value : sum, 0);
        
        if (totalBonusDays > 0 || totalBonusCourses > 0) {
          setReferralBonusInfo(`🎉 You've earned ${totalBonusDays} bonus days and ${totalBonusCourses} extra course slots from referrals!`);
        }
      }
    } catch (err) {
      console.error('Error loading referral bonuses:', err);
    }
  };

  const loadSubscriptionPlans = async () => {
    try {
      const examPlans: SubscriptionPlan[] = [
        {
          id: 'exam-week',
          name: 'exam_week',
          display_name: 'EXAM-WEEK PASS',
          price: 1.00,
          price_ngn: 1450,
          description: 'For less than a plate of rice, know exactly where you\'ll lose marks tomorrow.',
          features: [
            '1 course',
            '48 hours access',
            'Unlimited MCQs',
            '2 theory answers marked',
            'Full feedback',
            'Readiness score'
          ],
          courses_limit: 1,
          theory_marked_limit: 2,
          access_days: 2,
          has_unlimited_mcq: true,
          has_heatmap: false,
          has_priority_marking: false,
          referral_bonus_days: 1,
          referral_bonus_courses: 0
        },
        {
          id: 'multi-course',
          name: 'multi_course',
          display_name: 'MULTI-COURSE PASS',
          price: 2.33,
          price_ngn: 3500,
          description: 'Use across any of your registered courses.',
          features: [
            'Up to 4 courses',
            '7 days access',
            'Unlimited MCQs',
            '8 theory answers marked',
            'Full feedback',
            'Heatmap + readiness score'
          ],
          courses_limit: 4,
          theory_marked_limit: 8,
          access_days: 7,
          has_unlimited_mcq: true,
          has_heatmap: true,
          has_priority_marking: false,
          popular: true,
          referral_bonus_days: 2,
          referral_bonus_courses: 1
        },
        {
          id: 'semester',
          name: 'semester',
          display_name: 'SEMESTER PASS',
          price: 4.00,
          price_ngn: 6000,
          description: 'Complete semester preparation with priority support.',
          features: [
            'Up to 10 courses',
            '30 days access',
            'Unlimited MCQs',
            '25 theory answers marked',
            'Full analytics',
            'Priority marking (faster AI response)',
            'Deeper feedback insights',
            'Heatmap + readiness score'
          ],
          courses_limit: 10,
          theory_marked_limit: 25,
          access_days: 30,
          has_unlimited_mcq: true,
          has_heatmap: true,
          has_priority_marking: true,
          referral_bonus_days: 5,
          referral_bonus_courses: 2
        }
      ];

      setPlans(examPlans);
      setSelectedPlan('multi-course');
    } catch (err: any) {
      setError('Failed to load subscription plans: ' + err.message);
    }
  };

  const generateUUID = () => {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
      const r = Math.random() * 16 | 0;
      const v = c === 'x' ? r : (r & 0x3 | 0x8);
      return v.toString(16);
    });
  };

  // Process referral bonus for the referrer
  const processReferralBonus = async (referrerId: string, referredUserId: string, plan: SubscriptionPlan) => {
    try {
      // Get referrer's current profile
      const { data: referrer, error: referrerError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', referrerId)
        .single();

      if (referrerError) throw referrerError;

      // Calculate bonus expiry
      let newExpiryDate = new Date();
      let newCoursesLimit = referrer.courses_limit || 0;
      let newTheoryMarkedLimit = referrer.theory_marked_limit || 0;

      if (referrer.subscription_expiry && new Date(referrer.subscription_expiry) > new Date()) {
        newExpiryDate = new Date(referrer.subscription_expiry);
        newExpiryDate.setDate(newExpiryDate.getDate() + (plan.referral_bonus_days || 0));
        newCoursesLimit += (plan.referral_bonus_courses || 0);
        newTheoryMarkedLimit += Math.floor((plan.referral_bonus_courses || 0) * 2);
      } else {
        newExpiryDate.setDate(newExpiryDate.getDate() + (plan.referral_bonus_days || 0));
        newCoursesLimit = (plan.referral_bonus_courses || 0);
        newTheoryMarkedLimit = (plan.referral_bonus_courses || 0) * 2;
      }

      // Update referrer's profile
      const { error: updateError } = await supabase
        .from('profiles')
        .update({
          total_referrals: (referrer.total_referrals || 0) + 1,
          subscription_expiry: newExpiryDate.toISOString(),
          courses_limit: newCoursesLimit,
          theory_marked_limit: newTheoryMarkedLimit,
          updated_at: new Date().toISOString()
        })
        .eq('id', referrerId);

      if (updateError) throw updateError;

      // Record the bonus
      await supabase.from('referral_bonuses').insert({
        referrer_id: referrerId,
        referred_id: referredUserId,
        plan_id: plan.id,
        bonus_type: 'extra_days',
        bonus_value: plan.referral_bonus_days || 0,
        created_at: new Date().toISOString()
      });

      if (plan.referral_bonus_courses && plan.referral_bonus_courses > 0) {
        await supabase.from('referral_bonuses').insert({
          referrer_id: referrerId,
          referred_id: referredUserId,
          plan_id: plan.id,
          bonus_type: 'extra_courses',
          bonus_value: plan.referral_bonus_courses,
          created_at: new Date().toISOString()
        });
      }

      return true;
    } catch (err) {
      console.error('Error processing referral bonus:', err);
      return false;
    }
  };

  const handlePaymentSuccess = async (response: any, transactionId: string, plan: SubscriptionPlan, userId: string) => {
    console.log('Payment success callback:', response);
    
    try {
      // Update transaction status
      await supabase
        .from('transactions')
        .update({
          status: 'success',
          paystack_reference: response.transaction,
          verified_at: new Date().toISOString(),
          payment_data: response
        })
        .eq('id', transactionId);

      // Check if user was referred
      const { data: currentProfile } = await supabase
        .from('profiles')
        .select('referred_by')
        .eq('id', userId)
        .single();

      // Update user's subscription
      await updateUserSubscription(userId, plan);
      
      // Process referral bonus if user was referred
      if (currentProfile?.referred_by && currentProfile.referred_by !== 'null') {
        await processReferralBonus(currentProfile.referred_by, userId, plan);
        setSuccess(`✅ Payment successful! Your ${plan.display_name} has been activated. Your referrer has received bonus days!`);
      } else {
        setSuccess(`✅ Payment successful! Your ${plan.display_name} has been activated.`);
      }
      
      await loadUserData();
      
      setTimeout(() => {
        navigate('/dashboard');
      }, 2000);
    } catch (err) {
      console.error('Error processing payment success:', err);
      setError('Payment was successful but there was an error updating your account. Please contact support.');
    }
  };

  const handlePurchase = async () => {
    if (!selectedPlan) {
      setError('Please select a plan');
      return;
    }

    const plan = plans.find(p => p.id === selectedPlan);
    if (!plan) return;

    if (!window.PaystackPop) {
      setError('Payment system is loading. Please wait a moment and try again.');
      loadPaystackScript();
      return;
    }

    setIsPurchasing(true);
    setError('');
    setSuccess('');

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('User not authenticated');

      const transactionId = generateUUID();
      const transactionRef = `BBTUTOR-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;
      
      // Insert transaction
      const { error: txError } = await supabase
        .from('transactions')
        .insert({
          id: transactionId,
          user_id: user.id,
          plan_id: plan.id,
          amount: plan.price_ngn,
          currency: 'NGN',
          status: 'pending',
          transaction_reference: transactionRef,
          customer_email: userEmail,
          customer_name: userProfile?.name,
          metadata: {
            plan_name: plan.display_name,
            courses_limit: plan.courses_limit,
            theory_marked_limit: plan.theory_marked_limit,
            access_days: plan.access_days,
            has_unlimited_mcq: plan.has_unlimited_mcq
          }
        });

      if (txError) {
        throw new Error(`Failed to create transaction: ${txError.message}`);
      }

      const callback = (response: any) => {
        if (response.status === 'success') {
          handlePaymentSuccess(response, transactionId, plan, user.id);
        } else {
          setError('Payment was not successful. Please try again.');
        }
        setIsPurchasing(false);
      };

      const onClose = () => {
        setIsPurchasing(false);
      };

      const handler = window.PaystackPop.setup({
        key: PAYSTACK_PUBLIC_KEY,
        email: userEmail,
        amount: plan.price_ngn * 100,
        ref: transactionRef,
        currency: 'NGN',
        metadata: {
          custom_fields: [
            {
              display_name: "Plan Name",
              variable_name: "plan_name",
              value: plan.display_name
            },
            {
              display_name: "Transaction ID",
              variable_name: "transaction_id",
              value: transactionId
            }
          ]
        },
        callback: callback,
        onClose: onClose
      });
      
      handler.openIframe();
      
    } catch (err: any) {
      console.error('Purchase error:', err);
      setError('Payment initialization failed: ' + err.message);
      setIsPurchasing(false);
    }
  };

  const updateUserSubscription = async (userId: string, plan: SubscriptionPlan) => {
    const expiryDate = new Date();
    expiryDate.setDate(expiryDate.getDate() + plan.access_days);

    const { data: currentProfile } = await supabase
      .from('profiles')
      .select('subscription_expiry, courses_limit, theory_marked_limit')
      .eq('id', userId)
      .single();

    let finalExpiryDate = expiryDate;
    let finalCoursesLimit = plan.courses_limit;
    let finalTheoryMarkedLimit = plan.theory_marked_limit;

    if (currentProfile?.subscription_expiry && new Date(currentProfile.subscription_expiry) > new Date()) {
      finalExpiryDate = new Date(currentProfile.subscription_expiry);
      finalExpiryDate.setDate(finalExpiryDate.getDate() + plan.access_days);
      finalCoursesLimit = Math.max(plan.courses_limit, currentProfile.courses_limit || 0);
      finalTheoryMarkedLimit = Math.max(plan.theory_marked_limit, currentProfile.theory_marked_limit || 0);
    }

    await supabase
      .from('profiles')
      .update({
        subscription_tier: plan.name,
        subscription_expiry: finalExpiryDate.toISOString(),
        courses_limit: finalCoursesLimit,
        theory_marked_limit: finalTheoryMarkedLimit,
        updated_at: new Date().toISOString()
      })
      .eq('id', userId);

    await supabase
      .from('user_subscriptions')
      .upsert({
        user_id: userId,
        plan_id: plan.id,
        plan_name: plan.name,
        status: 'active',
        starts_at: new Date().toISOString(),
        expires_at: finalExpiryDate.toISOString(),
        courses_limit: finalCoursesLimit,
        theory_marked_limit: finalTheoryMarkedLimit,
        has_unlimited_mcq: plan.has_unlimited_mcq,
        has_heatmap: plan.has_heatmap,
        has_priority_marking: plan.has_priority_marking,
        updated_at: new Date().toISOString()
      }, {
        onConflict: 'user_id'
      });
  };

  const handleApplyReferral = async () => {
    // Verify the referral code
    const validation = await verifyReferralCode(referralCode);
    
    if (!validation.valid) {
      setError(validation.message || 'Invalid referral code');
      return;
    }

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('User not authenticated');

      // Check if user already has a referrer
      const { data: currentProfile } = await supabase
        .from('profiles')
        .select('referred_by')
        .eq('id', user.id)
        .single();

      if (currentProfile?.referred_by && currentProfile.referred_by !== 'null') {
        setError('You have already used a referral code');
        return;
      }

      // Update user's profile with referrer ID
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ 
          referred_by: validation.referrerId,
          updated_at: new Date().toISOString()
        })
        .eq('id', user.id);

      if (updateError) throw updateError;

      const plan = plans.find(p => p.id === selectedPlan);
      const bonusMessage = plan?.referral_bonus_days 
        ? ` When you purchase, your referrer will get ${plan.referral_bonus_days} bonus days!`
        : '';

      setReferralSuccess(`✅ Referral code applied successfully!${bonusMessage}`);
      setReferralCode('');
      setShowReferralInput(false);
      setReferralValidation({ valid: false, message: '' });
      await loadUserData();
      
    } catch (err: any) {
      setError('Failed to apply referral code: ' + err.message);
    }
  };

  const copyReferralCode = () => {
    if (userProfile?.referral_code && userProfile.referral_code !== 'null') {
      navigator.clipboard.writeText(userProfile.referral_code);
      setSuccess('✅ Referral code copied to clipboard!');
      setTimeout(() => setSuccess(''), 3000);
    } else {
      setError('Referral code not available. Please refresh the page.');
    }
  };

  const formatPriceNGN = (price: number) => {
    return `₦${price.toLocaleString()}`;
  };

  const getSelectedPlanDetails = () => {
    if (!selectedPlan) return null;
    return plans.find(p => p.id === selectedPlan);
  };

  const selectedPlanDetails = getSelectedPlanDetails();

  if (loading) {
    return (
      <div className="subscription-container">
        <div className="loading-wrapper">
          <div className="spinner-large"></div>
          <p className="loading-text">Loading subscription plans...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="subscription-container">
      <div className="subscription-header">
        <button className="back-button" onClick={() => navigate('/dashboard')}>
          ← Back to Dashboard
        </button>
        <h1 className="subscription-title">🎓 Exam Prep Passes</h1>
        <p className="subscription-subtitle">
          Choose the pass that matches your exam preparation needs. All prices in Nigerian Naira (₦).
        </p>
      </div>

      {error && (
        <div className="message-alert error">
          <span className="alert-icon">⚠️</span>
          <span className="alert-text">{error}</span>
        </div>
      )}
      {success && (
        <div className="message-alert success">
          <span className="alert-icon">✅</span>
          <span className="alert-text">{success}</span>
        </div>
      )}
      {referralSuccess && (
        <div className="message-alert info">
          <span className="alert-icon">🎉</span>
          <span className="alert-text">{referralSuccess}</span>
        </div>
      )}
      {referralBonusInfo && (
        <div className="message-alert success">
          <span className="alert-icon">🎁</span>
          <span className="alert-text">{referralBonusInfo}</span>
        </div>
      )}

      <div className="current-status-card">
        <div className="status-header">
          <h2>Your Current Status</h2>
        </div>
        <div className="status-content">
          <div className="status-item">
            <div className="status-label">Active Pass</div>
            <div className="status-value">
              {userProfile?.subscription_tier === 'exam_week' ? 'EXAM-WEEK PASS' :
               userProfile?.subscription_tier === 'multi_course' ? 'MULTI-COURSE PASS' :
               userProfile?.subscription_tier === 'semester' ? 'SEMESTER PASS' :
               'No Active Pass'}
            </div>
          </div>
          {userProfile?.subscription_expiry && new Date(userProfile.subscription_expiry) > new Date() && (
            <div className="status-item">
              <div className="status-label">Expires</div>
              <div className="status-value">
                {new Date(userProfile.subscription_expiry).toLocaleDateString()}
              </div>
            </div>
          )}
          <div className="status-item">
            <div className="status-label">Courses Available</div>
            <div className="status-value">
              {userProfile?.courses_limit || 0} courses
            </div>
          </div>
          <div className="status-item">
            <div className="status-label">Referrals</div>
            <div className="status-value">
              {userProfile?.total_referrals || 0} friends referred
            </div>
          </div>
          {userProfile?.referral_code && userProfile.referral_code !== 'null' && (
            <div className="status-item">
              <div className="status-label">Your Referral Code</div>
              <div className="status-value referral-code-display">
                <code className="referral-code-text">{userProfile.referral_code}</code>
                <button className="copy-small-btn" onClick={copyReferralCode}>
                  📋 Copy
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="plans-section">
        <h2 className="section-title">Choose Your Pass</h2>
        <p className="section-subtitle">
          Each pass gives you access to exam simulations, AI marking, and detailed feedback.
        </p>

        <div className="plans-grid">
          {plans.map(plan => (
            <div
              key={plan.id}
              className={`plan-card ${selectedPlan === plan.id ? 'selected' : ''} ${plan.popular ? 'popular' : ''}`}
              onClick={() => setSelectedPlan(plan.id)}
            >
              {plan.popular && (
                <div className="popular-badge">⭐ MOST POPULAR</div>
              )}
              
              <div className="plan-header">
                <h3 className="plan-name">{plan.display_name}</h3>
                <div className="plan-price">
                  {formatPriceNGN(plan.price_ngn)}
                </div>
                <div className="plan-access">{plan.access_days} days access</div>
              </div>

              <div className="plan-description">
                {plan.description}
              </div>

              <div className="plan-features">
                <div className="feature-item highlight">
                  <span className="feature-icon">📚</span>
                  <span className="feature-text">Up to {plan.courses_limit} course{plan.courses_limit > 1 ? 's' : ''}</span>
                </div>
                {plan.has_unlimited_mcq && (
                  <div className="feature-item">
                    <span className="feature-icon">∞</span>
                    <span className="feature-text">Unlimited MCQs</span>
                  </div>
                )}
                <div className="feature-item">
                  <span className="feature-icon">✍️</span>
                  <span className="feature-text">{plan.theory_marked_limit} theory answers marked</span>
                </div>
                <div className="feature-item">
                  <span className="feature-icon">📊</span>
                  <span className="feature-text">Full feedback + Readiness score</span>
                </div>
                {plan.has_heatmap && (
                  <div className="feature-item">
                    <span className="feature-icon">🔥</span>
                    <span className="feature-text">Performance heatmap</span>
                  </div>
                )}
                {plan.has_priority_marking && (
                  <div className="feature-item">
                    <span className="feature-icon">⚡</span>
                    <span className="feature-text">Priority marking (faster AI response)</span>
                  </div>
                )}
              </div>

              {(plan.referral_bonus_days || 0) > 0 && (
                <div className="referral-bonus-badge">
                  🎁 Refer friends: Get {plan.referral_bonus_days} bonus days!
                </div>
              )}

              <div className="plan-action">
                <button
                  className={`select-plan-btn ${selectedPlan === plan.id ? 'selected' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedPlan(plan.id);
                  }}
                >
                  {selectedPlan === plan.id ? '✓ Selected' : 'Select Pass'}
                </button>
              </div>
            </div>
          ))}
        </div>

        {selectedPlanDetails && (
          <div className="purchase-section">
            <div className="selected-plan-summary">
              <h3>Selected: {selectedPlanDetails.display_name}</h3>
              <p>
                Get <strong>{selectedPlanDetails.access_days} days access</strong> to{' '}
                <strong>{selectedPlanDetails.courses_limit} course{selectedPlanDetails.courses_limit > 1 ? 's' : ''}</strong> with{' '}
                <strong>{selectedPlanDetails.theory_marked_limit} marked theory answers</strong>
              </p>
              {userProfile?.referred_by && userProfile.referred_by !== 'null' && (
                <p className="referral-note">
                  🎉 You were referred! Your referrer will get bonus days when you complete this purchase.
                </p>
              )}
              <p className="total-price">
                Total: <strong>{formatPriceNGN(selectedPlanDetails.price_ngn)}</strong>
              </p>
            </div>
            <button
              className="purchase-btn"
              onClick={handlePurchase}
              disabled={isPurchasing}
            >
              {isPurchasing ? (
                <>
                  <span className="loading-spinner"></span>
                  Processing Payment...
                </>
              ) : (
                `Pay ${formatPriceNGN(selectedPlanDetails.price_ngn)} with Paystack`
              )}
            </button>
            <p className="payment-note">
              🔒 Secure payment powered by Paystack. All major cards and local payment methods accepted.
            </p>
          </div>
        )}
      </div>

      <div className="referral-section">
        <div className="referral-card">
          <div className="referral-header">
            <h2>🎁 Referral Program</h2>
            <div className="referral-badge">Earn bonuses</div>
          </div>
          
          <div className="referral-content">
            <div className="referral-info">
              <h3>Invite friends, both benefit!</h3>
              <p>
                Share your referral code with friends. When they purchase any pass,
                you'll receive <strong>bonus access days</strong> and extra course slots!
              </p>
              
              <div className="referral-bonus-table">
                <h4>Referral Bonuses:</h4>
                <ul>
                  <li>🎓 EXAM-WEEK PASS → +1 bonus day</li>
                  <li>📚 MULTI-COURSE PASS → +2 bonus days + 1 extra course slot</li>
                  <li>🏆 SEMESTER PASS → +5 bonus days + 2 extra course slots</li>
                </ul>
              </div>
              
              <div className="referral-stats">
                <div className="referral-stat">
                  <div className="stat-value">{userProfile?.total_referrals || 0}</div>
                  <div className="stat-label">Friends Referred</div>
                </div>
              </div>
            </div>

            <div className="referral-actions">
              <div className="your-referral-code">
                <label>Your Referral Code:</label>
                <div className="code-display">
                  <code className="referral-code">
                    {isGeneratingCode ? 'GENERATING...' : (userProfile?.referral_code && userProfile.referral_code !== 'null' ? userProfile.referral_code : 'LOADING...')}
                  </code>
                  <button 
                    className="copy-code-btn" 
                    onClick={copyReferralCode}
                    disabled={!userProfile?.referral_code || userProfile.referral_code === 'null' || isGeneratingCode}
                  >
                    📋 Copy
                  </button>
                </div>
                <p className="code-hint">
                  Share this unique code with friends. Each code is one-of-a-kind and verifiable!
                </p>
              </div>

              <div className="apply-referral">
                {!showReferralInput ? (
                  <button
                    className="apply-referral-btn"
                    onClick={() => setShowReferralInput(true)}
                  >
                    🔗 Have a referral code?
                  </button>
                ) : (
                  <div className="referral-input-group">
                    <input
                      type="text"
                      value={referralCode}
                      onChange={(e) => handleReferralCodeChange(e.target.value)}
                      placeholder="Enter referral code"
                      className={`referral-input ${referralValidation.valid ? 'valid' : referralValidation.message ? 'invalid' : ''}`}
                    />
                    {referralValidation.message && (
                      <div className={`referral-feedback ${referralValidation.valid ? 'valid' : 'invalid'}`}>
                        {referralValidation.message}
                      </div>
                    )}
                    <button 
                      className="apply-btn" 
                      onClick={handleApplyReferral}
                      disabled={!referralValidation.valid}
                    >
                      Apply
                    </button>
                    <button
                      className="cancel-btn"
                      onClick={() => {
                        setShowReferralInput(false);
                        setReferralCode('');
                        setReferralValidation({ valid: false, message: '' });
                        setError('');
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="referral-steps">
            <h4>How it works:</h4>
            <div className="steps-grid">
              <div className="step">
                <div className="step-number">1</div>
                <div className="step-content">
                  <h5>Get Your Unique Code</h5>
                  <p>Each user gets a unique, verifiable referral code automatically</p>
                </div>
              </div>
              <div className="step">
                <div className="step-number">2</div>
                <div className="step-content">
                  <h5>Share Your Code</h5>
                  <p>Give your unique referral code to friends</p>
                </div>
              </div>
              <div className="step">
                <div className="step-number">3</div>
                <div className="step-content">
                  <h5>Friend Enters Code</h5>
                  <p>They enter your code on this page - system verifies it's valid</p>
                </div>
              </div>
              <div className="step">
                <div className="step-number">4</div>
                <div className="step-content">
                  <h5>Friend Purchases</h5>
                  <p>They buy any exam pass with the code applied</p>
                </div>
              </div>
              <div className="step">
                <div className="step-number">5</div>
                <div className="step-content">
                  <h5>You Get Bonuses</h5>
                  <p>Your subscription gets bonus days and course slots automatically!</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="support-section">
        <div className="support-card">
          <div className="support-icon">💬</div>
          <div className="support-content">
            <h3>Need help choosing a pass?</h3>
            <p>Our support team is here to help you find the right pass for your exam preparation needs.</p>
            <button className="support-btn" onClick={() => navigate('/support')}>
              Contact Support
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Subscription;