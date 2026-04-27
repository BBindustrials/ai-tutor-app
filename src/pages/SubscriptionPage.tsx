/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable @typescript-eslint/no-unused-vars */
// SubscriptionPage.tsx
import React, { useState, useEffect, useCallback } from 'react';
import { supabase } from '../services/supabase';
import { useSubscription } from '../hooks/useSubscription';
import './SubscriptionPage.css';

// Paystack types
declare global {
  interface Window {
    PaystackPop: any;
  }
}

// Plan definitions
interface Plan {
  id: string;
  name: string;
  price: number;
  priceDisplay: string;
  examAttempts: number;
  courses: number;
  expiryDays: number | null;
  color: string;
  icon: string;
  tagline: string;
  features: string[];
}

interface ReferralInfo {
  referral_code: string;
  wallet_balance: number;
  total_earnings: number;
  total_referrals: number;
}

const plans: Plan[] = [
  {
    id: 'free',
    name: 'FREE STARTER',
    price: 0,
    priceDisplay: 'FREE',
    examAttempts: 2,
    courses: 1,
    expiryDays: null,
    color: '#2ecc71',
    icon: '🌟',
    tagline: 'Get started with basic features',
    features: ['2 Exam Attempts', '1 Course Access', 'Basic Support'],
  },
  {
    id: 'exam_boost',
    name: 'EXAM BOOST',
    price: 1000 * 100,
    priceDisplay: '₦1,000',
    examAttempts: 4,
    courses: 2,
    expiryDays: 3,
    color: '#3498db',
    icon: '⚡',
    tagline: 'Start serious practice now — no time to waste time.',
    features: ['4 Exam Attempts', '2 Courses', 'Expires in 3 days', 'Priority Support'],
  },
  {
    id: 'course_master',
    name: 'COURSE MASTER',
    price: 2500 * 100,
    priceDisplay: '₦2,500',
    examAttempts: 10,
    courses: 5,
    expiryDays: 7,
    color: '#e67e22',
    icon: '👑',
    tagline: 'Cover multiple courses — give no chance to shege.',
    features: ['10 Exam Attempts', '5 Courses', 'Expires in 7 days', 'Priority Support'],
  },
  {
    id: 'exam_domination',
    name: 'EXAM DOMINATION',
    price: 6000 * 100,
    priceDisplay: '₦6,000',
    examAttempts: 999999,
    courses: 10,
    expiryDays: 30,
    color: '#9b59b6',
    icon: '🏆',
    tagline: 'One payment. Full exam preparation till your exams are over.',
    features: ['Unlimited Exam Attempts', '10 Courses', 'Expires in 30 days', 'Premium Support', 'Priority Assistance'],
  },
];

// Paystack Service Class
class PaystackService {
  private static instance: PaystackService;
  private isScriptLoaded = false;
  private scriptLoadingPromise: Promise<void> | null = null;

  static getInstance(): PaystackService {
    if (!PaystackService.instance) {
      PaystackService.instance = new PaystackService();
    }
    return PaystackService.instance;
  }

  async loadScript(): Promise<void> {
    if (this.isScriptLoaded) {
      return;
    }

    if (this.scriptLoadingPromise) {
      return this.scriptLoadingPromise;
    }

    this.scriptLoadingPromise = new Promise((resolve, reject) => {
      if (window.PaystackPop) {
        this.isScriptLoaded = true;
        resolve();
        return;
      }

      const script = document.createElement('script');
      script.src = 'https://js.paystack.co/v1/inline.js';
      script.async = true;
      
      script.onload = () => {
        this.isScriptLoaded = true;
        resolve();
      };
      
      script.onerror = () => {
        reject(new Error('Failed to load Paystack script'));
      };
      
      document.head.appendChild(script);
    });

    return this.scriptLoadingPromise;
  }

  initializePayment(config: {
    key: string;
    email: string;
    amount: number;
    currency?: string;
    ref: string;
    metadata?: any;
    callback: (response: any) => void;
    onClose: () => void;
  }): void {
    if (!window.PaystackPop) {
      throw new Error('Paystack script not loaded');
    }

    const handler = window.PaystackPop.setup({
      key: config.key,
      email: config.email,
      amount: config.amount,
      currency: config.currency || 'NGN',
      ref: config.ref,
      metadata: config.metadata,
      callback: config.callback,
      onClose: config.onClose,
    });

    handler.openIframe();
  }
}

