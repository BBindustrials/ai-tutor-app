import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getDailyQuote, getQuotePhase } from './quotes';
import { useUserProfile } from '../hooks/useUserProfile';
import { callOpenRouterApi } from '../services/openrouterApi';
import { UserProfile, ChatMessage as ChatMessageType } from '../types';
import ChatMessage from '../components/common/ChatMessage';
import { supabase } from '../services/supabase';
import { validateLaTeX } from '../utils/mathUtils';
import { useTTS } from '../contexts/TTSContext';
import { getDashboardPrompt } from '../utils/prompts';
import './Dashboard.css';

interface ChatSession {
  id: string;
  title: string;
  timestamp: Date;
  messages: ChatMessageType[];
  isTemporary?: boolean;
}

interface DashboardProps {
  sessionId?: string;
}

const Dashboard: React.FC<DashboardProps> = ({ sessionId }) => {
  const { userProfile, loading, error } = useUserProfile();
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string>('');
  const navigate = useNavigate();
  const [currentQuote, setCurrentQuote] = useState('');
  const [quotePhase, setQuotePhase] = useState('');
  const [currentTime, setCurrentTime] = useState(new Date());
  const [messages, setMessages] = useState<ChatMessageType[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(window.innerWidth > 768);
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [hasUserSentMessage, setHasUserSentMessage] = useState(false);

  const { speak, isMessageSpeaking } = useTTS();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCurrentQuote(getDailyQuote());
    setQuotePhase(getQuotePhase());

    const timer = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const getGreeting = () => {
    const hour = currentTime.getHours();
    if (hour < 12) return 'Good Morning';
    if (hour < 17) return 'Good Afternoon';
    return 'Good Evening';
  };

  const formatDate = () => {
    return currentTime.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  const handleLogout = () => {
    try {
      localStorage.clear();
      navigate('/');
    } catch (err) {
      console.error('Logout failed:', err);
    }
  };

  const handleSubmit = async () => {
    if (!input.trim() || isLoading || !userProfile) return; // Add null check

    setIsLoading(true);
    setErrorMessage('');
    setHasUserSentMessage(true);

    const userMessage: ChatMessageType = {
      id: Date.now().toString(),
      role: 'user',
      content: input,
      timestamp: new Date(),
      chat_type: 'dashboard',
    };

    const newMessages = [...messages, userMessage];
    setMessages(newMessages);

    try {
      const fullPrompt = getDashboardPrompt(userProfile, input); // userProfile is now guaranteed

      const response = await callOpenRouterApi(input, userProfile, fullPrompt);
      const finalResponse = validateLaTeX(response);

      const assistantMessage: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: finalResponse,
        timestamp: new Date(),
        chat_type: 'dashboard',
      };

      setMessages([...newMessages, assistantMessage]);
    } catch (error) {
      console.error('Error:', error);
      const errorMessage: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: 'Sorry, I encountered an error while processing your request. Please try again.',
        timestamp: new Date(),
        chat_type: 'dashboard',
      };
      setMessages([...newMessages, errorMessage]);
    } finally {
      setInput('');
      setIsLoading(false);
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const chatbotTypes = [
    { 
      id: 'confusion-solver', 
      name: 'Confusion Solver',
      icon: '🔍',
      description: 'Get clear explanations when you\'re stuck',
      color: 'blue'
    },
    { 
      id: 'socratic-tutor', 
      name: 'Socratic Tutor',
      icon: '💭',
      description: 'Learn through guided questions',
      color: 'purple'
    },
    { 
      id: 'adaptive-tutor', 
      name: 'Adaptive Tutor',
      icon: '⚡',
      description: 'Personalized learning at your pace',
      color: 'green'
    },
    { 
      id: 'math-explainer', 
      name: 'Math Explainer',
      icon: '📊',
      description: 'Break down complex equations',
      color: 'orange'
    },
    { 
      id: 'idd-guide', 
      name: 'IDD Guide',
      icon: '🎯',
      description: 'Inclusive learning support for special students',
      color: 'teal'
    },
  ];

  if (loading) {
    return (
      <div className="dashboard-container">
        <div className="loading-wrapper">
          <div className="spinner-large"></div>
          <p className="loading-text">Loading your personalized dashboard...</p>
        </div>
      </div>
    );
  }

  if (error || !userProfile) {
    return (
      <div className="dashboard-container">
        <div className="error-wrapper">
          <div className="error-icon">⚠️</div>
          <h2>Oops! Something went wrong</h2>
          <p className="error-message">
            Please complete your profile first to access your dashboard.
          </p>
          <Link to="/profile" className="profile-link">
            Complete Profile
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className={`dashboard-wrapper ${theme}`}>
      {/* Background container for theme */}
      <div className="background-container">
        {theme === 'light' ? (
          <div className="morning-sky"></div>
        ) : (
          <div className="night-sky"></div>
        )}
      </div>

      {/* Sidebar */}
      <div className={`sidebar ${sidebarOpen ? 'open' : 'closed'}`}>
        <div className="sidebar-header">
          <div className="logo">🏠</div>
          {sidebarOpen && <span className="app-name">Dashboard</span>}
          <button
            className="theme-toggle-sidebar"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          >
            {theme === 'dark' ? '☀️' : '🌙'}
          </button>
        </div>
        
        {sidebarOpen && (
          <>
            <div className="user-profile-sidebar">
              <div className="user-avatar">
                {userProfile.name?.charAt(0) || 'U'}
              </div>
              <div className="user-info">
                <div className="user-name">{userProfile.name}</div>
                <div className="user-level">{userProfile.level || 'Beginner'}</div>
              </div>
            </div>
            
            <div className="sidebar-section">
              <h3 className="sidebar-section-title">AI Tutors</h3>
              <div className="sidebar-chatbots">
                {chatbotTypes.map((chatbot) => (
                  <Link
                    key={chatbot.id}
                    to={`/chat/${chatbot.id}`}
                    className="sidebar-chatbot-item"
                  >
                    <span className="sidebar-chatbot-icon">{chatbot.icon}</span>
                    <span className="sidebar-chatbot-name">{chatbot.name}</span>
                  </Link>
                ))}
              </div>
            </div>
            
            <div className="sidebar-section">
              <h3 className="sidebar-section-title">Account</h3>
              <div className="sidebar-nav">
                <Link to="/profile" className="sidebar-nav-item">
                  Profile
                </Link>
                <Link to="/pricing" className="sidebar-nav-item">
                  Pricing
                </Link>
                <Link to="/history" className="sidebar-nav-item">
                  History
                </Link>
                <button onClick={handleLogout} className="sidebar-nav-item logout-btn">
                  Log Out
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      <div className="main-content">
        <button
          className="sidebar-toggle"
          onClick={() => setSidebarOpen(!sidebarOpen)}
        >
          {sidebarOpen ? '◀' : '▶'}
        </button>

        {/* Header with greeting */}
        <div className="chatbot-header">
          <div className="header-greeting">
            <h1 className="chatbot-title">
              {getGreeting()}, <span className="user-name">{userProfile.name}</span>!
            </h1>
            <p className="date-display">{formatDate()}</p>
          </div>
          
          <div className="header-controls">
            <button
              className="theme-toggle"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            >
              {theme === 'dark' ? '☀️' : '🌙'}
            </button>
          </div>
        </div>

        {/* Quote section - disappears after user input */}
        {!hasUserSentMessage && (
          <div className="wisdom-section">
            <div className="wisdom-card">
              <div className="quote-content">
                <div className="quote-mark">"</div>
                <p className="quote-text">{currentQuote}</p>
              </div>
              <div className="wisdom-footer">
                <span className="wisdom-tag">💡 WISDOM QUOTE</span>
              </div>
            </div>
          </div>
        )}

        {/* Chatbot selection cards - disappear after user input */}
        {!hasUserSentMessage && (
          <div className="chatbot-quick-access">
            <h3 className="quick-access-title">Try out any of our chatbots</h3>
            <div className="chatbot-cards-row">
              {chatbotTypes.map((chatbot) => (
                <Link
                  key={chatbot.id}
                  to={`/chat/${chatbot.id}`}
                  className={`chatbot-mini-card ${chatbot.color}`}
                >
                  <div className="mini-card-icon">{chatbot.icon}</div>
                  <div className="mini-card-name">{chatbot.name}</div>
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* Chat messages container */}
        <div className="chat-messages-container" ref={chatContainerRef}>
          {messages.length === 0 && !hasUserSentMessage ? (
            <div className="welcome-message">
              <h3>Please Note</h3>
              <p>Chats on the dashboard won't be saved in History, Use the chatbots up here</p>
            </div>
          ) : (
            messages.map((message) => (
              <div key={message.id} className="message-wrapper">
                <ChatMessage 
                  message={message}
                  onSpeak={(text) => speak(text, message.id)}
                  isSpeaking={isMessageSpeaking(message.id)}
                />
              </div>
            ))
          )}
          
          {isLoading && (
            <div className="typing-indicator">
              <div className="typing-dots">
                <span></span>
                <span></span>
                <span></span>
              </div>
              <span className="typing-text">Thinking...</span>
            </div>
          )}
          
          <div ref={messagesEndRef} />
        </div>

        {/* Input section */}
        <div className="input-section">
          <div className="input-container">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="Ask me anything..."
              disabled={isLoading}
              className="chat-input"
              rows={1}
            />
            <button
              onClick={handleSubmit}
              disabled={isLoading || !input.trim() || !userProfile} // Add null check
              className="send-button"
            >
              {isLoading ? '⏳' : '📤'}
            </button>
          </div>
        </div>

        {/* Quick actions at the bottom - larger buttons */}
        <div className="quick-actions-bottom">
          <div className="action-buttons-large">
            <Link to="/profile" className="action-btn-large profile-btn">
              <span className="action-text-large">Profile</span>
            </Link>
            <Link to="/supportus" className="action-btn-large supportus-btn">
              <span className="action-text-large">Support Us</span>
            </Link>
            <Link to="/history" className="action-btn-large history-btn">
              <span className="action-text-large">History</span>
            </Link>
            <button onClick={handleLogout} className="action-btn-large logout-btn">
              <span className="action-text-large">Log Out</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;