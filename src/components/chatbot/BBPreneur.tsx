import React, {useState, useEffect, useRef} from 'react';
import {callOpenRouterApi} from '../../services/openrouterApi';
import {UserProfile, ChatMessage as ChatMessageType} from '../../types';
import {getBBPreneurPrompt} from '../../utils/prompts';
import {supabase} from '../../services/supabase';
import ChatMessage from '../common/ChatMessage';
import InputField from '../common/InputField';
import '../../styles/components/BBPreneur.css';

interface ChatSession {
  id: string;
  title: string;
  timestamp: Date;
  messages: ChatMessageType[];
  business_profile?: BusinessProfile;
}

interface BusinessProfile {
  businessIdea: string;
  currentStage: string;
  industryFocus: string;
  industrySubFocus: string;
  targetAudience: string;
  businessLocation: string;
  deploymentType: string[];
  budgetRange?: string;
  teamSize?: string;
  experienceLevel?: string;
  assistanceType: string;
  mode: string;
}

interface BBPreneurProps {
  userProfile: UserProfile;
  sessionId?: string;
}

// Dropdown option arrays
export const currentStageOptions = [
  'Just an Idea',
  'Problem Validation',
  'Solution Development',
  'MVP Building',
  'Early Customers',
  'Scaling Phase',
  'Established Business',
  'Other (Specify)'
];

export const industryFocusOptions = [
  'Technology & SaaS',
  'E-commerce & Retail',
  'Education & EdTech',
  'Healthcare & Wellness',
  'Food & Beverage',
  'Creative Services',
  'Professional Services',
  'Real Estate',
  'Finance & FinTech',
  'Sustainability & Green Tech',
  'Manufacturing',
  'Agriculture',
  'Other (Specify)'
];

export const experienceLevelOptions = [
  'First-time Entrepreneur',
  'Some Business Experience',
  'Serial Entrepreneur',
  'Corporate Background',
  'Student Entrepreneur',
  'Other (Specify)'
];

export const assistanceTypeOptions = [
  'Idea Validation',
  'Strategy & Decision Design',
  'Marketing Strategy & Deployment Plan',
  'Product or Service Definition',
  'Task Automation',
  'Creative Support & Copywriting Edge',
  'Analytical & Insight Metrics',
  'Mentorship & Personal Growth',
  'Innovation & Early Adoption',
  'Organization, Productivity & Scaling',
  'Other (Specify)'
];

export const deploymentTypeOptions = [
  'Physical',
  'Digital',
  'Online',
  'Onsite'
];

export const teamSizeOptions = [
  'Solo founder',
  '2-5 people',
  '6-10 people',
  '11+ people'
];

export const budgetRangeOptions = [
  '$50 - $1,000',
  '$1,000 - $5,000',
  '$5,000 - $20,000',
  '$20,000 - $100,000',
  'Over $100,000'
];

