// api/subscription/verify-paystack.js
const axios = require('axios');

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { transactionRef, paystackRef, transactionId, userId, planId } = req.body;

  try {
    // Verify transaction with Paystack
    const response = await axios.get(
      `https://api.paystack.co/transaction/verify/${paystackRef}`,
      {
        headers: {
          Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`
        }
      }
    );

    const { data } = response;

    if (data.data.status === 'success') {
      // Update transaction status in database
      const { data: supabaseData, error: supabaseError } = await supabase
        .from('transactions')
        .update({
          status: 'success',
          paystack_reference: paystackRef,
          verified_at: new Date().toISOString(),
          payment_data: data.data
        })
        .eq('id', transactionId);

      if (supabaseError) throw supabaseError;

      // Apply referral bonus if applicable
      await applyReferralBonus(userId, planId);

      return res.status(200).json({ success: true });
    } else {
      // Update transaction as failed
      await supabase
        .from('transactions')
        .update({
          status: 'failed',
          paystack_reference: paystackRef,
          verified_at: new Date().toISOString()
        })
        .eq('id', transactionId);

      return res.status(400).json({ success: false, message: 'Payment verification failed' });
    }
  } catch (error) {
    console.error('Verification error:', error);
    return res.status(500).json({ success: false, error: error.message });
  }
}

async function applyReferralBonus(userId, planId) {
  // Check if user was referred
  const { data: userProfile } = await supabase
    .from('profiles')
    .select('referred_by')
    .eq('id', userId)
    .single();

  if (userProfile?.referred_by) {
    // Update referrer's stats
    await supabase.rpc('increment_referral_bonus', {
      referrer_id: userProfile.referred_by,
      plan_id: planId
    });
  }
}