// Helper function to get API URL based on environment - FIXED
const getApiUrl = () => {
  // Check if we're in the browser
  if (typeof window !== 'undefined') {
    // Production - Vercel deployment (not localhost)
    if (window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
      return '/api/subscription';
    }
  }
  // Development - local backend
  return process.env.REACT_APP_API_URL || 'http://localhost:3001/api';
};

// Separate component that uses the subscription hook
const SubscriptionContent: React.FC<{ profileId: string }> = ({ profileId }) => {
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [referralCode, setReferralCode] = useState<string>('');
  const [showReferralInput, setShowReferralInput] = useState(false);
  const [referralValid, setReferralValid] = useState<boolean | null>(null);
  const [discountApplied, setDiscountApplied] = useState(false);
  const [useWallet, setUseWallet] = useState(false);
  const [userEmail, setUserEmail] = useState<string>('');
  
  const [referralInfo, setReferralInfo] = useState<ReferralInfo | null>(null);
  const [loadingReferral, setLoadingReferral] = useState(false);
  
  const { 
    remainingAttempts, 
    hasActiveSubscription,
    currentPlan,
    subscription,
    refreshSubscription
  } = useSubscription(profileId);
  
  // Load referral information
  const loadReferralInfo = useCallback(async (userId: string) => {
    setLoadingReferral(true);
    try {
      const { data, error } = await supabase
        .rpc('get_user_referral_info', { p_profile_id: userId });
      
      if (error) throw error;
      
      if (data && data.length > 0) {
        setReferralInfo(data[0]);
      } else {
        await generateReferralCodeForUser(userId);
      }
    } catch (error) {
      console.error('Error loading referral info:', error);
    } finally {
      setLoadingReferral(false);
    }
  }, []);
  
  // Generate referral code for user
  const generateReferralCodeForUser = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .rpc('generate_unique_referral_code');
      
      if (error) throw error;
      
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ referral_code: data })
        .eq('id', userId);
      
      if (updateError) throw updateError;
      
      await loadReferralInfo(userId);
    } catch (error) {
      console.error('Error generating referral code:', error);
    }
  };
  
  // Get user email
  useEffect(() => {
    const getUserEmail = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user?.email) {
        setUserEmail(user.email);
      }
    };
    getUserEmail();
  }, []);
  
  // Load referral info when profileId is available
  useEffect(() => {
    if (profileId) {
      loadReferralInfo(profileId);
    }
  }, [profileId, loadReferralInfo]);
  
  // Validate referral code
  const validateReferralCode = async (code: string): Promise<boolean> => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, referral_code')
        .eq('referral_code', code.toUpperCase())
        .single();
      
      if (error || !data) return false;
      
      if (data.id === profileId) {
        alert('You cannot use your own referral code!');
        return false;
      }
      
      return true;
    } catch (error) {
      console.error('Error validating referral code:', error);
      return false;
    }
  };
  
  // Handle apply referral code
  const handleApplyReferral = async () => {
    if (!referralCode.trim()) {
      setReferralValid(false);
      return;
    }
    
    const isValid = await validateReferralCode(referralCode);
    setReferralValid(isValid);
    
    if (isValid) {
      setDiscountApplied(true);
      alert('✓ Referral code applied! You get 10% off your subscription.');
    } else {
      setDiscountApplied(false);
      alert('Invalid referral code. Please check and try again.');
    }
  };
  
  // Calculate final price
  const getFinalPrice = (plan: Plan): { amount: number; discountAmount: number; walletUsed: number } => {
    let finalAmount = plan.price;
    let discountAmount = 0;
    let walletUsed = 0;
    
    if (discountApplied && plan.price > 0) {
      discountAmount = Math.floor(plan.price * 0.1);
      finalAmount = plan.price - discountAmount;
    }
    
    if (useWallet && referralInfo && finalAmount > 10000) {
      const maxWalletUse = Math.min(referralInfo.wallet_balance * 100, finalAmount - 10000);
      walletUsed = Math.floor(maxWalletUse);
      finalAmount = finalAmount - walletUsed;
    }
    
    return { amount: finalAmount, discountAmount, walletUsed };
  };
  
  // Handle payment success
  const handlePaymentSuccess = async (response: any, plan: Plan, discountAmount: number, walletUsed: number) => {
    setIsProcessing(true);
    setPaymentError(null);
    
    try {
      const apiUrl = getApiUrl();
      const endpoint = `${apiUrl}/verify-paystack`;
      
      console.log('📡 Sending verification to:', endpoint);
      console.log('📦 Payment response:', response);

      const verificationResponse = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          reference: response.reference,
          planId: plan.id,
          profileId: profileId,
          referralCode: discountApplied ? referralCode : null,
          discountAmount: discountAmount,
          walletUsed: walletUsed,
          amount: getFinalPrice(plan).amount,
        }),
      });
      
      console.log('📡 Response status:', verificationResponse.status);
      
      // Check if response is ok before parsing JSON
      if (!verificationResponse.ok) {
        const errorText = await verificationResponse.text();
        console.error('Error response:', errorText);
        throw new Error(`Server responded with ${verificationResponse.status}: ${errorText}`);
      }
      
      const result = await verificationResponse.json();
      console.log('📡 Response data:', result);

      if (result.success) {
        const attemptsText = plan.id === 'exam_domination' ? 'Unlimited' : plan.examAttempts;
        alert(`🎉 Payment successful! Your ${plan.name} plan is now active.\n\n` +
          `Transaction reference: ${response.reference}\n\n` +
          `You have access to:\n` +
          `- ${attemptsText} Exam Attempts\n` +
          `- ${plan.courses} Course(s)\n` +
          `${plan.expiryDays ? `- Expires in ${plan.expiryDays} days` : '- No expiry'}\n\n` +
          `${discountApplied ? `✓ Referral discount applied: ₦${(discountAmount / 100).toLocaleString()}\n` : ''}` +
          `${walletUsed > 0 ? `✓ Wallet balance used: ₦${(walletUsed / 100).toLocaleString()}\n` : ''}`);
        
        await refreshSubscription();
        
        setTimeout(() => {
          window.location.href = '/dashboard';
        }, 3000);
      } else {
        console.error('Verification failed:', result.error);
        setPaymentError(result.error || 'Payment verification failed. Please contact support.');
      }
    } catch (error) {
      console.error('Error in verification:', error);
      setPaymentError('An error occurred while verifying the payment. Please contact support.');
    } finally {
      setIsProcessing(false);
    }
  };
  
  // Handle subscription
  const handleSubscribe = async (plan: Plan) => {
    if (plan.price === 0) {
      await activateFreePlan(plan);
      return;
    }
    
    setIsProcessing(true);
    setPaymentError(null);
    
    const { amount: finalAmount, discountAmount, walletUsed } = getFinalPrice(plan);
    const email = userEmail || 'customer@example.com';
    
    try {
      const paystackService = PaystackService.getInstance();
      await paystackService.loadScript();
      
      const reference = `SUB_${plan.id}_${profileId}_${Date.now()}_${Math.floor(Math.random() * 1000000)}`;
      
      const paystackKey = process.env.REACT_APP_PAYSTACK_PUBLIC_KEY;
      
      if (!paystackKey) {
        throw new Error('Paystack public key not found in environment variables');
      }
      
      console.log('💳 Initializing payment with reference:', reference);
      console.log('💰 Amount:', finalAmount / 100, 'NGN');
      console.log('🔑 Using Paystack key:', paystackKey.substring(0, 10) + '...');
      
      paystackService.initializePayment({
        key: paystackKey,
        email: email,
        amount: finalAmount,
        ref: reference,
        metadata: {
          profile_id: profileId,
          plan_id: plan.id,
          custom_fields: [
            { display_name: "Profile ID", variable_name: "profile_id", value: profileId },
            { display_name: "Plan", variable_name: "plan", value: plan.name },
            { display_name: "Plan ID", variable_name: "plan_id", value: plan.id },
            { display_name: "Exam Attempts", variable_name: "exam_attempts", value: plan.examAttempts },
            { display_name: "Courses", variable_name: "courses", value: plan.courses },
            { display_name: "Expiry Days", variable_name: "expiry_days", value: plan.expiryDays || 'never' },
            { display_name: "Referral Used", variable_name: "referral_used", value: discountApplied ? referralCode : 'none' },
            { display_name: "Referral Discount", variable_name: "referral_discount", value: discountAmount / 100 },
            { display_name: "Wallet Used", variable_name: "wallet_used", value: walletUsed / 100 },
          ],
        },
        callback: (response: any) => {
          console.log('✅ Payment successful:', response);
          handlePaymentSuccess(response, plan, discountAmount, walletUsed);
        },
        onClose: () => {
          console.log('❌ Payment window closed');
          setIsProcessing(false);
        },
      });
    } catch (error) {
      console.error('Payment initialization error:', error);
      setPaymentError('Failed to initialize payment. Please try again.');
      setIsProcessing(false);
    }
  };
  
  // Activate free plan
  const activateFreePlan = async (plan: Plan) => {
    setIsProcessing(true);
    try {
      const apiUrl = getApiUrl();
      const endpoint = `${apiUrl}/activate-free-plan`;
      
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('access_token')}`,
        },
        body: JSON.stringify({
          profileId,
          planId: plan.id,
          examAttempts: plan.examAttempts,
          courses: plan.courses,
        }),
      });
      
      const data = await response.json();
      
      if (data.success) {
        alert(`✅ Free plan activated! You now have access to ${plan.examAttempts} exam attempts and ${plan.courses} course(s).`);
        await refreshSubscription();
      } else {
        setPaymentError(data.error || 'Failed to activate free plan');
      }
    } catch (error) {
      console.error('Error activating free plan:', error);
      setPaymentError('Failed to activate free plan. Please try again.');
    } finally {
      setIsProcessing(false);
    }
  };
  
  // Get current subscription display name
  const getCurrentPlanDisplay = () => {
    if (!currentPlan) return 'FREE STARTER';
    switch(currentPlan) {
      case 'exam_boost': return 'EXAM BOOST';
      case 'course_master': return 'COURSE MASTER';
      case 'exam_domination': return 'EXAM DOMINATION';
      default: return 'FREE STARTER';
    }
  };
  
  // Get days remaining
  const getDaysRemaining = () => {
    if (!subscription?.expiresAt) return null;
    const days = subscription.daysRemaining;
    if (days === null) return null;
    if (days <= 0) return 'Expired';
    return `${days} days remaining`;
  };

  // Format attempts display
  const getAttemptsDisplay = (plan: Plan) => {
    if (plan.id === 'exam_domination') return 'Unlimited';
    return `${plan.examAttempts} attempts`;
  };

  return (
    <div className="subscription-container">
      <div className="subscription-header">
        <h1>Choose Your Plan</h1>
        <p>Upgrade your learning experience with our flexible subscription plans</p>
      </div>
      
      {/* Current Subscription Status Card */}
      <div className="current-subscription-card">
        <div className="card-header">
          <span className="card-icon">📋</span>
          <h3>Your Current Subscription</h3>
        </div>
        <div className="subscription-status-grid">
          <div className="status-item">
            <span className="status-label">Current Plan:</span>
            <span className={`status-value plan-${currentPlan}`}>
              {getCurrentPlanDisplay()}
            </span>
          </div>
          <div className="status-item">
            <span className="status-label">Remaining Attempts:</span>
            <span className={`status-value ${remainingAttempts <= 2 ? 'warning' : ''}`}>
              {remainingAttempts >= 999999 ? 'Unlimited' : `${remainingAttempts} exam ${remainingAttempts === 1 ? 'attempt' : 'attempts'}`}
            </span>
          </div>
          {subscription?.expiresAt && subscription.daysRemaining && subscription.daysRemaining > 0 && (
            <div className="status-item">
              <span className="status-label">Expires:</span>
              <span className="status-value">
                {getDaysRemaining()}
              </span>
            </div>
          )}
          {subscription?.expiresAt && subscription.daysRemaining === 0 && (
            <div className="status-item">
              <span className="status-label">Status:</span>
              <span className="status-value expired">Expired - Renew to continue</span>
            </div>
          )}
        </div>
      </div>
      
      {/* Referral Section */}
      <div className="referral-section">
        <div className="referral-card">
          <h3>🎁 Refer & Earn Program</h3>
          <p className="referral-description">
            Share your code with friends. They get <strong>10% off</strong> their first subscription, 
            and you earn <strong>10% commission</strong> in your wallet!
          </p>
          
          {/* Referral Wallet Balance */}
          {referralInfo && referralInfo.wallet_balance > 0 && (
            <div className="wallet-balance-card">
              <div className="wallet-icon">💰</div>
              <div className="wallet-info">
                <div className="wallet-label">Your Referral Wallet</div>
                <div className="wallet-amount">₦{referralInfo.wallet_balance.toLocaleString()}</div>
                <div className="wallet-stats">
                  Total earned: ₦{referralInfo.total_earnings.toLocaleString()} from {referralInfo.total_referrals} referral{referralInfo.total_referrals !== 1 ? 's' : ''}
                </div>
              </div>
              {!hasActiveSubscription && referralInfo.wallet_balance > 0 && (
                <label className="use-wallet-checkbox">
                  <input
                    type="checkbox"
                    checked={useWallet}
                    onChange={(e) => setUseWallet(e.target.checked)}
                  />
                  <span>Apply wallet balance to next subscription</span>
                </label>
              )}
            </div>
          )}
          
          {/* Referral Code Display */}
          {!referralInfo?.referral_code ? (
            <button 
              className="btn-generate-code" 
              onClick={() => generateReferralCodeForUser(profileId)}
              disabled={loadingReferral}
            >
              {loadingReferral ? 'Loading...' : 'Generate My Referral Code'}
            </button>
          ) : (
            <div className="referral-code-display">
              <span className="code-label">Your Referral Code:</span>
              <code className="referral-code">{referralInfo.referral_code}</code>
              <button 
                className="btn-copy" 
                onClick={() => {
                  navigator.clipboard.writeText(referralInfo.referral_code);
                  alert('Referral code copied! Share with friends to earn commissions.');
                }}
              >
                Copy
              </button>
            </div>
          )}
          
          {/* How It Works */}
          <div className="referral-how-it-works">
            <h4>How It Works</h4>
            <div className="steps">
              <div className="step">
                <span className="step-number">1</span>
                <span>Share your code with friends</span>
              </div>
              <div className="step-arrow">→</div>
              <div className="step">
                <span className="step-number">2</span>
                <span>Friend gets 10% off first subscription</span>
              </div>
              <div className="step-arrow">→</div>
              <div className="step">
                <span className="step-number">3</span>
                <span>You earn 10% commission in wallet</span>
              </div>
              <div className="step-arrow">→</div>
              <div className="step">
                <span className="step-number">4</span>
                <span>Use wallet for your next subscription</span>
              </div>
            </div>
          </div>
          
          {/* Use Referral Code Section */}
          <div className="referral-input-group">
            <div className="referral-toggle" onClick={() => setShowReferralInput(!showReferralInput)}>
              <span>🎟️ Have a referral code from a friend?</span>
              <span className="toggle-icon">{showReferralInput ? '▲' : '▼'}</span>
            </div>
            
            {showReferralInput && (
              <div className="referral-apply">
                <input
                  type="text"
                  placeholder="Enter friend's referral code"
                  value={referralCode}
                  onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                  maxLength={10}
                  className="referral-input"
                />
                <button className="btn-apply" onClick={handleApplyReferral}>
                  Apply
                </button>
                {referralValid !== null && (
                  <p className={referralValid ? 'valid-message' : 'invalid-message'}>
                    {referralValid ? '✓ Referral code applied! 10% discount on your subscription.' : '✗ Invalid or self-referral code'}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Plans Grid - ALL 4 PLANS IN ONE ROW */}
      <div className="plans-grid">
        {plans.map((plan) => {
          const { amount: finalPrice, discountAmount, walletUsed } = getFinalPrice(plan);
          const hasDiscount = discountApplied && plan.price > 0 && discountAmount > 0;
          const hasWalletUsed = useWallet && walletUsed > 0;
          const isCurrentPlan = currentPlan === plan.id && hasActiveSubscription;
          const attemptsDisplay = getAttemptsDisplay(plan);
          
          return (
            <div 
              key={plan.id} 
              className={`plan-card ${selectedPlan?.id === plan.id ? 'selected' : ''} ${isCurrentPlan ? 'current-plan' : ''}`}
              style={{ borderTopColor: plan.color }}
              onClick={() => setSelectedPlan(plan)}
            >
              {isCurrentPlan && (
                <div className="current-badge">✓ CURRENT PLAN</div>
              )}
              <div className="plan-icon" style={{ backgroundColor: plan.color }}>
                {plan.icon}
              </div>
              <h2 className="plan-name">{plan.name}</h2>
              
              <div className="plan-price">
                {hasDiscount || hasWalletUsed ? (
                  <>
                    <span className="original-price">{plan.priceDisplay}</span>
                    <span className="discounted-price" style={{ color: plan.color }}>
                      {plan.price === 0 ? 'FREE' : `₦${(finalPrice / 100).toLocaleString()}`}
                    </span>
                    {hasDiscount && <span className="discount-badge">-10%</span>}
                    {hasWalletUsed && <span className="wallet-badge">💰 Wallet</span>}
                  </>
                ) : (
                  <span className="price-value" style={{ color: plan.color }}>
                    {plan.priceDisplay === 'FREE' ? 'FREE' : plan.priceDisplay}
                  </span>
                )}
              </div>
              
              <p className="plan-tagline">{plan.tagline}</p>
              
              {hasWalletUsed && walletUsed > 0 && (
                <div className="wallet-savings">
                  Using ₦{(walletUsed / 100).toLocaleString()} from wallet
                </div>
              )}

              <div className="plan-details">
                <div className="detail-item">
                  <span className="detail-label">Exam Attempts:</span>
                  <span className="detail-value">{attemptsDisplay}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Courses:</span>
                  <span className="detail-value">{plan.courses}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Duration:</span>
                  <span className="detail-value">
                    {plan.expiryDays ? `${plan.expiryDays} days` : 'Never expires'}
                  </span>
                </div>
              </div>

              <ul className="plan-features">
                {plan.features.map((feature, idx) => (
                  <li key={idx}>✓ {feature}</li>
                ))}
              </ul>

              <button
                className={`subscribe-btn ${plan.id === 'free' ? 'free-btn' : ''} ${isCurrentPlan ? 'current-btn' : ''}`}
                style={{ backgroundColor: isCurrentPlan ? '#ccc' : plan.color }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!isCurrentPlan) {
                    handleSubscribe(plan);
                  }
                }}
                disabled={isProcessing || isCurrentPlan}
              >
                {isProcessing && selectedPlan?.id === plan.id ? 'Processing...' : 
                 isCurrentPlan ? 'Current Plan' :
                 plan.price === 0 ? 'Get Started' : 
                 `Subscribe - ${plan.priceDisplay}`}
              </button>
            </div>
          );
        })}
      </div>

      {paymentError && (
        <div className="payment-error">
          ⚠️ {paymentError}
        </div>
      )}
    </div>
  );
};

// Main SubscriptionPage component
const SubscriptionPage: React.FC = () => {
  const [profileId, setProfileId] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  
  useEffect(() => {
    const checkAuthAndGetProfile = async () => {
      try {
        const { data: { user }, error: userError } = await supabase.auth.getUser();
        
        if (userError || !user) {
          setIsAuthenticated(false);
          setIsLoading(false);
          return;
        }
        
        setIsAuthenticated(true);
        setProfileId(user.id);
      } catch (error) {
        console.error('Error checking authentication:', error);
        setIsAuthenticated(false);
      } finally {
        setIsLoading(false);
      }
    };
    
    checkAuthAndGetProfile();
  }, []);
  
  if (isLoading) {
    return (
      <div className="subscription-loading">
        <div className="loader"></div>
        <p>Loading subscription information...</p>
      </div>
    );
  }
  
  if (!isAuthenticated || !profileId) {
    return (
      <div className="subscription-auth-required">
        <div className="auth-card">
          <span className="auth-icon">🔒</span>
          <h2>Login Required</h2>
          <p>Please log in to view and manage your subscription.</p>
          <button 
            className="btn-login"
            onClick={() => window.location.href = '/login'}
          >
            Go to Login
          </button>
        </div>
      </div>
    );
  }
  
  return <SubscriptionContent profileId={profileId} />;
};

export default SubscriptionPage;