import React, { useState, useEffect, useRef } from 'react';
import { callOpenRouterApi } from '../../services/openrouterApi';
import { UserProfile, ChatMessage as ChatMessageType } from '../../types';
import { getIDDGuidePrompt } from '../../utils/prompts';
import { supabase } from '../../services/supabase';
import ChatMessage from '../common/ChatMessage';
import '../../styles/components/IDDGuide.css';
import { validateLaTeX } from '../../utils/mathUtils';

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

const IDDGuide: React.FC<IDDGuideProps> = ({ userProfile, sessionId }) => {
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
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, showStudentForm]);

  // Initialize chat session
  useEffect(() => {
    const initializeChatSession = async () => {
      const newSessionId = Date.now().toString();
      setCurrentSessionId(newSessionId);

      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return;

        const { error } = await supabase
          .from('chat_sessions')
          .insert({
            user_id: user.id,
            title: 'IDD Guide Chat',
            chat_type: 'idd-guide',
          });

        if (error) throw error;

        setSessions(prev => [
          {
            id: newSessionId,
            title: 'IDD Guide Chat',
            timestamp: new Date(),
            messages: [],
          },
          ...prev,
        ]);
      } catch (error) {
        console.error('Error creating chat session:', error);
        setErrorMessage('Error creating chat session. Please try again.');
      }
    };

    if (!sessionId && !currentSessionId) {
      initializeChatSession();
    }
  }, [sessionId, currentSessionId]);

  // Toggle theme
  const toggleTheme = () => {
    setTheme(prevTheme => prevTheme === 'light' ? 'dark' : 'light');
  };

  // Generate chat title from first message
  const generateChatTitle = (firstMessage: string): string => {
    const words = firstMessage.trim().split(' ').slice(0, 6);
    return words.join(' ') + (words.length < firstMessage.split(' ').length ? '...' : '');
  };

  // Save chat message to database
  const saveChatMessage = async (role: 'user' | 'assistant', content: string) => {
    if (!currentSessionId) return;

    const { error } = await supabase
      .from('chat_messages')
      .insert({
        session_id: currentSessionId,
        role,
        content,
        created_at: new Date().toISOString(),
      });

    if (error) {
      console.error('Error saving message:', error);
      setErrorMessage('Error saving message. Please try again.');
    }
  };

  // Handle student profile changes
  const handleStudentProfileChange = (field: keyof StudentProfile, value: string) => {
    setStudentProfile(prev => ({
      ...prev,
      [field]: value,
    }));
  };

  // Handle student profile submission
  const handleSubmitStudentProfile = () => {
    if (!studentProfile.name.trim() || !studentProfile.age.trim() || !studentProfile.diagnosis.trim()) {
      setErrorMessage('Please fill in at least name, age, and diagnosis fields.');
      return;
    }
    setErrorMessage('');
    setShowStudentForm(false);

    const welcomeMessage: ChatMessageType = {
      id: Date.now().toString(),
      role: 'assistant',
      content: `Thank you for providing information about ${studentProfile.name}. I'm ready to help you create individualized lessons and curriculum. What would you like to focus on today?`,
      timestamp: new Date(),
      chat_type: 'idd-guide',
    };

    setMessages(prev => [...prev, welcomeMessage]);
    saveChatMessage('assistant', welcomeMessage.content);

    // Update session title
    setSessions(prev =>
      prev.map(session =>
        session.id === currentSessionId
          ? { ...session, title: `IDD Guide for ${studentProfile.name}`, messages: [...messages, welcomeMessage] }
          : session
      )
    );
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

    if (messages.length === 0) {
      const title = generateChatTitle(input);
      setSessions(prev =>
        prev.map(session =>
          session.id === currentSessionId ? { ...session, title, messages: newMessages } : session
        )
      );
    }

    await saveChatMessage('user', input);

    try {
      const fullPrompt = getIDDGuidePrompt(userProfile, input, studentProfile);

      const systemMessage = `You are an IDD (Intellectual and Developmental Disabilities) Guide AI. Format your responses using Markdown:
- Use clear, structured recommendations
- Use bullet points for strategies and accommodations
- Use tables for goal setting and progress tracking
- Provide practical, actionable advice
- Include differentiated instruction strategies
- Suggest multi-sensory learning approaches
- Recommend assistive technology when appropriate

Focus on creating individualized, accessible learning experiences that respect the student's dignity and potential.`;

      const response = await callOpenRouterApi(fullPrompt, userProfile, systemMessage);
      const finalResponse = validateLaTeX(response);

      const assistantMessage: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: finalResponse,
        timestamp: new Date(),
        chat_type: 'idd-guide',
      };

      setMessages(prev => [...prev, assistantMessage]);
      await saveChatMessage('assistant', finalResponse);
    } catch (error) {
      console.error('Error:', error);
      setErrorMessage('Sorry, I encountered an error while processing your request. Please try again in a moment. If this persists, check your API key configuration.');
    } finally {
      setInput('');
      setIsLoading(false);
    }
  };

  // Handle key press
  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  // Create new chat session
  const createNewChat = () => {
    const newSession: ChatSession = {
      id: Date.now().toString(),
      title: 'New IDD Guide Chat',
      timestamp: new Date(),
      messages: [],
    };

    setSessions(prev => [newSession, ...prev]);
    setCurrentSessionId(newSession.id);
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
    const session = sessions.find(s => s.id === sessionId);
    if (session) {
      setCurrentSessionId(sessionId);
      setMessages(session.messages);
      setShowStudentForm(false); // Assume existing sessions have a profile
      setErrorMessage('');
    }
  };

  // Delete chat session
  const deleteSession = (sessionId: string) => {
    setSessions(prev => prev.filter(s => s.id !== sessionId));
    if (currentSessionId === sessionId) {
      const remainingSessions = sessions.filter(s => s.id !== sessionId);
      if (remainingSessions.length > 0) {
        switchToSession(remainingSessions[0].id);
      } else {
        createNewChat();
      }
    }
  };

  // Filter sessions based on search
  const filteredSessions = sessions.filter(session =>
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
            padding: 10px 0;
          }
          .main-content {
            background: transparent;
          }
          .sidebar {
            background: rgba(0, 0, 0, 0.5);
          }
          .theme-toggle {
            margin-top: 10px;
            text-align: center;
          }
          .theme-toggle button {
            padding: 5px 10px;
            cursor: pointer;
          }
        `}
      </style>
      <div className={`confusion-solver-wrapper ${theme}`}>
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
          <div className="error-message" style={{ color: 'red', padding: '10px' }}>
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
              <>
                <button className="new-chat-btn" onClick={createNewChat}>
                  ➕ New Chat
                </button>
                <div className="theme-toggle">
                  <button onClick={toggleTheme}>
                    {theme === 'light' ? '🌙' : '☀️'}
                  </button>
                </div>
                <div className="search-container">
                  <input
                    type="text"
                    placeholder="Search chats..."
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    className="search-input"
                  />
                </div>
                <div className="chat-history">
                  {filteredSessions.map(session => (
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
                        onClick={e => {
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
                        onChange={e => handleStudentProfileChange('name', e.target.value)}
                        placeholder="Enter student's name"
                        className="form-input"
                      />
                    </div>
                    <div className="form-group">
                      <label>Age *</label>
                      <input
                        type="text"
                        value={studentProfile.age}
                        onChange={e => handleStudentProfileChange('age', e.target.value)}
                        placeholder="e.g., 12 years"
                        className="form-input"
                      />
                    </div>
                    <div className="form-group">
                      <label>Grade Level</label>
                      <input
                        type="text"
                        value={studentProfile.grade}
                        onChange={e => handleStudentProfileChange('grade', e.target.value)}
                        placeholder="e.g., 5th grade"
                        className="form-input"
                      />
                    </div>
                    <div className="form-group">
                      <label>Diagnosis/Condition *</label>
                      <input
                        type="text"
                        value={studentProfile.diagnosis}
                        onChange={e => handleStudentProfileChange('diagnosis', e.target.value)}
                        placeholder="e.g., Autism Spectrum Disorder, Down Syndrome"
                        className="form-input"
                      />
                    </div>
                    <div className="form-group">
                      <label>Communication Mode</label>
                      <select
                        value={studentProfile.communicationMode}
                        onChange={e => handleStudentProfileChange('communicationMode', e.target.value)}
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
                        onChange={e => handleStudentProfileChange('readingLevel', e.target.value)}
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
                        onChange={e => handleStudentProfileChange('mathLevel', e.target.value)}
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
                        onChange={e => handleStudentProfileChange('strengths', e.target.value)}
                        placeholder="What does the student do well? Special talents? Learning strengths?"
                        rows={3}
                        className="form-textarea"
                      />
                    </div>
                    <div className="form-group full-width">
                      <label>Challenges & Support Needs</label>
                      <textarea
                        value={studentProfile.challenges}
                        onChange={e => handleStudentProfileChange('challenges', e.target.value)}
                        placeholder="What areas need support? Behavioral challenges? Learning barriers?"
                        rows={3}
                        className="form-textarea"
                      />
                    </div>
                    <div className="form-group full-width">
                      <label>Interests & Motivators</label>
                      <textarea
                        value={studentProfile.interests}
                        onChange={e => handleStudentProfileChange('interests', e.target.value)}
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
                      <div className="features-list">
                        <h4>I can help you with:</h4>
                        <ul>
                          <li>Individualized Education Plan (IEP) development</li>
                          <li>Differentiated instruction strategies</li>
                          <li>Multi-sensory learning activities</li>
                          <li>Behavior support plans</li>
                          <li>Assessment accommodations</li>
                          <li>Progress monitoring tools</li>
                          <li>Transition planning</li>
                        </ul>
                      </div>
                      <p>What would you like to work on for {studentProfile.name} today?</p>
                    </div>
                  ) : (
                    messages.map(message => (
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
              <div className="input-section">
                <div className="input-container">
                  <textarea
                    value={input}
                    onChange={e => setInput(e.target.value)}
                    onKeyPress={handleKeyPress}
                    placeholder={`What would you like to work on for ${studentProfile.name}?`}
                    disabled={isLoading}
                    className="chat-input"
                    rows={1}
                  />
                  <button
                    onClick={handleSubmit}
                    disabled={isLoading || !input.trim()}
                    className="send-button"
                  >
                    {isLoading ? '⏳' : '🚀'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  );
};

export default IDDGuide;