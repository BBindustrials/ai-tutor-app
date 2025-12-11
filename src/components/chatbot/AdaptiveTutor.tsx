import React, {useState, useEffect, useRef, useCallback} from 'react';
import {callOpenRouterApi} from '../../services/openrouterApi';
import {UserProfile, ChatMessage as ChatMessageType} from '../../types';
import {getAdaptiveTutorQuizPrompt, getAdaptiveTutorLessonPrompt} from '../../utils/prompts';
import {supabase} from '../../services/supabase';
import ChatMessage from '../common/ChatMessage';
import InputField from '../common/InputField';
import {validateLaTeX} from '../../utils/mathUtils';
import {useTTS} from '../../contexts/TTSContext';
import '../../styles/components/AdaptiveTutor.css';

interface QuizQuestion {
  question: string;
  options: string[];
  correctAnswer: number;
}

interface QuizState {
  questions: QuizQuestion[];
  currentQuestion: number;
  answers: number[];
  isComplete: boolean;
}

interface ChatSession {
  id: string;
  title: string;
  timestamp: Date;
  messages: ChatMessageType[];
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  isTemporary?: boolean;
  quiz_completed?: boolean;
  quiz_results?: string;
}

interface AdaptiveTutorProps {
  userProfile: UserProfile;
  sessionId?: string;
}

