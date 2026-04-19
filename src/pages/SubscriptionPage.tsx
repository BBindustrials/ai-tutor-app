/* eslint-disable @typescript-eslint/no-unused-vars */
// SubscriptionPage.tsx
import React, { useState, useEffect } from 'react';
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
  price: number; // in kobo (smallest currency unit)
  priceDisplay: string;
  examAttempts: number;
  courses: number;
  expiryDays: number | null;
  color: string;
  icon: string;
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
    features: ['10 Exam Attempts', '5 Courses', 'Expires in 7 days', 'Priority Support'],
  },
  {
    id: 'exam_domination',
    name: 'EXAM DOMINATION',
    price: 5000 * 100,
    priceDisplay: '₦5,000',
    examAttempts: 20,
    courses: 10,
    expiryDays: 20,
    color: '#9b59b6',
    icon: '🏆',
    features: ['20 Exam Attempts', '10 Courses', 'Expires in 20 days', 'Premium Support'],
  },
];

const SubscriptionPage: React.FC = () => {
  const [selectedPlan, setSelectedPlan] = useState<Plan | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [referralCode, setReferralCode] = useState<string>('');
  const [showReferralInput, setShowReferralInput] = useState(false);
  const [referralValid, setReferralValid] = useState<boolean | null>(null);
  const [discountApplied, setDiscountApplied] = useState(false);
  const [walletAmountToUse, setWalletAmountToUse] = useState<number>(0);
  const [useWallet, setUseWallet] = useState(false);
  
  // Get current user profile ID and subscription info
  const [profileId, setProfileId] = useState<string>('');
  const [referralInfo, setReferralInfo] = useState<ReferralInfo | null>(null);
  const [loadingReferral, setLoadingReferral] = useState(false);
  
  const { 
    remainingAttempts, 
    hasActiveSubscription,
    currentPlan,
    subscription,
    refreshSubscription
  } = useSubscription(profileId);
  
  // Fetch current user profile ID
  useEffect(() => {
    const getProfile = async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        setProfileId(user.id);
        await loadReferralInfo(user.id);
      }
    };
    getProfile();
  },);
  
  // Load referral information
  const loadReferralInfo = async (userId: string) => {
    setLoadingReferral(true);
    try {
      const { data, error } = await supabase
        .rpc('get_user_referral_info', { p_profile_id: userId });
      
      if (error) throw error;
      
      if (data && data.length > 0) {
        setReferralInfo(data[0]);
      } else {
        // Generate referral code if none exists
        await generateReferralCodeForUser(userId);
      }
    } catch (error) {
      console.error('Error loading referral info:', error);
    } finally {
      setLoadingReferral(false);
    }
  };
  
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
  
  // Validate referral code (check if valid and not self-referral)
  const validateReferralCode = async (code: string): Promise<boolean> => {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, referral_code')
        .eq('referral_code', code.toUpperCase())
        .single();
      
      if (error || !data) return false;
      
      // Check if it's self-referral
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
  
  // Calculate final price with discount and wallet
  const getFinalPrice = (plan: Plan): { amount: number; discountAmount: number; walletUsed: number } => {
    let finalAmount = plan.price;
    let discountAmount = 0;
    let walletUsed = 0;
    
    // Apply referral discount (10%)
    if (discountApplied && plan.price > 0) {
      discountAmount = Math.floor(plan.price * 0.1);
      finalAmount = plan.price - discountAmount;
    }
    
    // Apply wallet balance (cannot make final payment less than ₦100)
    if (useWallet && referralInfo && finalAmount > 10000) { // ₦100 = 10000 kobo
      const maxWalletUse = Math.min(referralInfo.wallet_balance * 100, finalAmount - 10000);
      walletUsed = Math.floor(maxWalletUse);
      finalAmount = finalAmount - walletUsed;
    }
    
    return { amount: finalAmount, discountAmount, walletUsed };
  };
  
  const handleSubscribe = async (plan: Plan) => {
    if (plan.price === 0) {
      alert(`✅ Free plan activated! You now have access to ${plan.examAttempts} exam attempts and ${plan.courses} course(s).`);
      return;
    }
    
    setIsProcessing(true);
    setPaymentError(null);
    
    const { amount: finalAmount, discountAmount, walletUsed } = getFinalPrice(plan);
    const email = localStorage.getItem('userEmail') || 'customer@example.com';
    
    // Load Paystack script
    if (!window.PaystackPop) {
      const script = document.createElement('script');
      script.src = 'https://js.paystack.co/v1/inline.js';
      document.head.appendChild(script);
      await new Promise((resolve) => { script.onload = resolve; });
    }
    
    const handler = window.PaystackPop.setup({
      key: 'pk_test_8154af6fd890da09bee0adb5e03c792f73431803',
      email: email,
      amount: finalAmount,
      currency: 'NGN',
      ref: `SUB_${plan.id}_${Date.now()}_${Math.floor(Math.random() * 1000000)}`,
      metadata: {
        custom_fields: [
          { display_name: "Plan", variable_name: "plan", value: plan.name },
          { display_name: "Exam Attempts", variable_name: "exam_attempts", value: plan.examAttempts },
          { display_name: "Courses", variable_name: "courses", value: plan.courses },
          { display_name: "Expiry Days", variable_name: "expiry_days", value: plan.expiryDays || 'never' },
          { display_name: "Referral Used", variable_name: "referral_used", value: discountApplied ? referralCode : 'none' },
          { display_name: "Referral Discount", variable_name: "referral_discount", value: discountAmount / 100 },
          { display_name: "Wallet Used", variable_name: "wallet_used", value: walletUsed / 100 },
        ],
      },
      callback: async (response: any) => {
        console.log('Payment successful:', response);
        
        // Call backend to activate subscription and process referral
        // This would call your edge function or API endpoint
        
        alert(`🎉 Payment successful! Your ${plan.name} plan is now active.\n\n` +
          `Transaction reference: ${response.reference}\n\n` +
          `You have access to:\n` +
          `- ${plan.examAttempts} Exam Attempts\n` +
          `- ${plan.courses} Course(s)\n` +
          `${plan.expiryDays ? `- Expires in ${plan.expiryDays} days` : '- No expiry'}\n\n` +
          `${discountApplied ? `✓ Referral discount applied: ₦${(discountAmount / 100).toLocaleString()}\n` : ''}` +
          `${walletUsed > 0 ? `✓ Wallet balance used: ₦${(walletUsed / 100).toLocaleString()}\n` : ''}`);
        
        await refreshSubscription();
        setIsProcessing(false);
      },
      onClose: () => {
        console.log('Payment window closed');
        setIsProcessing(false);
      },
    });
    
    handler.openIframe();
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
              {remainingAttempts} exam {remainingAttempts === 1 ? 'attempt' : 'attempts'}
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
      
      {/* Referral Section - Two-Way Benefit System */}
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
          
          {/* How It Works Info */}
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
                  placeholder="Enter friend's 5-character referral code"
                  value={referralCode}
                  onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                  maxLength={5}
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

      {/* Plans Grid */}
      <div className="plans-grid">
        {plans.map((plan) => {
          const { amount: finalPrice, discountAmount, walletUsed } = getFinalPrice(plan);
          const hasDiscount = discountApplied && plan.price > 0 && discountAmount > 0;
          const hasWalletUsed = useWallet && walletUsed > 0;
          const discountPercent = hasDiscount ? 10 : 0;
          
          // Check if this is the current active plan
          const isCurrentPlan = currentPlan === plan.id && hasActiveSubscription;
          
          return (
            <div 
              key={plan.id} 
              className={`plan-card ${selectedPlan?.id === plan.id ? 'selected' : ''} ${plan.id === 'free' ? 'free-plan' : ''} ${isCurrentPlan ? 'current-plan' : ''}`}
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
                      ₦{(finalPrice / 100).toLocaleString()}
                    </span>
                    {hasDiscount && <span className="discount-badge">-{discountPercent}%</span>}
                    {hasWalletUsed && <span className="wallet-badge">💰 Wallet</span>}
                  </>
                ) : (
                  <span className="price-value" style={{ color: plan.color }}>
                    {plan.priceDisplay === 'FREE' ? 'FREE' : `₦${(plan.price / 100).toLocaleString()}`}
                  </span>
                )}
              </div>
              
              {hasWalletUsed && walletUsed > 0 && (
                <div className="wallet-savings">
                  Using ₦{(walletUsed / 100).toLocaleString()} from wallet
                </div>
              )}

              <div className="plan-details">
                <div className="detail-item">
                  <span className="detail-label">Exam Attempts:</span>
                  <span className="detail-value">{plan.examAttempts}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Courses:</span>
                  <span className="detail-value">{plan.courses}</span>
                </div>
                <div className="detail-item">
                  <span className="detail-label">Expiry:</span>
                  <span className="detail-value">
                    {plan.expiryDays ? `${plan.expiryDays} days` : 'Never'}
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
                 `Subscribe - ₦${(finalPrice / 100).toLocaleString()}`}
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

export default SubscriptionPage;