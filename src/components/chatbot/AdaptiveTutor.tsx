import React, { useState, useEffect, useRef, useCallback } from 'react';
import { callOpenRouterApi } from '../../services/openrouterApi';
import { UserProfile, ChatMessage as ChatMessageType } from '../../types';
import { getAdaptiveTutorPrompt } from '../../utils/prompts';
import { supabase } from '../../services/supabase';
import ChatMessage from '../common/ChatMessage';
import { validateLaTeX } from '../../utils/mathUtils';
import { debounce } from 'lodash';
import '../../styles/components/AdaptiveTutor.css';

interface ChatSession {
  id: string;
  title: string;
  timestamp: Date;
  messages: ChatMessageType[];
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  isTemporary?: boolean;
}

interface AdaptiveTutorProps {
  userProfile: UserProfile;
  sessionId?: string;
}

const AdaptiveTutor: React.FC<AdaptiveTutorProps> = ({ userProfile, sessionId }) => {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessageType[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [customAreaOfStudy, setCustomAreaOfStudy] = useState('');
  const [otherAreaOfStudy, setOtherAreaOfStudy] = useState('');
  const [difficulty, setDifficulty] = useState<'beginner' | 'intermediate' | 'advanced'>('intermediate');
  const [sidebarOpen, setSidebarOpen] = useState(window.innerWidth > 768);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [currentSpeakingId, setCurrentSpeakingId] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string>('');

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);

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
        .eq('chat_type', 'adaptive-tutor')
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
              chat_type: 'adaptive-tutor',
            })) || [],
            difficulty: session.difficulty || 'intermediate',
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
        setDifficulty(initialSession.difficulty);
      } else {
        const tempSession: ChatSession = {
          id: `temp-${Date.now()}`,
          title: 'New Adaptive Tutor Chat',
          timestamp: new Date(),
          messages: [],
          difficulty: 'intermediate',
          isTemporary: true,
        };
        setSessions([tempSession]);
        setCurrentSessionId(tempSession.id);
        setMessages([]);
        setDifficulty('intermediate');
      }
    };

    loadSessions();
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
        chat_type: 'adaptive-tutor',
        created_at: session.timestamp.toISOString(),
        difficulty: session.difficulty,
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

  // Get learning history
  const getLearningHistory = () => {
    const recentMessages = messages.slice(-10);
    return recentMessages.map(msg => `${msg.role}: ${msg.content.substring(0, 100)}...`).join('\n');
  };

  // Clean text for TTS
  const cleanTextForSpeech = (content: string): string => {
    let cleaned = content;
    cleaned = cleaned.replace(/\*\*(.*?)\*\*/g, '$1');
    cleaned = cleaned.replace(/\*(.*?)\*/g, '$1');
    cleaned = cleaned.replace(/`(.*?)`/g, '$1');
    cleaned = cleaned.replace(/#{1,6}\s*/g, '');
    cleaned = cleaned.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
    cleaned = cleaned.replace(/\$\$(.*?)\$\$/g, 'mathematical expression');
    cleaned = cleaned.replace(/\$(.*?)\$/g, 'mathematical expression');
    cleaned = cleaned.replace(/\\[a-zA-Z]+\{[^}]*\}/g, 'mathematical expression');
    cleaned = cleaned.replace(/\s+/g, ' ').trim();
    return cleaned;
  };

  // Text-to-Speech functionality
  const speakText = (text: string, messageId: string) => {
    if (isSpeaking) {
      speechSynthesis.cancel();
      setIsSpeaking(false);
      setCurrentSpeakingId('');
      return;
    }

    const cleanText = cleanTextForSpeech(text);
    const utterance = new SpeechSynthesisUtterance(cleanText);
    const voices = speechSynthesis.getVoices();
    const femaleVoice = voices.find(voice => 
      voice.name.toLowerCase().includes('female') || 
      voice.name.toLowerCase().includes('zira') ||
      voice.name.toLowerCase().includes('samantha')
    );
    
    if (femaleVoice) {
      utterance.voice = femaleVoice;
    }

    utterance.rate = 0.9;
    utterance.pitch = 1.1;

    utterance.onstart = () => {
      setIsSpeaking(true);
      setCurrentSpeakingId(messageId);
    };

    utterance.onend = () => {
      setIsSpeaking(false);
      setCurrentSpeakingId('');
    };

    utterance.onerror = () => {
      setIsSpeaking(false);
      setCurrentSpeakingId('');
    };

    speechSynthesis.speak(utterance);
  };

  // Handle difficulty change
  const handleDifficultyChange = async (newDifficulty: 'beginner' | 'intermediate' | 'advanced') => {
    setDifficulty(newDifficulty);

    const session = sessions.find(s => s.id === currentSessionId);
    if (session && !session.isTemporary) {
      const { error } = await supabase
        .from('chat_sessions')
        .update({ difficulty: newDifficulty })
        .eq('id', currentSessionId);

      if (error) {
        setErrorMessage('Error updating difficulty: ' + error.message);
        console.error('Error updating difficulty:', error);
        return;
      }
    }

    setSessions(prev => prev.map(session => 
      session.id === currentSessionId 
        ? { ...session, difficulty: newDifficulty }
        : session
    ));

    if (messages.length > 0) {
      const difficultyMessage: ChatMessageType = {
        id: Date.now().toString(),
        role: 'assistant',
        content: `**Difficulty level adjusted to ${newDifficulty}.** I'll adapt my explanations to match this level moving forward.`,
        timestamp: new Date(),
        chat_type: 'adaptive-tutor',
      };

      setMessages(prev => [...prev, difficultyMessage]);
      if (!session?.isTemporary) {
        await saveChatMessage(currentSessionId, 'assistant', difficultyMessage.content);
      }
    }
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
      chat_type: 'adaptive-tutor',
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

    const savedMessage = await saveChatMessage(newSessionId, 'user', input);
    if (!savedMessage) {
      setMessages(messages);
      setIsLoading(false);
      return;
    }

    try {
      const effectiveAreaOfStudy = getEffectiveAreaOfStudy();
      const learningHistory = getLearningHistory();
      const fullPrompt = getAdaptiveTutorPrompt(userProfile, input, difficulty, learningHistory, effectiveAreaOfStudy);

      const systemMessage = `You are an Adaptive Tutor AI. Format your responses using Markdown for better readability:
- Use headings for main sections (## Heading)
- Use bullet points for key concepts
- Use **bold** for important terms
- Use code blocks for programming examples
- Use LaTeX (wrapped in $) for mathematical expressions
- Use tables for comparative information

Adapt your teaching style to the student's level (${difficulty}):
- Beginner: Simple language, basic concepts, many examples, encouraging tone
- Intermediate: More detail, some technical terms, practical applications
- Advanced: Technical depth, theoretical foundations, critical analysis

Always assess understanding and offer to adjust difficulty if needed.`;

      const response = await callOpenRouterApi(fullPrompt, userProfile, systemMessage);
      const finalResponse = validateLaTeX(response);

      const assistantMessage: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: finalResponse,
        timestamp: new Date(),
        chat_type: 'adaptive-tutor',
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
        chat_type: 'adaptive-tutor',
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
        title: 'New Adaptive Tutor Chat',
        timestamp: new Date(),
        messages: [],
        difficulty: 'intermediate',
        isTemporary: true,
      };

      setSessions(prev => [tempSession, ...prev]);
      setCurrentSessionId(tempSession.id);
      setMessages([]);
      setDifficulty('intermediate');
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
      setDifficulty(session.difficulty);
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
    <div className="adaptive-tutor-wrapper">
      {errorMessage && (
        <div className="error-message" style={{ color: 'red', padding: '10px' }}>
          {errorMessage}
        </div>
      )}
      <div className={`sidebar ${sidebarOpen ? 'open' : 'closed'}`}>
        <div className="sidebar-header">
          <div className="logo">🎯</div>
          {sidebarOpen && <span className="app-name">Adaptive Tutor</span>}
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
              {filteredSessions.map((session) => (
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
                    <span className={`difficulty-badge ${session.difficulty}`}>
                      {session.difficulty}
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
              <h1 className="chatbot-title">ADAPTIVE TUTOR</h1>
              <p className="chatbot-tagline">
                <em>Personalized learning that adapts to your level and pace</em>
              </p>
            </div>

            <div className="study-focus-header">
              <label className="study-focus-label">Area of Study:</label>
              <div className="study-focus-controls">
                <select
                  value={customAreaOfStudy}
                  onChange={(e) => setCustomAreaOfStudy(e.target.value)}
                  disabled={isLoading}
                  className="study-focus-select"
                >
                  <option value="">Use my profile ({userProfile.area_of_study})</option>
                  <option value="Mathematics">Mathematics</option>
                  <option value="Physics">Physics</option>
                  <option value="Chemistry">Chemistry</option>
                  <option value="Biology">Biology</option>
                  <option value="Computer Science">Computer Science</option>
                  <option value="Engineering">Engineering</option>
                  <option value="Economics">Economics</option>
                  <option value="Psychology">Psychology</option>
                  <option value="Literature">Literature</option>
                  <option value="History">History</option>
                  <option value="Philosophy">Philosophy</option>
                  <option value="Other">Other (specify below)</option>
                </select>
                
                {customAreaOfStudy === 'Other' && (
                  <input
                    type="text"
                    placeholder="Specify area of study"
                    value={otherAreaOfStudy}
                    onChange={(e) => setOtherAreaOfStudy(e.target.value)}
                    disabled={isLoading}
                    className="other-area-input"
                  />
                )}
              </div>
            </div>
          </div>

          <div className="difficulty-controls">
            <label className="difficulty-label">Difficulty Level:</label>
            <div className="difficulty-buttons">
              <button
                className={`difficulty-btn ${difficulty === 'beginner' ? 'active' : ''}`}
                onClick={() => handleDifficultyChange('beginner')}
                disabled={isLoading}
              >
                Beginner
              </button>
              <button
                className={`difficulty-btn ${difficulty === 'intermediate' ? 'active' : ''}`}
                onClick={() => handleDifficultyChange('intermediate')}
                disabled={isLoading}
              >
                Intermediate
              </button>
              <button
                className={`difficulty-btn ${difficulty === 'advanced' ? 'active' : ''}`}
                onClick={() => handleDifficultyChange('advanced')}
                disabled={isLoading}
              >
                Advanced
              </button>
            </div>
          </div>
        </div>

        <div className="chat-messages-container" ref={chatContainerRef}>
          {messages.length === 0 ? (
            <div className="welcome-message">
              <div className="welcome-icon">🎯✨</div>
              <h3>Welcome to Adaptive Tutor!</h3>
              <p>I personalize your learning experience by adapting to your current level and learning style.</p>
              
              <div className="difficulty-info">
                <h4>Difficulty Levels:</h4>
                <div className="difficulty-cards-row">
                  <div className="difficulty-card beginner">
                    <h5>🌱 Beginner</h5>
                    <p>Simple explanations, basic concepts, lots of examples, encouraging guidance</p>
                  </div>
                  <div className="difficulty-card intermediate">
                    <h5>📚 Intermediate</h5>
                    <p>More detail, technical terms, practical applications, deeper exploration</p>
                  </div>
                  <div className="difficulty-card advanced">
                    <h5>🔬 Advanced</h5>
                    <p>Technical depth, theoretical foundations, critical analysis, research-level content</p>
                  </div>
                </div>
              </div>

              <div className="example-questions">
                <h4>Try asking:</h4>
                <ul>
                  <li>"Explain quantum mechanics at my level"</li>
                  <li>"Help me understand calculus derivatives"</li>
                  <li>"What are the basics of machine learning?"</li>
                  <li>"How does DNA replication work?"</li>
                </ul>
              </div>
            </div>
          ) : (
            messages.map((message) => (
              <div key={message.id} className="message-wrapper">
                <ChatMessage message={message} />
                {message.role === 'assistant' && (
                  <button
                    className={`tts-button ${currentSpeakingId === message.id ? 'speaking' : ''}`}
                    onClick={() => speakText(message.content, message.id)}
                    title={isSpeaking && currentSpeakingId === message.id ? 'Stop reading' : 'Read aloud'}
                  >
                    {isSpeaking && currentSpeakingId === message.id ? '⏹️' : '🔊'}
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
              <span className="typing-text">Adapting response to your level...</span>
            </div>
          )}
          
          <div ref={messagesEndRef} />
        </div>

        <div className="input-section">
          <div className="input-container">
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyPress={handleKeyPress}
              placeholder="What would you like to learn about today? I'll adapt my explanation to your level..."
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

export default AdaptiveTutor;