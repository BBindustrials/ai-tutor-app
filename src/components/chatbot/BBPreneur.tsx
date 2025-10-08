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
}

interface BusinessProfile {
  businessIdea: string;
  currentStage: string;
  industryFocus: string;
  targetAudience: string;
  uniqueValue?: string;
  budgetRange?: string;
  teamSize?: string;
  experienceLevel?: string;
  goals?: string;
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

export const modeOptions = [
  'Idea Validation',
  'Strategy & Decision Design',
  'Marketing Strategy & Deployment Plan',
  'Product or Service Definition',
  'Daily Tasks & Automation',
  'Creative Support & Copywriting Edge',
  'Analytical & Insight Metrics',
  'Mentorship & Personal Growth',
  'Innovation & Early Adoption',
  'Organization, Productivity & Scaling Up'
];

export const teamSizeOptions = [
  'Solo founder',
  '2-5 people',
  '6-10 people',
  '11+ people'
];

export const budgetRangeOptions = [
  'Under $1,000',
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
    targetAudience: '',
    uniqueValue: '',
    budgetRange: '',
    teamSize: '',
    experienceLevel: '',
    goals: '',
    mode: 'Idea Validation'
  });
  const [sidebarOpen, setSidebarOpen] = useState(window.innerWidth > 768);
  const [searchQuery, setSearchQuery] = useState('');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [errorMessage, setErrorMessage] = useState('');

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

  // Toggle theme
  const toggleTheme = () => {
    setTheme((prevTheme) => prevTheme === 'light' ? 'dark' : 'light');
  };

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
  const handleBusinessProfileChange = (field: keyof BusinessProfile, value: string) => {
    setBusinessProfile((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  // Handle business profile submission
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
        return;
      }

      const sessionTitle = `BB Preneur - ${businessProfile.businessIdea.substring(0, 30)}...`;
      
      // Insert and get the returned session ID
      const {data: newSession, error: sessionError} = await supabase
        .from('chat_sessions')
        .insert({
          user_id: user.id,
          title: sessionTitle,
          chat_type: 'bb-preneur',
        })
        .select()
        .single();

      if (sessionError) throw sessionError;
      if (!newSession) throw new Error('Failed to create session');

      // Use the database-generated session ID
      const dbSessionId = newSession.id;
      setCurrentSessionId(dbSessionId);

      const welcomeMessage: ChatMessageType = {
        id: Date.now().toString(),
        role: 'assistant',
        content: `Welcome to BB Preneur! I'm excited to help you with "${businessProfile.businessIdea}". As your visionary mentor and creative strategist, I'll guide you through ${businessProfile.mode}. Let's transform your idea into a thriving business! What specific challenge would you like to tackle first?`,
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

      if (messageError) throw messageError;

      // Update local sessions state
      setSessions((prev) => [
        {
          id: dbSessionId,
          title: sessionTitle,
          timestamp: new Date(),
          messages: [welcomeMessage],
        },
        ...prev,
      ]);
    } catch (error) {
      console.error('Error creating chat session:', error);
      setErrorMessage('Error creating chat session. Please try again.');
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
      targetAudience: '',
      uniqueValue: '',
      budgetRange: '',
      teamSize: '',
      experienceLevel: '',
      goals: '',
      mode: 'Idea Validation'
    });
    setErrorMessage('');
  };

  // Switch chat session
  const switchToSession = (sessionId: string) => {
    const session = sessions.find((s) => s.id === sessionId);
    if (session) {
      setCurrentSessionId(sessionId);
      setMessages(session.messages);
      setShowBusinessForm(false);
      setErrorMessage('');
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
          
          @media (max-width: 768px) {
            .chatbot-tagline {
              display: none !important;
            }
          }
        `}
      </style>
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
                      <p>{businessProfile.industryFocus} • {businessProfile.currentStage} • {businessProfile.mode}</p>
                      <div className="profile-tags">
                        <span className="tag">Team: {businessProfile.teamSize || 'Not specified'}</span>
                        <span className="tag">Budget: {businessProfile.budgetRange || 'Not specified'}</span>
                        <span className="tag">Experience: {businessProfile.experienceLevel || 'Not specified'}</span>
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
                        onChange={(e) => handleBusinessProfileChange('currentStage', e.target.value)}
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
                        onChange={(e) => handleBusinessProfileChange('industryFocus', e.target.value)}
                        className="form-select"
                      >
                        <option value="">Select industry</option>
                        {industryFocusOptions.map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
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
                    <div className="form-group">
                      <label>Focus Mode</label>
                      <select
                        value={businessProfile.mode}
                        onChange={(e) => handleBusinessProfileChange('mode', e.target.value)}
                        className="form-select"
                      >
                        {modeOptions.map((option) => (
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
                        onChange={(e) => handleBusinessProfileChange('experienceLevel', e.target.value)}
                        className="form-select"
                      >
                        <option value="">Select experience level</option>
                        {experienceLevelOptions.map((option) => (
                          <option key={option} value={option}>{option}</option>
                        ))}
                      </select>
                    </div>
                    <div className="form-group full-width">
                      <label>Unique Value Proposition</label>
                      <textarea
                        value={businessProfile.uniqueValue}
                        onChange={(e) => handleBusinessProfileChange('uniqueValue', e.target.value)}
                        placeholder="What makes your business different? Why should customers choose you?"
                        rows={2}
                        className="form-textarea"
                      />
                    </div>
                    <div className="form-group full-width">
                      <label>Business Goals & Objectives</label>
                      <textarea
                        value={businessProfile.goals}
                        onChange={(e) => handleBusinessProfileChange('goals', e.target.value)}
                        placeholder="What do you want to achieve in the next 3-6 months?"
                        rows={3}
                        className="form-textarea"
                      />
                    </div>
                  </div>
                  <div className="form-actions">
                    <button onClick={handleSubmitBusinessProfile} className="submit-button">
                      Launch Venture
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {messages.length === 0 ? (
                    <div className="welcome-message">
                      <div className="welcome-icon">🚀🌟</div>
                      <h3>Welcome to BB Preneur!</h3>
                      <p>I'm here to help you transform "{businessProfile.businessIdea}" into a thriving business.</p>
                      <p>As your visionary mentor and creative strategist, I'll guide you through {businessProfile.mode}.</p>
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