const BBPreneur: React.FC<BBPreneurProps> = ({userProfile, sessionId}) => {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessageType[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showBusinessForm, setShowBusinessForm] = useState(true);
  const [businessProfile, setBusinessProfile] = useState<BusinessProfile>({
    businessIdea: '',
    currentStage: '',
    industryFocus: '',
    industrySubFocus: '',
    targetAudience: '',
    businessLocation: '',
    deploymentType: [],
    budgetRange: '',
    teamSize: '',
    experienceLevel: '',
    assistanceType: 'Idea Validation',
    mode: 'Idea Validation'
  });
  const [sidebarOpen, setSidebarOpen] = useState(window.innerWidth > 768);
  const [searchQuery, setSearchQuery] = useState('');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [errorMessage, setErrorMessage] = useState('');
  const [showOtherPopup, setShowOtherPopup] = useState({field: '', show: false, value: ''});

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll to latest message
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({behavior: 'smooth'});
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, showBusinessForm]);

  // Load existing sessions from Supabase on mount
  useEffect(() => {
    const loadSessions = async () => {
      try {
        const {data: {user}} = await supabase.auth.getUser();
        if (!user) return;

        const {data: sessionsData, error: sessionsError} = await supabase
          .from('chat_sessions')
          .select('*')
          .eq('user_id', user.id)
          .eq('chat_type', 'bb-preneur')
          .order('created_at', {ascending: false});

        if (sessionsError) throw sessionsError;

        if (sessionsData && sessionsData.length > 0) {
          const loadedSessions: ChatSession[] = await Promise.all(
            sessionsData.map(async (session) => {
              const {data: messagesData, error: messagesError} = await supabase
                .from('chat_messages')
                .select('*')
                .eq('session_id', session.id)
                .order('created_at', {ascending: true});

              if (messagesError) throw messagesError;

              const messages: ChatMessageType[] = (messagesData || []).map((msg) => ({
                id: msg.id,
                role: msg.role,
                content: msg.content,
                timestamp: new Date(msg.created_at),
                chat_type: 'bb-preneur',
              }));

              return {
                id: session.id,
                title: session.title,
                timestamp: new Date(session.created_at),
                messages,
                business_profile: session.business_profile || undefined
              };
            })
          );

          setSessions(loadedSessions);
        }
      } catch (error) {
        console.error('Error loading sessions:', error);
        setErrorMessage('Error loading chat history.');
      }
    };

    loadSessions();
  }, []);

  // Generate chat title from first message
  const generateChatTitle = (firstMessage: string): string => {
    const words = firstMessage.trim().split(' ').slice(0, 6);
    return words.join(' ') + (words.length < firstMessage.split(' ').length ? '...' : '');
  };

  // Save chat message to database
  const saveChatMessage = async (role: 'user' | 'assistant', content: string) => {
    if (!currentSessionId) {
      console.error('No session ID available for saving message');
      return;
    }

    try {
      const {error} = await supabase
        .from('chat_messages')
        .insert({
          session_id: currentSessionId,
          role,
          content,
          created_at: new Date().toISOString(),
        });

      if (error) throw error;
    } catch (error) {
      console.error('Error saving message:', error);
      setErrorMessage('Error saving message. Please try again.');
    }
  };

  // Handle business profile changes
  const handleBusinessProfileChange = (field: keyof BusinessProfile, value: string | string[]) => {
    setBusinessProfile((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  // Handle deployment type checkbox changes
  const handleDeploymentTypeChange = (type: string) => {
    setBusinessProfile(prev => {
      const currentTypes = [...prev.deploymentType];
      if (currentTypes.includes(type)) {
        return {
          ...prev,
          deploymentType: currentTypes.filter(t => t !== type)
        };
      } else {
        return {
          ...prev,
          deploymentType: [...currentTypes, type]
        };
      }
    });
  };

  // Handle "Other" option selection - FIXED VERSION
  const handleOtherOption = (field: string, currentValue?: string) => {
    setShowOtherPopup({field, show: true, value: currentValue ?? ''});
  };

  // Handle custom "Other" input - FIXED VERSION
  const handleOtherInput = (value: string) => {
    if (showOtherPopup.field && value.trim()) {
      setBusinessProfile(prev => ({
        ...prev,
        [showOtherPopup.field]: value.trim()
      }));
    }
    setShowOtherPopup({field: '', show: false, value: ''});
  };

  // Handle business profile submission - FIXED VERSION
  const handleSubmitBusinessProfile = async () => {
    if (!businessProfile.businessIdea.trim() || !businessProfile.currentStage.trim() || !businessProfile.industryFocus.trim()) {
      setErrorMessage('Please fill in at least Business Idea, Current Stage, and Industry Focus fields.');
      return;
    }
    setErrorMessage('');
    setShowBusinessForm(false);

    // Create session in Supabase first
    try {
      const {data: {user}} = await supabase.auth.getUser();
      if (!user) {
        setErrorMessage('User not authenticated');
        setShowBusinessForm(true);
        return;
      }

      const sessionTitle = `BB Preneur - ${businessProfile.businessIdea.substring(0, 30)}...`;
      
      // Insert with business_profile data
      const {data: newSession, error: sessionError} = await supabase
        .from('chat_sessions')
        .insert({
          user_id: user.id,
          title: sessionTitle,
          chat_type: 'bb-preneur',
          business_profile: businessProfile
        })
        .select()
        .single();

      if (sessionError) {
        console.error('Session creation error:', sessionError);
        throw sessionError;
      }
      
      if (!newSession) throw new Error('Failed to create session');

      // Use the database-generated session ID
      const dbSessionId = newSession.id;
      setCurrentSessionId(dbSessionId);

      const welcomeMessage: ChatMessageType = {
        id: Date.now().toString(),
        role: 'assistant',
        content: `I'm excited to help you with "${businessProfile.businessIdea}". As your visionary mentor and creative strategist, I'll guide you through ${businessProfile.assistanceType}. Let's transform your idea into a thriving business! What specific challenge would you like to tackle first?`,
        timestamp: new Date(),
        chat_type: 'bb-preneur',
      };

      setMessages([welcomeMessage]);

      // Save welcome message to database
      const {error: messageError} = await supabase
        .from('chat_messages')
        .insert({
          session_id: dbSessionId,
          role: 'assistant',
          content: welcomeMessage.content,
          created_at: new Date().toISOString(),
        });

      if (messageError) {
        console.error('Message save error:', messageError);
        throw messageError;
      }

      // Update local sessions state
      setSessions((prev) => [
        {
          id: dbSessionId,
          title: sessionTitle,
          timestamp: new Date(),
          messages: [welcomeMessage],
          business_profile: businessProfile
        },
        ...prev,
      ]);
    } catch (error) {
      console.error('Error creating chat session:', error);
      setErrorMessage('Error creating chat session. Please try again.');
      setShowBusinessForm(true);
    }
  };

  // Handle editing business profile
  const handleEditBusinessProfile = () => {
    setShowBusinessForm(true);
  };

  // Handle message submission
  const handleSubmit = async () => {
    if (!input.trim() || isLoading) return;

    setIsLoading(true);
    setErrorMessage('');

    const userMessage: ChatMessageType = {
      id: Date.now().toString(),
      role: 'user',
      content: input,
      timestamp: new Date(),
      chat_type: 'bb-preneur',
    };

    const newMessages = [...messages, userMessage];
    setMessages(newMessages);

    // Update session title if it's the first user message
    if (messages.length === 1) {
      const title = generateChatTitle(input);
      
      // Update in database
      try {
        await supabase
          .from('chat_sessions')
          .update({title})
          .eq('id', currentSessionId);
      } catch (error) {
        console.error('Error updating session title:', error);
      }

      // Update local state
      setSessions((prev) =>
        prev.map((session) =>
          session.id === currentSessionId ? {...session, title, messages: newMessages} : session
        )
      );
    }

    await saveChatMessage('user', input);

    try {
      const fullPrompt = getBBPreneurPrompt(userProfile, input, businessProfile);

      const response = await callOpenRouterApi(fullPrompt, userProfile);

      const assistantMessage: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: response,
        timestamp: new Date(),
        chat_type: 'bb-preneur',
      };

      setMessages((prev) => [...prev, assistantMessage]);
      await saveChatMessage('assistant', response);

      // Update session messages in local state
      setSessions((prev) =>
        prev.map((session) =>
          session.id === currentSessionId
            ? {...session, messages: [...session.messages, userMessage, assistantMessage]}
            : session
        )
      );
    } catch (error) {
      console.error('Error:', error);
      setErrorMessage('Sorry, I encountered an error while processing your request. Please try again in a moment. If this persists, check your API key configuration.');
    } finally {
      setInput('');
      setIsLoading(false);
    }
  };

  // Create new chat session
  const createNewChat = () => {
    setCurrentSessionId('');
    setMessages([]);
    setShowBusinessForm(true);
    setBusinessProfile({
      businessIdea: '',
      currentStage: '',
      industryFocus: '',
      industrySubFocus: '',
      targetAudience: '',
      businessLocation: '',
      deploymentType: [],
      budgetRange: '',
      teamSize: '',
      experienceLevel: '',
      assistanceType: 'Idea Validation',
      mode: 'Idea Validation'
    });
    setErrorMessage('');
  };

  // Switch chat session - FIXED VERSION
  const switchToSession = async (sessionId: string) => {
    const session = sessions.find((s) => s.id === sessionId);
    if (session) {
      setCurrentSessionId(sessionId);
      setMessages(session.messages);
      setShowBusinessForm(false);
      setErrorMessage('');
      
      // Load business profile from session data
      if (session.business_profile) {
        setBusinessProfile(session.business_profile);
      } else {
        // Fallback: try to load from database
        try {
          const { data: sessionData, error } = await supabase
            .from('chat_sessions')
            .select('business_profile')
            .eq('id', sessionId)
            .single();

          if (!error && sessionData?.business_profile) {
            setBusinessProfile(sessionData.business_profile);
          }
        } catch (error) {
          console.error('Error loading business profile:', error);
        }
      }
    }
  };

  // Delete chat session
  const deleteSession = async (sessionId: string) => {
    try {
      // Delete from database
      const {error} = await supabase
        .from('chat_sessions')
        .delete()
        .eq('id', sessionId);

      if (error) throw error;

      // Update local state
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
      
      if (currentSessionId === sessionId) {
        const remainingSessions = sessions.filter((s) => s.id !== sessionId);
        if (remainingSessions.length > 0) {
          switchToSession(remainingSessions[0].id);
        } else {
          createNewChat();
        }
      }
    } catch (error) {
      console.error('Error deleting session:', error);
      setErrorMessage('Error deleting session. Please try again.');
    }
  };

  // Filter sessions based on search
  const filteredSessions = sessions.filter((session) =>
    session.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <>
      <style>
        {`
          .bb-preneur-wrapper {
            position: relative;
            overflow: hidden;
          }
          .background-container {
            position: absolute;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            overflow: hidden;
            z-index: -1;
          }
          .entrepreneur-light {
            width: 100%;
            height: 100%;
            background: linear-gradient(to bottom, #667eea, #764ba2);
          }
          .entrepreneur-dark {
            width: 100%;
            height: 100%;
            background: linear-gradient(to bottom, #2c3e50, #34495e);
          }
          .bb-preneur-wrapper.light {
            color: white;
          }
          .bb-preneur-wrapper.dark {
            color: #ecf0f1;
          }
          .chatbot-header {
            background: transparent !important;
            text-align: center;
            padding: 5px 0;
          }
          .main-content {
            background: transparent;
          }
          .sidebar {
            background: rgba(0, 0, 0, 0.5);
          }
          .theme-toggle {
            position: absolute;
            top: 10px;
            right: 10px;
          }
          .theme-toggle button {
            padding: 5px 10px;
            cursor: pointer;
            background: transparent;
            border: none;
            font-size: 1.2rem;
          }
          .other-popup {
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: rgba(0,0,0,0.5);
            display: flex;
            justify-content: center;
            align-items: center;
            z-index: 1000;
          }
          .other-popup-content {
            background: white;
            padding: 20px;
            border-radius: 8px;
            width: 90%;
            max-width: 400px;
          }
          .other-popup-content input {
            width: 100%;
            padding: 10px;
            margin: 10px 0;
            border: 1px solid #ddd;
            border-radius: 4px;
          }
          .other-popup-buttons {
            display: flex;
            gap: 10px;
            justify-content: flex-end;
          }
          .checkbox-group {
            display: flex;
            flex-wrap: wrap;
            gap: 10px;
            margin-top: 5px;
          }
          .checkbox-item {
            display: flex;
            align-items: center;
            gap: 5px;
          }
          
          @media (max-width: 768px) {
            .chatbot-tagline {
              display: none !important;
            }
          }
        `}
      </style>
      
      {/* Other Input Popup */}
      {showOtherPopup.show && (
        <div className="other-popup">
          <div className="other-popup-content">
            <h3>Specify {showOtherPopup.field}</h3>
            <input
              type="text"
              value={showOtherPopup.value}
              onChange={(e) => setShowOtherPopup(prev => ({...prev, value: e.target.value}))}
              placeholder={`Enter your ${showOtherPopup.field.toLowerCase()}`}
              autoFocus
              onKeyPress={(e) => {
                if (e.key === 'Enter') {
                  handleOtherInput(showOtherPopup.value);
                }
              }}
            />
            <div className="other-popup-buttons">
              <button onClick={() => setShowOtherPopup({field: '', show: false, value: ''})}>Cancel</button>
              <button onClick={() => handleOtherInput(showOtherPopup.value)}>Save</button>
            </div>
          </div>
        </div>
      )}
      
      <div className={`bb-preneur-wrapper ${theme}`}>
        <div className="background-container">
          {theme === 'light' ? (
            <div className="entrepreneur-light">
            </div>
          ) : (
            <div className="entrepreneur-dark">
            </div>
          )}
        </div>
        {errorMessage && (
          <div className="error-message" style={{color: 'red', padding: '10px'}}>
            {errorMessage}
          </div>
        )}
        
        <div className="bb-preneur-wrapper">
          {/* Sidebar */}
          <div className={`sidebar ${sidebarOpen ? 'open' : 'closed'}`}>
            <div className="sidebar-header">
              <div className="logo">🚀</div>
              {sidebarOpen && <span className="app-name">BB Preneur</span>}
            </div>
            
          {sidebarOpen && (
            <div className="theme-toggle-sidebar">
              <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
                {theme === 'dark' ? '☀️' : '🌙'}
              </button>
            </div>
          )}
          
            
            {sidebarOpen && (
              <>
                <button className="new-chat-btn" onClick={createNewChat}>
                  ➕ New Venture
                </button>
                <div className="search-container">
                  <input
                    type="text"
                    placeholder="Search ventures..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="search-input"
                  />
                </div>
                <div className="chat-history">
                  {filteredSessions.map((session) => (
                    <div
                      key={session.id}
                      className={`chat-session-item ${currentSessionId === session.id ? 'active' : ''}`}
                      onClick={() => switchToSession(session.id)}
                    >
                      <div className="session-title">{session.title}</div>
                      <div className="session-info">
                        <span className="session-timestamp">
                          {session.timestamp.toLocaleDateString()}
                        </span>
                      </div>
                      <button
                        className="delete-session-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteSession(session.id);
                        }}
                      >
                        🗑️
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Main Content */}
          <div className="main-content">
            {/* Header */}
            <div className="chatbot-header">
              <button
                className="sidebar-toggle"
                onClick={() => setSidebarOpen(!sidebarOpen)}
              >
                {sidebarOpen ? '◀' : '▶'}
              </button>
              <div className="header-content">
                <div className="header-title-container">
                  <h1 className="chatbot-title">BB PRENEUR</h1>
                  <p className="chatbot-tagline">
                    <em>Your visionary mentor + creative strategist + encouraging friend</em>
                  </p>
                </div>
                {!showBusinessForm && (
                  <div className="business-profile-header">
                    <div className="profile-summary">
                      <h3>Venture: {businessProfile.businessIdea}</h3>
                      <p>{businessProfile.industryFocus} • {businessProfile.currentStage} • {businessProfile.assistanceType}</p>
                      <div className="profile-tags">
                        <span className="tag">Location: {businessProfile.businessLocation || 'Not specified'}</span>
                        <span className="tag">Deployment: {businessProfile.deploymentType.join(', ') || 'Not specified'}</span>
                        <span className="tag">Budget: {businessProfile.budgetRange || 'Not specified'}</span>
                      </div>
                    </div>
                    <button onClick={handleEditBusinessProfile} className="edit-profile-button">
                      Edit Venture
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Chat Messages or Business Profile Form */}
            <div className="chat-messages-container" ref={chatContainerRef}>
              {showBusinessForm ? (
                <div className="business-profile-form">
                  <h2>Venture Profile</h2>
                  <p className="form-subtitle">Tell me about your business venture so I can provide tailored guidance</p>
                  <div className="form-grid">
                    <div className="form-group full-width">
                      <label>Business Idea *</label>
                      <textarea
                        value={businessProfile.businessIdea}
                        onChange={(e) => handleBusinessProfileChange('businessIdea', e.target.value)}
                        placeholder="Describe your business idea in 1-2 sentences..."
                        rows={3}
                        className="form-textarea"
                      />
                    </div>
                    
                    <div className="form-group">
                      <label>Current Stage *</label>
                      <select
                        value={businessProfile.currentStage}
                        onChange={(e) => {
                          if (e.target.value === 'Other (Specify)') {
                            handleOtherOption('currentStage', businessProfile.currentStage);
                          } else {
                            handleBusinessProfileChange('currentStage', e.target.value);
                          }
                        }}
                        className="form-select"
                      >
                        <option value="">Select current stage</option>
                        {currentStageOptions.map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                    </div>
                    
                    <div className="form-group">
                      <label>Industry Focus *</label>
                      <select
                        value={businessProfile.industryFocus}
                        onChange={(e) => {
                          if (e.target.value === 'Other (Specify)') {
                            handleOtherOption('industryFocus', businessProfile.industryFocus);
                          } else {
                            handleBusinessProfileChange('industryFocus', e.target.value);
                          }
                        }}
                        className="form-select"
                      >
                        <option value="">Select industry</option>
                        {industryFocusOptions.map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                    </div>
                    
                    <div className="form-group">
                      <label>Industry Sub-Focus / Niche</label>
                      <input
                        type="text"
                        value={businessProfile.industrySubFocus}
                        onChange={(e) => handleBusinessProfileChange('industrySubFocus', e.target.value)}
                        placeholder="e.g., Music Production, Fashion Design, SaaS for Healthcare..."
                        className="form-input"
                      />
                    </div>
                    
                    <div className="form-group full-width">
                      <label>Target Audience</label>
                      <input
                        type="text"
                        value={businessProfile.targetAudience}
                        onChange={(e) => handleBusinessProfileChange('targetAudience', e.target.value)}
                        placeholder="Who are your ideal customers?"
                        className="form-input"
                      />
                    </div>
                    
                    <div className="form-group full-width">
                      <label>Business Location</label>
                      <input
                        type="text"
                        value={businessProfile.businessLocation}
                        onChange={(e) => handleBusinessProfileChange('businessLocation', e.target.value)}
                        placeholder="City, State, Country - helps understand local market context"
                        className="form-input"
                      />
                    </div>
                    
                    <div className="form-group full-width">
                      <label>Deployment Type</label>
                      <div className="checkbox-group">
                        {deploymentTypeOptions.map((option) => (
                          <div key={option} className="checkbox-item">
                            <input
                              type="checkbox"
                              id={`deployment-${option}`}
                              checked={businessProfile.deploymentType.includes(option)}
                              onChange={() => handleDeploymentTypeChange(option)}
                            />
                            <label htmlFor={`deployment-${option}`}>{option}</label>
                          </div>
                        ))}
                      </div>
                    </div>
                    
                    <div className="form-group">
                      <label>What Do You Want Me to Do? *</label>
                      <select
                        value={businessProfile.assistanceType}
                        onChange={(e) => {
                          if (e.target.value === 'Other (Specify)') {
                            handleOtherOption('assistanceType', businessProfile.assistanceType);
                          } else {
                            handleBusinessProfileChange('assistanceType', e.target.value);
                          }
                        }}
                        className="form-select"
                      >
                        <option value="">Select focus area</option>
                        {assistanceTypeOptions.map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                    </div>
                    
                    <div className="form-group">
                      <label>Team Size</label>
                      <select
                        value={businessProfile.teamSize}
                        onChange={(e) => handleBusinessProfileChange('teamSize', e.target.value)}
                        className="form-select"
                      >
                        <option value="">Select team size</option>
                        {teamSizeOptions.map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                    </div>
                    
                    <div className="form-group">
                      <label>Budget Range</label>
                      <select
                        value={businessProfile.budgetRange}
                        onChange={(e) => handleBusinessProfileChange('budgetRange', e.target.value)}
                        className="form-select"
                      >
                        <option value="">Select budget range</option>
                        {budgetRangeOptions.map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                    </div>
                    
                    <div className="form-group">
                      <label>Experience Level</label>
                      <select
                        value={businessProfile.experienceLevel}
                        onChange={(e) => {
                          if (e.target.value === 'Other (Specify)') {
                            handleOtherOption('experienceLevel', businessProfile.experienceLevel);
                          } else {
                            handleBusinessProfileChange('experienceLevel', e.target.value);
                          }
                        }}
                        className="form-select"
                      >
                        <option value="">Select experience level</option>
                        {experienceLevelOptions.map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="form-actions">
                    <button onClick={handleSubmitBusinessProfile} className="submit-button">
                      🚀 Launch Venture
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {messages.length === 0 ? (
                    <div className="welcome-message">
                      <div className="welcome-icon">🚀🌟</div>
                      <h3>Ready to transform your venture!</h3>
                      <p>I'm excited to help you with "{businessProfile.businessIdea}".</p>
                      <p>As your visionary mentor and creative strategist, I'll guide you through {businessProfile.assistanceType}.</p>
                      <p>What specific challenge would you like to tackle first?</p>
                    </div>
                  ) : (
                    messages.map((message) => (
                      <div key={message.id} className="message-wrapper">
                        <ChatMessage message={message} />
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
                      <span className="typing-text">Crafting strategic guidance...</span>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </>
              )}
            </div>

            {/* Input Section (Hidden when form is shown) */}
            {!showBusinessForm && (
              <InputField
                value={input}
                onChange={setInput}
                onSubmit={handleSubmit}
                loading={isLoading}
                placeholder={`What business challenge can I help you with today?`}
              />
            )}
          </div>
        </div>
      </div>
    </>
  );
};

export default BBPreneur;