const AdaptiveTutor: React.FC<AdaptiveTutorProps> = ({userProfile, sessionId}) => {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessageType[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [customAreaOfStudy] = useState('');
  const [otherAreaOfStudy] = useState('');
  const [difficulty, setDifficulty] = useState<'beginner' | 'intermediate' | 'advanced'>('intermediate');
  const [sidebarOpen, setSidebarOpen] = useState(window.innerWidth > 768);
  const [searchQuery, setSearchQuery] = useState('');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');
  
  // Quiz-specific states
  const [quizState, setQuizState] = useState<QuizState | null>(null);
  const [isGeneratingQuiz, setIsGeneratingQuiz] = useState(false);
  const [topicForQuiz, setTopicForQuiz] = useState('');
  const [quizStarted, setQuizStarted] = useState(false);

  const {speak, isMessageSpeaking} = useTTS();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({behavior: 'smooth'});
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, quizState]);

  useEffect(() => {
    const loadSessions = async () => {
      const {data: {user}, error: authError} = await supabase.auth.getUser();
      if (authError || !user) {
        setErrorMessage('Failed to authenticate user. Please log in again.');
        return;
      }

      const {data, error} = await supabase
        .from('chat_sessions')
        .select('*')
        .eq('user_id', user.id)
        .eq('chat_type', 'adaptive-tutor')
        .order('created_at', {ascending: false});

      if (error) {
        setErrorMessage('Error loading sessions: ' + error.message);
        console.error('Error loading sessions:', error);
        return;
      }

      const loadedSessions: ChatSession[] = await Promise.all(
        data.map(async (session) => {
          const {data: msgs, error: msgError} = await supabase
            .from('chat_messages')
            .select('*')
            .eq('session_id', session.id)
            .order('created_at', {ascending: true});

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
            quiz_completed: session.quiz_completed || false,
            quiz_results: session.quiz_results,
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
        if (initialSession.quiz_completed) {
          setQuizStarted(true);
        }
      } else {
        const tempSession: ChatSession = {
          id: `temp-${Date.now()}`,
          title: 'New Adaptive Tutor Session',
          timestamp: new Date(),
          messages: [],
          difficulty: 'intermediate',
          isTemporary: true,
          quiz_completed: false,
        };
        setSessions([tempSession]);
        setCurrentSessionId(tempSession.id);
        setMessages([]);
        setDifficulty('intermediate');
      }
    };

    loadSessions();
  }, [sessionId]);

  const generateChatTitle = (firstMessage: string): string => {
    const words = firstMessage.trim().split(' ').slice(0, 6);
    return words.join(' ') + (words.length < firstMessage.split(' ').length ? '...' : '');
  };

  const saveChatSession = async (session: ChatSession) => {
    const {data: {user}, error: authError} = await supabase.auth.getUser();
    if (authError || !user) {
      setErrorMessage('Failed to authenticate user. Please log in again.');
      return null;
    }

    const {data, error} = await supabase
      .from('chat_sessions')
      .insert({
        user_id: user.id,
        title: session.title,
        chat_type: 'adaptive-tutor',
        created_at: session.timestamp.toISOString(),
        difficulty: session.difficulty,
        quiz_completed: session.quiz_completed || false,
        quiz_results: session.quiz_results,
      })
      .select()
      .single();

    if (error) {
      setErrorMessage('Error creating chat session: ' + error.message);
      console.error('Error creating chat session:', error);
      return null;
    }

    return {...session, id: data.id, isTemporary: false};
  };

  const saveChatMessage = async (sessionId: string, role: 'user' | 'assistant', content: string) => {
    if (!sessionId) {
      setErrorMessage('No active session. Please start a new chat.');
      return null;
    }

    const {data, error} = await supabase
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

  const updateChatTitle = async (sessionId: string, newTitle: string) => {
    if (!sessionId) return;

    const {error} = await supabase
      .from('chat_sessions')
      .update({title: newTitle})
      .eq('id', sessionId);

    if (error) {
      setErrorMessage('Error updating title: ' + error.message);
      console.error('Error updating title:', error);
      return;
    }

    setSessions(prev => prev.map(session => 
      session.id === sessionId 
        ? {...session, title: newTitle}
        : session
    ));
  };

  const updateQuizCompletion = async (sessionId: string, quizResults: string) => {
    if (!sessionId || sessionId.startsWith('temp-')) return;

    const {error} = await supabase
      .from('chat_sessions')
      .update({
        quiz_completed: true,
        quiz_results: quizResults,
      })
      .eq('id', sessionId);

    if (error) {
      setErrorMessage('Error updating quiz completion: ' + error.message);
      console.error('Error updating quiz completion:', error);
    }
  };

  const getEffectiveAreaOfStudy = () => {
    if (customAreaOfStudy === 'Other' && otherAreaOfStudy.trim()) {
      return otherAreaOfStudy.trim();
    }
    return customAreaOfStudy || userProfile.area_of_study;
  };

  const handleStartQuiz = async () => {
    if (!input.trim() || isLoading) return;

    const topic = input.trim();
    setTopicForQuiz(topic);
    setIsGeneratingQuiz(true);
    setIsLoading(true);
    setErrorMessage('');

    let newSessionId = currentSessionId;
    let isNewSession = messages.length === 0 && sessions.find(s => s.id === currentSessionId)?.isTemporary;

    if (isNewSession) {
      const tempSession = sessions.find(s => s.id === currentSessionId);
      if (tempSession) {
        const title = `Quiz: ${generateChatTitle(topic)}`;
        const sessionToSave = {...tempSession, title};
        const savedSession = await saveChatSession(sessionToSave);
        if (!savedSession) {
          setIsLoading(false);
          setIsGeneratingQuiz(false);
          return;
        }
        newSessionId = savedSession.id;
        setSessions(prev => prev.map(s => s.id === currentSessionId ? savedSession : s));
        setCurrentSessionId(newSessionId);
      }
    } else {
      const title = `Quiz: ${generateChatTitle(topic)}`;
      await updateChatTitle(newSessionId, title);
    }

    const userMessage: ChatMessageType = {
      id: Date.now().toString(),
      role: 'user',
      content: `I want to learn about: ${topic}`,
      timestamp: new Date(),
      chat_type: 'adaptive-tutor',
    };

    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    await saveChatMessage(newSessionId, 'user', userMessage.content);

    try {
      const effectiveAreaOfStudy = getEffectiveAreaOfStudy();
      const quizPrompt = getAdaptiveTutorQuizPrompt(userProfile, topic, effectiveAreaOfStudy);

      const systemMessage = `You are a quiz generator for BB EdTech's Adaptive Tutor. Generate EXACTLY 10 multiple-choice questions to assess the learner's understanding of the given topic.

CRITICAL: Respond ONLY with valid JSON. No preamble, no markdown, no backticks. Just the JSON object.

Format:
{
  "questions": [
    {
      "question": "Question text here?",
      "options": ["Option 1", "Option 2", "Option 3", "Option 4", "I don't know / I need to learn this"],
      "correctAnswer": 0
    }
  ]
}

Rules:
- Exactly 10 questions
- Each question has exactly 5 options
- The 5th option MUST always be "I don't know / I need to learn this"
- Options 0-3 should be plausible but with only ONE correct answer
- Make some options confusing but clearly wrong for those who understand
- correctAnswer is the index (0-3) of the correct option
- Questions should progressively test deeper understanding`;

      const response = await callOpenRouterApi(quizPrompt, userProfile, systemMessage);
      
      let cleanResponse = response.trim();
      cleanResponse = cleanResponse.replace(/```json\n?/g, '').replace(/```\n?/g, '');
      
      const quizData = JSON.parse(cleanResponse);

      if (!quizData.questions || quizData.questions.length !== 10) {
        throw new Error('Invalid quiz format: must have exactly 10 questions');
      }

      setQuizState({
        questions: quizData.questions,
        currentQuestion: 0,
        answers: [],
        isComplete: false,
      });

      setQuizStarted(true);
      setInput('');

      const assistantMessage: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: `Great! I've prepared a 10-question quiz to assess your current understanding of **${topic}**. This will help me identify any gaps and create a personalized lesson just for you.\n\n**Instructions:**\n- Answer each question honestly\n- If you're unsure, select "I don't know / I need to learn this"\n- There's no penalty for not knowing—this helps me teach you better!\n\nLet's begin! 🎯`,
        timestamp: new Date(),
        chat_type: 'adaptive-tutor',
      };

      const updatedMessages = [...newMessages, assistantMessage];
      setMessages(updatedMessages);
      await saveChatMessage(newSessionId, 'assistant', assistantMessage.content);

    } catch (error) {
      console.error('Error generating quiz:', error);
      setErrorMessage('Failed to generate quiz. Please try again with a different topic.');
      
      const errorMsg: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: 'Sorry, I encountered an error while generating the quiz. Please try again with a clearer or simpler topic.',
        timestamp: new Date(),
        chat_type: 'adaptive-tutor',
      };
      
      const updatedMessages = [...newMessages, errorMsg];
      setMessages(updatedMessages);
      await saveChatMessage(newSessionId, 'assistant', errorMsg.content);
    } finally {
      setIsLoading(false);
      setIsGeneratingQuiz(false);
    }
  };

  const handleQuizAnswer = async (answerIndex: number) => {
    if (!quizState || isLoading) return;

    const newAnswers = [...quizState.answers, answerIndex];
    const nextQuestion = quizState.currentQuestion + 1;

    if (nextQuestion < quizState.questions.length) {
      setQuizState({
        ...quizState,
        currentQuestion: nextQuestion,
        answers: newAnswers,
      });
    } else {
      setQuizState({
        ...quizState,
        answers: newAnswers,
        isComplete: true,
      });

      setIsLoading(true);

      const correctCount = newAnswers.filter((ans, idx) => 
        ans === quizState.questions[idx].correctAnswer
      ).length;

      const iDontKnowCount = newAnswers.filter(ans => ans === 4).length;
      const incorrectCount = 10 - correctCount - iDontKnowCount;

      const gapAnalysis = quizState.questions.map((q, idx) => ({
        question: q.question,
        userAnswer: q.options[newAnswers[idx]],
        correctAnswer: q.options[q.correctAnswer],
        isCorrect: newAnswers[idx] === q.correctAnswer,
        admitted: newAnswers[idx] === 4,
      }));

      const quizResultsSummary = `Score: ${correctCount}/10 correct | ${iDontKnowCount} admitted gaps | ${incorrectCount} misconceptions`;
      await updateQuizCompletion(currentSessionId, quizResultsSummary);

      const resultsMessage: ChatMessageType = {
        id: Date.now().toString(),
        role: 'assistant',
        content: `**Quiz Complete!** 🎉\n\n**Results:**\n- ✅ Correct: ${correctCount}/10\n- 🤔 "I don't know": ${iDontKnowCount}\n- ❌ Incorrect: ${incorrectCount}\n\nNow analyzing your responses to identify knowledge gaps and craft a personalized lesson...`,
        timestamp: new Date(),
        chat_type: 'adaptive-tutor',
      };

      setMessages(prev => [...prev, resultsMessage]);
      await saveChatMessage(currentSessionId, 'assistant', resultsMessage.content);

      try {
        const effectiveAreaOfStudy = getEffectiveAreaOfStudy();
        const lessonPrompt = getAdaptiveTutorLessonPrompt(
          userProfile,
          topicForQuiz,
          difficulty,
          gapAnalysis,
          effectiveAreaOfStudy
        );

        const systemMessage = `You are BB EdTech's Adaptive Tutor. Based on the quiz analysis, create a comprehensive, personalized lesson that:

1. Highlights the specific gaps in understanding
2. Addresses misconceptions revealed by incorrect answers
3. Builds from what the learner already knows
4. Uses culturally relevant examples from ${userProfile.country}, ${userProfile.state}
5. Matches the ${difficulty} difficulty level

Structure the lesson professionally with clear headings, explanations, examples, and practice opportunities.
Use LaTeX for math expressions and markdown for formatting.`;

        const lessonResponse = await callOpenRouterApi(lessonPrompt, userProfile, systemMessage);
        const finalLesson = validateLaTeX(lessonResponse);

        const lessonMessage: ChatMessageType = {
          id: (Date.now() + 1).toString(),
          role: 'assistant',
          content: finalLesson,
          timestamp: new Date(),
          chat_type: 'adaptive-tutor',
        };

        setMessages(prev => [...prev, lessonMessage]);
        await saveChatMessage(currentSessionId, 'assistant', finalLesson);

      } catch (error) {
        console.error('Error generating lesson:', error);
        setErrorMessage('Failed to generate personalized lesson.');
      } finally {
        setIsLoading(false);
        setQuizState(null);
      }
    }
  };

  const handleRegularChat = async () => {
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

    const newMessages = [...messages, userMessage];
    setMessages(newMessages);
    await saveChatMessage(currentSessionId, 'user', input);
    setInput('');

    try {
      const effectiveAreaOfStudy = getEffectiveAreaOfStudy();
      const systemMessage = `You are BB EdTech's Adaptive Tutor specializing in ${effectiveAreaOfStudy}. Answer questions and provide explanations at the ${difficulty} level.`;
      
      const response = await callOpenRouterApi(input, userProfile, systemMessage);
      const finalResponse = validateLaTeX(response);

      const assistantMessage: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: finalResponse,
        timestamp: new Date(),
        chat_type: 'adaptive-tutor',
      };

      setMessages(prev => [...prev, assistantMessage]);
      await saveChatMessage(currentSessionId, 'assistant', finalResponse);

    } catch (error) {
      console.error('Error:', error);
      setErrorMessage('Failed to get response. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = () => {
    const session = sessions.find(s => s.id === currentSessionId);
    if (!session?.quiz_completed && !quizStarted) {
      handleStartQuiz();
    } else {
      handleRegularChat();
    }
  };

  const createNewChat = useCallback(() => {
    const tempSession: ChatSession = {
      id: `temp-${Date.now()}`,
      title: 'New Adaptive Tutor Session',
      timestamp: new Date(),
      messages: [],
      difficulty: 'intermediate',
      isTemporary: true,
      quiz_completed: false,
    };

    setSessions(prev => [tempSession, ...prev]);
    setCurrentSessionId(tempSession.id);
    setMessages([]);
    setDifficulty('intermediate');
    setErrorMessage('');
    setQuizState(null);
    setQuizStarted(false);
    setTopicForQuiz('');
  }, []);

  const switchToSession = (sessionId: string) => {
    const session = sessions.find(s => s.id === sessionId);
    if (session) {
      setCurrentSessionId(sessionId);
      setMessages(session.messages);
      setDifficulty(session.difficulty);
      setErrorMessage('');
      setQuizState(null);
      setQuizStarted(session.quiz_completed || false);
    }
  };

  const deleteSession = async (sessionId: string) => {
    const session = sessions.find(s => s.id === sessionId);
    if (session?.isTemporary) {
      setSessions(prev => prev.filter(s => s.id !== sessionId));
    } else {
      await supabase.from('chat_messages').delete().eq('session_id', sessionId);
      await supabase.from('chat_sessions').delete().eq('id', sessionId);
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

  const handleEditMessage = async (messageId: string, newContent: string) => {
    await supabase.from('chat_messages').update({content: newContent}).eq('id', messageId);
    setMessages(prev => prev.map(msg => 
      msg.id === messageId ? {...msg, content: newContent} : msg
    ));
  };

  const handleTryAgain = async (messageId: string) => {
    console.log('Try again:', messageId);
  };

  const handleLike = async (messageId: string) => {
    console.log('Liked:', messageId);
  };

  const handleDislike = async (messageId: string) => {
    console.log('Disliked:', messageId);
  };

  const handleShare = async (messageId: string) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/message/${messageId}`);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  };

  const handleExportPDF = async (messageId: string) => {
    const message = messages.find(msg => msg.id === messageId);
    if (!message) return;
    
    const printWindow = window.open('', '_blank');
    if (printWindow) {
      printWindow.document.write(`<html><head><title>Export</title></head><body><pre>${message.content}</pre></body></html>`);
      printWindow.document.close();
      printWindow.print();
    }
  };

  const filteredSessions = sessions.filter(session =>
    session.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const currentSession = sessions.find(s => s.id === currentSessionId);
  const showQuizInterface = quizState && !quizState.isComplete;

  return (
    <>
      <style>
        {`
          .quiz-container {
            max-width: 800px;
            margin: 20px auto;
            padding: 30px;
            background: rgba(255, 255, 255, 0.05);
            border-radius: 16px;
            border: 1px solid rgba(255, 255, 255, 0.1);
          }
          .quiz-progress {
            text-align: center;
            margin-bottom: 20px;
            font-size: 14px;
            color: #888;
          }
          .quiz-question {
            font-size: 18px;
            font-weight: 600;
            margin-bottom: 24px;
            line-height: 1.6;
          }
          .quiz-options {
            display: flex;
            flex-direction: column;
            gap: 12px;
          }
          .quiz-option {
            padding: 16px 20px;
            background: rgba(255, 255, 255, 0.03);
            border: 2px solid rgba(255, 255, 255, 0.1);
            border-radius: 12px;
            cursor: pointer;
            transition: all 0.2s;
            text-align: left;
          }
          .quiz-option:hover {
            background: rgba(255, 255, 255, 0.08);
            border-color: rgba(59, 130, 246, 0.5);
            transform: translateX(4px);
          }
          .quiz-option:last-child {
            border-color: rgba(251, 191, 36, 0.3);
            font-style: italic;
            color: #fbbf24;
          }
        `}
      </style>
      <div className={`adaptive-tutor-wrapper ${theme}`}>
        <div className="background-container">
          {theme === 'light' ? (
            <div className="morning-sky"></div>
          ) : (
            <div className="night-sky"></div>
          )}
        </div>

        {errorMessage && (
          <div className="error-message" style={{color: 'red', padding: '10px'}}>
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
              <div className="theme-toggle-sidebar">
                <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
                  {theme === 'dark' ? '☀️' : '🌙'}
                </button>
              </div>
              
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
                    <div className="session-title">
                      {session.quiz_completed && '✅ '}
                      {session.title}
                      {session.isTemporary && ' (Unsaved)'}
                    </div>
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
          <button
            className="sidebar-toggle"
            onClick={() => setSidebarOpen(!sidebarOpen)}
          >
            {sidebarOpen ? '◀' : '▶'}
          </button>

          <div className="chatbot-header">
            <h1 className="chatbot-title">ADAPTIVE TUTOR</h1>
            <p className="chatbot-tagline">
              <em>Quiz-based personalized learning</em>
            </p>
          </div>

          <div className="chat-messages-container" ref={chatContainerRef}>
            {messages.length === 0 && !showQuizInterface ? (
              <div className="welcome-message">
                <div className="welcome-icon">🎯✨</div>
                <h3>Welcome to Adaptive Tutor!</h3>
                <p>Enter any topic to start. I'll assess your knowledge with a 10-question quiz, then create a personalized lesson based on your gaps.</p>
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

            {showQuizInterface && (
              <div className="quiz-container">
                <div className="quiz-progress">
                  Question {quizState.currentQuestion + 1} of {quizState.questions.length}
                </div>
                <div className="quiz-question">
                  {quizState.questions[quizState.currentQuestion].question}
                </div>
                <div className="quiz-options">
                  {quizState.questions[quizState.currentQuestion].options.map((option, idx) => (
                    <div
                      key={idx}
                      className="quiz-option"
                      onClick={() => handleQuizAnswer(idx)}
                    >
                      {String.fromCharCode(65 + idx)}. {option}
                    </div>
                  ))}
                </div>
              </div>
            )}
            
            {isLoading && (
              <div className="typing-indicator">
                <div className="typing-dots">
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
                <span className="typing-text">
                  {isGeneratingQuiz ? 'Generating quiz questions...' : 'Processing...'}
                </span>
              </div>
            )}
            
            <div ref={messagesEndRef} />
          </div>

          {!showQuizInterface && (
            <InputField
              value={input}
              onChange={setInput}
              onSubmit={handleSubmit}
              loading={isLoading}
              placeholder={
                !currentSession?.quiz_completed && !quizStarted
                  ? "Enter a topic to start your personalized learning journey..."
                  : "Ask a follow-up question or request clarification..."
              }
            />
          )}
        </div>
      </div>
    </>
  );
};

export default AdaptiveTutor;