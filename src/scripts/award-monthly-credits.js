// scripts/award-monthly-credits.js
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function awardMonthlyCredits() {
  console.log('Starting monthly credit award...');
  
  // Get all free users with credits less than 100
  const { data: users, error } = await supabase
    .from('profiles')
    .select('id, credits')
    .eq('subscription_tier', 'free')
    .lt('credits', 100);

  if (error) {
    console.error('Error fetching users:', error);
    return;
  }

  console.log(`Found ${users.length} users to award credits`);

  for (const user of users) {
    const newBalance = user.credits + 5;

    // Update user credits
    await supabase
      .from('profiles')
      .update({ credits: newBalance })
      .eq('id', user.id);

    // Log credit addition
    await supabase
      .from('credit_logs')
      .insert({
        user_id: user.id,
        type: 'monthly',
        amount: 5,
        balance_before: user.credits,
        balance_after: newBalance,
        description: 'Monthly free credits'
      });

    console.log(`Awarded 5 credits to user ${user.id}, new balance: ${newBalance}`);
  }

  console.log('Monthly credit award completed');
}

// Run the function
awardMonthlyCredits();