/* eslint-disable no-unused-vars */
// api/subscription/verify-paystack.js
import { createClient } from '@supabase/supabase-js';

// Initialize Supabase
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export default async function handler(req, res) {
  // Enable CORS
  res.setHeader('Access-Control-Allow-Credentials', true);
  res.setHeader('Access-Control-Allow-Origin', 'https://bbedtech.com');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS,PATCH,DELETE,POST,PUT');
  res.setHeader('Access-Control-Allow-Headers', 'X-CSRF-Token, X-Requested-With, Accept, Accept-Version, Content-Length, Content-MD5, Content-Type, Date, X-Api-Version');

  // Handle preflight OPTIONS request
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  // Only allow POST method
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed. Use POST.' });
  }

  const { reference, planId, profileId, referralCode, discountAmount, walletUsed, amount } = req.body;

  console.log('📥 Verification request received:', { reference, planId, profileId });

  // Validate required fields
  if (!reference) {
    return res.status(400).json({ error: 'Transaction reference is required' });
  }

  if (!profileId) {
    return res.status(400).json({ error: 'Profile ID is required' });
  }

  if (!planId) {
    return res.status(400).json({ error: 'Plan ID is required' });
  }

  try {
    // Verify payment with Paystack API
    console.log('🔍 Verifying payment with Paystack for reference:', reference);
    
    const paystackSecretKey = process.env.PAYSTACK_SECRET_KEY;
    if (!paystackSecretKey) {
      console.error('❌ PAYSTACK_SECRET_KEY not found in environment');
      return res.status(500).json({ error: 'Payment gateway not configured' });
    }
    
    const response = await fetch(
      `https://api.paystack.co/transaction/verify/${reference}`,
      {
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${paystackSecretKey}`,
          'Content-Type': 'application/json',
        },
      }
    );

    if (!response.ok) {
      console.error('Paystack API error:', response.status, response.statusText);
      return res.status(500).json({ 
        success: false, 
        error: `Paystack API error: ${response.status}` 
      });
    }

    const data = await response.json();
    console.log('Paystack verification status:', data.data?.status);

    if (data.data?.status === 'success') {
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

      // Get plan details
      const planDetails = getPlanDetails(planId);
      
      // Calculate expiry date
      const expiresAt = planDetails.expiryDays 
        ? new Date(Date.now() + planDetails.expiryDays * 24 * 60 * 60 * 1000)
        : null;

      console.log(`Activating plan: ${planId}, Attempts: ${planDetails.examAttempts}, Courses: ${planDetails.courses}`);

      // 1. Deactivate existing active subscriptions
      const { error: deactivateError } = await supabase
        .from('user_subscriptions')
        .update({ 
          status: 'expired',
          updated_at: new Date().toISOString()
        })
        .eq('profile_id', profileId)
        .eq('status', 'active');

      if (deactivateError) {
        console.error('Error deactivating old subscriptions:', deactivateError);
      }

      // 2. Create new subscription
      const { data: newSubscription, error: subscriptionError } = await supabase
        .from('user_subscriptions')
        .insert({
          profile_id: profileId,
          plan_id: planId,
          exam_attempts_remaining: planDetails.examAttempts,
          courses_remaining: planDetails.courses,
          expires_at: expiresAt ? expiresAt.toISOString() : null,
          status: 'active',
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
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

      console.log('✅ Subscription activated:', newSubscription);

      // 3. Update profiles table
      const { error: updateProfileError } = await supabase
        .from('profiles')
        .update({
          current_plan_id: planId,
          current_exam_attempts: planDetails.examAttempts,
          current_courses: planDetails.courses,
          subscription_expires_at: expiresAt ? expiresAt.toISOString() : null,
          updated_at: new Date().toISOString()
        })
        .eq('id', profileId);

      if (updateProfileError) {
        console.error('Error updating profile:', updateProfileError);
      } else {
        console.log('✅ Profile updated successfully');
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
          created_at: new Date().toISOString(),
        });

      if (transactionError) {
        console.error('Error recording transaction:', transactionError);
      } else {
        console.log('✅ Transaction recorded');
      }

      // 5. Process referral commission if referral code was used
      if (referralCode && referralCode !== 'none' && referralCode !== null) {
        await processReferralCommission(profileId, referralCode, data.data.amount);
      }

      // 6. Process wallet usage if wallet was used
      if (walletUsed && walletUsed > 0) {
        await deductWalletBalance(profileId, walletUsed);
      }

      console.log('✅ Payment verification complete!');
      return res.status(200).json({
        success: true,
        message: 'Payment verified and subscription activated',
        subscription: newSubscription,
        transaction: data.data,
      });
    } else {
      console.log('Payment verification failed:', data.data?.status);
      return res.status(400).json({
        success: false,
        error: `Payment verification failed. Status: ${data.data?.status || 'Unknown'}`,
      });
    }
  } catch (error) {
    console.error('❌ Error in verification:', error.message);
    return res.status(500).json({
      success: false,
      error: error.message || 'Error verifying payment',
    });
  }
}

// Helper function to get plan details
function getPlanDetails(planId) {
  const plans = {
    exam_boost: { examAttempts: 4, courses: 2, expiryDays: 3 },
    course_master: { examAttempts: 10, courses: 5, expiryDays: 7 },
    exam_domination: { examAttempts: 999999, courses: 10, expiryDays: 30 },
    free: { examAttempts: 2, courses: 1, expiryDays: null },
  };
  return plans[planId] || plans.free;
}

// Process referral commission
async function processReferralCommission(newUserId, referralCode, amountPaid) {
  try {
    console.log(`Processing referral commission for code: ${referralCode}`);
    
    const { data: referrer, error } = await supabase
      .from('profiles')
      .select('id, wallet_balance, total_earnings, total_referrals')
      .eq('referral_code', referralCode.toUpperCase())
      .single();

    if (error || !referrer) {
      console.log('Referrer not found for code:', referralCode);
      return;
    }

    if (referrer.id === newUserId) {
      console.log('Self-referral detected, skipping commission');
      return;
    }

    const amountInNaira = amountPaid / 100;
    const commission = amountInNaira * 0.1;

    const { error: updateError } = await supabase
      .from('profiles')
      .update({
        wallet_balance: (referrer.wallet_balance || 0) + commission,
        total_earnings: (referrer.total_earnings || 0) + commission,
        total_referrals: (referrer.total_referrals || 0) + 1,
        updated_at: new Date().toISOString(),
      })
      .eq('id', referrer.id);

    if (updateError) {
      console.error('Error updating referrer wallet:', updateError);
      return;
    }

    await supabase.from('referral_transactions').insert({
      referrer_id: referrer.id,
      new_user_id: newUserId,
      amount: commission,
      status: 'completed',
      created_at: new Date().toISOString(),
    });

    console.log(`✅ Commission of ₦${commission.toFixed(2)} credited to referrer ${referrer.id}`);
  } catch (error) {
    console.error('Error processing referral:', error);
  }
}

// Deduct wallet balance
async function deductWalletBalance(userId, walletUsed) {
  try {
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
        updated_at: new Date().toISOString()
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