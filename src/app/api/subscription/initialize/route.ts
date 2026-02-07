// app/api/subscription/initialize/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { SubscriptionService } from '@/services/subscriptionService';
import { supabase } from '@/services/supabase';

export async function POST(request: NextRequest) {
  try {
    const { data: { user } } = await supabase.auth.getUser();
    
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { planId, currency = 'USD' } = await request.json();

    const { data: profile } = await supabase
      .from('profiles')
      .select('full_name, email')
      .eq('id', user.id)
      .single();

    if (!profile) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 });
    }

    const result = await SubscriptionService.initializePayment(
      user.id,
      planId,
      profile.email,
      profile.full_name || user.email || '',
      currency
    );

    return NextResponse.json(result);
  } catch (error: any) {
    console.error('Subscription initialization error:', error);
    return NextResponse.json(
      { error: error.message || 'Payment initialization failed' },
      { status: 500 }
    );
  }
}