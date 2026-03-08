import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { getDailyQuote, getQuotePhase } from './quotes';
import { useUserProfile } from '../hooks/useUserProfile';
import { supabase } from '../services/supabase';
import './Dashboard.css';

interface DashboardProps {
  sessionId?: string;
}

const Dashboard: React.FC<DashboardProps> = ({ sessionId }) => {
  const { userProfile, loading, error } = useUserProfile();
  const [currentQuote, setCurrentQuote] = useState('');
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const [quotePhase, setQuotePhase] = useState('');
  const [currentTime, setCurrentTime] = useState(new Date());
  const [sidebarOpen, setSidebarOpen] = useState(window.innerWidth > 768);
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');
  
  // Credit and subscription states - now properly synced with backend
  const [userCredits, setUserCredits] = useState<number>(0);
  const [subscriptionTier, setSubscriptionTier] = useState<string>('free');
  const [isLoadingCredits, setIsLoadingCredits] = useState(true);

  useEffect(() => {
    setCurrentQuote(getDailyQuote());
    setQuotePhase(getQuotePhase());
    loadUserCredits();

    const timer = setInterval(() => setCurrentTime(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    // Handle window resize
    const handleResize = () => {
      setSidebarOpen(window.innerWidth > 768);
    };
    
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Load user credits and subscription info from Supabase
  const loadUserCredits = async () => {
    try {
      setIsLoadingCredits(true);
      
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) {
        console.log('User not authenticated');
        // Fallback to localStorage for demo purposes
        const storedCredits = localStorage.getItem('userCredits');
        const storedTier = localStorage.getItem('subscriptionTier');
        
        if (storedCredits && storedTier) {
          setUserCredits(parseInt(storedCredits));
          setSubscriptionTier(storedTier);
        } else {
          setUserCredits(15);
          setSubscriptionTier('free');
        }
        setIsLoadingCredits(false);
        return;
      }

      // Get real credit data from Supabase
      const { data: profile, error } = await supabase
        .from('profiles')
        .select('credits, subscription_tier')
        .eq('id', user.id)
        .single();

      if (error) {
        console.error('Error loading user credits:', error);
        // Fallback to localStorage
        const storedCredits = localStorage.getItem('userCredits');
        const storedTier = localStorage.getItem('subscriptionTier');
        
        if (storedCredits && storedTier) {
          setUserCredits(parseInt(storedCredits));
          setSubscriptionTier(storedTier);
        }
      } else {
        setUserCredits(profile?.credits || 0);
        setSubscriptionTier(profile?.subscription_tier || 'free');
      }
      
      setIsLoadingCredits(false);
    } catch (error) {
      console.error('Error loading credits:', error);
      // Fallback to localStorage
      const storedCredits = localStorage.getItem('userCredits');
      const storedTier = localStorage.getItem('subscriptionTier');
      
      if (storedCredits && storedTier) {
        setUserCredits(parseInt(storedCredits));
        setSubscriptionTier(storedTier);
      }
      setIsLoadingCredits(false);
    }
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
      sessionStorage.clear();

      localStorage.removeItem('supabase.auth.token');
      localStorage.removeItem('sb-auth-token');

      window.location.href = '/';
    } catch (err) {
      console.error('Logout failed:', err);
      window.location.href = '/';
    }
  };

  // Render Credit Display Component - now using real data
  const renderCreditDisplay = () => (
    <div className="credit-display">
      <div className="credit-info">
        <div className="credit-icon">💰</div>
        <div className="credit-details">
          <div className="credit-count">{userCredits} credits</div>
          <div className="subscription-tier">
            {subscriptionTier.charAt(0).toUpperCase() + subscriptionTier.slice(1)} Plan
          </div>
        </div>
        {userCredits < 5 && (
          <Link 
            to="/subscription" 
            className="get-more-credits-btn"
          >
            Get More
          </Link>
        )}
      </div>
      {userCredits < 3 && (
        <div className="credit-warning">
          ⚠️ Low credits! You need at least 1 credit to generate exams.
        </div>
      )}
    </div>
  );

  // Only keep the 3 major tools
  const mainFeatures = [
    { 
      id: 'mcq-exam-simulator',
      name: 'MCQ Exam Simulator',
      icon: '📝',
      description: 'Practice multiple-choice exams with instant feedback',
      color: 'blue',
      creditCost: 1
    },
    { 
      id: 'theory-exam-simulator', 
      name: 'Theory Exam Simulator',
      icon: '📚',
      description: 'Simulate theory exams with detailed feedback',
      color: 'purple',
      creditCost: 1
    },
    { 
      id: 'document-question-extractor', 
      name: 'Document Question Extractor',
      icon: '📄',
      description: 'Extract and analyze questions from documents',
      color: 'orange',
      creditCost: 1
    },
    
    { 
      id: 'adaptive-tutor', 
      name: 'Adaptive Tutor',
      icon: '⚡',
      description: 'Personalized learning at your pace',
      color: 'green',
      creditCost: 1
    }
  ];

  const renderFeatureCard = (feature: any) => {
    const hasEnoughCredits = userCredits >= feature.creditCost;
    
    return (
      <Link
        key={feature.id}
        to={hasEnoughCredits ? `/chat/${feature.id}` : '#'}
        className={`feature-card ${feature.color} main-feature ${!hasEnoughCredits ? 'disabled' : ''}`}
        onClick={(e) => !hasEnoughCredits && e.preventDefault()}
      >
        <div className="feature-card-header">
          <div className="feature-icon">{feature.icon}</div>
          <div className="credit-badge">
            {feature.creditCost} credit{feature.creditCost !== 1 ? 's' : ''}
          </div>
        </div>
        <div className="feature-card-content">
          <h3 className="feature-name">{feature.name}</h3>
          <p className="feature-description">{feature.description}</p>
          {!hasEnoughCredits && (
            <div className="insufficient-credits-msg">
              ⚠️ Need {feature.creditCost} credit
            </div>
          )}
        </div>
        <div className="feature-arrow">→</div>
      </Link>
    );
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
          <div className="sidebar-header-controls">
            <button
              className="theme-toggle-sidebar"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            >
              {theme === 'dark' ? '☀️' : '🌙'}
            </button>
            {/* Sidebar toggle button inside sidebar when open */}
            <button
              className="sidebar-toggle-inside"
              onClick={() => setSidebarOpen(false)}
              title="Close sidebar"
            >
              ◀
            </button>
          </div>
        </div>
        
        {sidebarOpen && (
          <>
            <div className="user-profile-sidebar">
              <div className="user-avatar">
                {userProfile.name?.charAt(0) || 'U'}
              </div>
              <div className="user-info">
                <div className="user-name" title={userProfile.name}>
                  {userProfile.name}
                </div>
                <div className="user-level">{userProfile.level || 'Beginner'}</div>
              </div>
            </div>
            
            {/* Credit Display in Sidebar */}
            {!isLoadingCredits && renderCreditDisplay()}
            
            {/* Learning Tools in Sidebar */}
            <div className="sidebar-section">
              <h3 className="sidebar-section-title">Learning Tools</h3>
              <div className="sidebar-nav">
                {mainFeatures.map(feature => {
                  const hasEnoughCredits = userCredits >= feature.creditCost;
                  return (
                    <Link 
                      key={feature.id} 
                      to={hasEnoughCredits ? `/chat/${feature.id}` : '#'}
                      className={`sidebar-nav-item ${!hasEnoughCredits ? 'disabled' : ''}`}
                      title={!hasEnoughCredits ? `Need ${feature.creditCost} credit` : ''}
                      onClick={(e) => !hasEnoughCredits && e.preventDefault()}
                    >
                      <span className="sidebar-nav-icon">{feature.icon}</span>
                      <span className="sidebar-nav-text">{feature.name}</span>
                      {!hasEnoughCredits && (
                        <span className="sidebar-credit-warning">⚠️</span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
            
            <div className="sidebar-section">
              <h3 className="sidebar-section-title">Navigation</h3>
              <div className="sidebar-nav">
                <Link to="/subscription" className="sidebar-nav-item">
                  <span className="sidebar-nav-icon">💰</span>
                  <span className="sidebar-nav-text">Subscription</span>
                </Link>
                <Link to="/profile" className="sidebar-nav-item">
                  <span className="sidebar-nav-icon">👤</span>
                  <span className="sidebar-nav-text">Profile</span>
                </Link>
                <Link to="/history" className="sidebar-nav-item">
                  <span className="sidebar-nav-icon">📜</span>
                  <span className="sidebar-nav-text">History</span>
                </Link>
                <button onClick={handleLogout} className="sidebar-nav-item logout-btn">
                  <span className="sidebar-nav-icon">🚪</span>
                  <span className="sidebar-nav-text">Log Out</span>
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Main content area */}
      <div className="main-content">
        {/* Sidebar toggle button for when sidebar is closed - positioned at top left */}
        {!sidebarOpen && (
          <button
            className="sidebar-toggle"
            onClick={() => setSidebarOpen(true)}
            title="Open sidebar"
          >
            ▶
          </button>
        )}

        {/* Header with greeting */}
        <div className="chatbot-header">
          <div className="header-greeting">
            <h1 className="chatbot-title">
              {getGreeting()}, <span className="user-name">{userProfile.name}</span>!
            </h1>
            <p className="date-display">{formatDate()}</p>
            
            {/* Credit Display in Main Header (for mobile) */}
            <div className="mobile-credit-display">
              {!isLoadingCredits && renderCreditDisplay()}
            </div>
          </div>
          
          <div className="header-controls">
            {/* Theme toggle is now in sidebar */}
          </div>
        </div>

        {/* Quote section */}
        <div className="wisdom-section">
          <div className="wisdom-card">
            <div className="quote-content">
              <div className="quote-mark">"</div>
              <p className="quote-text">{currentQuote}</p>
            </div>
            <div className="wisdom-footer">
              <span className="wisdom-tag">💡 WISDOM QUOTE</span>
              <div className="credit-info-quote">
                {userCredits < 5 && (
                  <Link to="/subscription" className="upgrade-link-quote">
                    Upgrade for more
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Main Features Section */}
        <div className="main-features-section">
          <div className="section-header">
            <h2 className="section-title">🎯 Learning Tools</h2>
            <p className="section-subtitle">
              Each tool requires 1 credit per session. You have <strong>{userCredits} credits</strong> remaining.
              {userCredits < 1 && (
                <Link to="/subscription" className="upgrade-link-header">
                  Get more credits to continue
                </Link>
              )}
            </p>
          </div>
          
          <div className="main-features-grid">
            {mainFeatures.map(feature => renderFeatureCard(feature))}
          </div>
          
          {/* Credit Status Summary */}
          {!isLoadingCredits && (
            <div className="credit-summary">
              <div className="credit-summary-card">
                <div className="credit-summary-header">
                  <h3>📊 Credit Status</h3>
                  <Link to="/subscription" className="manage-credits-btn">
                    Manage Credits
                  </Link>
                </div>
                <div className="credit-summary-content">
                  <div className="credit-summary-item">
                    <span className="credit-summary-label">Available Credits:</span>
                    <span className="credit-summary-value">{userCredits}</span>
                  </div>
                  <div className="credit-summary-item">
                    <span className="credit-summary-label">Subscription Plan:</span>
                    <span className="credit-summary-value">
                      {subscriptionTier.charAt(0).toUpperCase() + subscriptionTier.slice(1)}
                    </span>
                  </div>
                  <div className="credit-summary-item">
                    <span className="credit-summary-label">Cost per Session:</span>
                    <span className="credit-summary-value">1 credit</span>
                  </div>
                </div>
                {userCredits < 3 && (
                  <div className="credit-summary-warning">
                    <div className="warning-icon">⚠️</div>
                    <div className="warning-text">
                      <strong>Low credits warning:</strong> You have {userCredits} credit{userCredits !== 1 ? 's' : ''} remaining.
                      {userCredits === 0 && ' You need at least 1 credit to use learning tools.'}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Navigation - All buttons in a straight line */}
        <div className="dashboard-footer">
          <div className="footer-navigation">
            <Link to="/subscription" className="footer-nav-item">
              <span className="footer-nav-icon">💰</span>
              <span className="footer-nav-text">Credits</span>
            </Link>
            
            <Link to="/profile" className="footer-nav-item">
              <span className="footer-nav-icon">👤</span>
              <span className="footer-nav-text">Profile</span>
            </Link>
            
            <Link to="/history" className="footer-nav-item">
              <span className="footer-nav-icon">📜</span>
              <span className="footer-nav-text">History</span>
            </Link>


            <button onClick={handleLogout} className="footer-nav-item">
              <span className="footer-nav-icon">🚪</span>
              <span className="footer-nav-text">Log Out</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;