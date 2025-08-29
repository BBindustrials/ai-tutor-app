import React, { useState, useEffect, useRef, useCallback } from 'react';
import { callOpenRouterApi } from '../../services/openrouterApi';
import { UserProfile, ChatMessage as ChatMessageType } from '../../types';
import { getSocraticTutorPrompt } from '../../utils/prompts';
import { supabase } from '../../services/supabase';
import ChatMessage from '../common/ChatMessage';
import { validateLaTeX } from '../../utils/mathUtils';
import { debounce } from 'lodash';
import '../../styles/components/SocraticTutor.css';

interface ChatSession {
  id: string;
  title: string;
  timestamp: Date;
  messages: ChatMessageType[];
  isTemporary?: boolean;
}

interface SocraticTutorProps {
  userProfile: UserProfile;
  sessionId?: string;
}

const SocraticTutor: React.FC<SocraticTutorProps> = ({ userProfile, sessionId }) => {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessageType[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [customAreaOfStudy, setCustomAreaOfStudy] = useState('');
  const [otherAreaOfStudy, setOtherAreaOfStudy] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [currentSpeakingId, setCurrentSpeakingId] = useState<string>('');
  const [sidebarOpen, setSidebarOpen] = useState(window.innerWidth > 768);
  const [searchQuery, setSearchQuery] = useState('');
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

  // Load chat sessions from database on mount - FIXED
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
        .eq('chat_type', 'socratic-tutor') // Ensure correct chat_type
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
              chat_type: 'socratic-tutor',
            })) || [],
            isTemporary: false,
          };
        })
      );

      setSessions(loadedSessions);

      // CRITICAL FIX: Handle session selection properly
      if (loadedSessions.length > 0) {
        let targetSession: ChatSession;
        
        if (sessionId) {
          // Look for the specific session ID first
          targetSession = loadedSessions.find(s => s.id === sessionId) || loadedSessions[0];
        } else {
          // Use the most recent session
          targetSession = loadedSessions[0];
        }
        
        setCurrentSessionId(targetSession.id);
        setMessages(targetSession.messages);
      } else {
        // Create a proper temporary session
        const tempSession: ChatSession = {
          id: `temp-${Date.now()}`,
          title: 'New Socratic Tutor Chat',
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
      if (window.speechSynthesis.speaking) {
        window.speechSynthesis.cancel();
      }
    };
  }, [sessionId]);

  // Generate chat title from first message
  const generateChatTitle = (firstMessage: string): string => {
    const words = firstMessage.trim().split(' ').slice(0, 6);
    return words.join(' ') + (words.length < firstMessage.split(' ').length ? '...' : '');
  };

  // Save chat session to database - FIXED to ensure proper saving
  const saveChatSession = async (session: ChatSession) => {
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      setErrorMessage('Failed to authenticate user. Please log in again.');
      return null;
    }

    // Ensure we don't try to save a session that's already in the database
    if (!session.isTemporary) {
      return session; // Already saved
    }

    const { data, error } = await supabase
      .from('chat_sessions')
      .insert({
        user_id: user.id,
        title: session.title,
        chat_type: 'socratic-tutor', // Correct chat_type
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

  // Save chat message to database - FIXED session reference
  const saveChatMessage = async (sessionId: string, role: 'user' | 'assistant', content: string) => {
    if (!sessionId || sessionId.startsWith('temp-')) {
      setErrorMessage('No valid session. Please start a new chat.');
      return null;
    }

    const { data, error } = await supabase
      .from('chat_messages')
      .insert({
        session_id: sessionId, // Correct session reference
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
    if (!sessionId || sessionId.startsWith('temp-')) {
      return; // Don't update temp sessions in database
    }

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

  // Get conversation history
  const getConversationHistory = () => {
    return messages.map(msg => `${msg.role}: ${msg.content}`).join('\n');
  };

  // Clean text for TTS
  const cleanTextForSpeech = (content: string): string => {
    let cleaned = content;
    
    // Remove markdown formatting
    cleaned = cleaned.replace(/\*\*(.*?)\*\*/g, '$1');
    cleaned = cleaned.replace(/\*(.*?)\*/g, '$1');
    cleaned = cleaned.replace(/`(.*?)`/g, '$1');
    cleaned = cleaned.replace(/#{1,6}\s*/g, '');
    cleaned = cleaned.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
    
    // Remove LaTeX math expressions
    cleaned = cleaned.replace(/\$\$(.*?)\$\$/g, 'mathematical expression');
    cleaned = cleaned.replace(/\$(.*?)\$/g, 'mathematical expression');
    cleaned = cleaned.replace(/\\[a-zA-Z]+\{[^}]*\}/g, 'mathematical expression');
    
    // Clean up whitespace
    cleaned = cleaned.replace(/\s+/g, ' ').trim();
    
    return cleaned;
  };

  // Text-to-Speech functionality
  const speakText = (text: string, messageId: string) => {
    if (isSpeaking && currentSpeakingId === messageId) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      setCurrentSpeakingId('');
      return;
    }

    if (window.speechSynthesis.speaking) {
      window.speechSynthesis.cancel();
    }

    const cleanText = cleanTextForSpeech(text);
    const utterance = new SpeechSynthesisUtterance(cleanText);
    
    const voices = window.speechSynthesis.getVoices();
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

    window.speechSynthesis.speak(utterance);
  };

  // Handle message submission - CRITICAL FIXES HERE
  const handleSubmit = async () => {
    if (!input.trim() || isLoading) return;

    setIsLoading(true);
    setErrorMessage('');

    const userMessage: ChatMessageType = {
      id: Date.now().toString(),
      role: 'user',
      content: input,
      timestamp: new Date(),
      chat_type: 'socratic-tutor',
    };

    let newSessionId = currentSessionId;
    let isNewSession = messages.length === 0 && sessions.find(s => s.id === currentSessionId)?.isTemporary;

    // CRITICAL: Save temporary session to database before adding messages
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
        
        // Update both sessions and current session ID
        setSessions(prev => prev.map(s => s.id === currentSessionId ? savedSession : s));
        setCurrentSessionId(newSessionId);
      }
    }

    const newMessages = [...messages, userMessage];
    setMessages(newMessages);

    // Update session title if this is the first message
    if (messages.length === 0) {
      const title = generateChatTitle(input);
      
      // Update local state immediately
      setSessions(prev => prev.map(session => 
        session.id === newSessionId 
          ? { ...session, title: title }
          : session
      ));
      
      // Update database if not a temp session
      if (!newSessionId.startsWith('temp-')) {
        await updateChatTitle(newSessionId, title);
      }
    }

    // Update local session messages
    setSessions(prev => prev.map(session => 
      session.id === newSessionId 
        ? { ...session, messages: newMessages }
        : session
    ));

    // Save message to database (only if session is saved)
    if (!newSessionId.startsWith('temp-')) {
      const savedMessage = await saveChatMessage(newSessionId, 'user', input);
      if (!savedMessage) {
        setMessages(messages);
        setIsLoading(false);
        return;
      }
    }

    try {
      const effectiveAreaOfStudy = getEffectiveAreaOfStudy();
      const conversationHistory = getConversationHistory();
      const fullPrompt = getSocraticTutorPrompt(userProfile, conversationHistory, input, effectiveAreaOfStudy);
      
      const systemMessage = `You are a Socratic Tutor AI. Format your responses using Markdown for better readability:
- Use **bold** for emphasis on key questions
- Use bullet points for multiple related questions
- Use blockquotes for reflective statements
- Use LaTeX (wrapped in $) for mathematical expressions when relevant

Remember to ONLY ask thought-provoking questions, never give direct answers. Use Socratic techniques like:
- Clarification: "What do you mean when you say X?"
- Assumption probing: "What assumptions are you making?"
- Evidence examination: "What evidence supports your view?"
- Perspective exploration: "How might someone else see this?"
- Consequence consideration: "What might happen if...?"`;

      const response = await callOpenRouterApi(fullPrompt, userProfile, systemMessage);
      const finalResponse = validateLaTeX(response);

      const assistantMessage: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: finalResponse,
        timestamp: new Date(),
        chat_type: 'socratic-tutor',
      };

      const updatedMessages = [...newMessages, assistantMessage];
      setMessages(updatedMessages);

      setSessions(prev => prev.map(session => 
        session.id === newSessionId 
          ? { ...session, messages: updatedMessages }
          : session
      ));

      // Save assistant message to database
      if (!newSessionId.startsWith('temp-')) {
        const savedAssistantMessage = await saveChatMessage(newSessionId, 'assistant', finalResponse);
        if (!savedAssistantMessage) {
          setMessages(newMessages);
        }
      }
    } catch (error) {
      console.error('Error:', error);
      const errorMessage: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: 'Sorry, I encountered an error while processing your request. Please try again in a moment. If this persists, check your API key configuration.',
        timestamp: new Date(),
        chat_type: 'socratic-tutor',
      };
      const updatedMessages = [...newMessages, errorMessage];
      setMessages(updatedMessages);

      setSessions(prev => prev.map(session => 
        session.id === newSessionId 
          ? { ...session, messages: updatedMessages }
          : session
      ));

      if (!newSessionId.startsWith('temp-')) {
        await saveChatMessage(newSessionId, 'assistant', errorMessage.content);
      }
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
        title: 'New Socratic Tutor Chat',
        timestamp: new Date(),
        messages: [],
        isTemporary: true,
      };

      setSessions(prev => [tempSession, ...prev]);
      setCurrentSessionId(tempSession.id);
      setMessages([]);
      setCustomAreaOfStudy('');
      setOtherAreaOfStudy('');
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
    <div className="socratic-tutor-wrapper">
      {errorMessage && (
        <div className="error-message" style={{ color: 'red', padding: '10px' }}>
          {errorMessage}
        </div>
      )}
      <div className={`sidebar ${sidebarOpen ? 'open' : 'closed'}`}>
        <div className="sidebar-header">
          <div className="logo">🏛️</div>
          {sidebarOpen && <span className="app-name">Socratic Tutor</span>}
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
                  <div className="session-timestamp">
                    {session.timestamp.toLocaleDateString()}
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
        <button
          className="sidebar-toggle"
          onClick={() => setSidebarOpen(!sidebarOpen)}
        >
          {sidebarOpen ? '◀' : '▶'}
        </button>

        <div className="chatbot-header">
          <h1 className="chatbot-title">SOCRATIC TUTOR</h1>
          <p className="chatbot-tagline">
            <em>Guiding your learning through thoughtful questions and discovery</em>
          </p>
          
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

        <div className="chat-messages-container" ref={chatContainerRef}>
          {messages.length === 0 ? (
            <div className="welcome-message">
              <div className="welcome-icon">🏛️✨</div>
              <h3>Welcome to Socratic Tutor!</h3>
              <p>I'm here to guide your learning through thoughtful questions rather than giving direct answers.</p>
              <div className="how-it-works">
                <h4>How it works:</h4>
                <ul>
                  <li>💭 I'll ask questions to help you discover answers yourself</li>
                  <li>🔍 I'll challenge your assumptions and encourage deeper thinking</li>
                  <li>📊 I'll help you examine evidence and consider different perspectives</li>
                  <li>🌟 Together we'll explore concepts through guided inquiry</li>
                </ul>
              </div>
              <div className="example-questions">
                <h4>Try exploring:</h4>
                <ul>
                  <li>"I'm struggling with calculus derivatives"</li>
                  <li>"What makes a good scientific hypothesis?"</li>
                  <li>"How do we know historical events really happened?"</li>
                  <li>"Why is critical thinking important?"</li>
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
              <span className="typing-text">Thinking of a question...</span>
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
              placeholder="What would you like to explore or understand better? Ask me about any topic..."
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

export default SocraticTutor;