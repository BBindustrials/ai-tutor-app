// components/CreditCheck.tsx
'use client';

import { useEffect, useState } from 'react';
import { CreditService } from '@/services/creditService';
import { supabase } from '@/services/supabase';
import SubscriptionModal from './common/SubscriptionModal';

interface CreditCheckProps {
  children: React.ReactNode;
  examType: 'mcq' | 'theory' | 'adaptive' | 'pdf';
}

export default function CreditCheck({ children, examType }: CreditCheckProps) {
  const [user, setUser] = useState<any>(null);
  const [hasCredits, setHasCredits] = useState<boolean | null>(null);
  const [remainingCredits, setRemainingCredits] = useState(0);
  const [showModal, setShowModal] = useState(false);

  useEffect(() => {
    // Get current user
    supabase.auth.getUser().then(({ data: { user } }) => {
      setUser(user);
      if (user) {
        checkCredits(user.id);
      }
    });

    // Listen for auth changes
    const { data: authListener } = supabase.auth.onAuthStateChange((event, session) => {
      setUser(session?.user || null);
      if (session?.user) {
        checkCredits(session.user.id);
      }
    });

    return () => {
      authListener.subscription.unsubscribe();
    };
  }, []);

  const checkCredits = async (userId: string) => {
    try {
      const result = await CreditService.canGenerateExam(userId);
      setHasCredits(result.canGenerate);
      setRemainingCredits(result.credits);
    } catch (error) {
      console.error('Error checking credits:', error);
    }
  };

  if (!user) {
    return <div>Please log in to generate exams</div>;
  }

  if (hasCredits === null) {
    return <div>Loading credits...</div>;
  }

  return (
    <>
      {hasCredits ? (
        children
      ) : (
        <div className="insufficient-credits">
          <div className="warning-message">
            <h3>⚠️ Insufficient Credits</h3>
            <p>You need at least 1 credit to generate a {examType} exam.</p>
            <p>You have {remainingCredits} credits remaining.</p>
            <button 
              className="upgrade-btn"
              onClick={() => setShowModal(true)}
            >
              🔥 Get More Credits
            </button>
          </div>
        </div>
      )}

      <SubscriptionModal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        currentCredits={remainingCredits}
      />
    </>
  );
}