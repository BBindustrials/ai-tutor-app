/* eslint-disable no-unused-vars */
/* eslint-disable no-undef */
// API route: /api/verify-payment
import axios from 'axios';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { reference, planId, profileId, referralCode, discountAmount, walletUsed } = req.body;

  if (!reference) {
    return res.status(400).json({ error: 'Transaction reference is required' });
  }

  try {
    // Verify payment with Paystack API
    const response = await axios.get(
      `https://api.paystack.co/transaction/verify/${reference}`,
      {
        headers: {
          Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
        },
      }
    );

    const { data } = response;

    if (data.data.status === 'success') {
      // Payment is successful, now activate subscription in your database
      
      // Get plan details
      const planDetails = getPlanDetails(planId); // Implement this function
      
      // Update user's subscription in Supabase
      const { error: subscriptionError } = await supabase
        .from('user_subscriptions')
        .insert({
          profile_id: profileId,
          plan_id: planId,
          exam_attempts: planDetails.examAttempts,
          courses: planDetails.courses,
          expires_at: planDetails.expiryDays 
            ? new Date(Date.now() + planDetails.expiryDays * 24 * 60 * 60 * 1000)
            : null,
          payment_reference: reference,
          amount_paid: data.data.amount / 100,
          status: 'active',
          created_at: new Date(),
        });

      if (subscriptionError) {
        console.error('Error saving subscription:', subscriptionError);
        return res.status(500).json({ error: 'Failed to activate subscription' });
      }

      // Process referral commission if referral code was used
      if (referralCode) {
        await processReferralCommission(profileId, referralCode, data.data.amount);
      }

      // Process wallet usage if wallet was used
      if (walletUsed > 0) {
        await deductWalletBalance(profileId, walletUsed);
      }

      return res.status(200).json({
        success: true,
        message: 'Payment verified and subscription activated',
        transaction: data.data,
      });
    } else {
      return res.status(400).json({
        success: false,
        error: 'Payment verification failed',
      });
    }
  } catch (error) {
    console.error('Paystack verification error:', error);
    return res.status(500).json({
      success: false,
      error: 'Error verifying payment',
    });
  }
}

// Helper function to process referral commission
async function processReferralCommission(newUserId, referralCode, amountPaid) {
  try {
    // Get the referrer's profile
    const { data: referrer, error } = await supabase
      .from('profiles')
      .select('id')
      .eq('referral_code', referralCode)
      .single();

    if (error || !referrer) return;

    // Calculate commission (10% of amount paid)
    const commission = amountPaid * 0.1;

    // Update referrer's wallet balance
    const { error: updateError } = await supabase
      .from('profiles')
      .update({
        wallet_balance: supabase.raw(`wallet_balance + ${commission / 100}`),
        total_earnings: supabase.raw(`total_earnings + ${commission / 100}`),
        total_referrals: supabase.raw('total_referrals + 1'),
      })
      .eq('id', referrer.id);

    if (updateError) {
      console.error('Error updating referrer wallet:', updateError);
    }

    // Record the referral transaction
    await supabase.from('referral_transactions').insert({
      referrer_id: referrer.id,
      new_user_id: newUserId,
      amount: commission / 100,
      status: 'completed',
      created_at: new Date(),
    });
  } catch (error) {
    console.error('Error processing referral:', error);
  }
}

// Helper function to deduct wallet balance
async function deductWalletBalance(userId, amount) {
  const { error } = await supabase
    .from('profiles')
    .update({
      wallet_balance: supabase.raw(`wallet_balance - ${amount / 100}`),
    })
    .eq('id', userId);

  if (error) {
    console.error('Error deducting wallet balance:', error);
  }
}

function getPlanDetails(planId) {
  const plans = {
    exam_boost: { examAttempts: 4, courses: 2, expiryDays: 3 },
    course_master: { examAttempts: 10, courses: 5, expiryDays: 7 },
    exam_domination: { examAttempts: 20, courses: 10, expiryDays: 20 },
    free: { examAttempts: 2, courses: 1, expiryDays: null },
  };
  return plans[planId];
}