import React, {useState, useEffect, useRef} from 'react';
import {callOpenRouterApi} from '../../services/openrouterApi';
import {UserProfile, ChatMessage as ChatMessageType} from '../../types';
import {getProMentorPrompt} from '../../utils/prompts';
import {supabase} from '../../services/supabase';
import ChatMessage from '../common/ChatMessage';
import InputField from '../common/InputField';
import '../../styles/components/ProMentor.css';
import {validateLaTeX} from '../../utils/mathUtils';

interface ChatSession {
  id: string;
  title: string;
  timestamp: Date;
  messages: ChatMessageType[];
  professional_profile?: ProfessionalProfile;
}

interface ProfessionalProfile {
  name: string;
  workplace: string;
  background: string;
  department: string;
  position: string;
  professionalBody: string;
  mode: string;
  careerGoals?: string;
  strengths?: string;
  developmentAreas?: string;
}

interface ProMentorProps {
  userProfile: UserProfile;
  sessionId?: string;
}

const ProMentor: React.FC<ProMentorProps> = ({userProfile, sessionId}) => {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessageType[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showProfileForm, setShowProfileForm] = useState(true);
  const [professionalProfile, setProfessionalProfile] = useState<ProfessionalProfile>({
    name: '',
    workplace: '',
    background: '',
    department: '',
    position: '',
    professionalBody: '',
    mode: '',
    careerGoals: '',
    strengths: '',
    developmentAreas: '',
  });
  const [sidebarOpen, setSidebarOpen] = useState(window.innerWidth > 768);
  const [searchQuery, setSearchQuery] = useState('');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [errorMessage, setErrorMessage] = useState('');

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);

  // Mode options for dropdown
  const modeOptions = [
    'Exam Prep',
    'Career Growth',
    'How to Go About It',
    'Improve My Office',
    'Leadership Reinvention',
    'Innovation Lab',
    'Digital Transformation',
    'Emotional Intelligence',
    'Sustainability & Organizational Impact'
  ];

  // Auto-scroll to latest message
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({behavior: 'smooth'});
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, showProfileForm]);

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
          .eq('chat_type', 'pro-mentor')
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
                chat_type: 'pro-mentor',
              }));

              return {
                id: session.id,
                title: session.title,
                timestamp: new Date(session.created_at),
                messages,
                professional_profile: session.professional_profile || undefined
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

  // Handle professional profile changes
  const handleProfessionalProfileChange = (field: keyof ProfessionalProfile, value: string) => {
    setProfessionalProfile((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  // Handle professional profile submission - FIXED VERSION
  const handleSubmitProfessionalProfile = async () => {
    if (!professionalProfile.name.trim() || !professionalProfile.workplace.trim() || !professionalProfile.mode.trim()) {
      setErrorMessage('Please fill in at least name, workplace, and focus mode fields.');
      return;
    }
    setErrorMessage('');
    setShowProfileForm(false);

    // Create session in Supabase first
    try {
      const {data: {user}} = await supabase.auth.getUser();
      if (!user) {
        setErrorMessage('User not authenticated');
        setShowProfileForm(true);
        return;
      }

      const sessionTitle = `Pro Mentor - ${professionalProfile.name}`;
      
      // Insert with professional_profile data
      const {data: newSession, error: sessionError} = await supabase
        .from('chat_sessions')
        .insert({
          user_id: user.id,
          title: sessionTitle,
          chat_type: 'pro-mentor',
          professional_profile: professionalProfile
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
        content: `Thank you for sharing your professional profile, ${professionalProfile.name}. I'm ready to help you with **${professionalProfile.mode}**. 

To get started, could you tell me about a specific challenge or goal you'd like to focus on today?`,
        timestamp: new Date(),
        chat_type: 'pro-mentor',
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
          professional_profile: professionalProfile
        },
        ...prev,
      ]);
    } catch (error) {
      console.error('Error creating chat session:', error);
      setErrorMessage('Error creating chat session. Please try again.');
      setShowProfileForm(true);
    }
  };

  // Handle editing professional profile
  const handleEditProfessionalProfile = () => {
    setShowProfileForm(true);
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
      chat_type: 'pro-mentor',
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
      const fullPrompt = getProMentorPrompt(userProfile, input, professionalProfile);

      const response = await callOpenRouterApi(fullPrompt, userProfile);
      const finalResponse = validateLaTeX(response);

      const assistantMessage: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: finalResponse,
        timestamp: new Date(),
        chat_type: 'pro-mentor',
      };

      setMessages((prev) => [...prev, assistantMessage]);
      await saveChatMessage('assistant', finalResponse);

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
    setShowProfileForm(true);
    setProfessionalProfile({
      name: '',
      workplace: '',
      background: '',
      department: '',
      position: '',
      professionalBody: '',
      mode: '',
      careerGoals: '',
      strengths: '',
      developmentAreas: '',
    });
    setErrorMessage('');
  };

  // Switch chat session - FIXED VERSION
  const switchToSession = async (sessionId: string) => {
    const session = sessions.find((s) => s.id === sessionId);
    if (session) {
      setCurrentSessionId(sessionId);
      setMessages(session.messages);
      setShowProfileForm(false);
      setErrorMessage('');
      
      // Load professional profile from session data
      if (session.professional_profile) {
        setProfessionalProfile(session.professional_profile);
      } else {
        // Fallback: try to load from database
        try {
          const { data: sessionData, error } = await supabase
            .from('chat_sessions')
            .select('professional_profile')
            .eq('id', sessionId)
            .single();

          if (!error && sessionData?.professional_profile) {
            setProfessionalProfile(sessionData.professional_profile);
          }
        } catch (error) {
          console.error('Error loading professional profile:', error);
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
          .pro-mentor-wrapper {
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
          .professional-gradient {
            width: 100%;
            height: 100%;
            background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
          }
          .dark-professional {
            width: 100%;
            height: 100%;
            background: linear-gradient(135deg, #2c3e50 0%, #3498db 100%);
          }
          .pro-mentor-wrapper.light {
            color: #2c3e50;
          }
          .pro-mentor-wrapper.dark {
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
            background: rgba(255, 255, 255, 0.1);
            backdrop-filter: blur(10px);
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
      <div className={`pro-mentor-wrapper ${theme}`}>
        <div className="background-container">
          {theme === 'light' ? (
            <div className="professional-gradient">
            </div>
          ) : (
            <div className="dark-professional">
            </div>
          )}
        </div>
        {errorMessage && (
          <div className="error-message" style={{color: 'red', padding: '10px'}}>
            {errorMessage}
          </div>
        )}
        
        <div className="pro-mentor-wrapper">
          {/* Sidebar */}
          <div className={`sidebar ${sidebarOpen ? 'open' : 'closed'}`}>
            <div className="sidebar-header">
              <div className="logo">💼</div>
              {sidebarOpen && <span className="app-name">Pro Mentor</span>}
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
                  ➕ New Session
                </button>
                <div className="search-container">
                  <input
                    type="text"
                    placeholder="Search sessions..."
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
                  <h1 className="chatbot-title">PRO MENTOR</h1>
                  <p className="chatbot-tagline">
                    <em>Professional career guidance and mentorship for workplace excellence</em>
                  </p>
                </div>
                {!showProfileForm && (
                  <div className="professional-profile-header">
                    <div className="profile-summary">
                      <h3>{professionalProfile.name}</h3>
                      <p>{professionalProfile.position} • {professionalProfile.department} • {professionalProfile.workplace}</p>
                      <div className="profile-tags">
                        <span className="tag">Focus: {professionalProfile.mode}</span>
                        <span className="tag">Background: {professionalProfile.background}</span>
                        {professionalProfile.professionalBody && (
                          <span className="tag">Body: {professionalProfile.professionalBody}</span>
                        )}
                      </div>
                    </div>
                    <button onClick={handleEditProfessionalProfile} className="edit-profile-button">
                      Edit Profile
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Chat Messages or Professional Profile Form */}
            <div className="chat-messages-container" ref={chatContainerRef}>
              {showProfileForm ? (
                <div className="professional-profile-form">
                  <h2>Professional Profile</h2>
                  <p className="form-subtitle">Tell me about yourself to provide personalized career guidance</p>
                  <div className="form-grid">
                    {/* Required Fields */}
                    <div className="form-group">
                      <label>Full Name *</label>
                      <input
                        type="text"
                        value={professionalProfile.name}
                        onChange={(e) => handleProfessionalProfileChange('name', e.target.value)}
                        placeholder="Enter your full name"
                        className="form-input"
                      />
                    </div>
                    <div className="form-group">
                      <label>Place of Work/Organization *</label>
                      <input
                        type="text"
                        value={professionalProfile.workplace}
                        onChange={(e) => handleProfessionalProfileChange('workplace', e.target.value)}
                        placeholder="e.g., Microsoft, University of Lagos"
                        className="form-input"
                      />
                    </div>
                    <div className="form-group">
                      <label>Educational Background/Course of Study</label>
                      <input
                        type="text"
                        value={professionalProfile.background}
                        onChange={(e) => handleProfessionalProfileChange('background', e.target.value)}
                        placeholder="e.g., Computer Science, MBA, Medicine"
                        className="form-input"
                      />
                    </div>
                    <div className="form-group">
                      <label>Department</label>
                      <input
                        type="text"
                        value={professionalProfile.department}
                        onChange={(e) => handleProfessionalProfileChange('department', e.target.value)}
                        placeholder="e.g., Engineering, HR, Finance"
                        className="form-input"
                      />
                    </div>
                    <div className="form-group">
                      <label>Position/Role</label>
                      <input
                        type="text"
                        value={professionalProfile.position}
                        onChange={(e) => handleProfessionalProfileChange('position', e.target.value)}
                        placeholder="e.g., Software Engineer, Manager, Director"
                        className="form-input"
                      />
                    </div>
                    <div className="form-group">
                      <label>Professional Body</label>
                      <input
                        type="text"
                        value={professionalProfile.professionalBody}
                        onChange={(e) => handleProfessionalProfileChange('professionalBody', e.target.value)}
                        placeholder="e.g., IEEE, PMI, ICAN, NSE"
                        className="form-input"
                      />
                    </div>
                    <div className="form-group">
                      <label>Focus Mode *</label>
                      <select
                        value={professionalProfile.mode}
                        onChange={(e) => handleProfessionalProfileChange('mode', e.target.value)}
                        className="form-select"
                      >
                        <option value="">Select focus area</option>
                        {modeOptions.map((mode) => (
                          <option key={mode} value={mode}>{mode}</option>
                        ))}
                      </select>
                    </div>
                    
                    {/* Optional Enhanced Fields */}
                    <div className="form-group full-width">
                      <label>Career Goals & Aspirations (Optional)</label>
                      <textarea
                        value={professionalProfile.careerGoals || ''}
                        onChange={(e) => handleProfessionalProfileChange('careerGoals', e.target.value)}
                        placeholder="Where do you see yourself in 3-5 years? What are your professional aspirations?"
                        rows={2}
                        className="form-textarea"
                      />
                    </div>
                    
                    <div className="form-group full-width">
                      <label>Professional Strengths (Optional)</label>
                      <textarea
                        value={professionalProfile.strengths || ''}
                        onChange={(e) => handleProfessionalProfileChange('strengths', e.target.value)}
                        placeholder="What are your key skills, talents, and professional strengths?"
                        rows={2}
                        className="form-textarea"
                      />
                    </div>
                    
                    <div className="form-group full-width">
                      <label>Areas for Development (Optional)</label>
                      <textarea
                        value={professionalProfile.developmentAreas || ''}
                        onChange={(e) => handleProfessionalProfileChange('developmentAreas', e.target.value)}
                        placeholder="What skills or areas would you like to improve or develop?"
                        rows={2}
                        className="form-textarea"
                      />
                    </div>
                  </div>
                  <div className="form-actions">
                    <button onClick={handleSubmitProfessionalProfile} className="submit-button">
                      Start Professional Session
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {messages.length === 0 ? (
                    <div className="welcome-message">
                      <div className="welcome-icon">💼✨</div>
                      <h3>Welcome to Pro Mentor!</h3>
                      <p>I'm here to help you with <strong>{professionalProfile.mode}</strong>.</p>
                      <p>To get started, could you tell me about a specific challenge or goal you'd like to focus on today?</p>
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
                      <span className="typing-text">Analyzing your professional challenge...</span>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </>
              )}
            </div>

            {/* Input Section (Hidden when form is shown) */}
            {!showProfileForm && (
              <InputField
                value={input}
                onChange={setInput}
                onSubmit={handleSubmit}
                loading={isLoading}
                placeholder={`Tell me about your professional challenge or goal...`}
              />
            )}
          </div>
        </div>
      </div>
    </>
  );
};

export default ProMentor;