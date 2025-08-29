import React, { useState, useEffect, useRef, useCallback } from 'react';
import { callOpenRouterApi } from '../../services/openrouterApi';
import { UserProfile, ChatMessage as ChatMessageType } from '../../types';
import { getMathExplainerPrompt } from '../../utils/prompts';
import { supabase } from '../../services/supabase';
import ChatMessage from '../common/ChatMessage';
import { validateLaTeX } from '../../utils/mathUtils';
import { debounce } from 'lodash';
import '../../styles/components/MathExplainer.css';

interface ChatSession {
  id: string;
  title: string;
  timestamp: Date;
  messages: ChatMessageType[];
  isTemporary?: boolean;
}

interface MathExplainerProps {
  userProfile: UserProfile;
  sessionId?: string;
}

const MathExplainer: React.FC<MathExplainerProps> = ({ userProfile, sessionId }) => {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessageType[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [customAreaOfStudy, setCustomAreaOfStudy] = useState('');
  const [otherAreaOfStudy, setOtherAreaOfStudy] = useState('');
  const [solutionAttempt, setSolutionAttempt] = useState('');
  const [showSolutionInput, setShowSolutionInput] = useState(false);
  const [isReading, setIsReading] = useState(false);
  const [currentReadingId, setCurrentReadingId] = useState<string>('');
  const [sidebarOpen, setSidebarOpen] = useState(window.innerWidth > 768);
  const [searchQuery, setSearchQuery] = useState('');
  const [errorMessage, setErrorMessage] = useState<string>('');

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const speechSynthesisRef = useRef<SpeechSynthesisUtterance | null>(null);

  // Auto-scroll to latest message
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Load chat sessions from database on mount
  useEffect(() => {
    const loadSessions = async () => {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) {
        setErrorMessage('Failed to authenticate user. Please log in again.');
        return;
      }

      const { data, error } = await supabase
        .from('chat_sessions')
        .select('*')
        .eq('user_id', user.id)
        .eq('chat_type', 'math-explainer')
        .order('created_at', { ascending: false });

      if (error) {
        setErrorMessage('Error loading sessions: ' + error.message);
        console.error('Error loading sessions:', error);
        return;
      }

      const loadedSessions: ChatSession[] = await Promise.all(
        data.map(async (session) => {
          const { data: msgs, error: msgError } = await supabase
            .from('chat_messages')
            .select('*')
            .eq('session_id', session.id)
            .order('created_at', { ascending: true });

          if (msgError) {
            setErrorMessage('Error loading messages for session ' + session.id + ': ' + msgError.message);
            console.error('Error loading messages:', msgError);
          }

          return {
            id: session.id,
            title: session.title,
            timestamp: new Date(session.created_at),
            messages: msgs?.map(msg => ({
              id: msg.id?.toString() || Date.now().toString(),
              role: msg.role,
              content: msg.content,
              timestamp: new Date(msg.created_at),
              chat_type: 'math-explainer',
            })) || [],
            isTemporary: false,
          };
        })
      );

      setSessions(loadedSessions);

      if (loadedSessions.length > 0) {
        const initialSession = sessionId 
          ? loadedSessions.find(s => s.id === sessionId) || loadedSessions[0]
          : loadedSessions[0];
        setCurrentSessionId(initialSession.id);
        setMessages(initialSession.messages);
      } else {
        const tempSession: ChatSession = {
          id: `temp-${Date.now()}`,
          title: 'New Math Explainer Chat',
          timestamp: new Date(),
          messages: [],
          isTemporary: true,
        };
        setSessions([tempSession]);
        setCurrentSessionId(tempSession.id);
        setMessages([]);
      }
    };

    loadSessions();

    // Clean up speech synthesis on component unmount
    return () => {
      if (speechSynthesisRef.current) {
        window.speechSynthesis.cancel();
      }
    };
  }, [sessionId]);

  // Generate chat title from first message
  const generateChatTitle = (firstMessage: string): string => {
    const words = firstMessage.trim().split(' ').slice(0, 6);
    return words.join(' ') + (words.length < firstMessage.split(' ').length ? '...' : '');
  };

  // Save chat session to database
  const saveChatSession = async (session: ChatSession) => {
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      setErrorMessage('Failed to authenticate user. Please log in again.');
      return null;
    }

    const { data, error } = await supabase
      .from('chat_sessions')
      .insert({
        user_id: user.id,
        title: session.title,
        chat_type: 'math-explainer',
        created_at: session.timestamp.toISOString(),
      })
      .select()
      .single();

    if (error) {
      setErrorMessage('Error creating chat session: ' + error.message);
      console.error('Error creating chat session:', error);
      return null;
    }

    return { ...session, id: data.id, isTemporary: false };
  };

  // Save chat message to database
  const saveChatMessage = async (sessionId: string, role: 'user' | 'assistant', content: string) => {
    if (!sessionId) {
      setErrorMessage('No active session. Please start a new chat.');
      return null;
    }

    const { data, error } = await supabase
      .from('chat_messages')
      .insert({
        session_id: sessionId,
        role,
        content,
        created_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (error) {
      setErrorMessage('Error saving message: ' + error.message);
      console.error('Error saving message:', error);
      return null;
    }

    return data;
  };

  // Update chat title in database and local state
  const updateChatTitle = async (sessionId: string, newTitle: string) => {
    if (!sessionId) return;

    const { error } = await supabase
      .from('chat_sessions')
      .update({ title: newTitle })
      .eq('id', sessionId);

    if (error) {
      setErrorMessage('Error updating title: ' + error.message);
      console.error('Error updating title:', error);
      return;
    }

    setSessions(prev => prev.map(session => 
      session.id === sessionId 
        ? { ...session, title: newTitle }
        : session
    ));
  };

  // Get effective area of study
  const getEffectiveAreaOfStudy = () => {
    if (customAreaOfStudy === 'Other' && otherAreaOfStudy.trim()) {
      return otherAreaOfStudy.trim();
    }
    return customAreaOfStudy || userProfile.area_of_study;
  };

  // Clean text for TTS
  const createSpeechFriendlyText = (content: string): string => {
    let speechText = content
      .replace(/#{1,6}\s/g, '') // Remove headings
      .replace(/\*\*(.*?)\*\*/g, '$1') // Remove bold
      .replace(/\*(.*?)\*/g, '$1') // Remove italics
      .replace(/`(.*?)`/g, '$1') // Remove inline code
      .replace(/```[\s\S]*?```/g, 'code example') // Replace code blocks
      .replace(/\\\(([^)]+)\\\)/g, '$1') // Remove LaTeX inline
      .replace(/\\\[([^\]]+)\\\]/g, '$1') // Remove LaTeX display
      .replace(/\$\$([^$]+)\$\$/g, '$1') // Remove LaTeX
      .replace(/\$([^$]+)\$/g, '$1'); // Remove LaTeX inline

    speechText = speechText
      .replace(/\./g, '. ')
      .replace(/\?/g, '? ')
      .replace(/\!/g, '! ')
      .replace(/\n/g, '. ')
      .replace(/\s+/g, ' ');

    return speechText.trim();
  };

  // Text-to-Speech functionality
  const readAloud = (content: string, messageId: string) => {
    if (isReading && currentReadingId === messageId) {
      window.speechSynthesis.cancel();
      setIsReading(false);
      setCurrentReadingId('');
      return;
    }

    if (window.speechSynthesis.speaking) {
      window.speechSynthesis.cancel();
    }

    const speechText = createSpeechFriendlyText(content);
    const utterance = new SpeechSynthesisUtterance(speechText);

    const voices = window.speechSynthesis.getVoices();
    const femaleVoice = voices.find(
      voice =>
        voice.name.toLowerCase().includes('female') ||
        voice.name.toLowerCase().includes('zira') ||
        voice.name.toLowerCase().includes('samantha')
    );

    if (femaleVoice) {
      utterance.voice = femaleVoice;
    }

    utterance.rate = 0.9;
    utterance.pitch = 1.1;
    utterance.volume = 1;
    utterance.lang = 'en-US';

    utterance.onstart = () => {
      setIsReading(true);
      setCurrentReadingId(messageId);
    };
    utterance.onend = () => {
      setIsReading(false);
      setCurrentReadingId('');
    };
    utterance.onerror = () => {
      setIsReading(false);
      setCurrentReadingId('');
    };

    speechSynthesisRef.current = utterance;
    window.speechSynthesis.speak(utterance);
  };

  // Handle message submission
  const handleSubmit = async () => {
    if (!input.trim() || isLoading) return;

    setIsLoading(true);
    setErrorMessage('');

    const userMessageContent = showSolutionInput && solutionAttempt.trim()
      ? `Math Problem: ${input}\nMy Attempt: ${solutionAttempt}`
      : input;

    const userMessage: ChatMessageType = {
      id: Date.now().toString(),
      role: 'user',
      content: userMessageContent,
      timestamp: new Date(),
      chat_type: 'math-explainer',
    };

    let newSessionId = currentSessionId;
    let isNewSession = messages.length === 0 && sessions.find(s => s.id === currentSessionId)?.isTemporary;

    if (isNewSession) {
      const tempSession = sessions.find(s => s.id === currentSessionId);
      if (tempSession) {
        const savedSession = await saveChatSession(tempSession);
        if (!savedSession) {
          setMessages(messages);
          setIsLoading(false);
          return;
        }
        newSessionId = savedSession.id;
        setSessions(prev => prev.map(s => s.id === currentSessionId ? savedSession : s));
        setCurrentSessionId(newSessionId);
      }
    }

    const newMessages = [...messages, userMessage];
    setMessages(newMessages);

    if (messages.length === 0) {
      const title = generateChatTitle(input);
      await updateChatTitle(newSessionId, title);
    }

    setSessions(prev => prev.map(session => 
      session.id === currentSessionId 
        ? { ...session, messages: newMessages }
        : session
    ));

    const savedMessage = await saveChatMessage(newSessionId, 'user', userMessageContent);
    if (!savedMessage) {
      setMessages(messages);
      setIsLoading(false);
      return;
    }

    try {
      const effectiveAreaOfStudy = getEffectiveAreaOfStudy();
      const fullPrompt = getMathExplainerPrompt(userProfile, input, solutionAttempt, effectiveAreaOfStudy);

      const systemMessage = `You are a Math Explainer AI. Format your responses using Markdown:
- Use clear step-by-step explanations
- Use LaTeX (wrapped in $) for mathematical expressions
- Include real-world applications from ${userProfile.country}, ${userProfile.state}
- Provide a practice problem at the end
- Use tables for comparisons when helpful

Structure your response with:
1. Step-by-step solution
2. Real-world application example
3. Common mistakes to avoid
4. A practice problem for the student to solve

Always use proper mathematical notation and clear explanations.`;

      const response = await callOpenRouterApi(fullPrompt, userProfile, systemMessage);
      const finalResponse = validateLaTeX(response);

      const assistantMessage: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: finalResponse,
        timestamp: new Date(),
        chat_type: 'math-explainer',
      };

      const updatedMessages = [...newMessages, assistantMessage];
      setMessages(updatedMessages);

      setSessions(prev => prev.map(session => 
        session.id === newSessionId 
          ? { ...session, messages: updatedMessages }
          : session
      ));

      const savedAssistantMessage = await saveChatMessage(newSessionId, 'assistant', finalResponse);
      if (!savedAssistantMessage) {
        setMessages(newMessages);
      }
    } catch (error) {
      console.error('Error:', error);
      const errorMessage: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: 'Sorry, I encountered an error while processing your request. Please try again in a moment. If this persists, check your API key configuration.',
        timestamp: new Date(),
        chat_type: 'math-explainer',
      };
      const updatedMessages = [...newMessages, errorMessage];
      setMessages(updatedMessages);

      setSessions(prev => prev.map(session => 
        session.id === newSessionId 
          ? { ...session, messages: updatedMessages }
          : session
      ));

      await saveChatMessage(newSessionId, 'assistant', errorMessage.content);
    } finally {
      setInput('');
      setSolutionAttempt('');
      setShowSolutionInput(false);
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

  // Create new chat session (debounced)
  const createNewChat = useCallback(
    debounce(async () => {
      const tempSession: ChatSession = {
        id: `temp-${Date.now()}`,
        title: 'New Math Explainer Chat',
        timestamp: new Date(),
        messages: [],
        isTemporary: true,
      };

      setSessions(prev => [tempSession, ...prev]);
      setCurrentSessionId(tempSession.id);
      setMessages([]);
      setCustomAreaOfStudy('');
      setOtherAreaOfStudy('');
      setSolutionAttempt('');
      setShowSolutionInput(false);
      setErrorMessage('');
    }, 300),
    []
  );

  // Switch chat session
  const switchToSession = (sessionId: string) => {
    const session = sessions.find(s => s.id === sessionId);
    if (session) {
      setCurrentSessionId(sessionId);
      setMessages(session.messages);
      setErrorMessage('');
    }
  };

  // Delete chat session
  const deleteSession = async (sessionId: string) => {
    const session = sessions.find(s => s.id === sessionId);
    if (session?.isTemporary) {
      setSessions(prev => prev.filter(s => s.id !== sessionId));
    } else {
      const { error: msgError } = await supabase
        .from('chat_messages')
        .delete()
        .eq('session_id', sessionId);

      if (msgError) {
        setErrorMessage('Error deleting messages: ' + msgError.message);
        console.error('Error deleting messages:', msgError);
      }

      const { error } = await supabase
        .from('chat_sessions')
        .delete()
        .eq('id', sessionId);

      if (error) {
        setErrorMessage('Error deleting session: ' + error.message);
        console.error('Error deleting session:', error);
      }

      setSessions(prev => prev.filter(s => s.id !== sessionId));
    }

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
    <div className="math-explainer-wrapper">
      {errorMessage && (
        <div className="error-message" style={{ color: 'red', padding: '10px' }}>
          {errorMessage}
        </div>
      )}
      <div className={`sidebar ${sidebarOpen ? 'open' : 'closed'}`}>
        <div className="sidebar-header">
          <div className="logo">∫</div>
          {sidebarOpen && <span className="app-name">Math Explainer</span>}
        </div>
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
              {filteredSessions.map(session => (
                <div
                  key={session.id}
                  className={`chat-session-item ${currentSessionId === session.id ? 'active' : ''}`}
                  onClick={() => switchToSession(session.id)}
                >
                  <div className="session-title">{session.title}{session.isTemporary && ' (Unsaved)'}</div>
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

      <div className="main-content">
        <div className="chatbot-header">
          <button
            className="sidebar-toggle"
            onClick={() => setSidebarOpen(!sidebarOpen)}
          >
            {sidebarOpen ? '◀' : '▶'}
          </button>
          <div className="header-content">
            <div className="header-title-container">
              <h1 className="chatbot-title">MATH EXPLAINER</h1>
              <p className="chatbot-tagline">
                <em>Step-by-step math solutions with real-world applications</em>
              </p>
            </div>
            <div className="study-focus-header">
              <label className="study-focus-label">Mathematics Focus Area:</label>
              <div className="study-focus-controls">
                <select
                  value={customAreaOfStudy}
                  onChange={e => setCustomAreaOfStudy(e.target.value)}
                  disabled={isLoading}
                  className="study-focus-select"
                >
                  <option value="">General Mathematics</option>
                  <option value="Algebra">Algebra</option>
                  <option value="Geometry">Geometry</option>
                  <option value="Calculus">Calculus</option>
                  <option value="Statistics">Statistics</option>
                  <option value="Trigonometry">Trigonometry</option>
                  <option value="Discrete Math">Discrete Math</option>
                  <option value="Number Theory">Number Theory</option>
                  <option value="Linear Algebra">Linear Algebra</option>
                  <option value="Differential Equations">Differential Equations</option>
                  <option value="Other">Other (specify below)</option>
                </select>
                {customAreaOfStudy === 'Other' && (
                  <input
                    type="text"
                    placeholder="Specify math area"
                    value={otherAreaOfStudy}
                    onChange={e => setOtherAreaOfStudy(e.target.value)}
                    disabled={isLoading}
                    className="other-area-input"
                  />
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="chat-messages-container" ref={chatContainerRef}>
          {messages.length === 0 ? (
            <div className="welcome-message">
              <div className="welcome-icon">∫✨</div>
              <h3>Welcome to Math Explainer!</h3>
              <p>I'm here to help you understand mathematics through step-by-step explanations, real-world applications, and interactive practice.</p>
              <div className="features-list">
                <h4>What I can help with:</h4>
                <ul>
                  <li>Step-by-step problem solving</li>
                  <li>Real-world applications of math concepts</li>
                  <li>Common mistake identification</li>
                  <li>Practice problems with solutions</li>
                  <li>Audio explanations (click the 🔊 button)</li>
                </ul>
              </div>
              <p>Enter a math problem below to get started!</p>
            </div>
          ) : (
            messages.map(message => (
              <div key={message.id} className="message-wrapper">
                <ChatMessage message={message} />
                {message.role === 'assistant' && (
                  <button
                    className={`tts-button ${currentReadingId === message.id ? 'speaking' : ''}`}
                    onClick={() => readAloud(message.content, message.id)}
                    title={isReading && currentReadingId === message.id ? 'Stop reading' : 'Read aloud'}
                  >
                    {isReading && currentReadingId === message.id ? '⏹️' : '🔊'}
                  </button>
                )}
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
              <span className="typing-text">Solving your math problem...</span>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        <div className="input-section">
          {!showSolutionInput ? (
            <button
              onClick={() => setShowSolutionInput(true)}
              disabled={isLoading}
              className="toggle-solution-btn"
            >
              + Add my solution attempt
            </button>
          ) : (
            <div className="solution-input-section">
              <label className="solution-label">Your Solution Attempt (optional):</label>
              <textarea
                value={solutionAttempt}
                onChange={e => setSolutionAttempt(e.target.value)}
                placeholder="Show your work or where you're stuck..."
                disabled={isLoading}
                rows={3}
                className="solution-textarea"
              />
              <button
                onClick={() => setShowSolutionInput(false)}
                disabled={isLoading}
                className="toggle-solution-btn"
              >
                − Remove attempt
              </button>
            </div>
          )}
          <div className="input-container">
            <textarea
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="Enter your math problem or equation..."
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
      </div>
    </div>
  );
};

export default MathExplainer;