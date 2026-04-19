// src/contexts/SubscriptionContext.tsx
import React, { createContext, useContext, ReactNode } from 'react';
import { useSubscription } from '../hooks/useSubscription';
import { UserSubscription, SubscriptionCheckResult } from '../types/subscription';

interface SubscriptionContextType {
  subscription: UserSubscription | null;
  loading: boolean;
  error: string | null;
  checkExamAccess: (examType: 'mcq' | 'theory') => Promise<SubscriptionCheckResult>;
  takeExam: (examId: number, examType: 'mcq' | 'theory') => Promise<boolean>;
  hasActiveSubscription: boolean;
  remainingAttempts: number;
  remainingCourses: number;
  refreshSubscription: () => void;
  currentPlan: string;
}

const SubscriptionContext = createContext<SubscriptionContextType | undefined>(undefined);

interface SubscriptionProviderProps {
  children: ReactNode;
  userId: string;  // Changed from number to string
}

export const SubscriptionProvider: React.FC<SubscriptionProviderProps> = ({ children, userId }) => {
  const subscriptionData = useSubscription(userId);
  
  return (
    <SubscriptionContext.Provider value={subscriptionData}>
      {children}
    </SubscriptionContext.Provider>
  );
};

export const useSubscriptionContext = () => {
  const context = useContext(SubscriptionContext);
  if (context === undefined) {
    throw new Error('useSubscriptionContext must be used within a SubscriptionProvider');
  }
  return context;
};