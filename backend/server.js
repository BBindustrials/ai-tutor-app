/* eslint-disable no-unused-vars */
const express = require('express');
const axios = require('axios');
const cors = require('cors');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config();

const app = express();

// Configure CORS
app.use(cors({
  origin: ['http://localhost:3000', 'http://localhost:3001'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

app.use(express.json());

// Initialize Supabase
const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const supabase = createClient(supabaseUrl, supabaseServiceKey);

// Test endpoint
app.get('/api/test', (req, res) => {
  res.json({ message: 'Backend server is running!' });
});

// Verify payment endpoint
app.post('/api/verify-payment', async (req, res) => {
  console.log('📥 Received verification request:', req.body);
  
  const { reference, planId, profileId, referralCode, discountAmount, walletUsed, amount } = req.body;

  if (!reference) {
    return res.status(400).json({ error: 'Transaction reference is required' });
  }

  if (!profileId) {
    return res.status(400).json({ error: 'Profile ID is required' });
  }

  try {
    // Verify with Paystack API
    console.log('🔍 Verifying payment with Paystack...');
    const response = await axios.get(
      `https://api.paystack.co/transaction/verify/${reference}`,
      {
        headers: {
          Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
        },
      }
    );

    const { data } = response;
    console.log('Paystack verification status:', data.data.status);

    if (data.data.status === 'success') {
      // Check if transaction already processed
      const { data: existingTx } = await supabase
        .from('transactions')
        .select('id')
        .eq('reference', reference)
        .single();

      if (existingTx) {
        console.log('Transaction already processed');
        return res.status(200).json({ 
          success: true, 
          message: 'Transaction already processed' 
        });
      }

      // Get plan details with updated pricing
      const planDetails = getPlanDetails(planId);
      
      // Calculate expiry date
      const expiresAt = planDetails.expiryDays 
        ? new Date(Date.now() + planDetails.expiryDays * 24 * 60 * 60 * 1000)
        : null;

      // 1. Deactivate existing active subscriptions in user_subscriptions
      console.log('Deactivating old subscriptions...');
      const { error: deactivateError } = await supabase
        .from('user_subscriptions')
        .update({ 
          status: 'expired',
          updated_at: new Date()
        })
        .eq('profile_id', profileId)
        .eq('status', 'active');

      if (deactivateError) {
        console.error('Error deactivating old subscriptions:', deactivateError);
      }

      // 2. Create new subscription in user_subscriptions
      console.log('Creating new subscription...');
      const { data: newSubscription, error: subscriptionError } = await supabase
        .from('user_subscriptions')
        .insert({
          profile_id: profileId,
          plan_id: planId,
          exam_attempts_remaining: planDetails.examAttempts,
          courses_remaining: planDetails.courses,
          expires_at: expiresAt,
          status: 'active',
          created_at: new Date(),
          updated_at: new Date(),
        })
        .select()
        .single();

      if (subscriptionError) {
        console.error('Error saving subscription:', subscriptionError);
        return res.status(500).json({ 
          success: false, 
          error: 'Failed to activate subscription: ' + subscriptionError.message 
        });
      }

      console.log('✅ Subscription activated in user_subscriptions:', newSubscription);

      // 3. Update profiles table for compatibility
      console.log('Updating profiles table...');
      const { error: updateProfileError } = await supabase
        .from('profiles')
        .update({
          current_plan_id: planId,
          current_exam_attempts: planDetails.examAttempts,
          current_courses: planDetails.courses,
          subscription_expires_at: expiresAt,
          courses_limit: planDetails.courses,
          updated_at: new Date()
        })
        .eq('id', profileId);

      if (updateProfileError) {
        console.error('Error updating profile:', updateProfileError);
      } else {
        console.log('✅ Profile table updated successfully');
      }

      // 4. Record transaction
      const { error: transactionError } = await supabase
        .from('transactions')
        .insert({
          reference: reference,
          profile_id: profileId,
          plan_id: planId,
          amount: amount ? amount / 100 : data.data.amount / 100,
          status: 'success',
          payment_data: data.data,
          created_at: new Date(),
        });

      if (transactionError) {
        console.error('Error recording transaction:', transactionError);
      }

      // 5. Process referral commission if referral code was used
      if (referralCode && referralCode !== 'none') {
        await processReferralCommission(profileId, referralCode, data.data.amount);
      }

      // 6. Process wallet usage if wallet was used
      if (walletUsed && walletUsed > 0) {
        await deductWalletBalance(profileId, walletUsed);
      }

      return res.status(200).json({
        success: true,
        message: 'Payment verified and subscription activated',
        subscription: newSubscription,
        transaction: data.data,
      });
    } else {
      console.log('Payment verification failed:', data.data.status);
      return res.status(400).json({
        success: false,
        error: 'Payment verification failed. Status: ' + data.data.status,
      });
    }
  } catch (error) {
    console.error('❌ Error in verification:', error.message);
    return res.status(500).json({
      success: false,
      error: error.message || 'Error verifying payment',
    });
  }
});

// Activate free plan endpoint
app.post('/api/activate-free-plan', async (req, res) => {
  console.log('🎁 Activating free plan:', req.body);
  
  const { profileId, planId, examAttempts, courses } = req.body;

  if (!profileId) {
    return res.status(400).json({ error: 'Profile ID is required' });
  }

  try {
    // 1. Deactivate existing subscriptions in user_subscriptions
    await supabase
      .from('user_subscriptions')
      .update({ status: 'expired', updated_at: new Date() })
      .eq('profile_id', profileId)
      .eq('status', 'active');

    // 2. Create free subscription in user_subscriptions
    const { data: subscription, error: subscriptionError } = await supabase
      .from('user_subscriptions')
      .insert({
        profile_id: profileId,
        plan_id: planId,
        exam_attempts_remaining: examAttempts,
        courses_remaining: courses,
        expires_at: null,
        status: 'active',
        created_at: new Date(),
        updated_at: new Date(),
      })
      .select()
      .single();

    if (subscriptionError) {
      console.error('Error activating free plan:', subscriptionError);
      return res.status(500).json({ error: 'Failed to activate free plan' });
    }

    console.log('✅ Free plan activated in user_subscriptions:', subscription);

    // 3. Update profiles table
    const { error: updateProfileError } = await supabase
      .from('profiles')
      .update({
        current_plan_id: planId,
        current_exam_attempts: examAttempts,
        current_courses: courses,
        subscription_expires_at: null,
        courses_limit: courses,
        updated_at: new Date()
      })
      .eq('id', profileId);

    if (updateProfileError) {
      console.error('Error updating profile:', updateProfileError);
    } else {
      console.log('✅ Profile table updated for free plan');
    }

    return res.status(200).json({
      success: true,
      message: 'Free plan activated successfully',
      subscription: subscription,
    });
  } catch (error) {
    console.error('Error:', error);
    return res.status(500).json({ error: error.message });
  }
});

// Helper function to get plan details - UPDATED with new pricing
function getPlanDetails(planId) {
  const plans = {
    exam_boost: { examAttempts: 4, courses: 2, expiryDays: 3 },
    course_master: { examAttempts: 10, courses: 5, expiryDays: 7 },
    exam_domination: { examAttempts: 999999, courses: 10, expiryDays: 30 }, // Unlimited attempts
    free: { examAttempts: 2, courses: 1, expiryDays: null },
  };
  return plans[planId] || plans.free;
}

// Helper function to get course limit based on plan
function getCourseLimit(planId) {
  const limits = {
    exam_boost: 2,
    course_master: 5,
    exam_domination: 10,
    free: 1,
  };
  return limits[planId] || 1;
}

// Process referral commission
async function processReferralCommission(newUserId, referralCode, amountPaid) {
  try {
    // Get the referrer's profile
    const { data: referrer, error } = await supabase
      .from('profiles')
      .select('id, wallet_balance, total_earnings, total_referrals')
      .eq('referral_code', referralCode.toUpperCase())
      .single();

    if (error || !referrer) {
      console.log('Referrer not found for code:', referralCode);
      return;
    }

    // Don't allow self-referral
    if (referrer.id === newUserId) {
      console.log('Self-referral detected, skipping commission');
      return;
    }

    // Calculate commission (10% of amount paid)
    const amountInNaira = amountPaid / 100;
    const commission = amountInNaira * 0.1;

    // Update referrer's wallet balance
    const { error: updateError } = await supabase
      .from('profiles')
      .update({
        wallet_balance: (referrer.wallet_balance || 0) + commission,
        total_earnings: (referrer.total_earnings || 0) + commission,
        total_referrals: (referrer.total_referrals || 0) + 1,
        updated_at: new Date(),
      })
      .eq('id', referrer.id);

    if (updateError) {
      console.error('Error updating referrer wallet:', updateError);
      return;
    }

    // Record the referral transaction
    await supabase.from('referral_transactions').insert({
      referrer_id: referrer.id,
      new_user_id: newUserId,
      amount: commission,
      status: 'completed',
      created_at: new Date(),
    });

    console.log(`✅ Commission of ₦${commission.toFixed(2)} credited to referrer ${referrer.id}`);
  } catch (error) {
    console.error('Error processing referral:', error);
  }
}

// Deduct wallet balance
async function deductWalletBalance(userId, walletUsed) {
  try {
    // walletUsed is in kobo, convert to Naira
    const amountInNaira = walletUsed / 100;
    
    const { data: profile, error: fetchError } = await supabase
      .from('profiles')
      .select('wallet_balance')
      .eq('id', userId)
      .single();

    if (fetchError) {
      console.error('Error fetching wallet balance:', fetchError);
      return;
    }

    const newBalance = Math.max(0, (profile.wallet_balance || 0) - amountInNaira);

    const { error: updateError } = await supabase
      .from('profiles')
      .update({ 
        wallet_balance: newBalance,
        updated_at: new Date()
      })
      .eq('id', userId);

    if (updateError) {
      console.error('Error deducting wallet balance:', updateError);
    } else {
      console.log(`✅ Wallet deducted: ₦${amountInNaira.toFixed(2)}. New balance: ₦${newBalance.toFixed(2)}`);
    }
  } catch (error) {
    console.error('Error in deductWalletBalance:', error);
  }
}

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`✅ Backend server running on http://localhost:${PORT}`);
  console.log(`📡 Test endpoint: http://localhost:${PORT}/api/test`);
  console.log(`💳 Verify payment endpoint: http://localhost:${PORT}/api/verify-payment`);
  console.log(`🔗 CORS enabled for http://localhost:3000`);
  console.log(`📊 Plan limits: Exam Boost(4/2/3d), Course Master(10/5/7d), Exam Domination(Unlimited/10/30d)`);
});