import React, { useState, useEffect, useRef, useCallback } from 'react';
import { callOpenRouterApi } from '../../services/openrouterApi';
import { UserProfile, ChatMessage as ChatMessageType } from '../../types';
import { getMathExplainerPrompt } from '../../utils/prompts';
import { supabase } from '../../services/supabase';
import ChatMessage from '../common/ChatMessage';
import { containsLaTeX, minimalLaTeXValidation } from '../../utils/mathUtils';
import { debounce } from 'lodash';
import { useTTS } from '../../contexts/TTSContext';
import '../../styles/components/MathExplainer.css';

// Math symbols organized by category
const MATH_SYMBOLS = {
  'Basic': [
    { symbol: '+', label: 'Plus' },
    { symbol: '-', label: 'Minus' },
    { symbol: '×', label: 'Times' },
    { symbol: '÷', label: 'Divide' },
    { symbol: '=', label: 'Equals' },
    { symbol: '≠', label: 'Not Equal' },
    { symbol: '±', label: 'Plus Minus' },
    { symbol: '∞', label: 'Infinity' },
  ],
  'Powers & Roots': [
    { symbol: 'x²', label: 'Squared' },
    { symbol: 'x³', label: 'Cubed' },
    { symbol: 'xⁿ', label: 'Power' },
    { symbol: '√', label: 'Square Root' },
    { symbol: '∛', label: 'Cube Root' },
    { symbol: 'ⁿ√', label: 'nth Root' },
  ],
  'Fractions': [
    { symbol: '½', label: 'One Half' },
    { symbol: '⅓', label: 'One Third' },
    { symbol: '¼', label: 'One Quarter' },
    { symbol: '¾', label: 'Three Quarters' },
    { symbol: '⅔', label: 'Two Thirds' },
    { symbol: '⅕', label: 'One Fifth' },
  ],
  'Comparisons': [
    { symbol: '<', label: 'Less Than' },
    { symbol: '>', label: 'Greater Than' },
    { symbol: '≤', label: 'Less Than or Equal' },
    { symbol: '≥', label: 'Greater Than or Equal' },
    { symbol: '≈', label: 'Approximately' },
    { symbol: '∝', label: 'Proportional' },
  ],
  'Greek Letters': [
    { symbol: 'α', label: 'Alpha' },
    { symbol: 'β', label: 'Beta' },
    { symbol: 'γ', label: 'Gamma' },
    { symbol: 'δ', label: 'Delta' },
    { symbol: 'π', label: 'Pi' },
    { symbol: 'θ', label: 'Theta' },
    { symbol: 'λ', label: 'Lambda' },
    { symbol: 'μ', label: 'Mu' },
    { symbol: 'σ', label: 'Sigma' },
    { symbol: 'φ', label: 'Phi' },
    { symbol: 'ω', label: 'Omega' },
  ],
  'Calculus': [
    { symbol: '∫', label: 'Integral' },
    { symbol: '∂', label: 'Partial Derivative' },
    { symbol: '∆', label: 'Delta' },
    { symbol: '∇', label: 'Nabla' },
    { symbol: '∑', label: 'Sum' },
    { symbol: '∏', label: 'Product' },
    { symbol: '→', label: 'Approaches' },
    { symbol: '∞', label: 'Infinity' },
  ],
  'Sets': [
    { symbol: '∈', label: 'Element Of' },
    { symbol: '∉', label: 'Not Element Of' },
    { symbol: '⊆', label: 'Subset' },
    { symbol: '⊇', label: 'Superset' },
    { symbol: '∪', label: 'Union' },
    { symbol: '∩', label: 'Intersection' },
    { symbol: '∅', label: 'Empty Set' },
    { symbol: 'ℝ', label: 'Real Numbers' },
    { symbol: 'ℕ', label: 'Natural Numbers' },
    { symbol: 'ℤ', label: 'Integers' },
  ],
};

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
  const [sidebarOpen, setSidebarOpen] = useState(window.innerWidth > 768);
  const [searchQuery, setSearchQuery] = useState('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [showSymbolsPanel, setShowSymbolsPanel] = useState(false);
  const [activeSymbolCategory, setActiveSymbolCategory] = useState<string>('Basic');
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  const { speak, isMessageSpeaking } = useTTS();

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const chartCounter = useRef(0);

  // Auto-scroll to latest message
  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Toggle theme
  const toggleTheme = () => {
    setTheme(prevTheme => prevTheme === 'light' ? 'dark' : 'light');
  };

  // Load chat sessions from database
  useEffect(() => {
    const loadSessions = async () => {
      try {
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

        if (error) throw error;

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
                session_id: session.id,
                role: msg.role,
                content: msg.content,
                timestamp: new Date(msg.created_at),
                chat_type: 'math-explainer',
                edit_count: msg.edit_count || 0,
                regenerate_count: msg.regenerate_count || 0,
                current_version: msg.current_version || 1,
                total_versions: msg.total_versions || 1,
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
          createNewChat();
        }
      } catch (error) {
        console.error('Error loading sessions:', error);
        setErrorMessage('Error loading chat sessions');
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
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) throw new Error('User not authenticated');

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

      if (error) throw error;
      return { ...session, id: data.id, isTemporary: false };
    } catch (error) {
      console.error('Error saving session:', error);
      setErrorMessage('Error saving chat session');
      return null;
    }
  };

  // Save chat message to database
  const saveChatMessage = async (
    sessionId: string, 
    role: 'user' | 'assistant', 
    content: string,
    editCount = 0,
    regenerateCount = 0,
    currentVersion = 1,
    totalVersions = 1
  ) => {
    try {
      if (!sessionId || sessionId.startsWith('temp-')) {
        throw new Error('No valid session');
      }

      const { data, error } = await supabase
        .from('chat_messages')
        .insert({
          session_id: sessionId,
          role,
          content,
          created_at: new Date().toISOString(),
          edit_count: editCount,
          regenerate_count: regenerateCount,
          current_version: currentVersion,
          total_versions: totalVersions,
        })
        .select()
        .single();

      if (error) throw error;
      return data;
    } catch (error) {
      console.error('Error saving message:', error);
      setErrorMessage('Error saving message');
      return null;
    }
  };

  // Update chat title
  const updateChatTitle = async (sessionId: string, newTitle: string) => {
    try {
      const { error } = await supabase
        .from('chat_sessions')
        .update({ title: newTitle })
        .eq('id', sessionId);

      if (error) throw error;

      setSessions(prev => prev.map(session => 
        session.id === sessionId 
          ? { ...session, title: newTitle }
          : session
      ));
    } catch (error) {
      console.error('Error updating title:', error);
      setErrorMessage('Error updating chat title');
    }
  };

  // Get effective area of study
  const getEffectiveAreaOfStudy = () => {
    if (customAreaOfStudy === 'Other' && otherAreaOfStudy.trim()) {
      return otherAreaOfStudy.trim();
    }
    return customAreaOfStudy || userProfile.area_of_study || 'General Mathematics';
  };

  // Insert symbol into input
  const insertSymbol = (symbol: string) => {
    const textarea = inputRef.current;
    if (!textarea) return;

    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const currentValue = input;
    
    const newValue = currentValue.substring(0, start) + symbol + currentValue.substring(end);
    setInput(newValue);
    
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + symbol.length, start + symbol.length);
    }, 0);
  };

  // Handle edit message
  const handleEditMessage = async (messageId: string, newContent: string) => {
    const message = messages.find(msg => msg.id === messageId);
    if (!message) return;

    const newEditCount = (message.edit_count || 0) + 1;

    try {
      const { error } = await supabase
        .from('chat_messages')
        .update({ 
          content: newContent,
          edit_count: newEditCount,
          current_version: message.current_version || 1,
          total_versions: message.total_versions || 1
        })
        .eq('id', messageId);

      if (error) throw error;

      setMessages(prev => prev.map(msg => 
        msg.id === messageId 
          ? { ...msg, content: newContent, edit_count: newEditCount } 
          : msg
      ));

      setSessions(prev => prev.map(session => 
        session.id === currentSessionId 
          ? { 
              ...session, 
              messages: session.messages.map(msg => 
                msg.id === messageId 
                  ? { ...msg, content: newContent, edit_count: newEditCount } 
                  : msg
              ) 
            }
          : session
      ));
    } catch (error) {
      console.error('Error updating message:', error);
      setErrorMessage('Error updating message');
    }
  };

  // Handle try again
  const handleTryAgain = async (messageId: string) => {
    const messageToRetry = messages.find(msg => msg.id === messageId);
    if (!messageToRetry || messageToRetry.role !== 'assistant') return;

    const userMessageIndex = messages.indexOf(messageToRetry) - 1;
    if (userMessageIndex < 0) return;

    const userMessage = messages[userMessageIndex];
    const isSolutionAttempt = userMessage.content.startsWith('Math Problem:');
    const [problem, attempt] = isSolutionAttempt 
      ? userMessage.content.split('\nMy Attempt:').map(s => s.trim())
      : [userMessage.content, ''];

    const newRegenerateCount = (messageToRetry.regenerate_count || 0) + 1;
    const newTotalVersions = (messageToRetry.total_versions || 1) + 1;
    const newCurrentVersion = newTotalVersions;

    setIsLoading(true);
    setErrorMessage('');

    try {
      const effectiveAreaOfStudy = getEffectiveAreaOfStudy();
      const fullPrompt = getMathExplainerPrompt(userProfile, problem, attempt, effectiveAreaOfStudy);
      
      const systemMessage = `You are a Math Explainer AI.
- Use clear step-by-step explanations
- Include real-world applications from ${userProfile.country}, ${userProfile.state}
- Provide a practice problem at the end
- Use tables for comparisons when helpful

Structure your response with:
1. Step-by-step solution
2. Real-world application example
3. Common mistakes to avoid
4. A practice problem for the student to solve`;

      const response = await callOpenRouterApi(fullPrompt, userProfile, systemMessage);
      const finalResponse = containsLaTeX(response) 
        ? minimalLaTeXValidation(response) 
        : response;

      const newAssistantMessage: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        session_id: currentSessionId,
        role: 'assistant',
        content: finalResponse,
        timestamp: new Date(),
        chat_type: 'math-explainer',
        edit_count: 0,
        regenerate_count: newRegenerateCount,
        current_version: newCurrentVersion,
        total_versions: newTotalVersions,
      };

      const updatedMessages = [...messages.filter(msg => msg.id !== messageId), newAssistantMessage]
        .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
      setMessages(updatedMessages);

      setSessions(prev => prev.map(session => 
        session.id === currentSessionId 
          ? { ...session, messages: updatedMessages }
          : session
      ));

      if (!currentSessionId.startsWith('temp-')) {
        await supabase
          .from('chat_messages')
          .delete()
          .eq('id', messageId);

        await saveChatMessage(
          currentSessionId, 
          'assistant', 
          finalResponse, 
          0, 
          newRegenerateCount, 
          newCurrentVersion, 
          newTotalVersions
        );
      }
    } catch (error) {
      console.error('Error retrying message:', error);
      setErrorMessage('Failed to regenerate response. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // Handle like/dislike
  const handleLike = async (messageId: string) => {
    console.log(`Liked message ${messageId}`);
    // Add logic to store like status if needed
  };

  const handleDislike = async (messageId: string) => {
    console.log(`Disliked message ${messageId}`);
    // Add logic to store dislike status if needed
  };

  // Handle share
  const handleShare = async (messageId: string) => {
    try {
      const shareUrl = `${window.location.origin}/message/${messageId}`;
      await navigator.clipboard.writeText(shareUrl);
      console.log('Share link copied to clipboard');
    } catch (err) {
      console.error('Failed to copy share link:', err);
      setErrorMessage('Failed to copy share link');
    }
  };

  // Handle export PDF
  const handleExportPDF = async (messageId: string) => {
    const message = messages.find(msg => msg.id === messageId);
    if (!message) return;

    // Clean content for PDF export
    const cleanContent = message.content
      .replace(/\$\$([^$]+)\$\$/g, '$1')
      .replace(/\$([^$]+)\$/g, '$1')
      .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '$1 divided by $2')
      .replace(/\\sqrt\{([^}]+)\}/g, 'square root of $1')
      .replace(/\\cbrt\{([^}]+)\}/g, 'cube root of $1')
      .replace(/\^\{?([+-]?\d+)\}?/g, ' to the power $1')
      .replace(/\*\*(.+?)\*\*/g, '$1')
      .replace(/\*(.+?)\*/g, '$1')
      .replace(/`(.+?)`/g, '$1')
      .replace(/#{1,6}\s*(.+)/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();

    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(`
        <html>
          <head>
            <title>Math Explainer - Message Export</title>
            <style>
              body { 
                font-family: Arial, sans-serif; 
                max-width: 800px; 
                margin: 20px auto; 
                padding: 20px; 
                line-height: 1.6;
              }
              .message { 
                background: #f8f9fa; 
                padding: 15px; 
                border-radius: 8px; 
                border: 1px solid #ddd;
              }
              .timestamp { 
                color: #666; 
                font-size: 12px; 
                margin-top: 10px;
              }
              h3 { margin-bottom: 15px; }
            </style>
          </head>
          <body>
            <h3>${message.role === 'user' ? 'Your Question' : 'Math Explanation'}</h3>
            <div class="message">${cleanContent}</div>
            <p class="timestamp">Generated on: ${message.timestamp.toLocaleString()}</p>
          </body>
        </html>
      `);
      printWindow.document.close();
      printWindow.print();
    }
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
      session_id: currentSessionId,
      role: 'user',
      content: userMessageContent,
      timestamp: new Date(),
      chat_type: 'math-explainer',
      edit_count: 0,
      regenerate_count: 0,
      current_version: 1,
      total_versions: 1,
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
      setSessions(prev => prev.map(session => 
        session.id === newSessionId 
          ? { ...session, title }
          : session
      ));
      if (!newSessionId.startsWith('temp-')) {
        await updateChatTitle(newSessionId, title);
      }
    }

    setSessions(prev => prev.map(session => 
      session.id === newSessionId 
        ? { ...session, messages: newMessages }
        : session
    ));

    if (!newSessionId.startsWith('temp-')) {
      const savedMessage = await saveChatMessage(newSessionId, 'user', userMessageContent);
      if (!savedMessage) {
        setMessages(messages);
        setIsLoading(false);
        return;
      }
    }

    try {
      const effectiveAreaOfStudy = getEffectiveAreaOfStudy();
      const fullPrompt = getMathExplainerPrompt(userProfile, input, solutionAttempt, effectiveAreaOfStudy);

      const systemMessage = `You are a Math Explainer AI.
- Use clear step-by-step explanations
- Use LaTeX (wrapped in $) for mathematical expressions
- Include real-world applications from ${userProfile.country}, ${userProfile.state}
- Provide a practice problem at the end
- Use tables for comparisons when helpful

Structure your response with:
1. Step-by-step solution
2. Real-world application example
3. Common mistakes to avoid
4. A practice problem for the student to solve`;

      const response = await callOpenRouterApi(fullPrompt, userProfile, systemMessage);
      const finalResponse = containsLaTeX(response) 
        ? minimalLaTeXValidation(response) 
        : response;

      const assistantMessage: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        session_id: newSessionId,
        role: 'assistant',
        content: finalResponse,
        timestamp: new Date(),
        chat_type: 'math-explainer',
        edit_count: 0,
        regenerate_count: 0,
        current_version: 1,
        total_versions: 1,
      };

      const updatedMessages = [...newMessages, assistantMessage];
      setMessages(updatedMessages);

      setSessions(prev => prev.map(session => 
        session.id === newSessionId 
          ? { ...session, messages: updatedMessages }
          : session
      ));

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
        session_id: newSessionId,
        role: 'assistant',
        content: 'Sorry, I encountered an error while processing your request. Please try again in a moment.',
        timestamp: new Date(),
        chat_type: 'math-explainer',
        edit_count: 0,
        regenerate_count: 0,
        current_version: 1,
        total_versions: 1,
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

  // Create new chat session
  const createNewChat = useCallback(
    debounce(() => {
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
      try {
        const { error: msgError } = await supabase
          .from('chat_messages')
          .delete()
          .eq('session_id', sessionId);

        if (msgError) throw msgError;

        const { error } = await supabase
          .from('chat_sessions')
          .delete()
          .eq('id', sessionId);

        if (error) throw error;

        setSessions(prev => prev.filter(s => s.id !== sessionId));
      } catch (error) {
        console.error('Error deleting session:', error);
        setErrorMessage('Error deleting session');
      }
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
    <>
      <style>
        {`
          .math-explainer-wrapper {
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
          .math-explainer-wrapper.light {
            color: black;
          }
          .math-explainer-wrapper.dark {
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
      <div className={`math-explainer-wrapper ${theme}`}>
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
        
        {/* Math Symbols Panel */}
        {showSymbolsPanel && (
          <div className="math-symbols-overlay">
            <div className="math-symbols-panel">
              <div className="symbols-panel-header">
                <h3>Math Symbols</h3>
                <button 
                  className="close-symbols-btn"
                  onClick={() => setShowSymbolsPanel(false)}
                >
                  ×
                </button>
              </div>
              
              <div className="symbols-categories">
                {Object.keys(MATH_SYMBOLS).map(category => (
                  <button
                    key={category}
                    className={`category-btn ${activeSymbolCategory === category ? 'active' : ''}`}
                    onClick={() => setActiveSymbolCategory(category)}
                  >
                    {category}
                  </button>
                ))}
              </div>
              
              <div className="symbols-grid">
                {MATH_SYMBOLS[activeSymbolCategory as keyof typeof MATH_SYMBOLS]?.map(({ symbol, label }) => (
                  <button
                    key={symbol}
                    className="symbol-btn"
                    onClick={() => insertSymbol(symbol)}
                    title={label}
                  >
                    <span className="symbol">{symbol}</span>
                    <span className="symbol-label">{label}</span>
                  </button>
                ))}
              </div>
            </div>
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
            <div className="theme-toggle">
              <button onClick={toggleTheme}>
                {theme === 'light' ? '🌙' : '☀️'}
              </button>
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
                    <li>Math symbols input panel (click the ∑ button)</li>
                  </ul>
                </div>
                <p>Enter a math problem below to get started!</p>
              </div>
            ) : (
              messages.map(message => (
                <div key={message.id} className="message-wrapper">
                  <ChatMessage 
                    message={message}
                    onSpeak={(text) => speak(text, message.id)}
                    isSpeaking={isMessageSpeaking(message.id)}
                    onEdit={message.role === 'user' ? handleEditMessage : undefined}
                    onTryAgain={message.role === 'assistant' ? handleTryAgain : undefined}
                    onLike={message.role === 'assistant' ? handleLike : undefined}
                    onDislike={message.role === 'assistant' ? handleDislike : undefined}
                    onShare={handleShare}
                    onExportPDF={handleExportPDF}
                    editCount={message.edit_count}
                    regenerateCount={message.regenerate_count}
                    currentVersion={message.current_version}
                    totalVersions={message.total_versions}
                  />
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
              <div className="input-toolbar">
                <button
                  className="symbol-panel-btn"
                  onClick={() => setShowSymbolsPanel(!showSymbolsPanel)}
                  title="Math Symbols Panel"
                  disabled={isLoading}
                >
                  ∑
                </button>
              </div>
              
              <textarea
                ref={inputRef}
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
    </>
  );
};

export default MathExplainer;