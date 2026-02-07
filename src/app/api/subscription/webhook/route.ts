// app/api/subscription/initialize/route.ts
export async function POST(request: Request) {
  try {
    const { SubscriptionService } = await import('@/services/subscriptionService');
    const { supabase } = await import('@/services/supabase');
    
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), {
        status: 401,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const { planId, currency = 'USD' } = await request.json();

    const { data: profile } = await supabase
      .from('profiles')
      .select('full_name, email')
      .eq('id', user.id)
      .single();

    if (!profile) {
      return new Response(JSON.stringify({ error: 'Profile not found' }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const result = await SubscriptionService.initializePayment(
      user.id,
      planId,
      profile.email,
      profile.full_name || user.email || '',
      currency
    );

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });
  } catch (error: any) {
    console.error('Subscription initialization error:', error);
    return new Response(
      JSON.stringify({ error: error.message || 'Payment initialization failed' }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      }
    );
  }
}