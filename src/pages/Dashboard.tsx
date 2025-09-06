import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getDailyQuote, getQuotePhase } from './quotes';
import { useUserProfile } from '../hooks/useUserProfile';
import '../styles/components/Dashboard.css';

const Dashboard: React.FC = () => {
  const { userProfile, loading, error } = useUserProfile();
  const navigate = useNavigate(); // For redirecting after logout
  const [currentQuote, setCurrentQuote] = useState('');
  const [quotePhase, setQuotePhase] = useState('');
  const [isQuoteVisible, setIsQuoteVisible] = useState(false);
  const [currentTime, setCurrentTime] = useState(new Date());

  useEffect(() => {
    // Load daily quote and phase
    setCurrentQuote(getDailyQuote());
    setQuotePhase(getQuotePhase());

    // Fade in the quote after component mounts
    setTimeout(() => setIsQuoteVisible(true), 500);

    // Update time every minute
    const timer = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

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

  // Handle logout action
  const handleLogout = () => {
    try {
      // Clear authentication data (e.g., token, user info) from localStorage
      localStorage.clear(); // Adjust based on your storage mechanism
      // Optionally, clear sessionStorage if used
      // sessionStorage.clear();
      navigate('/'); // Redirect to landing page
    } catch (err) {
      console.error('Logout failed:', err);
    }
  };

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

  return (
    <div className="dashboard-container">
      {/* Welcome Header Section */}
      <div className="welcome-section">
        <div className="welcome-content">
          <div className="greeting-wrapper">
            <h1 className="main-greeting">
              {getGreeting()}, <span className="user-name">{userProfile.name}</span>! 🎉
            </h1>
            <p className="date-display">{formatDate()}</p>
          </div>
          <div className="welcome-stats">
            <div className="stat-item">
              <span className="stat-icon">📚</span>
              <span className="stat-text">Ready to learn</span>
            </div>
            <div className="stat-item">
              <span className="stat-icon">🚀</span>
              <span className="stat-text">Level: {userProfile.level || 'Beginner'}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Daily Wisdom Nugget Section */}
      <div className="wisdom-section">
        <div className="wisdom-header">
          <h2 className="wisdom-title">
            <span className="wisdom-icon">💎</span>
            Daily Wisdom Nugget
          </h2>
          <div className="wisdom-phase">
            <span className="phase-label">Learning Phase:</span>
            <span className="phase-value">{quotePhase}</span>
          </div>
        </div>
        <div className={`wisdom-card ${isQuoteVisible ? 'visible' : ''}`}>
          <div className="quote-content">
            <div className="quote-mark">"</div>
            <p className="quote-text">{currentQuote}</p>
          </div>
          <div className="wisdom-footer">
            <span className="wisdom-tag">💡 Today's Inspiration</span>
          </div>
        </div>
      </div>

      {/* Chatbot Selection Section */}
      <div className="chatbot-section">
        <div className="section-header">
          <h2 className="section-title">
            <span className="section-icon">🤖</span>
            CHOOSE YOUR AI LEARNING COMPANION
          </h2>
          <p className="section-subtitle">
            Select the perfect AI tutor based on what you need help with today
          </p>
        </div>
        
        <div className="chatbot-grid">
          {chatbotTypes.map((chatbot) => (
            <Link
              key={chatbot.id}
              to={`/chat/${chatbot.id}`}
              className={`chatbot-card ${chatbot.color}`}
            >
              <div className="chatbot-header">
                <div className="chatbot-icon">{chatbot.icon}</div>
                <h3 className="chatbot-name">{chatbot.name}</h3>
              </div>
              <p className="chatbot-description">{chatbot.description}</p>
              <div className="chatbot-footer">
                <span className="start-chat">Start Learning</span>
                <span className="arrow">→</span>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* Quick Actions Section */}
      <div className="quick-actions">
        <h3 className="quick-title">Quick Actions</h3>
        <div className="action-buttons">
          <Link to="/profile" className="action-btn profile-btn">
            <span className="action-icon">👤</span>
            Edit Profile
          </Link>
          <Link to="/history" className="action-btn history-btn">
            <span className="action-icon">📖</span>
            History
          </Link>
          <Link to="/supportus" className="action-btn supportus-btn">
            <span className="action-icon">💰</span>
            Support Us
          </Link>
          <button onClick={handleLogout} className="action-btn logout-btn">
            <span className="action-icon">🚪</span>
            Log Out
          </button>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;