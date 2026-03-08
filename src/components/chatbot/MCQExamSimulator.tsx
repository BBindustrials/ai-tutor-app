/* eslint-disable @typescript-eslint/no-unused-vars */
/* eslint-disable react-hooks/exhaustive-deps */
import React, {useState, useEffect, useCallback, useRef} from 'react';
import {callOpenRouterApi} from '../../services/openrouterApi';
import {UserProfile, ChatMessage as ChatMessageType} from '../../types';
import {getMCQExamPrompt} from '../../utils/prompts';
import {supabase} from '../../services/supabase';
import ChatMessage from '../common/ChatMessage';
import InputField from '../common/InputField';
import MarkdownRenderer from '../common/MarkdownRenderer';
import {useTTS} from '../../contexts/TTSContext';
import {CreditService} from '../../services/creditService';
import SubscriptionModal from '../common/SubscriptionModal';
import '../../styles/components/MCQExamSimulator.css';

interface ExamQuestion {
  question: string;
  options: string[];
  correctAnswer: number;
  explanation: string;
}

interface ExamState {
  questions: ExamQuestion[];
  currentQuestion: number;
  answers: number[];
  isComplete: boolean;
  score: number;
  startTime: Date;
  endTime: Date | null;
  showResults: boolean;
}

interface ExamSession {
  id: string;
  title: string;
  timestamp: Date;
  messages: ChatMessageType[];
  examLevel: 'secondary' | 'university' | 'professional';
  config: ExamConfig;
  isTemporary?: boolean;
  exam_completed?: boolean;
  exam_results?: string;
  score_percentage?: number;
  correct_answers?: number;
  total_questions?: number;
  time_taken_minutes?: number;
  integrity_metrics?: {
    copyAttempts: number;
    pasteAttempts: number;
    tabSwitches: number;
  };
}

interface ExamConfig {
  examLevel: 'secondary' | 'university' | 'professional';
  questionCount: number;
  duration: number;
  
  secondary?: {
    class: string;
    subject: string;
    topics: string[];
    keywords: string[];
    examBody?: string[];
  };
  
  university?: {
    fieldOfStudy: string;
    level: 'Undergraduate' | 'Postgraduate' | 'Researcher';
    course: string;
    topics: string[];
    keywords: string[];
  };
  
  professional?: {
    fieldOfStudy: string;
    professionalBody: string;
    examName: string;
    expectedAreas: string[];
    keywords: string[];
  };
}

interface MCQExamSimulatorProps {
  userProfile: UserProfile;
  sessionId?: string;
}

// Utility function for parsing comma-separated values
const parseCommaSeparated = (value: string): string[] => {
  return value
    .split(',')
    .map(item => item.trim())
    .filter(item => item.length > 0);
};

// Utility function for safe number parsing
const parseNumberInput = (value: string, min: number, max: number, defaultValue: number): number => {
  if (value === '') return defaultValue;
  const num = parseInt(value);
  if (isNaN(num)) return defaultValue;
  return Math.min(max, Math.max(min, num));
};

