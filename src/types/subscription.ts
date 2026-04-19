// src/types/subscription.ts
export interface SubscriptionPlan {
  id: string;
  name: string;
  price: number;
  priceDisplay: string;
  examAttempts: number;
  courses: number;
  expiryDays: number | null;
  color: string;
  icon: string;
}

export interface UserSubscription {
  id: string;  // Changed from number to string (UUID)
  profileId: string;  // Changed from number to string (UUID)
  planId: string;
  planName: string;
  examAttemptsRemaining: number;
  coursesRemaining: number;
  expiresAt: string | null;
  isActive: boolean;
  status: 'active' | 'expired' | 'never';
  daysRemaining: number | null;
}

export interface SubscriptionCheckResult {
  canAccess: boolean;
  reason?: 'no_attempts' | 'expired' | 'no_subscription' | 'success';
  remainingAttempts?: number;
  message?: string;
}

export interface SubscriptionData {
  profileId: string;  // Changed from number to string
  planId: string;
  planName: string;
  examAttempts: number;
  courses: number;
  expiryDays: number | null;
  paymentReference: string;
  amountPaid: number;
  referralCodeUsed?: string;
}