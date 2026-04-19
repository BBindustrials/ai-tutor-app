/* eslint-disable react-hooks/exhaustive-deps */
/* eslint-disable @typescript-eslint/no-unused-vars */
// src/pages/ChatPage.tsx
import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { supabase } from '../services/supabase';
import { UserProfile } from '../types';
import AdaptiveTutor from '../components/chatbot/AdaptiveTutor';
import '../styles/components/ChatPage.css';
import MCQExamSimulator from '../components/chatbot/MCQExamSimulator';
import TheoryExamSimulator from '../components/chatbot/TheoryExamSimulator';
import DocumentQuestionExtractor from '../components/chatbot/DocumentQuestionExtractor';

const ChatPage: React.FC = () => {
  const { chatType } = useParams<{ chatType: string }>();
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [sessionId, setSessionId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Initialize user session (without forcing chat session yet)
  const initializeChatSession = async () => {
    try {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      
      if (authError || !user) {
        setError('User not authenticated. Please login again.');
        setLoading(false);
        return;
      }

      // Fetch user profile
      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single();

      if (profileError) {
        setError('Failed to load user profile.');
        setLoading(false);
        return;
      }

      setUserProfile(profile);
      
      // For theory-exam-simulator, we might want to load an existing session or create a new one
      if (chatType === 'theory-exam-simulator') {
        await loadExistingTheorySession(user.id);
      }
      
    } catch (err: any) {
      setError('An unexpected error occurred. Please try again.');
      console.error('Error initializing chat:', err);
    } finally {
      setLoading(false);
    }
  };

  // Load existing theory exam sessions
  const loadExistingTheorySession = async (userId: string) => {
    try {
      const { data: sessions, error } = await supabase
        .from('exam_sessions')
        .select('id')
        .eq('user_id', userId)
        .eq('exam_type', 'theory-simulator')
        .order('created_at', { ascending: false })
        .limit(1);

      if (error) throw error;
      
      if (sessions && sessions.length > 0) {
        setSessionId(sessions[0].id);
      }
    } catch (err) {
      console.error('Error loading existing theory session:', err);
    }
  };

  const createNewSession = async (): Promise<string> => {
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('User not authenticated');

      const { data: session, error: sessionError } = await supabase
        .from('chat_sessions')
        .insert({
          user_id: user.id,
          title: `${chatType} Chat Session`,
          chat_type: chatType
        })
        .select()
        .single();

      if (sessionError) throw sessionError;
      
      setSessionId(session.id);
      return session.id;
      
    } catch (err: any) {
      console.error('Error creating chat session:', err);
      throw err;
    }
  };

  useEffect(() => {
    initializeChatSession();
  }, [chatType]);

  if (loading) {
    return (
      <div className="chat-page-container">
        <div className="loading">Loading...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="chat-page-container">
        <div className="error-message">{error}</div>
      </div>
    );
  }

  if (!userProfile) {
    return (
      <div className="chat-page-container">
        <div className="error-message">Please complete your profile first.</div>
      </div>
    );
  }

  const renderChatComponent = () => {
    // Pass the sessionId to components that need it
    switch (chatType) {
      case 'adaptive-tutor':
        return <AdaptiveTutor 
          userProfile={userProfile} 
        />;
        
      case 'mcq-exam-simulator':
        return <MCQExamSimulator 
          userProfile={userProfile} 
          sessionId={sessionId}  // Pass sessionId
        />;
        
      case 'theory-exam-simulator':
        return <TheoryExamSimulator 
          userProfile={userProfile} 
          sessionId={sessionId}  // CRITICAL: Pass sessionId here!
        />;
        
      case 'document-question-extractor':
        return <DocumentQuestionExtractor 
          userProfile={userProfile} 
        />;
        
      default:
        return <div className="error-message">Chat type "{chatType}" not found</div>;
    }
  };

  return (
    <div className="chat-page-container">
      {renderChatComponent()}
    </div>
  );
};

export default ChatPage;