const MCQExamSimulator: React.FC<MCQExamSimulatorProps> = ({userProfile, sessionId}) => {
  // State declarations
  const [sessions, setSessions] = useState<ExamSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessageType[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [errorDetails, setErrorDetails] = useState<string>('');
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');
  const [sidebarOpen, setSidebarOpen] = useState(window.innerWidth > 768);
  const [searchQuery, setSearchQuery] = useState('');
  
  // Credit and subscription states
  const [userCredits, setUserCredits] = useState<number>(0);
  const [subscriptionTier, setSubscriptionTier] = useState<string>('free');
  const [showSubscriptionModal, setShowSubscriptionModal] = useState(false);
  const [isCheckingCredits, setIsCheckingCredits] = useState(true);
  
  // Exam configuration states
  const [configStep, setConfigStep] = useState<'level' | 'details'>('level');
  const [examConfig, setExamConfig] = useState<ExamConfig>({
    examLevel: 'secondary',
    questionCount: 10,
    duration: 10,
    secondary: {
      class: '',
      subject: '',
      topics: [],
      keywords: [],
      examBody: []
    }
  });

  // Temporary state for number inputs to allow clearing
  const [tempQuestionCount, setTempQuestionCount] = useState<string>('10');
  const [tempDuration, setTempDuration] = useState<string>('10');

  // Temporary state for comma-separated inputs
  const [tempTopics, setTempTopics] = useState<string>('');
  const [tempKeywords, setTempKeywords] = useState<string>('');
  const [tempExamBody, setTempExamBody] = useState<string>('');
  const [tempExpectedAreas, setTempExpectedAreas] = useState<string>('');
  
  // Exam-specific states
  const [examState, setExamState] = useState<ExamState | null>(null);
  const [examStarted, setExamStarted] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number>(0);
  const [examIntegrity, setExamIntegrity] = useState({
    copyAttempts: 0,
    pasteAttempts: 0,
    tabSwitches: 0,
    lastFocusTime: Date.now(),
    lastTabSwitch: Date.now()
  });

  // Chat functionality
  const [chatInput, setChatInput] = useState('');
  const {speak, isMessageSpeaking} = useTTS();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  
  // Timer interval ref
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const isMountedRef = useRef(true);

  // Sync temporary states with config when config changes
  useEffect(() => {
    // Update number input temporaries
    setTempQuestionCount(examConfig.questionCount.toString());
    setTempDuration(examConfig.duration.toString());

    // Update comma-separated temporaries based on exam level
    if (examConfig.examLevel === 'secondary' && examConfig.secondary) {
      setTempTopics(examConfig.secondary.topics?.join(', ') || '');
      setTempKeywords(examConfig.secondary.keywords?.join(', ') || '');
      setTempExamBody(examConfig.secondary.examBody?.join(', ') || '');
    } else if (examConfig.examLevel === 'university' && examConfig.university) {
      setTempTopics(examConfig.university.topics?.join(', ') || '');
      setTempKeywords(examConfig.university.keywords?.join(', ') || '');
    } else if (examConfig.examLevel === 'professional' && examConfig.professional) {
      setTempExpectedAreas(examConfig.professional.expectedAreas?.join(', ') || '');
      setTempKeywords(examConfig.professional.keywords?.join(', ') || '');
    }
  }, [examConfig]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({behavior: 'smooth'});
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    // Set mounted flag
    isMountedRef.current = true;
    
    const loadData = async () => {
      if (isMountedRef.current) {
        await loadUserCredits();
        await loadSessions();
      }
    };
    
    loadData();
    
    // Handle window resize
    const handleResize = () => {
      if (isMountedRef.current) {
        setSidebarOpen(window.innerWidth > 768);
      }
    };
    
    window.addEventListener('resize', handleResize);
    
    return () => {
      isMountedRef.current = false;
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  // Load user credits and subscription info
  const loadUserCredits = async () => {
    try {
      const {data: {user}, error: authError} = await supabase.auth.getUser();
      if (authError || !user) {
        console.log('User not authenticated');
        setIsCheckingCredits(false);
        return;
      }

      const {data: profile, error} = await supabase
        .from('profiles')
        .select('credits, subscription_tier')
        .eq('id', user.id)
        .single();

      if (error) {
        console.error('Error loading user credits:', error);
        setIsCheckingCredits(false);
        return;
      }

      if (isMountedRef.current) {
        setUserCredits(profile?.credits || 0);
        setSubscriptionTier(profile?.subscription_tier || 'free');
        setIsCheckingCredits(false);
      }
    } catch (error) {
      console.error('Error in loadUserCredits:', error);
      setIsCheckingCredits(false);
    }
  };

  // Check if user has enough credits for exam generation
  const checkExamGenerationCredits = async (): Promise<boolean> => {
    try {
      const {data: {user}, error: authError} = await supabase.auth.getUser();
      if (authError || !user) {
        setErrorMessage('Please log in to generate exams');
        return false;
      }

      const canGenerate = await CreditService.canGenerateExam(user.id);
      
      if (isMountedRef.current) {
        setUserCredits(canGenerate.credits);
      }
      
      if (!canGenerate.canGenerate) {
        setErrorMessage(`You need at least 1 credit to generate an exam. You have ${canGenerate.credits} credits.`);
        setShowSubscriptionModal(true);
        return false;
      }
      
      return true;
    } catch (error) {
      console.error('Error checking credits:', error);
      setErrorMessage('Error checking credits. Please try again.');
      return false;
    }
  };

  // Load sessions with messages
  const loadSessions = async () => {
    try {
      const {data: {user}, error: authError} = await supabase.auth.getUser();
      if (authError || !user) {
        console.log('User not authenticated');
        return;
      }

      const {data: sessionData, error: sessionError} = await supabase
        .from('exam_sessions')
        .select('*')
        .eq('user_id', user.id)
        .eq('exam_type', 'mcq-simulator')
        .order('created_at', {ascending: false});

      if (sessionError) {
        console.error('Error loading exam sessions:', sessionError);
        return;
      }

      const loadedSessions: ExamSession[] = [];
      
      for (const session of sessionData) {
        try {
          const {data: msgs, error: msgError} = await supabase
            .from('exam_messages')
            .select('*')
            .eq('session_id', session.id)
            .order('created_at', {ascending: true});

          const sessionObj: ExamSession = {
            id: session.id,
            title: session.title,
            timestamp: new Date(session.created_at),
            messages: msgs?.map(msg => ({
              id: msg.id?.toString() || Date.now().toString(),
              role: msg.role,
              content: msg.content,
              timestamp: new Date(msg.created_at),
              chat_type: 'mcq-exam',
            })) || [],
            examLevel: session.exam_level,
            config: session.config,
            exam_completed: session.exam_completed,
            exam_results: session.exam_results,
            score_percentage: session.score_percentage,
            correct_answers: session.correct_answers,
            total_questions: session.total_questions,
            time_taken_minutes: session.time_taken_minutes,
            integrity_metrics: session.integrity_metrics,
            isTemporary: false
          };
          
          loadedSessions.push(sessionObj);
        } catch (error) {
          console.error('Error processing session:', error);
          loadedSessions.push({
            id: session.id,
            title: session.title,
            timestamp: new Date(session.created_at),
            messages: [],
            examLevel: session.exam_level,
            config: session.config,
            exam_completed: session.exam_completed,
            exam_results: session.exam_results,
            score_percentage: session.score_percentage,
            correct_answers: session.correct_answers,
            total_questions: session.total_questions,
            time_taken_minutes: session.time_taken_minutes,
            integrity_metrics: session.integrity_metrics,
            isTemporary: false
          });
        }
      }

      if (isMountedRef.current) {
        setSessions(loadedSessions);

        if (loadedSessions.length > 0) {
          const initialSession = sessionId 
            ? loadedSessions.find(s => s.id === sessionId) || loadedSessions[0]
            : loadedSessions[0];
          setCurrentSessionId(initialSession.id);
          setMessages(initialSession.messages);
          
          if (initialSession.exam_completed) {
            setExamStarted(true);
          }
        } else {
          createNewSession();
        }
      }
    } catch (error) {
      console.error('Error in loadSessions:', error);
    }
  };

  const createNewSession = () => {
    const tempSession: ExamSession = {
      id: `temp-${Date.now()}`,
      title: 'New MCQ Exam',
      timestamp: new Date(),
      messages: [],
      examLevel: 'secondary',
      config: examConfig,
      isTemporary: true,
      exam_completed: false,
    };
    
    if (isMountedRef.current) {
      setSessions(prev => [tempSession, ...prev]);
      setCurrentSessionId(tempSession.id);
      setMessages([]);
    }
  };

  // Save chat message to database
  const saveChatMessage = async (sessionId: string, role: 'user' | 'assistant', content: string) => {
    if (!sessionId || sessionId.startsWith('temp-')) {
      console.log('Skipping save for temporary session');
      return null;
    }

    try {
      const {data, error} = await supabase
        .from('exam_messages')
        .insert({
          session_id: sessionId,
          role,
          content,
          created_at: new Date().toISOString(),
        })
        .select()
        .single();

      if (error) {
        console.error('Error saving message:', error);
        return null;
      }

      return data;
    } catch (error) {
      console.error('Error in saveChatMessage:', error);
      return null;
    }
  };

  // Save exam session to database
  const saveExamSession = async (session: ExamSession) => {
    const {data: {user}, error: authError} = await supabase.auth.getUser();
    if (authError || !user) {
      setErrorMessage('Failed to authenticate user. Please log in again.');
      return null;
    }

    try {
      const {data, error} = await supabase
        .from('exam_sessions')
        .insert({
          user_id: user.id,
          title: session.title,
          exam_type: 'mcq-simulator',
          created_at: session.timestamp.toISOString(),
          exam_level: session.examLevel,
          config: session.config,
          question_count: session.config.questionCount,
          duration_minutes: session.config.duration,
          exam_completed: session.exam_completed || false,
          exam_results: session.exam_results,
          score_percentage: session.score_percentage,
          correct_answers: session.correct_answers,
          total_questions: session.total_questions,
          time_taken_minutes: session.time_taken_minutes,
          integrity_metrics: session.integrity_metrics,
        })
        .select()
        .single();

      if (error) {
        console.error('Error creating exam session:', error);
        setErrorMessage('Error creating exam session: ' + error.message);
        return null;
      }

      return {...session, id: data.id, isTemporary: false};
    } catch (error) {
      console.error('Error in saveExamSession:', error);
      return null;
    }
  };

  // Update exam session results
  const updateExamSessionResults = async (sessionId: string, results: any) => {
    if (!sessionId || sessionId.startsWith('temp-')) return;

    try {
      const {error} = await supabase
        .from('exam_sessions')
        .update(results)
        .eq('id', sessionId);

      if (error) {
        console.error('Error updating exam results:', error);
      }
    } catch (error) {
      console.error('Error in updateExamSessionResults:', error);
    }
  };

  // Calculate score and save results
  const calculateScore = useCallback(async (answers: number[], examState: ExamState | null) => {
    if (!examState) return;

    const correctCount = answers.filter((ans, idx) => 
      ans === examState.questions[idx].correctAnswer
    ).length;

    const score = Math.round((correctCount / examState.questions.length) * 100);
    const timeTaken = Math.round((Date.now() - examState.startTime.getTime()) / 1000 / 60);
    
    const resultsMessage = `## 📊 Exam Completed! 🎉\n\n**Score:** ${correctCount}/${examState.questions.length} (${score}%)\n\n**Time Taken:** ${timeTaken} minutes\n\n**Integrity Metrics:**\n- Copy attempts: ${examIntegrity.copyAttempts}\n- Paste attempts: ${examIntegrity.pasteAttempts}\n- Tab switches: ${examIntegrity.tabSwitches}\n\n**Review your answers below:**`;

    const resultsChatMessage: ChatMessageType = {
      id: Date.now().toString(),
      role: 'assistant',
      content: resultsMessage,
      timestamp: new Date(),
      chat_type: 'mcq-exam',
    };

    if (isMountedRef.current) {
      setMessages(prev => [...prev, resultsChatMessage]);
    }
    await saveChatMessage(currentSessionId, 'assistant', resultsMessage);

    const detailedResultsMarkdown = examState.questions.map((q, idx) => {
      const userAnswer = answers[idx];
      const isCorrect = userAnswer === q.correctAnswer;
      const userAnswerText = userAnswer >= 0 ? q.options[userAnswer] : 'Not answered';
      
      return `### Question ${idx + 1}: ${isCorrect ? '✅ Correct' : '❌ Incorrect'}\n\n` +
             `**Question:** ${q.question}\n\n` +
             `**Your Answer:** ${userAnswerText}\n\n` +
             `**Correct Answer:** ${q.options[q.correctAnswer]}\n\n` +
             `**Explanation:** ${q.explanation}\n\n` +
             `---\n\n`;
    }).join('');

    const detailedResultsMessage: ChatMessageType = {
      id: (Date.now() + 1).toString(),
      role: 'assistant',
      content: `## 📝 Detailed Results Breakdown\n\n${detailedResultsMarkdown}`,
      timestamp: new Date(),
      chat_type: 'mcq-exam',
    };

    if (isMountedRef.current) {
      setMessages(prev => [...prev, detailedResultsMessage]);
    }
    await saveChatMessage(currentSessionId, 'assistant', detailedResultsMessage.content);

    await updateExamSessionResults(currentSessionId, {
      exam_completed: true,
      exam_results: resultsMessage,
      score_percentage: score,
      correct_answers: correctCount,
      total_questions: examState.questions.length,
      time_taken_minutes: timeTaken,
      integrity_metrics: {
        copyAttempts: examIntegrity.copyAttempts,
        pasteAttempts: examIntegrity.pasteAttempts,
        tabSwitches: examIntegrity.tabSwitches
      }
    });

    if (isMountedRef.current) {
      setSessions(prev => prev.map(session => 
        session.id === currentSessionId 
          ? {
              ...session,
              exam_completed: true,
              exam_results: resultsMessage,
              score_percentage: score,
              correct_answers: correctCount,
              total_questions: examState.questions.length,
              time_taken_minutes: timeTaken,
              integrity_metrics: {
                copyAttempts: examIntegrity.copyAttempts,
                pasteAttempts: examIntegrity.pasteAttempts,
                tabSwitches: examIntegrity.tabSwitches
              }
            }
          : session
      ));

      setExamState(prev => prev ? {
        ...prev,
        score,
        isComplete: true,
        endTime: new Date(),
        showResults: true,
        answers: answers
      } : null);
    }

    setTimeout(() => {
      if (isMountedRef.current) {
        loadSessions();
      }
    }, 1000);

  }, [currentSessionId, examIntegrity]);

  // Timer effect
  useEffect(() => {
    if (examState && !examState.isComplete && timeLeft > 0) {
      if (timerIntervalRef.current) {
        clearInterval(timerIntervalRef.current);
      }
      
      timerIntervalRef.current = setInterval(() => {
        if (isMountedRef.current) {
          setTimeLeft(prev => {
            if (prev <= 1) {
              if (examState) {
                const remainingAnswers = Array(examState.questions.length - examState.answers.length).fill(-1);
                const allAnswers = [...examState.answers, ...remainingAnswers];
                
                setExamState(prevState => prevState ? {
                  ...prevState,
                  answers: allAnswers,
                  isComplete: true,
                  endTime: new Date()
                } : null);
                
                calculateScore(allAnswers, examState);
              }
              
              if (timerIntervalRef.current) {
                clearInterval(timerIntervalRef.current);
              }
              
              return 0;
            }
            return prev - 1;
          });
        }
      }, 1000);
      
      return () => {
        if (timerIntervalRef.current) {
          clearInterval(timerIntervalRef.current);
        }
      };
    }
  }, [examState, timeLeft, calculateScore]);

  // Enhanced exam integrity with tab switching prevention
  useEffect(() => {
    if (examStarted && examState && !examState.isComplete) {
      const handleCopy = (e: ClipboardEvent) => {
        e.preventDefault();
        if (isMountedRef.current) {
          setExamIntegrity(prev => ({
            ...prev,
            copyAttempts: prev.copyAttempts + 1
          }));
        }
        return false;
      };

      const handlePaste = (e: ClipboardEvent) => {
        e.preventDefault();
        if (isMountedRef.current) {
          setExamIntegrity(prev => ({
            ...prev,
            pasteAttempts: prev.pasteAttempts + 1
          }));
        }
        return false;
      };

      const handleVisibilityChange = () => {
        if (document.hidden) {
          const now = Date.now();
          const timeSinceLastSwitch = now - examIntegrity.lastTabSwitch;
          
          if (timeSinceLastSwitch > 2000) {
            if (isMountedRef.current) {
              setExamIntegrity(prev => ({
                ...prev,
                tabSwitches: prev.tabSwitches + 1,
                lastTabSwitch: now
              }));
            }
            
            setTimeout(() => {
              document.title = "⚠️ Warning: Return to Exam!";
              setTimeout(() => {
                document.title = "MCQ Exam Simulator - Active Exam";
              }, 1000);
            }, 100);
            
            window.focus();
          }
        }
      };

      const handleContextMenu = (e: MouseEvent) => {
        e.preventDefault();
        return false;
      };

      const handleKeyDown = (e: KeyboardEvent) => {
        if (
          e.key === 'F12' ||
          (e.ctrlKey && e.shiftKey && (e.key === 'I' || e.key === 'J' || e.key === 'C')) ||
          (e.ctrlKey && e.key === 'u')
        ) {
          e.preventDefault();
          return false;
        }
      };

      const handleBeforeUnload = (e: BeforeUnloadEvent) => {
        if (!examState?.isComplete) {
          e.preventDefault();
          e.returnValue = 'You have an active exam. Are you sure you want to leave?';
          return e.returnValue;
        }
      };

      document.addEventListener('contextmenu', handleContextMenu);
      document.addEventListener('copy', handleCopy);
      document.addEventListener('paste', handlePaste);
      document.addEventListener('visibilitychange', handleVisibilityChange);
      document.addEventListener('keydown', handleKeyDown);
      window.addEventListener('beforeunload', handleBeforeUnload);

      document.title = "MCQ Exam Simulator - Active Exam";

      return () => {
        document.removeEventListener('contextmenu', handleContextMenu);
        document.removeEventListener('copy', handleCopy);
        document.removeEventListener('paste', handlePaste);
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        document.removeEventListener('keydown', handleKeyDown);
        window.removeEventListener('beforeunload', handleBeforeUnload);
        document.title = "MCQ Exam Simulator";
      };
    }
  }, [examStarted, examState, examIntegrity.lastTabSwitch]);

  // Step 1: Handle Exam Level Selection
  const handleLevelSelect = (level: 'secondary' | 'university' | 'professional') => {
    setExamConfig(prev => ({...prev, examLevel: level}));
    
    switch(level) {
      case 'secondary':
        setExamConfig(prev => ({
          ...prev,
          questionCount: 10,
          duration: 10,
          secondary: {
            class: '',
            subject: '',
            topics: [],
            keywords: [],
            examBody: []
          },
          university: undefined,
          professional: undefined
        }));
        break;
      case 'university':
        setExamConfig(prev => ({
          ...prev,
          questionCount: 15,
          duration: 20,
          university: {
            fieldOfStudy: '',
            level: 'Undergraduate',
            course: '',
            topics: [],
            keywords: []
          },
          secondary: undefined,
          professional: undefined
        }));
        break;
      case 'professional':
        setExamConfig(prev => ({
          ...prev,
          questionCount: 20,
          duration: 30,
          professional: {
            fieldOfStudy: '',
            professionalBody: '',
            examName: '',
            expectedAreas: [],
            keywords: []
          },
          secondary: undefined,
          university: undefined
        }));
        break;
    }
    
    setConfigStep('details');
  };

  // Handle configuration changes
  const handleConfigChange = (field: string, value: any) => {
    setExamConfig(prev => {
      const newConfig = {...prev};
      
      if (field.startsWith('secondary.')) {
        const subField = field.split('.')[1];
        if (newConfig.secondary) {
          newConfig.secondary = {...newConfig.secondary, [subField]: value};
        }
      } else if (field.startsWith('university.')) {
        const subField = field.split('.')[1];
        if (newConfig.university) {
          newConfig.university = {...newConfig.university, [subField]: value};
        }
      } else if (field.startsWith('professional.')) {
        const subField = field.split('.')[1];
        if (newConfig.professional) {
          newConfig.professional = {...newConfig.professional, [subField]: value};
        }
      } else {
        (newConfig as any)[field] = value;
      }
      
      return newConfig;
    });
  };

  // Handle number input changes with clear support
  const handleQuestionCountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setTempQuestionCount(value);
    
    // Only update config if value is not empty
    if (value !== '') {
      const num = parseNumberInput(value, 5, 50, 10);
      handleConfigChange('questionCount', num);
    }
  };

  const handleDurationChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setTempDuration(value);
    
    // Only update config if value is not empty
    if (value !== '') {
      const maxDuration = examConfig.examLevel === 'secondary' ? 90 : 
                         examConfig.examLevel === 'university' ? 120 : 180;
      const num = parseNumberInput(value, 5, maxDuration, 10);
      handleConfigChange('duration', num);
    }
  };

  // Handle blur events for number inputs - ensure they have a value
  const handleQuestionCountBlur = () => {
    if (tempQuestionCount === '') {
      const defaultValue = 10;
      setTempQuestionCount(defaultValue.toString());
      handleConfigChange('questionCount', defaultValue);
    }
  };

  const handleDurationBlur = () => {
    if (tempDuration === '') {
      const defaultValue = examConfig.examLevel === 'secondary' ? 10 : 
                          examConfig.examLevel === 'university' ? 20 : 30;
      setTempDuration(defaultValue.toString());
      handleConfigChange('duration', defaultValue);
    }
  };

  // Handle comma-separated input blur events
  const handleTopicsBlur = () => {
    const topics = parseCommaSeparated(tempTopics);
    if (examConfig.examLevel === 'secondary' && examConfig.secondary) {
      handleConfigChange('secondary.topics', topics);
    } else if (examConfig.examLevel === 'university' && examConfig.university) {
      handleConfigChange('university.topics', topics);
    }
  };

  const handleKeywordsBlur = () => {
    const keywords = parseCommaSeparated(tempKeywords);
    if (examConfig.examLevel === 'secondary' && examConfig.secondary) {
      handleConfigChange('secondary.keywords', keywords);
    } else if (examConfig.examLevel === 'university' && examConfig.university) {
      handleConfigChange('university.keywords', keywords);
    } else if (examConfig.examLevel === 'professional' && examConfig.professional) {
      handleConfigChange('professional.keywords', keywords);
    }
  };

  const handleExamBodyBlur = () => {
    if (examConfig.examLevel === 'secondary' && examConfig.secondary) {
      const examBody = parseCommaSeparated(tempExamBody);
      handleConfigChange('secondary.examBody', examBody);
    }
  };

  const handleExpectedAreasBlur = () => {
    if (examConfig.examLevel === 'professional' && examConfig.professional) {
      const expectedAreas = parseCommaSeparated(tempExpectedAreas);
      handleConfigChange('professional.expectedAreas', expectedAreas);
    }
  };

  // Validate configuration
  const validateConfig = () => {
    setErrorDetails('');
    
    if (examConfig.examLevel === 'secondary' && examConfig.secondary) {
      if (!examConfig.secondary.class.trim()) {
        setErrorMessage('Class/Grade is required');
        return false;
      }
      if (!examConfig.secondary.subject.trim()) {
        setErrorMessage('Subject is required');
        return false;
      }
    } else if (examConfig.examLevel === 'university' && examConfig.university) {
      if (!examConfig.university.fieldOfStudy.trim()) {
        setErrorMessage('Field of Study is required');
        return false;
      }
      if (!examConfig.university.course.trim()) {
        setErrorMessage('Course/Module is required');
        return false;
      }
    } else if (examConfig.examLevel === 'professional' && examConfig.professional) {
      if (!examConfig.professional.fieldOfStudy.trim()) {
        setErrorMessage('Field of Study is required');
        return false;
      }
      if (!examConfig.professional.professionalBody.trim()) {
        setErrorMessage('Professional Body is required');
        return false;
      }
      if (!examConfig.professional.examName.trim()) {
        setErrorMessage('Exam Name is required');
        return false;
      }
    }
    
    if (examConfig.questionCount < 5 || examConfig.questionCount > 50) {
      setErrorMessage('Number of questions must be between 5 and 50');
      return false;
    }
    
    const maxDuration = examConfig.examLevel === 'secondary' ? 90 : 
                       examConfig.examLevel === 'university' ? 120 : 180;
    if (examConfig.duration < 5 || examConfig.duration > maxDuration) {
      setErrorMessage(`Duration must be between 5 and ${maxDuration} minutes`);
      return false;
    }
    
    return true;
  };

  // Start Exam with credit check and consumption
  const handleStartExam = async () => {
    if (!validateConfig()) return;
    
    const hasEnoughCredits = await checkExamGenerationCredits();
    if (!hasEnoughCredits) {
      return;
    }
    
    setIsLoading(true);
    setErrorMessage('');
    setErrorDetails('');
    
    let newSessionId = currentSessionId;
    let isNewSession = messages.length === 0 && sessions.find(s => s.id === currentSessionId)?.isTemporary;

    let title = '';
    if (examConfig.examLevel === 'secondary' && examConfig.secondary) {
      title = `${examConfig.secondary.class} ${examConfig.secondary.subject} Practice`;
    } else if (examConfig.examLevel === 'university' && examConfig.university) {
      title = `${examConfig.university.course} Exam Practice`;
    } else if (examConfig.examLevel === 'professional' && examConfig.professional) {
      title = `${examConfig.professional.examName} Practice Test`;
    }

    try {
      const {data: {user}} = await supabase.auth.getUser();
      if (!user) {
        setErrorMessage('User not authenticated');
        setIsLoading(false);
        return;
      }

      const creditResult = await CreditService.consumeCredits(
        user.id,
        'mcq',
        `MCQ Exam: ${title}`
      );

      if (!creditResult.success) {
        setErrorMessage('Failed to consume credit. Please try again.');
        setIsLoading(false);
        return;
      }

      if (isMountedRef.current) {
        setUserCredits(creditResult.remainingCredits);
      }

    } catch (error) {
      console.error('Error consuming credit:', error);
      setErrorMessage('Failed to process credit. Please try again.');
      setIsLoading(false);
      return;
    }

    if (isNewSession) {
      const tempSession = sessions.find(s => s.id === currentSessionId);
      if (tempSession) {
        const sessionToSave = {
          ...tempSession,
          title,
          examLevel: examConfig.examLevel,
          config: examConfig
        };
        const savedSession = await saveExamSession(sessionToSave);
        if (!savedSession) {
          setIsLoading(false);
          return;
        }
        newSessionId = savedSession.id;
        if (isMountedRef.current) {
          setSessions(prev => prev.map(s => s.id === currentSessionId ? savedSession : s));
          setCurrentSessionId(newSessionId);
        }
      }
    }

    const configMessage = `Starting ${examConfig.questionCount}-question ${examConfig.examLevel} exam...`;
    const userMessage: ChatMessageType = {
      id: Date.now().toString(),
      role: 'user',
      content: configMessage,
      timestamp: new Date(),
      chat_type: 'mcq-exam',
    };

    const newMessages = [...messages, userMessage];
    if (isMountedRef.current) {
      setMessages(newMessages);
    }
    await saveChatMessage(newSessionId, 'user', userMessage.content);

    try {
      const examPrompt = getMCQExamPrompt(examConfig, userProfile);
      
      const systemMessage = `You are an MCQ Exam Generator for BB EdTech. Generate exactly ${examConfig.questionCount} multiple-choice questions based on the provided configuration.

CRITICAL INSTRUCTIONS FOR MATHEMATICAL ACCURACY:
1. Double-check ALL calculations and equations for accuracy
2. Verify that all mathematical statements are logically consistent
3. Use proper LaTeX formatting: $x^2$ for inline, $$E = mc^2$$ for display
4. Include step-by-step reasoning in explanations for mathematical problems
5. Ensure all numerical answers are correct

Format your response as valid JSON:
{
  "questions": [
    {
      "question": "Clear, well-formulated question text? Use **bold** for emphasis and $x^2$ for math",
      "options": ["Option A with **bold** text", "Option B with $\\sqrt{x}$", "Option C", "Option D"],
      "correctAnswer": 0,
      "explanation": "Detailed explanation using **bold**, *italics*, and LaTeX like $\\int_a^b f(x) dx$"
    }
  ]
}

Rules:
- Exactly ${examConfig.questionCount} questions
- Each question has exactly 4 options (A, B, C, D)
- Only ONE correct answer per question
- Questions should test understanding, not just recall
- Include detailed explanations for the correct answer
- Use proper Markdown and LaTeX formatting throughout`;

      const response = await callOpenRouterApi(examPrompt, userProfile, systemMessage);
      
      let cleanResponse = response.trim();
      cleanResponse = cleanResponse.replace(/```json\n?/g, '').replace(/```\n?/g, '');
      
      const examData = JSON.parse(cleanResponse);

      if (!examData.questions || examData.questions.length !== examConfig.questionCount) {
        throw new Error(`Invalid exam format: expected ${examConfig.questionCount} questions but got ${examData.questions?.length || 0}`);
      }

      if (isMountedRef.current) {
        setExamState({
          questions: examData.questions,
          currentQuestion: 0,
          answers: Array(examConfig.questionCount).fill(-1),
          isComplete: false,
          score: 0,
          startTime: new Date(),
          endTime: null,
          showResults: false
        });

        setTimeLeft(examConfig.duration * 60);
        setExamStarted(true);
      }

      const assistantMessage: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: `## 📚 Exam Started! ⏱️\n\nYou have **${examConfig.duration} minutes** to complete **${examConfig.questionCount}** questions.\n\n### Instructions:\n1. Read each question carefully\n2. Select the best answer\n3. Use navigation buttons to move between questions\n4. Submit when you're ready\n5. Timer will auto-submit when time expires\n\n**Good luck!** 🍀`,
        timestamp: new Date(),
        chat_type: 'mcq-exam',
      };

      const updatedMessages = [...newMessages, assistantMessage];
      if (isMountedRef.current) {
        setMessages(updatedMessages);
      }
      await saveChatMessage(newSessionId, 'assistant', assistantMessage.content);

    } catch (error: any) {
      console.error('Error generating exam:', error);
      
      // Enhanced error messaging
      let userFriendlyMessage = 'Failed to generate exam. ';
      let detailedError = '';
      
      if (error.message.includes('rate limit')) {
        userFriendlyMessage = 'The system is currently busy. Please wait a moment and try again.';
        detailedError = 'Rate limit exceeded - too many requests at once.';
      } else if (error.message.includes('JSON')) {
        userFriendlyMessage = 'The AI response was malformed. Please try again with different topics.';
        detailedError = 'JSON parsing error - invalid response format.';
      } else if (error.message.includes('Invalid exam format')) {
        userFriendlyMessage = error.message;
      } else if (error.message.includes('401') || error.message.includes('API key')) {
        userFriendlyMessage = 'Authentication error. Please contact support.';
        detailedError = 'API key configuration issue.';
      } else if (error.message.includes('429')) {
        userFriendlyMessage = 'Too many requests. Please wait a moment and try again.';
        detailedError = 'Rate limit hit - consider reducing question count or waiting.';
      } else {
        userFriendlyMessage = 'Failed to generate exam. Please check your configuration and try again.';
        detailedError = error.message || 'Unknown error';
      }
      
      setErrorMessage(userFriendlyMessage);
      setErrorDetails(detailedError);
      
      const errorMsg: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: `Sorry, I encountered an error while generating the exam. ${userFriendlyMessage}\n\n${detailedError ? `*Technical details: ${detailedError}*` : ''}\n\nPlease try again with different topics or fewer questions.`,
        timestamp: new Date(),
        chat_type: 'mcq-exam',
      };
      
      const updatedMessages = [...newMessages, errorMsg];
      if (isMountedRef.current) {
        setMessages(updatedMessages);
      }
      await saveChatMessage(newSessionId, 'assistant', errorMsg.content);
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  };

  // Handle exam answer selection
  const handleExamAnswer = (answerIndex: number) => {
    if (!examState || examState.isComplete) return;

    const newAnswers = [...examState.answers];
    newAnswers[examState.currentQuestion] = answerIndex;

    if (isMountedRef.current) {
      setExamState(prev => prev ? {
        ...prev,
        answers: newAnswers
      } : null);
    }
  };

  // Navigate to specific question
  const navigateToQuestion = (index: number) => {
    if (!examState || examState.isComplete) return;
    
    if (isMountedRef.current) {
      setExamState(prev => prev ? {
        ...prev,
        currentQuestion: index
      } : null);
    }
  };

  // Navigate to previous question
  const goToPrevious = () => {
    if (!examState || examState.currentQuestion === 0) return;
    
    if (isMountedRef.current) {
      setExamState(prev => prev ? {
        ...prev,
        currentQuestion: prev.currentQuestion - 1
      } : null);
    }
  };

  // Navigate to next question
  const goToNext = () => {
    if (!examState || examState.currentQuestion === examState.questions.length - 1) return;
    
    if (isMountedRef.current) {
      setExamState(prev => prev ? {
        ...prev,
        currentQuestion: prev.currentQuestion + 1
      } : null);
    }
  };

  // Submit exam
  const handleSubmitExam = () => {
    if (!examState || isLoading) return;
    
    if (window.confirm(`Are you sure you want to submit? ${examState.answers.filter(a => a === -1).length} questions unanswered.`)) {
      if (isMountedRef.current) {
        setIsLoading(true);
      }
      
      const finalAnswers = [...examState.answers];
      
      if (isMountedRef.current) {
        setExamState(prev => prev ? {
          ...prev,
          answers: finalAnswers,
          isComplete: true,
          endTime: new Date()
        } : null);
      }
      
      calculateScore(finalAnswers, examState).finally(() => {
        if (isMountedRef.current) {
          setIsLoading(false);
        }
      });
    }
  };

  // Format time display
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  // Calculate answered count
  const calculateAnsweredCount = () => {
    if (!examState) return 0;
    return examState.answers.filter(a => a !== -1).length;
  };

  // Switch to a different session
  const switchToSession = async (sessionId: string) => {
    const session = sessions.find(s => s.id === sessionId);
    if (session) {
      if (isMountedRef.current) {
        setCurrentSessionId(sessionId);
        setMessages(session.messages);
        setExamStarted(false);
        setExamState(null);
        setConfigStep('level');
        
        if (session.config) {
          setExamConfig(session.config);
        }
        
        if (session.exam_completed && session.messages.length > 0) {
          setExamStarted(true);
          
          setExamState({
            questions: Array(session.total_questions || 10).fill({
              question: "Review your exam results in the chat below",
              options: ["A", "B", "C", "D"],
              correctAnswer: 0,
              explanation: "See detailed results in chat messages"
            }),
            currentQuestion: 0,
            answers: [],
            isComplete: true,
            score: session.score_percentage || 0,
            startTime: session.timestamp,
            endTime: new Date(session.timestamp.getTime() + (session.time_taken_minutes || 10) * 60000),
            showResults: true
          });
        }
      }
    }
  };

  // Delete a session
  const deleteSession = async (sessionId: string) => {
    const session = sessions.find(s => s.id === sessionId);
    if (session?.isTemporary) {
      if (isMountedRef.current) {
        setSessions(prev => prev.filter(s => s.id !== sessionId));
      }
    } else {
      await supabase.from('exam_sessions').delete().eq('id', sessionId);
      await supabase.from('exam_messages').delete().eq('session_id', sessionId);
      if (isMountedRef.current) {
        setSessions(prev => prev.filter(s => s.id !== sessionId));
      }
    }

    if (currentSessionId === sessionId) {
      const remainingSessions = sessions.filter(s => s.id !== sessionId);
      if (remainingSessions.length > 0) {
        switchToSession(remainingSessions[0].id);
      } else {
        createNewSession();
      }
    }
  };

  // Handle chat submission
  const handleChatSubmit = async () => {
    if (!chatInput.trim() || isLoading) return;
    
    if (isMountedRef.current) {
      setIsLoading(true);
    }
    setErrorMessage('');
    
    const userMessage: ChatMessageType = {
      id: Date.now().toString(),
      role: 'user',
      content: chatInput,
      timestamp: new Date(),
      chat_type: 'mcq-exam',
    };
    
    const newMessages = [...messages, userMessage];
    if (isMountedRef.current) {
      setMessages(newMessages);
    }
    await saveChatMessage(currentSessionId, 'user', chatInput);
    setChatInput('');
    
    try {
      const systemMessage = "You are a helpful assistant for BB EdTech's MCQ Exam Simulator. Answer questions about exam results, provide explanations, and help with learning concepts. Use proper Markdown formatting and LaTeX for mathematical expressions.";
      
      const response = await callOpenRouterApi(chatInput, userProfile, systemMessage);
      
      const assistantMessage: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: response,
        timestamp: new Date(),
        chat_type: 'mcq-exam',
      };
      
      if (isMountedRef.current) {
        setMessages(prev => [...prev, assistantMessage]);
      }
      await saveChatMessage(currentSessionId, 'assistant', response);
      
    } catch (error) {
      console.error('Error:', error);
      setErrorMessage('Failed to get response. Please try again.');
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  };

  // Render Credit Display Component
  const renderCreditDisplay = () => (
    <div className="credit-display">
      <div className="credit-info">
        <div className="credit-icon">💰</div>
        <div className="credit-details">
          <div className="credit-count">{userCredits} credits</div>
          <div className="subscription-tier">{subscriptionTier.charAt(0).toUpperCase() + subscriptionTier.slice(1)} Plan</div>
        </div>
        {userCredits < 5 && (
          <button 
            className="get-more-credits-btn"
            onClick={() => setShowSubscriptionModal(true)}
          >
            Get More
          </button>
        )}
      </div>
      {userCredits < 3 && (
        <div className="credit-warning">
          ⚠️ Low credits! You need at least 1 credit to generate exams.
        </div>
      )}
    </div>
  );

  // Render question navigation boxes
  const renderQuestionBoxes = () => {
    if (!examState || examState.isComplete) return null;
    
    return (
      <div className="question-boxes-container">
        <h4>Questions</h4>
        <div className="question-boxes-grid">
          {examState.questions.map((_, index) => {
            const isAnswered = examState.answers[index] !== -1;
            const isCurrent = examState.currentQuestion === index;
            const boxClass = `question-box ${isCurrent ? 'current' : ''} ${isAnswered ? 'answered' : 'unanswered'}`;
            
            return (
              <button
                key={index}
                className={boxClass}
                onClick={() => navigateToQuestion(index)}
                disabled={examState.isComplete}
              >
                {index + 1}
              </button>
            );
          })}
        </div>
        <div className="question-legend">
          <div className="legend-item">
            <div className="legend-color current"></div>
            <span>Current</span>
          </div>
          <div className="legend-item">
            <div className="legend-color answered"></div>
            <span>Answered</span>
          </div>
          <div className="legend-item">
            <div className="legend-color unanswered"></div>
            <span>Unanswered</span>
          </div>
        </div>
      </div>
    );
  };

  // Render exam timer with spinning animation
  const renderTimer = () => {
    if (!examStarted || !timeLeft || !examState || examState.isComplete) return null;
    
    const totalSeconds = examConfig.duration * 60;
    const percentage = (timeLeft / totalSeconds) * 100;
    const isWarning = timeLeft < 300;
    
    return (
      <div className="exam-timer-section">
        <div className="timer-spinner">
          <svg className="timer-svg" viewBox="0 0 100 100">
            <circle className="timer-background" cx="50" cy="50" r="45"></circle>
            <circle 
              className={`timer-progress ${isWarning ? 'warning' : ''}`}
              cx="50" cy="50" r="45"
              strokeDasharray="283"
              strokeDashoffset={283 - (283 * percentage / 100)}
            ></circle>
          </svg>
          <div className="timer-text">
            <div className="timer-digits">{formatTime(timeLeft)}</div>
            <div className="timer-label">Time Left</div>
          </div>
        </div>
      </div>
    );
  };

  // Render progress stats
  const renderProgressStats = () => {
    if (!examState || examState.isComplete) return null;
    
    const answeredCount = calculateAnsweredCount();
    const totalQuestions = examState.questions.length;
    const progressPercentage = Math.round((answeredCount / totalQuestions) * 100);
    
    return (
      <div className="progress-stats">
        <div className="stat-item">
          <strong>Answered</strong>
          <span>{answeredCount}/{totalQuestions}</span>
        </div>
        <div className="stat-item">
          <strong>Progress</strong>
          <span>{progressPercentage}%</span>
        </div>
        <div className="stat-item">
          <strong>Integrity</strong>
          <span>{examIntegrity.tabSwitches}</span>
        </div>
      </div>
    );
  };

  // Render Sidebar
  const renderSidebar = () => (
    <div className={`sidebar ${sidebarOpen ? 'open' : 'closed'}`}>
      <div className="sidebar-header">
        <div className="logo">📚</div>
        {sidebarOpen && <span className="app-name">MCQ Exams</span>}
      </div>
      
      {sidebarOpen && (
        <>
          <div className="theme-toggle-sidebar">
            <button onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
              {theme === 'dark' ? '☀️ Light' : '🌙 Dark'}
            </button>
          </div>
          
          {renderCreditDisplay()}
          
          <button className="new-exam-btn" onClick={createNewSession}>
            ➕ New Exam
          </button>
          
          <div className="search-container">
            <input
              type="text"
              placeholder="Search exams..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="search-input"
            />
          </div>
          
          <div className="exam-history">
            <h4>Exam History</h4>
            {sessions
              .filter(session => 
                session.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                session.examLevel.toLowerCase().includes(searchQuery.toLowerCase())
              )
              .map((session) => (
                <div
                  key={session.id}
                  className={`exam-session-item ${currentSessionId === session.id ? 'active' : ''}`}
                  onClick={() => switchToSession(session.id)}
                >
                  <div className="session-title">
                    {session.exam_completed && session.score_percentage !== undefined && (
                      <span className={`score-indicator ${session.score_percentage >= 70 ? 'pass' : 'fail'}`}>
                        {session.score_percentage}%
                      </span>
                    )}
                    {session.title}
                    {session.isTemporary && ' (New)'}
                  </div>
                  <div className="session-info">
                    <span className="session-timestamp">
                      {new Date(session.timestamp).toLocaleDateString()}
                    </span>
                    <span className={`exam-level-badge ${session.examLevel}`}>
                      {session.examLevel}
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
  );

  // Render Level Selection
  const renderLevelSelection = () => (
    <div className="config-step">
      <div className="step-header">
        <h3>Step 1: Select Exam Level</h3>
        <p className="step-description">Choose your exam category:</p>
      </div>
      
      <div className="level-selection-grid">
        <div
          className={`level-card ${examConfig.examLevel === 'secondary' ? 'selected' : ''}`}
          onClick={() => handleLevelSelect('secondary')}
        >
          <div className="level-icon">🏫</div>
          <h4>Secondary School Exam</h4>
          <p>For high school and international examinations</p>
          <div className="level-tag">Classes 9-12</div>
        </div>
        
        <div
          className={`level-card ${examConfig.examLevel === 'university' ? 'selected' : ''}`}
          onClick={() => handleLevelSelect('university')}
        >
          <div className="level-icon">🎓</div>
          <h4>University Exam</h4>
          <p>For undergraduate and postgraduate examinations</p>
          <div className="level-tag">Higher Education</div>
        </div>
        
        <div
          className={`level-card ${examConfig.examLevel === 'professional' ? 'selected' : ''}`}
          onClick={() => handleLevelSelect('professional')}
        >
          <div className="level-icon">💼</div>
          <h4>Professional Exam</h4>
          <p>For certification and professional body examinations</p>
          <div className="level-tag">Career Advancement</div>
        </div>
      </div>
    </div>
  );

  // Render Exam Question with Markdown
  const renderExamQuestion = () => {
    if (!examState || !examState.questions[examState.currentQuestion]) return null;
    
    const currentQuestion = examState.questions[examState.currentQuestion];
    const userAnswer = examState.answers[examState.currentQuestion];
    
    return (
      <>
        <div className="exam-question">
          <MarkdownRenderer content={currentQuestion.question} theme={theme} />
        </div>
        
        <div className="exam-options">
          {currentQuestion.options.map((option, idx) => (
            <div
              key={idx}
              className={`exam-option ${userAnswer === idx ? 'selected' : ''}`}
              onClick={() => handleExamAnswer(idx)}
            >
              <div className="option-letter">{String.fromCharCode(65 + idx)}</div>
              <div className="option-text">
                <MarkdownRenderer content={option} theme={theme} />
              </div>
            </div>
          ))}
        </div>
      </>
    );
  };

  // Progress indicator
  const renderProgressIndicator = () => (
    <div className="progress-indicator">
      <div className={`progress-step ${configStep === 'level' ? 'active' : 'completed'}`}>
        <div className="step-circle">1</div>
        <div className="step-label">Exam Level</div>
      </div>
      <div className="progress-line"></div>
      <div className={`progress-step ${configStep === 'details' ? 'active' : ''}`}>
        <div className="step-circle">2</div>
        <div className="step-label">Configuration</div>
      </div>
    </div>
  );

  // Render config details based on exam level
  const renderConfigDetails = () => {
    switch(examConfig.examLevel) {
      case 'secondary':
        return (
          <div className="config-step">
            <div className="step-header">
              <h3>Step 2: Configure Secondary School Exam</h3>
            </div>
            
            <div className="config-form">
              <div className="form-row">
                <div className="form-group">
                  <label>Class/Grade *</label>
                  <input
                    type="text"
                    value={examConfig.secondary?.class || ''}
                    onChange={(e) => handleConfigChange('secondary.class', e.target.value)}
                    placeholder="e.g., Grade 10, Class 12"
                    className="form-input"
                  />
                </div>
                
                <div className="form-group">
                  <label>Subject *</label>
                  <input
                    type="text"
                    value={examConfig.secondary?.subject || ''}
                    onChange={(e) => handleConfigChange('secondary.subject', e.target.value)}
                    placeholder="e.g., Mathematics, Physics, Biology"
                    className="form-input"
                  />
                </div>
              </div>
              
              <div className="form-group full-width">
                <label>Topics (comma-separated, optional)</label>
                <input
                  type="text"
                  value={tempTopics}
                  onChange={(e) => setTempTopics(e.target.value)}
                  onBlur={handleTopicsBlur}
                  placeholder="e.g., Algebra, Geometry, Trigonometry"
                  className="form-input"
                />
              </div>
              
              <div className="form-group full-width">
                <label>Keywords (comma-separated, optional)</label>
                <input
                  type="text"
                  value={tempKeywords}
                  onChange={(e) => setTempKeywords(e.target.value)}
                  onBlur={handleKeywordsBlur}
                  placeholder="e.g., equations, functions, graphs"
                  className="form-input"
                />
              </div>
              
              <div className="form-group full-width">
                <label>Exam Body (comma-separated, optional)</label>
                <input
                  type="text"
                  value={tempExamBody}
                  onChange={(e) => setTempExamBody(e.target.value)}
                  onBlur={handleExamBodyBlur}
                  placeholder="e.g., TOEFL, GCSE, IELTS, CAMBRIDGE, WAEC, JAMB"
                  className="form-input"
                />
              </div>
              
              <div className="form-row">
                <div className="form-group">
                  <label>Number of Questions</label>
                  <input
                    type="number"
                    min="5"
                    max="30"
                    value={tempQuestionCount}
                    onChange={handleQuestionCountChange}
                    onBlur={handleQuestionCountBlur}
                    placeholder="10"
                    className="form-input"
                  />
                  <div className="form-hint">Range: 5-30</div>
                </div>
                
                <div className="form-group">
                  <label>Duration (minutes)</label>
                  <input
                    type="number"
                    min="5"
                    max="90"
                    value={tempDuration}
                    onChange={handleDurationChange}
                    onBlur={handleDurationBlur}
                    placeholder="10"
                    className="form-input"
                  />
                  <div className="form-hint">Range: 5-90</div>
                </div>
              </div>
            </div>
          </div>
        );
      case 'university':
        return (
          <div className="config-step">
            <div className="step-header">
              <h3>Step 2: Configure University Exam</h3>
            </div>
            
            <div className="config-form">
              <div className="form-row">
                <div className="form-group">
                  <label>Field of Study *</label>
                  <input
                    type="text"
                    value={examConfig.university?.fieldOfStudy || ''}
                    onChange={(e) => handleConfigChange('university.fieldOfStudy', e.target.value)}
                    placeholder="e.g., Computer Science, Medicine, Business"
                    className="form-input"
                  />
                </div>
                
                <div className="form-group">
                  <label>Level</label>
                  <select
                    value={examConfig.university?.level || 'Undergraduate'}
                    onChange={(e) => handleConfigChange('university.level', e.target.value)}
                    className="form-input"
                  >
                    <option value="Undergraduate">Undergraduate</option>
                    <option value="Postgraduate">Postgraduate</option>
                    <option value="Researcher">Researcher</option>
                  </select>
                </div>
              </div>
              
              <div className="form-group full-width">
                <label>Course/Module *</label>
                <input
                  type="text"
                  value={examConfig.university?.course || ''}
                  onChange={(e) => handleConfigChange('university.course', e.target.value)}
                  placeholder="e.g., Data Structures, Pharmacology, Financial Accounting"
                  className="form-input"
                />
              </div>
              
              <div className="form-group full-width">
                <label>Topics (comma-separated, optional)</label>
                <input
                  type="text"
                  value={tempTopics}
                  onChange={(e) => setTempTopics(e.target.value)}
                  onBlur={handleTopicsBlur}
                  placeholder="e.g., Algorithms, Drug Interactions, Balance Sheets"
                  className="form-input"
                />
              </div>
              
              <div className="form-group full-width">
                <label>Keywords (comma-separated, optional)</label>
                <input
                  type="text"
                  value={tempKeywords}
                  onChange={(e) => setTempKeywords(e.target.value)}
                  onBlur={handleKeywordsBlur}
                  placeholder="e.g., complexity, dosage, depreciation"
                  className="form-input"
                />
              </div>
              
              <div className="form-row">
                <div className="form-group">
                  <label>Number of Questions</label>
                  <input
                    type="number"
                    min="5"
                    max="40"
                    value={tempQuestionCount}
                    onChange={handleQuestionCountChange}
                    onBlur={handleQuestionCountBlur}
                    placeholder="15"
                    className="form-input"
                  />
                  <div className="form-hint">Range: 5-40</div>
                </div>
                
                <div className="form-group">
                  <label>Duration (minutes)</label>
                  <input
                    type="number"
                    min="10"
                    max="120"
                    value={tempDuration}
                    onChange={handleDurationChange}
                    onBlur={handleDurationBlur}
                    placeholder="20"
                    className="form-input"
                  />
                  <div className="form-hint">Range: 10-120</div>
                </div>
              </div>
            </div>
          </div>
        );
      case 'professional':
        return (
          <div className="config-step">
            <div className="step-header">
              <h3>Step 2: Configure Professional Exam</h3>
            </div>
            
            <div className="config-form">
              <div className="form-row">
                <div className="form-group">
                  <label>Field of Study *</label>
                  <input
                    type="text"
                    value={examConfig.professional?.fieldOfStudy || ''}
                    onChange={(e) => handleConfigChange('professional.fieldOfStudy', e.target.value)}
                    placeholder="e.g., Accounting, Law, Engineering"
                    className="form-input"
                  />
                </div>
                
                <div className="form-group">
                  <label>Professional Body/Association *</label>
                  <input
                    type="text"
                    value={examConfig.professional?.professionalBody || ''}
                    onChange={(e) => handleConfigChange('professional.professionalBody', e.target.value)}
                    placeholder="e.g., ACCA, BAR, IEEE"
                    className="form-input"
                  />
                </div>
              </div>
              
              <div className="form-group full-width">
                <label>Name of Examination *</label>
                <input
                  type="text"
                  value={examConfig.professional?.examName || ''}
                  onChange={(e) => handleConfigChange('professional.examName', e.target.value)}
                  placeholder="e.g., Certified Public Accountant, Bar Exam, PE Exam"
                  className="form-input"
                />
              </div>
              
              <div className="form-group full-width">
                <label>Expected Areas of Test (comma-separated, optional)</label>
                <input
                  type="text"
                  value={tempExpectedAreas}
                  onChange={(e) => setTempExpectedAreas(e.target.value)}
                  onBlur={handleExpectedAreasBlur}
                  placeholder="e.g., Taxation, Contract Law, Structural Design"
                  className="form-input"
                />
              </div>
              
              <div className="form-group full-width">
                <label>Keywords (comma-separated, optional)</label>
                <input
                  type="text"
                  value={tempKeywords}
                  onChange={(e) => setTempKeywords(e.target.value)}
                  onBlur={handleKeywordsBlur}
                  placeholder="e.g., GAAP, torts, load-bearing"
                  className="form-input"
                />
              </div>
              
              <div className="form-row">
                <div className="form-group">
                  <label>Number of Questions</label>
                  <input
                    type="number"
                    min="10"
                    max="50"
                    value={tempQuestionCount}
                    onChange={handleQuestionCountChange}
                    onBlur={handleQuestionCountBlur}
                    placeholder="20"
                    className="form-input"
                  />
                  <div className="form-hint">Range: 10-50</div>
                </div>
                
                <div className="form-group">
                  <label>Duration (minutes)</label>
                  <input
                    type="number"
                    min="15"
                    max="180"
                    value={tempDuration}
                    onChange={handleDurationChange}
                    onBlur={handleDurationBlur}
                    placeholder="30"
                    className="form-input"
                  />
                  <div className="form-hint">Range: 15-180</div>
                </div>
              </div>
            </div>
          </div>
        );
      default:
        return null;
    }
  };

  // Main render function
  const renderMainContent = () => {
    if (examStarted && examState) {
      return renderExamInterface();
    } else {
      return (
        <>
          {configStep === 'level' && renderLevelSelection()}
          {configStep === 'details' && (
            <div className="config-details-container">
              {renderConfigDetails()}
              
              <div className="config-navigation">
                <button
                  className="config-back-btn"
                  onClick={() => setConfigStep('level')}
                  disabled={isLoading}
                >
                  ← Back to Level Selection
                </button>
                
                <button
                  className="start-exam-btn"
                  onClick={handleStartExam}
                  disabled={isLoading || isCheckingCredits || userCredits < 1}
                >
                  {isCheckingCredits ? (
                    'Checking credits...'
                  ) : isLoading ? (
                    <>
                      <span className="loading-spinner"></span>
                      Creating Practice Test...
                    </>
                  ) : userCredits < 1 ? (
                    '❌ Insufficient Credits'
                  ) : (
                    `🚀 Start MCQ Practice (1 credit)`
                  )}
                </button>
              </div>
            </div>
          )}
        </>
      );
    }
  };

  // Render Exam Interface
  function renderExamInterface() {
    if (!examState) return null;
    
    if (!examState.isComplete) {
      return (
        <>
          <div className="exam-header">
            {renderTimer()}
            {renderProgressStats()}
          </div>
          
          <div className="exam-content-wrapper">
            <div className="exam-question-container">
              <div className="exam-question-header">
                <div className="question-number">Question {examState.currentQuestion + 1} of {examState.questions.length}</div>
                <div className="question-progress">
                  <div className="progress-bar">
                    <div 
                      className="progress-fill"
                      style={{width: `${((examState.currentQuestion + 1) / examState.questions.length) * 100}%`}}
                    ></div>
                  </div>
                </div>
              </div>
              
              {renderExamQuestion()}
              
              <div className="exam-navigation">
                <button
                  className="nav-btn prev-btn"
                  onClick={goToPrevious}
                  disabled={examState.currentQuestion === 0}
                >
                  ← Previous
                </button>
                
                <div className="question-status">
                  <span className={`status-indicator ${examState.answers[examState.currentQuestion] !== -1 ? 'answered' : 'unanswered'}`}>
                    {examState.answers[examState.currentQuestion] !== -1 ? '✓ Answered' : '○ Unanswered'}
                  </span>
                </div>
                
                <button
                  className="nav-btn next-btn"
                  onClick={goToNext}
                  disabled={examState.currentQuestion === examState.questions.length - 1}
                >
                  Next →
                </button>
              </div>
              
              <div className="exam-submit-section">
                <button
                  className="submit-exam-btn"
                  onClick={handleSubmitExam}
                  disabled={isLoading}
                >
                  {isLoading ? (
                    <>
                      <span className="loading-spinner"></span>
                      Processing...
                    </>
                  ) : (
                    '🚀 Submit Exam'
                  )}
                </button>
                <div className="submit-note">
                  {examState.answers.filter(a => a === -1).length} questions unanswered
                </div>
              </div>
            </div>
            
            {renderQuestionBoxes()}
          </div>
        </>
      );
    } else {
      return (
        <div className="exam-chat-interface">
          <h3>Exam Results & Discussion</h3>
          <div className="chat-messages-container" ref={chatContainerRef}>
            {messages.map((message) => (
              <div key={message.id} className="message-wrapper">
                <ChatMessage 
                  message={message}
                  onSpeak={(text) => speak(text, message.id)}
                  isSpeaking={isMessageSpeaking(message.id)}
                  onShare={() => {
                    navigator.clipboard.writeText(`${window.location.origin}/exam/message/${message.id}`);
                  }}
                />
              </div>
            ))}
            {isLoading && (
              <div className="typing-indicator">
                <div className="typing-dots">
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
                <span className="typing-text">Processing...</span>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>
          
          <div className="chat-input-container">
            <InputField
              value={chatInput}
              onChange={setChatInput}
              onSubmit={handleChatSubmit}
              loading={isLoading}
              placeholder="Ask about your exam results or request explanations..."
            />
          </div>
        </div>
      );
    }
  }

  return (
    <div className={`mcq-exam-simulator ${theme}`}>
      <div className="background-container">
        {theme === 'light' ? (
          <div className="morning-sky"></div>
        ) : (
          <div className="night-sky"></div>
        )}
      </div>

      <SubscriptionModal
        isOpen={showSubscriptionModal}
        onClose={() => setShowSubscriptionModal(false)}
        currentCredits={userCredits}
      />

      <div className="mcq-exam-layout">
        {renderSidebar()}

        <div className={`main-content ${sidebarOpen ? 'sidebar-open' : ''}`}>
          <button
            className="sidebar-toggle"
            onClick={() => setSidebarOpen(!sidebarOpen)}
          >
            {sidebarOpen ? '◀' : '▶'}
          </button>

          <div className="exam-header-section">
            <h1 className="exam-main-title">📚 MCQ Exam Simulator</h1>
            <p className="exam-subtitle">Configure your personalized MCQ practice test in 2 simple steps</p>
            
            <div className="mobile-credit-display">
              {renderCreditDisplay()}
            </div>
            
            {!examStarted && renderProgressIndicator()}
          </div>

          {errorMessage && (
            <div className="error-alert">
              <span className="error-icon">⚠️</span>
              <div className="error-content">
                <span className="error-text">{errorMessage}</span>
                {errorDetails && (
                  <span className="error-details">({errorDetails})</span>
                )}
              </div>
              {errorMessage.includes('credits') && (
                <button 
                  className="error-upgrade-btn"
                  onClick={() => setShowSubscriptionModal(true)}
                >
                  Get More Credits
                </button>
              )}
            </div>
          )}

          <div className="exam-main-area" key={`content-${examStarted}-${currentSessionId}`}>
            {isCheckingCredits ? (
              <div className="loading-credits">
                <div className="loading-spinner-large"></div>
                <p>Loading your credits...</p>
              </div>
            ) : (
              renderMainContent()
            )}
          </div>

          {!examStarted && !isCheckingCredits && (
            <div className="footer-note">
              <div className="note-icon">📝</div>
              <div className="note-text">
                <strong>Note:</strong> Each exam generation costs 1 credit. You have <strong>{userCredits} credits</strong> remaining. {userCredits < 1 && 'Get more credits to continue.'}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default MCQExamSimulator;