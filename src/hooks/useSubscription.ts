// src/hooks/useSubscription.ts - Updated version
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
      // First, check profiles table for existing subscription
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('current_plan_id, current_exam_attempts, current_courses, subscription_expires_at')
        .eq('id', profileId)
        .single();
      
      if (profileError) {
        console.error('Error fetching profile:', profileError);
      }
      
      // If profile has subscription data, use it
      if (profile && profile.current_plan_id && profile.current_plan_id !== 'free') {
        console.log('📊 Found subscription in profiles table:', profile);
        
        let daysRemaining: number | null = null;
        let isActive = true;
        let status: 'active' | 'expired' | 'never' = 'active';
        
        if (profile.subscription_expires_at) {
          const expiryDate = new Date(profile.subscription_expires_at);
          const now = new Date();
          
          if (expiryDate > now) {
            daysRemaining = Math.ceil((expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
          } else {
            isActive = false;
            status = 'expired';
            daysRemaining = 0;
          }
        }
        
        let planName = 'FREE STARTER';
        switch (profile.current_plan_id) {
          case 'exam_boost':
            planName = 'EXAM BOOST';
            break;
          case 'course_master':
            planName = 'COURSE MASTER';
            break;
          case 'exam_domination':
            planName = 'EXAM DOMINATION';
            break;
        }
        
        const subscriptionData: UserSubscription = {
          id: profileId,
          profileId: profileId,
          planId: profile.current_plan_id,
          planName: planName,
          examAttemptsRemaining: profile.current_exam_attempts || 0,
          coursesRemaining: profile.current_courses || 0,
          expiresAt: profile.subscription_expires_at,
          isActive: isActive,
          status: status,
          daysRemaining: daysRemaining
        };
        
        console.log('✅ Setting subscription data from profiles:', subscriptionData);
        
        if (isMountedRef.current) {
          setSubscription(subscriptionData);
          setError(null);
          setLoading(false);
        }
        return;
      }
      
      // If no profile data, try user_subscriptions table
      const { data: subscriptions, error: subscriptionError } = await supabase
        .from('user_subscriptions')
        .select('*')
        .eq('profile_id', profileId)
        .eq('status', 'active')
        .order('created_at', { ascending: false })
        .limit(1);
      
      if (subscriptionError) {
        console.error('Error fetching from user_subscriptions:', subscriptionError);
        // If RLS error, just show free plan
        if (subscriptionError.code === '42501') {
          console.log('RLS policy error, showing free plan');
          const freePlanData: UserSubscription = {
            id: profileId,
            profileId: profileId,
            planId: 'free',
            planName: 'FREE STARTER',
            examAttemptsRemaining: 2,
            coursesRemaining: 1,
            expiresAt: null,
            isActive: true,
            status: 'never',
            daysRemaining: null
          };
          
          if (isMountedRef.current) {
            setSubscription(freePlanData);
            setLoading(false);
          }
          return;
        }
        
        if (isMountedRef.current) {
          setError('Failed to fetch subscription data');
          setLoading(false);
        }
        return;
      }
      
      console.log('📊 Subscription data from user_subscriptions:', subscriptions);
      
      if (subscriptions && subscriptions.length > 0) {
        const sub = subscriptions[0];
        
        let daysRemaining: number | null = null;
        let isActive = true;
        let status: 'active' | 'expired' | 'never' = 'active';
        
        if (sub.expires_at) {
          const expiryDate = new Date(sub.expires_at);
          const now = new Date();
          
          if (expiryDate > now) {
            daysRemaining = Math.ceil((expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
          } else {
            isActive = false;
            status = 'expired';
            daysRemaining = 0;
          }
        }
        
        let planName = 'FREE STARTER';
        switch (sub.plan_id) {
          case 'exam_boost':
            planName = 'EXAM BOOST';
            break;
          case 'course_master':
            planName = 'COURSE MASTER';
            break;
          case 'exam_domination':
            planName = 'EXAM DOMINATION';
            break;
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
        
        console.log('✅ Setting subscription data:', subscriptionData);
        
        if (isMountedRef.current) {
          setSubscription(subscriptionData);
          setError(null);
          setLoading(false);
        }
      } else {
        // No subscription found, but don't try to create one automatically
        // Just set free plan
        console.log('No subscription found, showing free plan');
        const freePlanData: UserSubscription = {
          id: profileId,
          profileId: profileId,
          planId: 'free',
          planName: 'FREE STARTER',
          examAttemptsRemaining: 2,
          coursesRemaining: 1,
          expiresAt: null,
          isActive: true,
          status: 'never',
          daysRemaining: null
        };
        
        if (isMountedRef.current) {
          setSubscription(freePlanData);
          setLoading(false);
        }
      }
      
    } catch (err) {
      console.error('Error in fetchSubscription:', err);
      if (isMountedRef.current) {
        setError('Failed to fetch subscription');
        setLoading(false);
      }
    }
  }, [profileId]);
  
  // Remove the auto-creation of free plan to avoid RLS errors
  // The free plan is now handled in the UI
  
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
      // Check profiles table first
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('current_exam_attempts, subscription_expires_at')
        .eq('id', profileId)
        .single();
      
      if (error) {
        return {
          canAccess: false,
          reason: 'no_subscription',
          message: 'Unable to verify subscription'
        };
      }
      
      const remainingAttempts = profile?.current_exam_attempts || 0;
      
      if (remainingAttempts <= 0) {
        return {
          canAccess: false,
          reason: 'no_attempts',
          message: 'No exam attempts remaining. Please upgrade.',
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
  
  // Deduct exam attempt
  const deductExamAttempt = useCallback(async (examId: number, examType: 'mcq' | 'theory'): Promise<boolean> => {
    if (!profileId) {
      console.error('No profileId provided for deduction');
      return false;
    }
    
    console.log(`🔄 Deducing exam attempt for profileId: ${profileId}`);
    
    try {
      // Get current attempts from profiles table
      const { data: profile, error: fetchError } = await supabase
        .from('profiles')
        .select('current_exam_attempts')
        .eq('id', profileId)
        .single();
      
      if (fetchError) {
        console.error('Error fetching current attempts:', fetchError);
        return false;
      }
      
      const currentAttempts = profile?.current_exam_attempts || 0;
      
      if (currentAttempts <= 0) {
        console.log('No attempts left to deduct');
        return false;
      }
      
      const newAttempts = currentAttempts - 1;
      
      console.log(`📊 Deducting: ${currentAttempts} -> ${newAttempts}`);
      
      // Update the attempts in profiles table
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ 
          current_exam_attempts: newAttempts,
          updated_at: new Date().toISOString()
        })
        .eq('id', profileId);
      
      if (updateError) {
        console.error('Error updating exam attempts:', updateError);
        return false;
      }
      
      console.log(`✅ Successfully deducted exam attempt. New attempts: ${newAttempts}`);
      
      // Update local state
      await fetchSubscription();
      
      return true;
      
    } catch (error) {
      console.error('Error in deductExamAttempt:', error);
      return false;
    }
  }, [profileId, fetchSubscription]);
  
  // Refresh subscription data
  const refreshSubscription = useCallback(async () => {
    console.log('🔄 Manual refresh requested');
    await fetchSubscription();
  }, [fetchSubscription]);
  
  // Get current plan name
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