// src/services/subscriptionService.ts
import { supabase } from './supabase';
import { 
  UserSubscription, 
  SubscriptionCheckResult, 
  SubscriptionData 
} from '../types/subscription';

class SubscriptionService {
  private static instance: SubscriptionService;
  
  private constructor() {}
  
  static getInstance(): SubscriptionService {
    if (!SubscriptionService.instance) {
      SubscriptionService.instance = new SubscriptionService();
    }
    return SubscriptionService.instance;
  }
  
  // Get current user subscription DIRECTLY from profiles table
  async getCurrentSubscription(profileId: string): Promise<UserSubscription | null> {
    try {
      console.log('Fetching subscription for profileId:', profileId);
      
      // Direct query to profiles table
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('current_plan_id, current_exam_attempts, current_courses, subscription_expires_at')
        .eq('id', profileId)
        .single();
      
      if (profileError) {
        console.error('Error fetching profile:', profileError);
        return null;
      }
      
      console.log('Profile data:', profile);
      
      // Determine if subscription is active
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
      
      // Get plan name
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
      
      const result: UserSubscription = {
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
      
      console.log('Returning subscription:', result);
      return result;
      
    } catch (error) {
      console.error('Error in getCurrentSubscription:', error);
      return null;
    }
  }
  
  // Check if user can take an exam
  async canTakeExam(profileId: string, examType: 'mcq' | 'theory'): Promise<SubscriptionCheckResult> {
    try {
      console.log('Checking exam access for profileId:', profileId);
      
      // Get current subscription from profiles
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('current_exam_attempts, subscription_expires_at, current_plan_id')
        .eq('id', profileId)
        .single();
      
      if (profileError) {
        console.error('Error checking exam access:', profileError);
        return {
          canAccess: false,
          reason: 'no_subscription',
          message: 'Unable to verify subscription. Please try again.'
        };
      }
      
      console.log('Profile for access check:', profile);
      
      // Check if subscription is expired
      if (profile.subscription_expires_at) {
        const expiryDate = new Date(profile.subscription_expires_at);
        const now = new Date();
        
        if (expiryDate < now) {
          return {
            canAccess: false,
            reason: 'expired',
            message: 'Your subscription has expired. Please renew to continue taking exams.',
            remainingAttempts: 0
          };
        }
      }
      
      // Check if user has remaining attempts
      const remainingAttempts = profile.current_exam_attempts || 0;
      
      if (remainingAttempts <= 0) {
        return {
          canAccess: false,
          reason: 'no_attempts',
          message: 'You have no exam attempts remaining. Please upgrade your plan to get more attempts.',
          remainingAttempts: 0
        };
      }
      
      return {
        canAccess: true,
        reason: 'success',
        remainingAttempts: remainingAttempts,
        message: `You have ${remainingAttempts} attempt(s) remaining.`
      };
      
    } catch (error) {
      console.error('Error in canTakeExam:', error);
      return {
        canAccess: false,
        reason: 'no_subscription',
        message: 'Unable to verify subscription. Please try again.'
      };
    }
  }
  
  // Deduct exam attempt after taking exam
  async deductExamAttempt(profileId: string, examId: number, examType: 'mcq' | 'theory'): Promise<boolean> {
    try {
      console.log('Deducting exam attempt for profileId:', profileId);
      
      // First, get current attempts
      const { data: profile, error: fetchError } = await supabase
        .from('profiles')
        .select('current_exam_attempts')
        .eq('id', profileId)
        .single();
      
      if (fetchError) {
        console.error('Error fetching profile for deduction:', fetchError);
        return false;
      }
      
      const currentAttempts = profile.current_exam_attempts || 0;
      const newAttempts = Math.max(0, currentAttempts - 1);
      
      console.log(`Deducting: ${currentAttempts} -> ${newAttempts}`);
      
      // Update the attempts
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
      
      console.log('Successfully deducted exam attempt');
      return true;
      
    } catch (error) {
      console.error('Error in deductExamAttempt:', error);
      return false;
    }
  }
  
  // Activate subscription after payment
  async activateSubscription(subscriptionData: SubscriptionData): Promise<boolean> {
    try {
      console.log('Activating subscription:', subscriptionData);
      
      // Calculate expiry date
      let expiresAt = null;
      if (subscriptionData.expiryDays) {
        const expiryDate = new Date();
        expiryDate.setDate(expiryDate.getDate() + subscriptionData.expiryDays);
        expiresAt = expiryDate.toISOString();
      }
      
      // First, get the current total subscriptions count
      const { data: profile } = await supabase
        .from('profiles')
        .select('total_subscriptions_purchased')
        .eq('id', subscriptionData.profileId)
        .single();
      
      const currentTotal = profile?.total_subscriptions_purchased || 0;
      
      // Update profiles table directly
      const { error: updateError } = await supabase
        .from('profiles')
        .update({
          current_plan_id: subscriptionData.planId,
          current_exam_attempts: subscriptionData.examAttempts,
          current_courses: subscriptionData.courses,
          subscription_expires_at: expiresAt,
          total_subscriptions_purchased: currentTotal + 1,
          updated_at: new Date().toISOString()
        })
        .eq('id', subscriptionData.profileId);
      
      if (updateError) {
        console.error('Error updating profile:', updateError);
        return false;
      }
      
      // Also insert into subscriptions table for history
      const { error: insertError } = await supabase
        .from('subscriptions')
        .insert({
          profile_id: subscriptionData.profileId,
          plan_id: subscriptionData.planId,
          plan_name: subscriptionData.planName,
          exam_attempts: subscriptionData.examAttempts,
          courses: subscriptionData.courses,
          expiry_days: subscriptionData.expiryDays,
          expires_at: expiresAt,
          payment_reference: subscriptionData.paymentReference,
          amount_paid: subscriptionData.amountPaid,
          is_active: true
        });
      
      if (insertError) {
        console.error('Error inserting subscription record:', insertError);
        // Don't return false here, as the profile was updated
      }
      
      console.log('Subscription activated successfully');
      return true;
      
    } catch (error) {
      console.error('Error in activateSubscription:', error);
      return false;
    }
  }
  
  // Get subscription history
  async getSubscriptionHistory(profileId: string): Promise<any[]> {
    try {
      const { data, error } = await supabase
        .from('subscriptions')
        .select('*')
        .eq('profile_id', profileId)
        .order('created_at', { ascending: false });
      
      if (error) {
        console.error('Error fetching subscription history:', error);
        return [];
      }
      
      return data || [];
      
    } catch (error) {
      console.error('Error in getSubscriptionHistory:', error);
      return [];
    }
  }
  
  // Manually update user's subscription (for testing/admin)
  async updateUserSubscription(
    profileId: string, 
    planId: string, 
    examAttempts: number, 
    courses: number, 
    expiryDays: number | null
  ): Promise<boolean> {
    try {
      let expiresAt = null;
      if (expiryDays) {
        const expiryDate = new Date();
        expiryDate.setDate(expiryDate.getDate() + expiryDays);
        expiresAt = expiryDate.toISOString();
      }
      
      const { error } = await supabase
        .from('profiles')
        .update({
          current_plan_id: planId,
          current_exam_attempts: examAttempts,
          current_courses: courses,
          subscription_expires_at: expiresAt,
          updated_at: new Date().toISOString()
        })
        .eq('id', profileId);
      
      if (error) {
        console.error('Error updating subscription:', error);
        return false;
      }
      
      return true;
      
    } catch (error) {
      console.error('Error in updateUserSubscription:', error);
      return false;
    }
  }
}

export default SubscriptionService.getInstance();