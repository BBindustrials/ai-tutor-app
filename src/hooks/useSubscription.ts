// src/hooks/useSubscription.ts
import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '../services/supabase';
import { UserSubscription, SubscriptionCheckResult } from '../types/subscription';

export const useSubscription = (profileId: string) => {
  const [subscription, setSubscription] = useState<UserSubscription | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const isMountedRef = useRef(true);
  
  // Fetch current subscription - DIRECT QUERY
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
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('current_plan_id, current_exam_attempts, current_courses, subscription_expires_at')
        .eq('id', profileId)
        .single();
      
      if (profileError) {
        console.error('Error fetching profile:', profileError);
        if (isMountedRef.current) {
          setError('Failed to fetch subscription data');
          setLoading(false);
        }
        return;
      }
      
      console.log('📊 Profile data from DB:', profile);
      
      let isActive = false;
      let status: 'active' | 'expired' | 'never' = 'never';
      let daysRemaining: number | null = null;
      
      if (profile.subscription_expires_at) {
        const expiryDate = new Date(profile.subscription_expires_at);
        const now = new Date();
        
        if (expiryDate > now) {
          isActive = true;
          status = 'active';
          daysRemaining = Math.ceil((expiryDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
        } else {
          isActive = false;
          status = 'expired';
          daysRemaining = 0;
        }
      } else if (profile.current_plan_id && profile.current_plan_id !== 'free') {
        isActive = true;
        status = 'never';
      } else if (profile.current_plan_id === 'free') {
        isActive = true;
        status = 'never';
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
        default:
          planName = 'FREE STARTER';
      }
      
      const subscriptionData: UserSubscription = {
        id: profileId,
        profileId: profileId,
        planId: profile.current_plan_id || 'free',
        planName: planName,
        examAttemptsRemaining: profile.current_exam_attempts || 0,
        coursesRemaining: profile.current_courses || 0,
        expiresAt: profile.subscription_expires_at,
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
      
      const remainingAttempts = profile.current_exam_attempts || 0;
      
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
  
  // FIXED: Deduct exam attempt after taking exam
  const deductExamAttempt = useCallback(async (examId: number, examType: 'mcq' | 'theory'): Promise<boolean> => {
    if (!profileId) {
      console.error('No profileId provided for deduction');
      return false;
    }
    
    console.log(`🔄 Deducing exam attempt for profileId: ${profileId}, ExamType: ${examType}`);
    
    try {
      // First, get current attempts
      const { data: profile, error: fetchError } = await supabase
        .from('profiles')
        .select('current_exam_attempts')
        .eq('id', profileId)
        .single();
      
      if (fetchError) {
        console.error('Error fetching current attempts:', fetchError);
        return false;
      }
      
      const currentAttempts = profile.current_exam_attempts || 0;
      
      if (currentAttempts <= 0) {
        console.log('No attempts left to deduct');
        return false;
      }
      
      const newAttempts = currentAttempts - 1;
      
      console.log(`📊 Deducting: ${currentAttempts} -> ${newAttempts}`);
      
      // Update the attempts in the database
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
      
      // Manually update the local state immediately to reflect the change
      if (isMountedRef.current && subscription) {
        const updatedSubscription = {
          ...subscription,
          examAttemptsRemaining: newAttempts
        };
        setSubscription(updatedSubscription);
        console.log('🔄 Local subscription state updated to:', newAttempts);
      }
      
      // Also fetch from DB to ensure consistency
      await fetchSubscription();
      
      return true;
      
    } catch (error) {
      console.error('Error in deductExamAttempt:', error);
      return false;
    }
  }, [profileId, fetchSubscription, subscription]);
  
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