/* eslint-disable react-hooks/exhaustive-deps */
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../services/supabase';
import './subscription.css';

interface SubscriptionPlan {
  id: string;
  name: string;
  display_name: string;
  price: number;
  credits: number;
  description: string;
  features: string[];
  popular?: boolean;
}

interface UserProfile {
  id: string;
  credits: number;
  subscription_tier: string;
  referral_code: string;
  total_referrals: number;
  referral_credits_earned: number;
}

const Subscription: React.FC = () => {
  const navigate = useNavigate();
  
  // User states
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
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
  
  // Currency states
  const [selectedCurrency, setSelectedCurrency] = useState('USD');
  const currencies = [
    { code: 'USD', symbol: '$', name: 'US Dollar' },
    { code: 'NGN', symbol: '₦', name: 'Nigerian Naira' },
    { code: 'KES', symbol: 'KSh', name: 'Kenyan Shilling' },
    { code: 'GHS', symbol: 'GH₵', name: 'Ghanaian Cedi' },
    { code: 'ZAR', symbol: 'R', name: 'South African Rand' },
  ];

  useEffect(() => {
    loadUserData();
    loadSubscriptionPlans();
  }, []);

  const loadUserData = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        navigate('/login');
        return;
      }

      const { data: profile, error } = await supabase
        .from('profiles')
        .select('id, credits, subscription_tier, referral_code, total_referrals, referral_credits_earned')
        .eq('id', user.id)
        .single();

      if (error) throw error;

      setUserProfile(profile);
    } catch (err: any) {
      setError('Failed to load user data: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadSubscriptionPlans = async () => {
    try {
      // Define default plans if not in database
      const defaultPlans: SubscriptionPlan[] = [
        {
          id: 'free',
          name: 'free',
          display_name: 'Free Plan',
          price: 0,
          credits: 15,
          description: 'Perfect for trying out the platform',
          features: [
            '15 initial credits',
            '5 credits monthly',
            'Access to all exam types',
            'Basic features'
          ]
        },
        {
          id: 'starter',
          name: 'starter',
          display_name: 'Starter Plan',
          price: 3.90,
          credits: 30,
          description: 'Get started with more credits',
          features: [
            '30 credits immediately',
            'All exam types',
            'Priority support',
            'No monthly credits'
          ]
        },
        {
          id: 'basic',
          name: 'basic',
          display_name: 'Basic Plan',
          price: 6.90,
          credits: 75,
          description: 'Best value for regular users',
          features: [
            '75 credits immediately',
            'All exam types',
            'Priority support',
            'No monthly credits',
            'Faster processing'
          ],
          popular: true
        },
        {
          id: 'plus',
          name: 'plus',
          display_name: 'Plus Plan',
          price: 11.90,
          credits: 250,
          description: 'Great for power users',
          features: [
            '250 credits immediately',
            'All exam types',
            'Priority support',
            'No monthly credits',
            'Faster processing',
            'Advanced analytics'
          ]
        },
        {
          id: 'pro',
          name: 'pro',
          display_name: 'Pro Plan',
          price: 17.90,
          credits: 400,
          description: 'Maximum value for heavy users',
          features: [
            '400 credits immediately',
            'All exam types',
            'Priority support',
            'No monthly credits',
            'Faster processing',
            'Advanced analytics',
            'Dedicated support'
          ]
        }
      ];

      setPlans(defaultPlans);
      setSelectedPlan('basic'); // Select Basic plan by default
    } catch (err: any) {
      setError('Failed to load subscription plans: ' + err.message);
    }
  };

  const getCurrencySymbol = (currencyCode: string) => {
    const currency = currencies.find(c => c.code === currencyCode);
    return currency?.symbol || '$';
  };

  const convertPrice = (price: number, fromCurrency: string, toCurrency: string) => {
    // Simplified conversion rates - in production, use real-time rates
    const rates: Record<string, Record<string, number>> = {
      'USD': { 'USD': 1, 'NGN': 1500, 'KES': 150, 'GHS': 12, 'ZAR': 18 },
      'NGN': { 'USD': 1/1500, 'NGN': 1, 'KES': 0.1, 'GHS': 0.008, 'ZAR': 0.012 },
      'KES': { 'USD': 1/150, 'NGN': 10, 'KES': 1, 'GHS': 0.08, 'ZAR': 0.12 },
      'GHS': { 'USD': 1/12, 'NGN': 125, 'KES': 12.5, 'GHS': 1, 'ZAR': 1.5 },
      'ZAR': { 'USD': 1/18, 'NGN': 83.33, 'KES': 8.33, 'GHS': 0.67, 'ZAR': 1 }
    };

    return price * (rates[fromCurrency]?.[toCurrency] || 1);
  };

  const handlePurchase = async () => {
    if (!selectedPlan) {
      setError('Please select a plan');
      return;
    }

    const plan = plans.find(p => p.id === selectedPlan);
    if (!plan) return;

    // Free plan doesn't require payment
    if (plan.name === 'free') {
      setError('Free plan is already active');
      return;
    }

    setIsPurchasing(true);
    setError('');
    setSuccess('');

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('User not authenticated');

      const { data: profile } = await supabase
        .from('profiles')
        .select('email, full_name, phone')
        .eq('id', user.id)
        .single();

      const convertedPrice = convertPrice(plan.price, 'USD', selectedCurrency);
      
      // Generate transaction reference
      const transactionRef = `BBTUTOR-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;

      // Create transaction record
      const { data: transaction, error: txError } = await supabase
        .from('transactions')
        .insert({
          user_id: user.id,
          plan_id: plan.id,
          amount: convertedPrice,
          currency: selectedCurrency,
          status: 'pending',
          transaction_reference: transactionRef,
          metadata: {
            plan_name: plan.name,
            credits: plan.credits,
            user_email: profile?.email,
            user_name: profile?.full_name,
            original_price_usd: plan.price,
            converted_price: convertedPrice
          }
        })
        .select('id')
        .single();

      if (txError) throw txError;

      // Initialize Flutterwave payment
      const payload = {
        tx_ref: transactionRef,
        amount: convertedPrice,
        currency: selectedCurrency,
        redirect_url: `${window.location.origin}/dashboard/subscription/callback`,
        customer: {
          email: profile?.email || user.email || '',
          name: profile?.full_name || 'User',
          phone_number: profile?.phone || ''
        },
        customizations: {
          title: "BB EdTech - Exam Platform",
          description: `${plan.display_name} - ${plan.credits} credits`,
          logo: `${window.location.origin}/logo.png`
        },
        meta: {
          user_id: user.id,
          transaction_id: transaction.id,
          plan_id: plan.id
        }
      };

      // Use Flutterwave inline popup
      if ((window as any).FlutterwaveCheckout) {
        (window as any).FlutterwaveCheckout({
          ...payload,
          public_key: process.env.REACT_APP_FLUTTERWAVE_PUBLIC_KEY,
          callback: async (response: any) => {
            if (response.status === 'successful') {
              // Verify payment on your backend
              const verifyResponse = await fetch('/api/subscription/verify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  transactionRef: response.tx_ref,
                  flutterwaveRef: response.flw_ref
                })
              });

              const result = await verifyResponse.json();
              if (result.success) {
                setSuccess('Payment successful! Credits have been added to your account.');
                await loadUserData(); // Refresh user data
              } else {
                setError('Payment verification failed. Please contact support.');
              }
            } else {
              setError('Payment was not successful. Please try again.');
            }
            setIsPurchasing(false);
          },
          onclose: () => {
            setIsPurchasing(false);
          }
        });
      } else {
        // Fallback: Redirect to Flutterwave
        const response = await fetch('/api/subscription/initialize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            planId: plan.id,
            currency: selectedCurrency,
            transactionId: transaction.id
          })
        });

        const data = await response.json();
        if (data.checkoutUrl) {
          window.location.href = data.checkoutUrl;
        } else {
          throw new Error('Failed to initialize payment');
        }
      }

    } catch (err: any) {
      console.error('Purchase error:', err);
      setError('Payment initialization failed: ' + err.message);
      setIsPurchasing(false);
    }
  };

  const handleApplyReferral = async () => {
    if (!referralCode.trim()) {
      setError('Please enter a referral code');
      return;
    }

    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('User not authenticated');

      const response = await fetch('/api/subscription/apply-referral', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          referralCode: referralCode.trim()
        })
      });

      const result = await response.json();
      
      if (result.success) {
        setReferralSuccess('Referral code applied successfully! You will receive 5 credits when the referred user makes a purchase.');
        setReferralCode('');
        setShowReferralInput(false);
        await loadUserData(); // Refresh user data
      } else {
        setError(result.message || 'Failed to apply referral code');
      }
    } catch (err: any) {
      setError('Failed to apply referral code: ' + err.message);
    }
  };

  const copyReferralCode = () => {
    if (userProfile?.referral_code) {
      navigator.clipboard.writeText(userProfile.referral_code);
      setSuccess('Referral code copied to clipboard!');
      setTimeout(() => setSuccess(''), 3000);
    }
  };

  const formatPrice = (price: number, currency: string) => {
    const symbol = getCurrencySymbol(currency);
    const convertedPrice = convertPrice(price, 'USD', currency);
    
    // Format based on currency
    if (currency === 'NGN' || currency === 'KES' || currency === 'GHS' || currency === 'ZAR') {
      return `${symbol}${convertedPrice.toFixed(0)}`;
    }
    return `${symbol}${convertedPrice.toFixed(2)}`;
  };

  // Helper function to get selected plan details safely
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
      {/* Header */}
      <div className="subscription-header">
        <button className="back-button" onClick={() => navigate('/dashboard')}>
          ← Back to Dashboard
        </button>
        <h1 className="subscription-title">💰 Subscription & Credits</h1>
        <p className="subscription-subtitle">
          Choose a plan that fits your learning needs. All plans include access to all learning tools.
        </p>
      </div>

      {/* Error/Success Messages */}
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
          <span className="alert-icon">💡</span>
          <span className="alert-text">{referralSuccess}</span>
        </div>
      )}

      {/* Current Credit Status */}
      <div className="current-status-card">
        <div className="status-header">
          <h2>Your Current Status</h2>
        </div>
        <div className="status-content">
          <div className="status-item">
            <div className="status-label">Available Credits</div>
            <div className="status-value credit-count">
              {userProfile?.credits || 0} credits
            </div>
          </div>
          <div className="status-item">
            <div className="status-label">Current Plan</div>
            <div className="status-value">
              {userProfile?.subscription_tier?.charAt(0).toUpperCase() + userProfile?.subscription_tier?.slice(1) || 'Free'} Plan
            </div>
          </div>
          <div className="status-item">
            <div className="status-label">Referrals</div>
            <div className="status-value">
              {userProfile?.total_referrals || 0} referrals • {userProfile?.referral_credits_earned || 0} credits earned
            </div>
          </div>
        </div>
      </div>

      {/* Currency Selector */}
      <div className="currency-selector">
        <label htmlFor="currency">Select Currency:</label>
        <select
          id="currency"
          value={selectedCurrency}
          onChange={(e) => setSelectedCurrency(e.target.value)}
          className="currency-dropdown"
        >
          {currencies.map(currency => (
            <option key={currency.code} value={currency.code}>
              {currency.name} ({currency.symbol})
            </option>
          ))}
        </select>
      </div>

      {/* Subscription Plans Grid */}
      <div className="plans-section">
        <h2 className="section-title">Choose Your Plan</h2>
        <p className="section-subtitle">
          Each exam session costs 1 credit. Choose how many credits you need.
        </p>

        <div className="plans-grid">
          {plans.filter(p => p.name !== 'free').map(plan => (
            <div
              key={plan.id}
              className={`plan-card ${selectedPlan === plan.id ? 'selected' : ''} ${plan.popular ? 'popular' : ''}`}
              onClick={() => setSelectedPlan(plan.id)}
            >
              {plan.popular && (
                <div className="popular-badge">MOST POPULAR</div>
              )}
              
              <div className="plan-header">
                <h3 className="plan-name">{plan.display_name}</h3>
                <div className="plan-price">
                  {plan.price === 0 ? 'FREE' : formatPrice(plan.price, selectedCurrency)}
                  {plan.price > 0 && <span className="price-period">/one-time</span>}
                </div>
                <div className="plan-credits">{plan.credits} credits</div>
              </div>

              <div className="plan-description">
                {plan.description}
              </div>

              <div className="plan-features">
                {plan.features.map((feature, index) => (
                  <div key={index} className="feature-item">
                    <span className="feature-icon">✓</span>
                    <span className="feature-text">{feature}</span>
                  </div>
                ))}
              </div>

              <div className="plan-action">
                {plan.name === 'free' ? (
                  <button className="current-plan-btn" disabled>
                    Current Plan
                  </button>
                ) : (
                  <button
                    className={`select-plan-btn ${selectedPlan === plan.id ? 'selected' : ''}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedPlan(plan.id);
                    }}
                  >
                    {selectedPlan === plan.id ? '✓ Selected' : 'Select Plan'}
                  </button>
                )}
              </div>

              {/* Value Indicator */}
              {plan.price > 0 && (
                <div className="value-indicator">
                  <span className="value-text">
                    {getCurrencySymbol(selectedCurrency)}{(plan.price / plan.credits).toFixed(4)} per credit
                  </span>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Purchase Button */}
        {selectedPlanDetails && (
          <div className="purchase-section">
            <div className="selected-plan-summary">
              <h3>Selected Plan: {selectedPlanDetails.display_name}</h3>
              <p>
                You'll receive <strong>{selectedPlanDetails.credits} credits</strong> for{' '}
                <strong>{formatPrice(selectedPlanDetails.price, selectedCurrency)}</strong>
              </p>
            </div>
            <button
              className="purchase-btn"
              onClick={handlePurchase}
              disabled={isPurchasing || selectedPlanDetails.name === 'free'}
            >
              {isPurchasing ? (
                <>
                  <span className="loading-spinner"></span>
                  Processing Payment...
                </>
              ) : (
                `Buy Now - ${formatPrice(selectedPlanDetails.price, selectedCurrency)}`
              )}
            </button>
            <p className="payment-note">
              Secure payment powered by Flutterwave. All major cards and local payment methods accepted.
            </p>
          </div>
        )}
      </div>

      {/* Referral Program */}
      <div className="referral-section">
        <div className="referral-card">
          <div className="referral-header">
            <h2>🎁 Referral Program</h2>
            <div className="referral-badge">Earn 5 credits</div>
          </div>
          
          <div className="referral-content">
            <div className="referral-info">
              <h3>Invite friends, earn credits!</h3>
              <p>
                Share your referral code with friends. When they sign up and make their first purchase,
                you'll receive <strong>5 credits</strong> and they'll get <strong>5 extra credits</strong> too!
              </p>
              
              <div className="referral-stats">
                <div className="referral-stat">
                  <div className="stat-value">{userProfile?.total_referrals || 0}</div>
                  <div className="stat-label">Friends Referred</div>
                </div>
                <div className="referral-stat">
                  <div className="stat-value">{userProfile?.referral_credits_earned || 0}</div>
                  <div className="stat-label">Credits Earned</div>
                </div>
              </div>
            </div>

            <div className="referral-actions">
              <div className="your-referral-code">
                <label>Your Referral Code:</label>
                <div className="code-display">
                  <code className="referral-code">{userProfile?.referral_code || 'GENERATING...'}</code>
                  <button className="copy-code-btn" onClick={copyReferralCode}>
                    📋 Copy
                  </button>
                </div>
                <p className="code-hint">
                  Share this code with friends when they sign up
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
                      onChange={(e) => setReferralCode(e.target.value)}
                      placeholder="Enter referral code"
                      className="referral-input"
                    />
                    <button className="apply-btn" onClick={handleApplyReferral}>
                      Apply
                    </button>
                    <button
                      className="cancel-btn"
                      onClick={() => {
                        setShowReferralInput(false);
                        setReferralCode('');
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
                  <h5>Share Your Code</h5>
                  <p>Give your referral code to friends</p>
                </div>
              </div>
              <div className="step">
                <div className="step-number">2</div>
                <div className="step-content">
                  <h5>They Sign Up</h5>
                  <p>They enter your code during signup</p>
                </div>
              </div>
              <div className="step">
                <div className="step-number">3</div>
                <div className="step-content">
                  <h5>They Purchase</h5>
                  <p>They buy any subscription plan</p>
                </div>
              </div>
              <div className="step">
                <div className="step-number">4</div>
                <div className="step-content">
                  <h5>You Both Win</h5>
                  <p>You get 5 credits, they get 5 extra credits</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* FAQ Section */}
      <div className="faq-section">
        <h2 className="section-title">Frequently Asked Questions</h2>
        <div className="faq-grid">
          <div className="faq-item">
            <h3>How do credits work?</h3>
            <p>Each exam generation (MCQ, Theory, Adaptive Tutor) costs 1 credit. Credits don't expire for paid plans.</p>
          </div>
          <div className="faq-item">
            <h3>When will I receive my credits?</h3>
            <p>Credits are added to your account immediately after successful payment.</p>
          </div>
          <div className="faq-item">
            <h3>Can I get a refund?</h3>
            <p>We offer refunds within 7 days of purchase if you haven't used any credits. Contact support for refund requests.</p>
          </div>
          <div className="faq-item">
            <h3>What payment methods do you accept?</h3>
            <p>We accept all major credit/debit cards, bank transfers, and local payment methods through Flutterwave.</p>
          </div>
          <div className="faq-item">
            <h3>Do free users get monthly credits?</h3>
            <p>Yes, free users receive 5 credits every month, up to a maximum of 100 credits.</p>
          </div>
          <div className="faq-item">
            <h3>Can I upgrade my plan later?</h3>
            <p>Yes, you can upgrade anytime. You'll receive the full credit amount of the new plan.</p>
          </div>
        </div>
      </div>

      {/* Support Section */}
      <div className="support-section">
        <div className="support-card">
          <div className="support-icon">💬</div>
          <div className="support-content">
            <h3>Need help with your subscription?</h3>
            <p>Our support team is here to help you with any questions about credits, payments, or plans.</p>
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