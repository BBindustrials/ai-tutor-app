import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { callOpenRouterApi } from '../../services/openrouterApi';
import { UserProfile, ChatMessage as ChatMessageType } from '../../types';
import { getSocraticTutorPrompt, getQuizPhasePrompt, getReasoningPhasePrompt } from '../../utils/prompts';
import { supabase } from '../../services/supabase';
import ChatMessage from '../common/ChatMessage';
import InputField from '../common/InputField';
import { validateLaTeX } from '../../utils/mathUtils';
import { debounce } from 'lodash';
import { useTTS } from '../../contexts/TTSContext';
import '../../styles/components/SocraticTutor.css';

interface ChatSession {
  id: string;
  title: string;
  timestamp: Date;
  messages: ChatMessageType[];
  isTemporary?: boolean;
}

interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctAnswer: number;
  explanation: string;
  userAnswer?: number;
  isCorrect?: boolean;
}

interface SocraticTutorProps {
  userProfile: UserProfile;
  sessionId?: string;
}

type TutorMode = 'quiz' | 'reasoning';

const SocraticTutor: React.FC<SocraticTutorProps> = ({ userProfile, sessionId }) => {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessageType[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [customAreaOfStudy, setCustomAreaOfStudy] = useState('');
  const [otherAreaOfStudy, setOtherAreaOfStudy] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(window.innerWidth > 768);
  const [searchQuery, setSearchQuery] = useState('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');
  const [tutorMode, setTutorMode] = useState<TutorMode>('reasoning');
  const [quizQuestions, setQuizQuestions] = useState<QuizQuestion[]>([]);
  const [currentQuizIndex, setCurrentQuizIndex] = useState<number>(0);
  const [quizCompleted, setQuizCompleted] = useState<boolean>(false);
  const [quizScore, setQuizScore] = useState<number>(0);
  const [quizTopic, setQuizTopic] = useState<string>('');
  const [isAnalyzingQuiz, setIsAnalyzingQuiz] = useState<boolean>(false);

  const { speak, isMessageSpeaking } = useTTS();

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
        .eq('chat_type', 'socratic-tutor')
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

      if (loadedSessions.length > 0) {
        let targetSession: ChatSession;
        if (sessionId) {
          targetSession = loadedSessions.find(s => s.id === sessionId) || loadedSessions[0];
        } else {
          targetSession = loadedSessions[0];
        }
        setCurrentSessionId(targetSession.id);
        setMessages(targetSession.messages);
      } else {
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

    if (!session.isTemporary) {
      return session;
    }

    const { data, error } = await supabase
      .from('chat_sessions')
      .insert({
        user_id: user.id,
        title: session.title,
        chat_type: 'socratic-tutor',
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
    if (!sessionId || sessionId.startsWith('temp-')) {
      setErrorMessage('No valid session. Please start a new chat.');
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
    if (!sessionId || sessionId.startsWith('temp-')) {
      return;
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

  // Handle edit message
  const handleEditMessage = async (messageId: string, newContent: string) => {
    const { error } = await supabase
      .from('chat_messages')
      .update({ content: newContent })
      .eq('id', messageId);

    if (error) {
      setErrorMessage('Error updating message: ' + error.message);
      console.error('Error updating message:', error);
      return;
    }

    setMessages(prev => prev.map(msg => 
      msg.id === messageId ? { ...msg, content: newContent } : msg
    ));

    setSessions(prev => prev.map(session => 
      session.id === currentSessionId 
        ? { ...session, messages: session.messages.map(msg => 
            msg.id === messageId ? { ...msg, content: newContent } : msg
          ) }
        : session
    ));
  };

  // Handle try again
  const handleTryAgain = async (messageId: string) => {
    const messageToRetry = messages.find(msg => msg.id === messageId);
    if (!messageToRetry || messageToRetry.role !== 'assistant') return;

    const userMessage = messages[messages.indexOf(messageToRetry) - 1];
    if (!userMessage) return;

    setIsLoading(true);
    setErrorMessage('');

    try {
      const effectiveAreaOfStudy = getEffectiveAreaOfStudy();
      const conversationHistory = getConversationHistory();
      const fullPrompt = getSocraticTutorPrompt(userProfile, conversationHistory, userMessage.content, effectiveAreaOfStudy);
      
      const systemMessage = `You are a Socratic Tutor AI. 
- Use bullet points for multiple related questions
- Use blockquotes for reflective statements

Remember to ONLY ask thought-provoking questions, never give direct answers. Use Socratic techniques like:
- Clarification: "What do you mean when you say X?"
- Assumption probing: "What assumptions are you making?"
- Evidence examination: "What evidence supports your view?"
- Perspective exploration: "How might someone else see this?"
- Consequence consideration: "What might happen if...?"`;

      const response = await callOpenRouterApi(fullPrompt, userProfile, systemMessage);
      const finalResponse = validateLaTeX(response);

      const newAssistantMessage: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: finalResponse,
        timestamp: new Date(),
        chat_type: 'socratic-tutor',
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

        await saveChatMessage(currentSessionId, 'assistant', finalResponse);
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
      setErrorMessage('Failed to copy share link.');
    }
  };

  // Handle export PDF
  const handleExportPDF = async (messageId: string) => {
    const message = messages.find(msg => msg.id === messageId);
    if (!message) return;

    const printWindow = window.open('', '_blank');
    if (printWindow) {
      const cleanContent = message.content
        .replace(/\$\$([^$]+)\$\$/g, '$1')
        .replace(/\$([^$]+)\$/g, '$1')
        .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '$1 divided by $2')
        .replace(/\\sqrt\{([^}]+)\}/g, 'square root of $1')
        .replace(/\*\*(.+?)\*\*/g, '$1')
        .replace(/\*(.+?)\*/g, '$1')
        .replace(/`(.+?)`/g, '$1')
        .replace(/#{1,6}\s*(.+)/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');

      printWindow.document.write(`
        <html>
          <head>
            <title>Message Export</title>
            <style>
              body { font-family: Arial, sans-serif; max-width: 800px; margin: 20px auto; padding: 20px; }
              .message { background: #f8f9fa; padding: 15px; border-radius: 8px; }
              .timestamp { color: #666; font-size: 12px; }
            </style>
          </head>
          <body>
            <h3>${message.role === 'user' ? 'User Message' : 'AI Response'}</h3>
            <div class="message">${cleanContent}</div>
            <p class="timestamp">Generated on: ${message.timestamp.toLocaleString()}</p>
          </body>
        </html>
      `);
      printWindow.document.close();
      printWindow.print();
    }
  };

  // Generate quiz questions based on specific topic
  const generateQuizQuestions = async () => {
    if (!quizTopic.trim()) {
      setErrorMessage('Please enter a specific topic for the quiz.');
      return;
    }

    setIsLoading(true);
    setErrorMessage('');

    try {
      const effectiveAreaOfStudy = getEffectiveAreaOfStudy();
      const prompt = getQuizPhasePrompt(userProfile, quizTopic, effectiveAreaOfStudy);
      
      const systemMessage = `You are a Socratic Tutor AI in Quiz Mode. Generate exactly 10 multiple-choice questions in JSON format about the specific topic provided.`;

      const response = await callOpenRouterApi(prompt, userProfile, systemMessage);
      
      // Parse the JSON response to extract questions
      try {
        const parsedResponse = JSON.parse(response);
        const questions: QuizQuestion[] = parsedResponse.questions || parsedResponse;
        
        if (questions.length > 0) {
          setQuizQuestions(questions);
          setCurrentQuizIndex(0);
          setQuizCompleted(false);
          setQuizScore(0);
          
          // Save quiz session
          await saveQuizSession(quizTopic);
        } else {
          throw new Error('No questions generated');
        }
      } catch (parseError) {
        console.error('Error parsing quiz questions:', parseError);
        setErrorMessage('Failed to generate quiz questions. Please try again.');
      }
    } catch (error) {
      console.error('Error generating quiz:', error);
      setErrorMessage('Failed to generate quiz. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // Save quiz session to chat history
  const saveQuizSession = async (topic: string) => {
    const quizTitle = `Quiz: ${topic}`;
    
    // Create a temporary session for the quiz
    const tempSession: ChatSession = {
      id: `quiz-${Date.now()}`,
      title: quizTitle,
      timestamp: new Date(),
      messages: [],
      isTemporary: true,
    };

    // Save the session
    const savedSession = await saveChatSession(tempSession);
    if (savedSession) {
      setSessions(prev => [savedSession, ...prev]);
      setCurrentSessionId(savedSession.id);
      setMessages([]);
    }
  };

  // Handle quiz answer submission
  const handleQuizAnswer = (selectedOption: number) => {
    if (quizCompleted || !quizQuestions[currentQuizIndex]) return;

    const updatedQuestions = [...quizQuestions];
    const currentQuestion = updatedQuestions[currentQuizIndex];
    
    currentQuestion.userAnswer = selectedOption;
    currentQuestion.isCorrect = selectedOption === currentQuestion.correctAnswer;
    
    if (currentQuestion.isCorrect) {
      setQuizScore(prev => prev + 1);
    }

    setQuizQuestions(updatedQuestions);

    // Move to next question or complete quiz
    if (currentQuizIndex < quizQuestions.length - 1) {
      setCurrentQuizIndex(prev => prev + 1);
    } else {
      setQuizCompleted(true);
      // Generate AI-powered analysis
      generateQuizAnalysis();
    }
  };

  // Generate AI-powered quiz analysis
  const generateQuizAnalysis = async () => {
    setIsAnalyzingQuiz(true);
    setErrorMessage('');

    try {
      const effectiveAreaOfStudy = getEffectiveAreaOfStudy();
      const prompt = getReasoningPhasePrompt(userProfile, quizQuestions, quizScore, effectiveAreaOfStudy);
      
      const systemMessage = `You are a Socratic Tutor AI analyzing quiz results. Provide deep insights and creative guidance following the MIT-inspired principles.`;

      const response = await callOpenRouterApi(prompt, userProfile, systemMessage);
      const finalResponse = validateLaTeX(response);

      // Create user message about quiz completion
      const userMessage: ChatMessageType = {
        id: Date.now().toString(),
        role: 'user',
        content: `I completed the quiz on "${quizTopic}" and scored ${quizScore}/10`,
        timestamp: new Date(),
        chat_type: 'socratic-tutor',
      };

      // Create AI analysis message
      const analysisMessage: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: finalResponse,
        timestamp: new Date(),
        chat_type: 'socratic-tutor',
      };

      const newMessages = [...messages, userMessage, analysisMessage];
      setMessages(newMessages);

      // Save to session
      setSessions(prev => prev.map(session => 
        session.id === currentSessionId 
          ? { ...session, messages: newMessages }
          : session
      ));

      // Save to database if not temporary session
      if (!currentSessionId.startsWith('temp-') && !currentSessionId.startsWith('quiz-')) {
        await saveChatMessage(currentSessionId, 'user', userMessage.content);
        await saveChatMessage(currentSessionId, 'assistant', finalResponse);
      }
    } catch (error) {
      console.error('Error generating analysis:', error);
      setErrorMessage('Failed to generate AI analysis. Please try again.');
      
      // Fallback to basic analysis
      const fallbackAnalysis = getBasicQuizAnalysis();
      const userMessage: ChatMessageType = {
        id: Date.now().toString(),
        role: 'user',
        content: `I completed the quiz on "${quizTopic}" and scored ${quizScore}/10`,
        timestamp: new Date(),
        chat_type: 'socratic-tutor',
      };

      const fallbackMessage: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: fallbackAnalysis,
        timestamp: new Date(),
        chat_type: 'socratic-tutor',
      };

      const newMessages = [...messages, userMessage, fallbackMessage];
      setMessages(newMessages);
    } finally {
      setIsAnalyzingQuiz(false);
    }
  };

  // Basic fallback analysis
  const getBasicQuizAnalysis = () => {
    const incorrectQuestions = quizQuestions.filter(q => !q.isCorrect);
    let analysis = `🎯 Quiz Completed!\n\n**Score:** ${quizScore}/10\n**Topic:** ${quizTopic}\n\n`;
    
    if (quizScore >= 8) {
      analysis += "🎉 **Excellent!** You have a strong understanding of this topic.\n\n";
    } else if (quizScore >= 6) {
      analysis += "👍 **Good job!** You understand the main concepts well.\n\n";
    } else {
      analysis += "💡 **Let's focus on improvement.** There are some key areas that need more practice.\n\n";
    }

    if (incorrectQuestions.length > 0) {
      analysis += "**Areas to focus on:**\n\n";
      incorrectQuestions.forEach((q, index) => {
        analysis += `**${index + 1}. ${q.question}**\n`;
        analysis += `   Your answer: ${q.userAnswer !== undefined ? q.options[q.userAnswer] : 'Not answered'}\n`;
        analysis += `   Correct answer: ${q.options[q.correctAnswer]}\n`;
        analysis += `   Explanation: ${q.explanation}\n\n`;
      });
    }

    analysis += "**Next Steps:**\n- Review the concepts you missed\n- Try the quiz again to reinforce learning\n- Ask me questions about any confusing topics";
    
    return analysis;
  };

  // Reset quiz for new topic
  const resetQuiz = useCallback(() => {
    setQuizQuestions([]);
    setQuizCompleted(false);
    setQuizScore(0);
    setCurrentQuizIndex(0);
    setQuizTopic('');
    setIsAnalyzingQuiz(false);
  }, []);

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
      chat_type: 'socratic-tutor',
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
      
      const systemMessage = `You are a Socratic Tutor AI. 
- Use bullet points for multiple related questions
- Use blockquotes for reflective statements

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

  // Create new chat session (debounced)
  const createNewChat = useMemo(() => debounce(() => {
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
    setTutorMode('reasoning');
    resetQuiz();
  }, 300), [resetQuiz]);

  // cleanup debounced function on unmount
  useEffect(() => {
    return () => {
      // lodash debounce exposes .cancel()
      (createNewChat as any).cancel?.();
    };
  }, [createNewChat]);

  // Switch chat session
  const switchToSession = (sessionId: string) => {
    const session = sessions.find(s => s.id === sessionId);
    if (session) {
      setCurrentSessionId(sessionId);
      setMessages(session.messages);
      setErrorMessage('');
      setTutorMode('reasoning');
      resetQuiz();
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

  // Render quiz interface
  const renderQuizInterface = () => {
    if (quizQuestions.length === 0) {
      return (
        <div className="quiz-start-container">
          <div className="quiz-welcome">
            <h3>🧠 Knowledge Check: Quiz Mode</h3>
            <p>Test your understanding with 10 questions on a specific topic.</p>
            
            <div className="quiz-topic-input">
              <input
                type="text"
                placeholder="Enter specific topic for quiz (e.g., 'Quantum Mechanics', 'Calculus Derivatives', 'French Revolution')"
                value={quizTopic}
                onChange={(e) => setQuizTopic(e.target.value)}
                disabled={isLoading}
                className="topic-input"
              />
              <button 
                className="generate-quiz-btn"
                onClick={generateQuizQuestions}
                disabled={isLoading || !quizTopic.trim()}
              >
                {isLoading ? 'Generating Questions...' : 'Start Quiz'}
              </button>
            </div>
          </div>
        </div>
      );
    }

    if (quizCompleted) {
      // Check if we have AI analysis in messages
      const hasAnalysis = messages.some(msg => 
        msg.role === 'assistant' && msg.content.includes('Quiz Completed')
      );

      return (
        <div className="quiz-completed-container">
          <h3>🎉 Quiz Completed!</h3>
          <div className="quiz-score">
            Your Score: {quizScore} / {quizQuestions.length}
          </div>
          
          {isAnalyzingQuiz ? (
            <div className="quiz-analysis-loading">
              <div className="typing-indicator">
                <div className="typing-dots">
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
                <span className="typing-text">Analyzing your results and preparing creative insights...</span>
              </div>
            </div>
          ) : hasAnalysis ? (
            // Show the AI analysis from chat messages
            <div className="quiz-analysis-messages">
              {messages
                .filter(msg => msg.role === 'assistant' && msg.content.includes('Quiz Completed'))
                .map(message => (
                  <div key={message.id} className="message-wrapper">
                    <ChatMessage 
                      message={message}
                      onSpeak={(text) => speak(text, message.id)}
                      isSpeaking={isMessageSpeaking(message.id)}
                      onTryAgain={handleTryAgain}
                      onLike={handleLike}
                      onDislike={handleDislike}
                      onShare={handleShare}
                      onExportPDF={handleExportPDF}
                    />
                  </div>
                ))
              }
            </div>
          ) : (
            // Fallback basic analysis
            <div className="quiz-analysis">
              {getBasicQuizAnalysis().split('\n').map((line, index) => (
                <p key={index}>{line}</p>
              ))}
            </div>
          )}
          
          <div className="quiz-actions">
            <button 
              className="new-quiz-btn"
              onClick={resetQuiz}
              disabled={isAnalyzingQuiz}
            >
              🆕 New Quiz on Different Topic
            </button>
            <button 
              className="retry-quiz-btn"
              onClick={() => {
                setCurrentQuizIndex(0);
                setQuizCompleted(false);
                setQuizScore(0);
                setQuizQuestions(quizQuestions.map(q => ({
                  ...q,
                  userAnswer: undefined,
                  isCorrect: undefined
                })));
              }}
              disabled={isAnalyzingQuiz}
            >
              🔄 Retry Same Quiz
            </button>
            <button 
              className="switch-mode-btn"
              onClick={() => setTutorMode('reasoning')}
              disabled={isAnalyzingQuiz}
            >
              💡 Continue in Reasoning Mode
            </button>
          </div>
        </div>
      );
    }

    const currentQuestion = quizQuestions[currentQuizIndex];
    if (!currentQuestion) return null;

    return (
      <div className="quiz-question-container">
        <div className="quiz-header">
          <div className="quiz-progress">
            Question {currentQuizIndex + 1} of {quizQuestions.length}
          </div>
          <div className="quiz-topic">Topic: {quizTopic}</div>
        </div>
        <div className="quiz-question">
          <h4>{currentQuestion.question}</h4>
          <div className="quiz-options">
            {currentQuestion.options.map((option, index) => (
              <button
                key={index}
                className={`quiz-option ${currentQuestion.userAnswer === index ? 'selected' : ''}`}
                onClick={() => handleQuizAnswer(index)}
                disabled={currentQuestion.userAnswer !== undefined}
              >
                <span className="option-letter">{String.fromCharCode(65 + index)}</span>
                <span className="option-text">{option}</span>
              </button>
            ))}
          </div>
          {currentQuestion.userAnswer !== undefined && (
            <div className={`quiz-feedback ${currentQuestion.isCorrect ? 'correct' : 'incorrect'}`}>
              {currentQuestion.isCorrect ? '✅ Correct! ' : '❌ Incorrect. '}
              {currentQuestion.explanation}
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <style>
        {`
          .quiz-analysis-loading {
            text-align: center;
            padding: 20px;
            margin: 20px 0;
          }
          .quiz-analysis-messages {
            width: 100%;
          }
        `}
      </style>
      <div className={`socratic-tutor-wrapper ${theme}`}>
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
        <div className={`sidebar ${sidebarOpen ? 'open' : 'closed'}`}>
          <div className="sidebar-header">
            <div className="logo">🏛️</div>
            {sidebarOpen && <span className="app-name">Socratic Tutor</span>}
          </div>
          
          {/* Moved theme toggle to top right inside sidebar */}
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
            
            {/* Mode Switch */}
            <div className="mode-switch-container">
              <button
                className={`mode-switch-btn ${tutorMode === 'quiz' ? 'active' : ''}`}
                onClick={() => setTutorMode('quiz')}
              >
                🧠 Quiz Me
              </button>
              <button
                className={`mode-switch-btn ${tutorMode === 'reasoning' ? 'active' : ''}`}
                onClick={() => setTutorMode('reasoning')}
              >
                💡 Test My Reasoning
              </button>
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

          <div className="chat-messages-container" ref={chatContainerRef}>
            {tutorMode === 'quiz' ? (
              renderQuizInterface()
            ) : (
              <>
                {messages.length === 0 ? (
                  <div className="welcome-message">
                    <div className="welcome-icon">🏛️✨</div>
                    <h3>Welcome to Socratic Tutor!</h3>
                    <p>I'm here to guide your learning through thoughtful questions rather than giving direct answers.</p>
                  </div>
                ) : (
                  messages.map((message) => (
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
                      />
                    </div>
                  ))
                )}
              </>
            )}
            
            {(isLoading || isAnalyzingQuiz) && (
              <div className="typing-indicator">
                <div className="typing-dots">
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
                <span className="typing-text">
                  {isAnalyzingQuiz ? 'Analyzing your quiz results...' : 
                   tutorMode === 'quiz' ? 'Generating quiz questions...' : 'Thinking of a question...'}
                </span>
              </div>
            )}
            
            <div ref={messagesEndRef} />
          </div>

          {/* Only show input field in reasoning mode */}
          {tutorMode === 'reasoning' && (
            <InputField
              value={input}
              onChange={setInput}
              onSubmit={handleSubmit}
              loading={isLoading}
              placeholder="What would you like to explore or understand better? Ask me about any topic..."
            />
          )}
        </div>
      </div>
    </>
  );
};

export default SocraticTutor;