import React, {useState, useEffect, useRef} from 'react';
import {callOpenRouterApi} from '../../services/openrouterApi';
import {UserProfile, ChatMessage as ChatMessageType} from '../../types';
import {getIDDGuidePrompt} from '../../utils/prompts';
import {supabase} from '../../services/supabase';
import ChatMessage from '../common/ChatMessage';
import InputField from '../common/InputField';
import '../../styles/components/IDDGuide.css';
import {validateLaTeX} from '../../utils/mathUtils';

interface ChatSession {
  id: string;
  title: string;
  timestamp: Date;
  messages: ChatMessageType[];
}

interface StudentProfile {
  name: string;
  age: string;
  grade: string;
  diagnosis: string;
  communicationMode: string;
  readingLevel: string;
  mathLevel: string;
  strengths: string;
  challenges: string;
  interests: string;
}

interface IDDGuideProps {
  userProfile: UserProfile;
  sessionId?: string;
}

const IDDGuide: React.FC<IDDGuideProps> = ({userProfile, sessionId}) => {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessageType[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showStudentForm, setShowStudentForm] = useState(true);
  const [studentProfile, setStudentProfile] = useState<StudentProfile>({
    name: '',
    age: '',
    grade: '',
    diagnosis: '',
    communicationMode: '',
    readingLevel: '',
    mathLevel: '',
    strengths: '',
    challenges: '',
    interests: '',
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
  }, [messages, showStudentForm]);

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
          .eq('chat_type', 'idd-guide')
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
                chat_type: 'idd-guide',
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

  // Handle student profile changes
  const handleStudentProfileChange = (field: keyof StudentProfile, value: string) => {
    setStudentProfile((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  // Handle student profile submission
  const handleSubmitStudentProfile = async () => {
    if (!studentProfile.name.trim() || !studentProfile.age.trim() || !studentProfile.diagnosis.trim()) {
      setErrorMessage('Please fill in at least name, age, and diagnosis fields.');
      return;
    }
    setErrorMessage('');
    setShowStudentForm(false);

    // Create session in Supabase first
    try {
      const {data: {user}} = await supabase.auth.getUser();
      if (!user) {
        setErrorMessage('User not authenticated');
        return;
      }

      const sessionTitle = `IDD Guide for ${studentProfile.name}`;
      
      // Insert and get the returned session ID
      const {data: newSession, error: sessionError} = await supabase
        .from('chat_sessions')
        .insert({
          user_id: user.id,
          title: sessionTitle,
          chat_type: 'idd-guide',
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
        content: `Thank you for providing information about ${studentProfile.name}. I'm ready to help you create individualized lessons and curriculum. What would you like to focus on today?`,
        timestamp: new Date(),
        chat_type: 'idd-guide',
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

  // Handle editing student profile
  const handleEditStudentProfile = () => {
    setShowStudentForm(true);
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
      chat_type: 'idd-guide',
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
      const fullPrompt = getIDDGuidePrompt(userProfile, input, studentProfile);

      const response = await callOpenRouterApi(fullPrompt, userProfile);
      const finalResponse = validateLaTeX(response);

      const assistantMessage: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: finalResponse,
        timestamp: new Date(),
        chat_type: 'idd-guide',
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
    setShowStudentForm(true);
    setStudentProfile({
      name: '',
      age: '',
      grade: '',
      diagnosis: '',
      communicationMode: '',
      readingLevel: '',
      mathLevel: '',
      strengths: '',
      challenges: '',
      interests: '',
    });
    setErrorMessage('');
  };

  // Switch chat session
  const switchToSession = (sessionId: string) => {
    const session = sessions.find((s) => s.id === sessionId);
    if (session) {
      setCurrentSessionId(sessionId);
      setMessages(session.messages);
      setShowStudentForm(false);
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
          .idd-guide-wrapper {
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
          .morning-sky {
            width: 100%;
            height: 100%;
            background: linear-gradient(to bottom, #87CEEB, #E0F6FF);
          }
          .night-sky {
            width: 100%;
            height: 100%;
            background: linear-gradient(to bottom, #001f3f, #000);
          }
          .idd-guide-wrapper.light {
            color: black;
          }
          .idd-guide-wrapper.dark {
            color: white;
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
      <div className={`idd-guide-wrapper ${theme}`}>
        <div className="background-container">
          {theme === 'light' ? (
            <div className="morning-sky">
            </div>
          ) : (
            <div className="night-sky">
            </div>
          )}
        </div>
        {errorMessage && (
          <div className="error-message" style={{color: 'red', padding: '10px'}}>
            {errorMessage}
          </div>
        )}
        
        <div className="idd-guide-wrapper">
          {/* Sidebar */}
          <div className={`sidebar ${sidebarOpen ? 'open' : 'closed'}`}>
            <div className="sidebar-header">
              <div className="logo">🌟</div>
              {sidebarOpen && <span className="app-name">IDD Guide</span>}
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
                  ➕ New Chat
                </button>
                <div className="search-container">
                  <input
                    type="text"
                    placeholder="Search chats..."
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
                  <h1 className="chatbot-title">IDD GUIDE</h1>
                  <p className="chatbot-tagline">
                    <em>Personalized learning plans for students with intellectual and developmental disabilities</em>
                  </p>
                </div>
                {!showStudentForm && (
                  <div className="student-profile-header">
                    <div className="profile-summary">
                      <h3>Student: {studentProfile.name}</h3>
                      <p>{studentProfile.age} • {studentProfile.grade} • {studentProfile.diagnosis}</p>
                      <div className="profile-tags">
                        <span className="tag">Comm: {studentProfile.communicationMode || 'Not specified'}</span>
                        <span className="tag">Reading: {studentProfile.readingLevel || 'Not specified'}</span>
                        <span className="tag">Math: {studentProfile.mathLevel || 'Not specified'}</span>
                      </div>
                    </div>
                    <button onClick={handleEditStudentProfile} className="edit-profile-button">
                      Edit Profile
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Chat Messages or Student Profile Form */}
            <div className="chat-messages-container" ref={chatContainerRef}>
              {showStudentForm ? (
                <div className="student-profile-form">
                  <h2>Student Profile Information</h2>
                  <p className="form-subtitle">Please provide information about the student to create individualized lessons</p>
                  <div className="form-grid">
                    <div className="form-group">
                      <label>Student Name *</label>
                      <input
                        type="text"
                        value={studentProfile.name}
                        onChange={(e) => handleStudentProfileChange('name', e.target.value)}
                        placeholder="Enter student's name"
                        className="form-input"
                      />
                    </div>
                    <div className="form-group">
                      <label>Age *</label>
                      <input
                        type="text"
                        value={studentProfile.age}
                        onChange={(e) => handleStudentProfileChange('age', e.target.value)}
                        placeholder="e.g., 12 years"
                        className="form-input"
                      />
                    </div>
                    <div className="form-group">
                      <label>Grade Level</label>
                      <input
                        type="text"
                        value={studentProfile.grade}
                        onChange={(e) => handleStudentProfileChange('grade', e.target.value)}
                        placeholder="e.g., 5th grade"
                        className="form-input"
                      />
                    </div>
                    <div className="form-group">
                      <label>Diagnosis/Condition *</label>
                      <input
                        type="text"
                        value={studentProfile.diagnosis}
                        onChange={(e) => handleStudentProfileChange('diagnosis', e.target.value)}
                        placeholder="e.g., Autism Spectrum Disorder, Down Syndrome"
                        className="form-input"
                      />
                    </div>
                    <div className="form-group">
                      <label>Communication Mode</label>
                      <select
                        value={studentProfile.communicationMode}
                        onChange={(e) => handleStudentProfileChange('communicationMode', e.target.value)}
                        className="form-select"
                      >
                        <option value="">Select communication mode</option>
                        <option value="Verbal">Verbal</option>
                        <option value="Non-verbal">Non-verbal</option>
                        <option value="AAC Device">AAC Device</option>
                        <option value="Sign Language">Sign Language</option>
                        <option value="PECS">PECS (Picture Exchange)</option>
                        <option value="Mixed Modality">Mixed Modality</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Reading Level</label>
                      <select
                        value={studentProfile.readingLevel}
                        onChange={(e) => handleStudentProfileChange('readingLevel', e.target.value)}
                        className="form-select"
                      >
                        <option value="">Select reading level</option>
                        <option value="Pre-reader">Pre-reader</option>
                        <option value="Emergent Reader">Emergent Reader</option>
                        <option value="Early Reader">Early Reader</option>
                        <option value="Developing Reader">Developing Reader</option>
                        <option value="Fluent Reader">Fluent Reader</option>
                        <option value="Advanced Reader">Advanced Reader</option>
                      </select>
                    </div>
                    <div className="form-group">
                      <label>Math Level</label>
                      <select
                        value={studentProfile.mathLevel}
                        onChange={(e) => handleStudentProfileChange('mathLevel', e.target.value)}
                        className="form-select"
                      >
                        <option value="">Select math level</option>
                        <option value="Pre-math">Pre-math skills</option>
                        <option value="Number Recognition">Number Recognition</option>
                        <option value="Basic Counting">Basic Counting</option>
                        <option value="Simple Operations">Simple Operations (+-)</option>
                        <option value="Intermediate Math">Intermediate Math</option>
                        <option value="Advanced Math">Advanced Math</option>
                      </select>
                    </div>
                    <div className="form-group full-width">
                      <label>Strengths & Abilities</label>
                      <textarea
                        value={studentProfile.strengths}
                        onChange={(e) => handleStudentProfileChange('strengths', e.target.value)}
                        placeholder="What does the student do well? Special talents? Learning strengths?"
                        rows={3}
                        className="form-textarea"
                      />
                    </div>
                    <div className="form-group full-width">
                      <label>Challenges & Support Needs</label>
                      <textarea
                        value={studentProfile.challenges}
                        onChange={(e) => handleStudentProfileChange('challenges', e.target.value)}
                        placeholder="What areas need support? Behavioral challenges? Learning barriers?"
                        rows={3}
                        className="form-textarea"
                      />
                    </div>
                    <div className="form-group full-width">
                      <label>Interests & Motivators</label>
                      <textarea
                        value={studentProfile.interests}
                        onChange={(e) => handleStudentProfileChange('interests', e.target.value)}
                        placeholder="What does the student enjoy? Special interests? Motivational activities?"
                        rows={3}
                        className="form-textarea"
                      />
                    </div>
                  </div>
                  <div className="form-actions">
                    <button onClick={handleSubmitStudentProfile} className="submit-button">
                      Save Profile & Continue
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {messages.length === 0 ? (
                    <div className="welcome-message">
                      <div className="welcome-icon">🌟✨</div>
                      <h3>Welcome to IDD Guide!</h3>
                      <p>I'm here to help you create individualized lessons and curriculum for {studentProfile.name}.</p>
                      <p>What would you like to work on for {studentProfile.name} today?</p>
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
                      <span className="typing-text">Creating personalized plan...</span>
                    </div>
                  )}
                  <div ref={messagesEndRef} />
                </>
              )}
            </div>

            {/* Input Section (Hidden when form is shown) */}
            {!showStudentForm && (
              <InputField
                value={input}
                onChange={setInput}
                onSubmit={handleSubmit}
                loading={isLoading}
                placeholder={`What would you like to work on for ${studentProfile.name}?`}
              />
            )}
          </div>
        </div>
      </div>
    </>
  );
};

export default IDDGuide;