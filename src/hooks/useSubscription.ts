/* eslint-disable @typescript-eslint/no-unused-vars */
// src/hooks/useSubscription.ts
import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../services/supabase';
import { UserSubscription, SubscriptionCheckResult } from '../types/subscription';

export const useSubscription = (profileId: string) => {
  const [subscription, setSubscription] = useState<UserSubscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const isMountedRef = useRef(true);
  
  const fetchSubscription = useCallback(async () => {
    if (!profileId) {
      console.log('No profileId provided');
      if (isMountedRef.current) {
        setLoading(false);
      }
      return;
    }
    
    console.log('🔄 Fetching subscription for profileId:', profileId);
    if (isMountedRef.current) {
      setLoading(true);
    }
    
    try {
      // FIRST: Check user_subscriptions table
      let { data: subscriptions, error: subscriptionError } = await supabase
        .from('user_subscriptions')
        .select('*')
        .eq('profile_id', profileId)
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(1);
      
      // If no active subscription, check for any subscription (including expired)
      if (!subscriptions || subscriptions.length === 0) {
        const { data: anySubscription } = await supabase
          .from('user_subscriptions')
          .select('*')
          .eq('profile_id', profileId)
          .order('created_at', { ascending: false })
          .limit(1);
        
        if (anySubscription && anySubscription.length > 0) {
          console.log('Found expired/inactive subscription for user');
          subscriptions = anySubscription;
        }
      }
      
      console.log('📊 Subscription data from user_subscriptions:', subscriptions);
      
      if (subscriptions && subscriptions.length > 0) {
        const sub = subscriptions[0];
        
        let daysRemaining: number | null = null;
        let isActive = sub.status === 'active';
        let status: 'active' | 'expired' | 'never' = sub.status === 'active' ? 'active' : 'expired';
        
        if (sub.expires_at) {
          const expiryDate = new Date(sub.expires_at);
          const now = new Date();
          if (expiryDate > now && sub.status === 'active') {
            daysRemaining = Math.ceil((expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
            isActive = true;
            status = 'active';
          } else if (sub.expires_at) {
            isActive = false;
            status = 'expired';
            daysRemaining = 0;
          }
        }
        
        let planName = 'FREE STARTER';
        switch (sub.plan_id) {
          case 'exam_boost': planName = 'EXAM BOOST'; break;
          case 'course_master': planName = 'COURSE MASTER'; break;
          case 'exam_domination': planName = 'EXAM DOMINATION'; break;
          default: planName = 'FREE STARTER';
        }
        
        const subscriptionData: UserSubscription = {
          id: sub.id,
          profileId: sub.profile_id,
          planId: sub.plan_id,
          planName: planName,
          examAttemptsRemaining: sub.exam_attempts_remaining || 0,
          coursesRemaining: sub.courses_remaining || 0,
          expiresAt: sub.expires_at,
          isActive: isActive,
          status: status,
          daysRemaining: daysRemaining
        };
        
        console.log('✅ Setting subscription data from user_subscriptions:', subscriptionData);
        
        if (isMountedRef.current) {
          setSubscription(subscriptionData);
          setError(null);
          setLoading(false);
        }
        return;
      }
      
      // SECOND: If no record in user_subscriptions, create one from profiles or default
      console.log('No existing subscription found, checking profiles table...');
      
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('current_plan_id, current_exam_attempts, current_courses, subscription_expires_at')
        .eq('id', profileId)
        .single();
      
      let examAttempts = 2; // Default free plan
      let planId = 'free';
      let expiresAt = null;
      
      if (!profileError && profile) {
        examAttempts = profile.current_exam_attempts || 2;
        planId = profile.current_plan_id || 'free';
        expiresAt = profile.subscription_expires_at;
        console.log('Found profile data:', profile);
      }
      
      // Create a subscription record for this user
      const { data: newSubscription, error: insertError } = await supabase
        .from('user_subscriptions')
        .insert({
          profile_id: profileId,
          plan_id: planId,
          exam_attempts_remaining: examAttempts,
          courses_remaining: profile?.current_courses || 1,
          expires_at: expiresAt,
          status: 'active',
          created_at: new Date(),
          updated_at: new Date(),
        })
        .select()
        .single();
      
      if (insertError) {
        console.error('Error creating subscription:', insertError);
        // Fallback to showing default values without DB record
        const fallbackData: UserSubscription = {
          id: profileId,
          profileId: profileId,
          planId: 'free',
          planName: 'FREE STARTER',
          examAttemptsRemaining: examAttempts,
          coursesRemaining: 1,
          expiresAt: null,
          isActive: true,
          status: 'never',
          daysRemaining: null
        };
        
        if (isMountedRef.current) {
          setSubscription(fallbackData);
          setLoading(false);
        }
        return;
      }
      
      console.log('✅ Created new subscription record:', newSubscription);
      
      const subscriptionData: UserSubscription = {
        id: newSubscription.id,
        profileId: newSubscription.profile_id,
        planId: newSubscription.plan_id,
        planName: newSubscription.plan_id === 'free' ? 'FREE STARTER' : 
                  newSubscription.plan_id === 'exam_boost' ? 'EXAM BOOST' :
                  newSubscription.plan_id === 'course_master' ? 'COURSE MASTER' : 'EXAM DOMINATION',
        examAttemptsRemaining: newSubscription.exam_attempts_remaining || 0,
        coursesRemaining: newSubscription.courses_remaining || 0,
        expiresAt: newSubscription.expires_at,
        isActive: true,
        status: 'active',
        daysRemaining: null
      };
      
      if (isMountedRef.current) {
        setSubscription(subscriptionData);
        setLoading(false);
      }
      
    } catch (err) {
      console.error('Error in fetchSubscription:', err);
      if (isMountedRef.current) {
        setError('Failed to fetch subscription');
        setLoading(false);
      }
    }
  }, [profileId]);
  
  // Check if can take exam
  const checkExamAccess = useCallback(async (examType: 'mcq' | 'theory'): Promise<SubscriptionCheckResult> => {
    if (!profileId) {
      return {
        canAccess: false,
        reason: 'no_subscription',
        message: 'Please log in to continue'
      };
    }
    
    try {
      // Get the latest subscription
      const { data: subscriptions, error } = await supabase
        .from('user_subscriptions')
        .select('exam_attempts_remaining, expires_at, status')
        .eq('profile_id', profileId)
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(1);
      
      if (error) {
        console.error('Error checking access:', error);
        return {
          canAccess: false,
          reason: 'no_subscription',
          message: 'Unable to verify subscription'
        };
      }
      
      let remainingAttempts = 0;
      
      if (subscriptions && subscriptions.length > 0) {
        const sub = subscriptions[0];
        remainingAttempts = sub.exam_attempts_remaining || 0;
        
        // Check if expired
        if (sub.expires_at) {
          const expiryDate = new Date(sub.expires_at);
          const now = new Date();
          if (expiryDate <= now) {
            return {
              canAccess: false,
              reason: 'expired',
              message: 'Your subscription has expired. Please renew.',
              remainingAttempts: 0
            };
          }
        }
      } else {
        // No subscription record - check profiles table as fallback
        const { data: profile } = await supabase
          .from('profiles')
          .select('current_exam_attempts')
          .eq('id', profileId)
          .single();
        
        remainingAttempts = profile?.current_exam_attempts || 0;
      }
      
      if (remainingAttempts <= 0) {
        return {
          canAccess: false,
          reason: 'no_attempts',
          message: 'No exam attempts remaining. Please upgrade your plan.',
          remainingAttempts: 0
        };
      }
      
      return {
        canAccess: true,
        reason: 'success',
        remainingAttempts: remainingAttempts,
        message: `You have ${remainingAttempts} attempt(s) remaining`
      };
      
    } catch (error) {
      console.error('Error checking exam access:', error);
      return {
        canAccess: false,
        reason: 'no_subscription',
        message: 'Unable to verify subscription'
      };
    }
  }, [profileId]);
  
  // DEDUCT EXAM ATTEMPT - FIXED FOR ALL USERS
  const deductExamAttempt = useCallback(async (examId: number, examType: 'mcq' | 'theory'): Promise<boolean> => {
    if (!profileId) {
      console.error('No profileId provided for deduction');
      return false;
    }
    
    console.log(`🔄 Deducing exam attempt for profileId: ${profileId}, ExamType: ${examType}`);
    
    try {
      // STEP 1: Get current subscription record
      let subscriptionId: string | null = null;
      let currentAttempts = 0;
      
      const { data: subscriptions, error: fetchError } = await supabase
        .from('user_subscriptions')
        .select('id, exam_attempts_remaining')
        .eq('profile_id', profileId)
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(1);
      
      if (fetchError) {
        console.error('Error fetching subscription:', fetchError);
        return false;
      }
      
      if (subscriptions && subscriptions.length > 0) {
        subscriptionId = subscriptions[0].id;
        currentAttempts = subscriptions[0].exam_attempts_remaining || 0;
        console.log(`📊 Found subscription: ID=${subscriptionId}, attempts=${currentAttempts}`);
      } else {
        // No active subscription - check if there's any subscription record
        const { data: anySub, error: anyError } = await supabase
          .from('user_subscriptions')
          .select('id, exam_attempts_remaining')
          .eq('profile_id', profileId)
          .order('created_at', { ascending: false })
          .limit(1);
        
        if (anyError || !anySub || anySub.length === 0) {
          console.error('No subscription record found for user');
          return false;
        }
        
        subscriptionId = anySub[0].id;
        currentAttempts = anySub[0].exam_attempts_remaining || 0;
        console.log(`📊 Found existing subscription (inactive): ID=${subscriptionId}, attempts=${currentAttempts}`);
      }
      
      if (currentAttempts <= 0) {
        console.log('No attempts left to deduct');
        return false;
      }
      
      const newAttempts = currentAttempts - 1;
      console.log(`📊 Deducting: ${currentAttempts} -> ${newAttempts}`);
      
      // STEP 2: Update user_subscriptions table
      const { error: updateSubError } = await supabase
        .from('user_subscriptions')
        .update({ 
          exam_attempts_remaining: newAttempts,
          updated_at: new Date().toISOString()
        })
        .eq('id', subscriptionId);
      
      if (updateSubError) {
        console.error('Error updating user_subscriptions:', updateSubError);
        return false;
      }
      console.log('✅ Updated user_subscriptions table');
      
      // STEP 3: Also update profiles table for consistency
      const { error: updateProfileError } = await supabase
        .from('profiles')
        .update({ 
          current_exam_attempts: newAttempts,
          updated_at: new Date().toISOString()
        })
        .eq('id', profileId);
      
      if (updateProfileError) {
        console.error('Error updating profiles table:', updateProfileError);
        // Don't fail - main table was updated
      } else {
        console.log('✅ Updated profiles table');
      }
      
      // STEP 4: Update local state immediately
      if (isMountedRef.current && subscription) {
        const updatedSubscription = {
          ...subscription,
          examAttemptsRemaining: newAttempts
        };
        setSubscription(updatedSubscription);
        console.log('🔄 Local state updated to:', newAttempts);
      }
      
      // STEP 5: Verify the update
      const { data: verifyData, error: verifyError } = await supabase
        .from('user_subscriptions')
        .select('exam_attempts_remaining')
        .eq('id', subscriptionId)
        .single();
      
      if (!verifyError && verifyData) {
        console.log('✅ Verification - New attempts in DB:', verifyData.exam_attempts_remaining);
      }
      
      return true;
      
    } catch (error) {
      console.error('Error in deductExamAttempt:', error);
      return false;
    }
  }, [profileId, subscription]);
  
  // Refresh subscription data
  const refreshSubscription = useCallback(async () => {
    console.log('🔄 Manual refresh requested');
    await fetchSubscription();
  }, [fetchSubscription]);
  
  const getCurrentPlan = (): string => {
    if (!subscription) return 'free';
    return subscription.planId;
  };
  
  useEffect(() => {
    isMountedRef.current = true;
    fetchSubscription();
    
    return () => {
      isMountedRef.current = false;
    };
  }, [fetchSubscription]);
  
  return {
    subscription,
    loading,
    error,
    checkExamAccess,
    deductExamAttempt,
    refreshSubscription,
    hasActiveSubscription: subscription?.isActive === true,
    remainingAttempts: subscription?.examAttemptsRemaining || 0,
    remainingCourses: subscription?.coursesRemaining || 0,
    currentPlan: getCurrentPlan()
  };
};