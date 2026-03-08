/* eslint-disable @typescript-eslint/no-unused-vars */
/* eslint-disable react-hooks/exhaustive-deps */
import React, {useState, useEffect, useCallback, useRef} from 'react';
import {callOpenRouterApi} from '../../services/openrouterApi';
import {UserProfile, ChatMessage as ChatMessageType} from '../../types';
import {getTheoryExamPrompt} from '../../utils/prompts';
import {supabase} from '../../services/supabase';
import ChatMessage from '../common/ChatMessage';
import InputField from '../common/InputField';
import MarkdownRenderer from '../common/MarkdownRenderer';
import {useTTS} from '../../contexts/TTSContext';
import {CreditService} from '../../services/creditService';
import SubscriptionModal from '../common/SubscriptionModal';
import '../../styles/components/TheoryExamSimulator.css';

interface TheoryQuestion {
  question: string;
  questionType: 'short-answer' | 'essay' | 'problem-solving' | 'case-study';
  maxMarks: number;
  estimatedTime: number;
  markingCriteria: string[];
  modelAnswer: string;
}

interface TheoryAnswer {
  answer: string;
  submitted: boolean;
  submittedTime?: Date;
  marks?: number;
  feedback?: string;
}

interface ExamState {
  questions: TheoryQuestion[];
  currentQuestion: number;
  answers: TheoryAnswer[];
  isComplete: boolean;
  totalMarks: number;
  startTime: Date;
  endTime: Date | null;
  showResults: boolean;
  isGrading: boolean;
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
  total_marks?: number;
  obtained_marks?: number;
  total_questions?: number;
  time_taken_minutes?: number;
  integrity_metrics?: {
    copy_attempts?: number;
    paste_attempts?: number;
    tab_switches?: number;
    focus_lost_count?: number;
  };
  answers?: TheoryAnswer[];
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
    questionTypes?: string[];
  };
  
  university?: {
    fieldOfStudy: string;
    level: 'Undergraduate' | 'Postgraduate' | 'Researcher';
    course: string;
    topics: string[];
    keywords: string[];
    questionTypes?: string[];
  };
  
  professional?: {
    fieldOfStudy: string;
    professionalBody: string;
    examName: string;
    expectedAreas: string[];
    keywords: string[];
    questionTypes?: string[];
  };
}

interface TheoryExamSimulatorProps {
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

const TheoryExamSimulator: React.FC<TheoryExamSimulatorProps> = ({userProfile, sessionId}) => {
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
    questionCount: 3,
    duration: 60,
  });

  // Temporary state for number inputs to allow clearing - FIXED
  const [tempQuestionCount, setTempQuestionCount] = useState<string>('3');
  const [tempDuration, setTempDuration] = useState<string>('60');
  
  // Track if inputs are focused
  const [questionCountFocused, setQuestionCountFocused] = useState(false);
  const [durationFocused, setDurationFocused] = useState(false);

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

  // Exam integrity monitoring refs
  const copyAttemptsRef = useRef(0);
  const pasteAttemptsRef = useRef(0);
  const tabSwitchesRef = useRef(0);

  // Sync temporary states with config when config changes (but not when focused)
  useEffect(() => {
    // Only update temporaries from config if not currently focused
    if (!questionCountFocused) {
      setTempQuestionCount(examConfig.questionCount.toString());
    }
    if (!durationFocused) {
      setTempDuration(examConfig.duration.toString());
    }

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
  }, [examConfig, questionCountFocused, durationFocused]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({behavior: 'smooth'});
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // FIXED: Enhanced exam integrity monitoring
  useEffect(() => {
    if (examStarted && examState && !examState.isComplete) {
      const handleCopy = (e: ClipboardEvent) => {
        e.preventDefault();
        copyAttemptsRef.current += 1;
        setExamIntegrity(prev => ({
          ...prev,
          copyAttempts: copyAttemptsRef.current
        }));
      };

      const handlePaste = (e: ClipboardEvent) => {
        e.preventDefault();
        pasteAttemptsRef.current += 1;
        setExamIntegrity(prev => ({
          ...prev,
          pasteAttempts: pasteAttemptsRef.current
        }));
      };

      const handleVisibilityChange = () => {
        if (document.hidden) {
          tabSwitchesRef.current += 1;
          const now = Date.now();
          const timeSinceLastSwitch = now - examIntegrity.lastTabSwitch;
          
          if (timeSinceLastSwitch > 1000) {
            setExamIntegrity(prev => ({
              ...prev,
              tabSwitches: tabSwitchesRef.current,
              lastTabSwitch: now
            }));
          }
        }
      };

      const handleBlur = () => {
        setExamIntegrity(prev => ({
          ...prev,
          lastFocusTime: Date.now()
        }));
      };

      const handleContextMenu = (e: MouseEvent) => {
        e.preventDefault();
        return false;
      };

      const handleKeyDown = (e: KeyboardEvent) => {
        if (e.ctrlKey || e.metaKey) {
          if (e.key === 'c' || e.key === 'C') {
            copyAttemptsRef.current += 1;
            setExamIntegrity(prev => ({
              ...prev,
              copyAttempts: copyAttemptsRef.current
            }));
            e.preventDefault();
          } else if (e.key === 'v' || e.key === 'V') {
            pasteAttemptsRef.current += 1;
            setExamIntegrity(prev => ({
              ...prev,
              pasteAttempts: pasteAttemptsRef.current
            }));
            e.preventDefault();
          } else if (e.key === 'a' || e.key === 'A') {
            e.preventDefault();
          }
        }
        if (e.key === 'ContextMenu') {
          e.preventDefault();
        }
      };

      document.addEventListener('copy', handleCopy);
      document.addEventListener('paste', handlePaste);
      document.addEventListener('visibilitychange', handleVisibilityChange);
      document.addEventListener('blur', handleBlur);
      document.addEventListener('contextmenu', handleContextMenu);
      document.addEventListener('keydown', handleKeyDown);

      const answerTextarea = document.querySelector('.theory-answer-input') as HTMLTextAreaElement;
      if (answerTextarea) {
        const handleTextareaCopy = (e: ClipboardEvent) => {
          e.preventDefault();
          copyAttemptsRef.current += 1;
          setExamIntegrity(prev => ({
            ...prev,
            copyAttempts: copyAttemptsRef.current
          }));
        };

        const handleTextareaPaste = (e: ClipboardEvent) => {
          e.preventDefault();
          pasteAttemptsRef.current += 1;
          setExamIntegrity(prev => ({
            ...prev,
            pasteAttempts: pasteAttemptsRef.current
          }));
        };

        answerTextarea.addEventListener('copy', handleTextareaCopy);
        answerTextarea.addEventListener('paste', handleTextareaPaste);

        return () => {
          document.removeEventListener('copy', handleCopy);
          document.removeEventListener('paste', handlePaste);
          document.removeEventListener('visibilitychange', handleVisibilityChange);
          document.removeEventListener('blur', handleBlur);
          document.removeEventListener('contextmenu', handleContextMenu);
          document.removeEventListener('keydown', handleKeyDown);
          answerTextarea.removeEventListener('copy', handleTextareaCopy);
          answerTextarea.removeEventListener('paste', handleTextareaPaste);
        };
      }

      return () => {
        document.removeEventListener('copy', handleCopy);
        document.removeEventListener('paste', handlePaste);
        document.removeEventListener('visibilitychange', handleVisibilityChange);
        document.removeEventListener('blur', handleBlur);
        document.removeEventListener('contextmenu', handleContextMenu);
        document.removeEventListener('keydown', handleKeyDown);
      };
    }
  }, [examStarted, examState, examIntegrity.lastTabSwitch]);

  useEffect(() => {
    isMountedRef.current = true;
    
    const loadData = async () => {
      if (isMountedRef.current) {
        await loadUserCredits();
        await loadSessions();
      }
    };
    
    loadData();
    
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

  // Update session messages in sidebar after saving
  const updateSessionMessages = useCallback((sessionId: string, newMessages: ChatMessageType[]) => {
    setSessions(prev => prev.map(session => 
      session.id === sessionId 
        ? { ...session, messages: newMessages }
        : session
    ));
  }, []);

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
        .eq('exam_type', 'theory-simulator')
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

          let answers: TheoryAnswer[] = [];
          if (session.answers) {
            try {
              answers = typeof session.answers === 'string' 
                ? JSON.parse(session.answers) 
                : session.answers;
            } catch (e) {
              console.error('Error parsing answers:', e);
              answers = [];
            }
          }

          const sessionObj: ExamSession = {
            id: session.id,
            title: session.title,
            timestamp: new Date(session.created_at),
            messages: msgs?.map(msg => ({
              id: msg.id?.toString() || Date.now().toString(),
              role: msg.role,
              content: msg.content,
              timestamp: new Date(msg.created_at),
              chat_type: 'theory-exam',
            })) || [],
            examLevel: session.exam_level,
            config: session.config,
            exam_completed: session.exam_completed,
            exam_results: session.exam_results,
            total_marks: session.total_marks,
            obtained_marks: session.obtained_marks,
            total_questions: session.total_questions,
            time_taken_minutes: session.time_taken_minutes,
            integrity_metrics: session.integrity_metrics,
            answers: answers,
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
            total_marks: session.total_marks,
            obtained_marks: session.obtained_marks,
            total_questions: session.total_questions,
            time_taken_minutes: session.time_taken_minutes,
            integrity_metrics: session.integrity_metrics,
            answers: [],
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
      title: 'New Theory Exam',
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

  // Save chat message to database AND update sidebar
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

      const newMessage: ChatMessageType = {
        id: data.id.toString(),
        role,
        content,
        timestamp: new Date(data.created_at),
        chat_type: 'theory-exam',
      };

      setMessages(prev => [...prev, newMessage]);
      updateSessionMessages(sessionId, [...messages, newMessage]);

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
      const scorePercentage = session.obtained_marks && session.total_marks 
        ? Math.round((session.obtained_marks / session.total_marks) * 100)
        : null;

      const {data, error} = await supabase
        .from('exam_sessions')
        .insert({
          user_id: user.id,
          title: session.title,
          exam_type: 'theory-simulator',
          created_at: session.timestamp.toISOString(),
          exam_level: session.examLevel,
          config: session.config,
          question_count: session.config.questionCount,
          duration_minutes: session.config.duration,
          exam_completed: session.exam_completed || false,
          exam_results: session.exam_results,
          score_percentage: scorePercentage,
          total_marks: session.total_marks,
          obtained_marks: session.obtained_marks,
          total_questions: session.total_questions,
          time_taken_minutes: session.time_taken_minutes,
          integrity_metrics: session.integrity_metrics,
          answers: session.answers || [],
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

  // Update exam session results AND update sidebar
  const updateExamSessionResults = async (sessionId: string, results: any) => {
    if (!sessionId || sessionId.startsWith('temp-')) return;

    try {
      const {error} = await supabase
        .from('exam_sessions')
        .update(results)
        .eq('id', sessionId);

      if (error) {
        console.error('Error updating exam results:', error);
        return;
      }

      setSessions(prev => prev.map(session => 
        session.id === sessionId 
          ? {
              ...session,
              ...results,
              exam_completed: true,
              total_marks: results.total_marks,
              obtained_marks: results.obtained_marks,
              time_taken_minutes: results.time_taken_minutes,
              integrity_metrics: results.integrity_metrics,
              answers: results.answers
            }
          : session
      ));
    } catch (error) {
      console.error('Error in updateExamSessionResults:', error);
    }
  };

  // Enhanced JSON cleaning function
  const cleanJsonResponse = (jsonString: string): string => {
    if (!jsonString || typeof jsonString !== 'string') {
      return '{}';
    }
    
    console.log('Original response length:', jsonString.length);
    console.log('First 500 chars:', jsonString.substring(0, 500));
    
    try {
      JSON.parse(jsonString);
      return jsonString;
    } catch (directError) {
      console.log('Direct parse failed, cleaning JSON...');
    }
    
    try {
      let cleaned = jsonString.trim();
      
      cleaned = cleaned.replace(/```json\s*/gi, '');
      cleaned = cleaned.replace(/```\s*/gi, '');
      
      const jsonMatch = cleaned.match(/\{(?:[^{}]|(?:\{[^{}]*\}))*\}/);
      if (jsonMatch) {
        cleaned = jsonMatch[0];
      }
      
      cleaned = cleaned
        .replace(/(\w+)(\s*):/g, '"$1":')
        .replace(/:\s*'([^']*)'\s*([,}])/g, ': "$1"$2')
        .replace(/,\s*([\]}])/g, '$1')
        .replace(/\\n/g, '\\n')
        .replace(/\\r/g, '\\r')
        .replace(/\\t/g, '\\t')
        .replace(/\\\\/g, '\\')
        .replace(/\\'/g, "'")
        .replace(/\\"/g, '"');
      
      try {
        JSON.parse(cleaned);
        console.log('Successfully cleaned JSON');
        return cleaned;
      } catch (parseError) {
        console.error('Failed to parse cleaned JSON:', parseError);
        console.log('Cleaned JSON (first 500 chars):', cleaned.substring(0, 500));
        
        return JSON.stringify({
          questions: Array(examConfig.questionCount).fill({
            question: "Failed to parse question. Please try again.",
            questionType: "essay",
            maxMarks: 10,
            estimatedTime: 15,
            markingCriteria: ["Error parsing question"],
            modelAnswer: "Please regenerate the exam."
          })
        });
      }
    } catch (error) {
      console.error('Error in cleanJsonResponse:', error);
      return JSON.stringify({
        questions: Array(examConfig.questionCount).fill({
          question: "Error generating questions. Please try again.",
          questionType: "essay",
          maxMarks: 10,
          estimatedTime: 15,
          markingCriteria: ["Error"],
          modelAnswer: "Please try again."
        })
      });
    }
  };

  // Improved parse exam response function
  const parseExamResponse = (response: string): { questions: TheoryQuestion[] } => {
    console.log('Attempting to parse exam response...');
    
    try {
      const cleanedResponse = cleanJsonResponse(response);
      console.log('Cleaned response length:', cleanedResponse.length);
      
      const parsed = JSON.parse(cleanedResponse);
      console.log('Successfully parsed JSON. Questions found:', parsed.questions?.length);
      
      if (!parsed.questions || !Array.isArray(parsed.questions)) {
        console.error('Invalid exam format: missing questions array');
        throw new Error('Invalid exam format: missing questions array');
      }
      
      const validatedQuestions: TheoryQuestion[] = parsed.questions.map((q: any, index: number) => {
        return {
          question: q?.question || `Question ${index + 1}: Please write about the topic.`,
          questionType: ['short-answer', 'essay', 'problem-solving', 'case-study'].includes(q?.questionType) 
            ? q.questionType 
            : 'essay',
          maxMarks: typeof q?.maxMarks === 'number' && q.maxMarks > 0 ? q.maxMarks : 10,
          estimatedTime: typeof q?.estimatedTime === 'number' && q.estimatedTime > 0 ? q.estimatedTime : 15,
          markingCriteria: Array.isArray(q?.markingCriteria) && q.markingCriteria.length > 0 
            ? q.markingCriteria.map((c: any) => String(c))
            : ['Relevance to topic', 'Clarity of expression', 'Depth of analysis'],
          modelAnswer: q?.modelAnswer || 'Model answer not available. Please consult your textbook or instructor.'
        };
      });
      
      console.log('Validated questions:', validatedQuestions.length);
      return { questions: validatedQuestions };
      
    } catch (error) {
      console.error('Error parsing exam response:', error);
      console.log('Original response first 500 chars:', response.substring(0, 500));
      
      const fallbackQuestions: TheoryQuestion[] = Array(examConfig.questionCount).fill(0).map((_, index) => ({
        question: `Question ${index + 1}: Please write a detailed answer about ${examConfig.examLevel} level theory.`,
        questionType: 'essay' as const,
        maxMarks: 10,
        estimatedTime: 15,
        markingCriteria: ['Relevance', 'Clarity', 'Depth'],
        modelAnswer: 'This is a model answer. Your answer will be graded based on the marking criteria.'
      }));
      
      return { questions: fallbackQuestions };
    }
  };

  // Grade theory answers
  const gradeTheoryAnswers = async (answers: TheoryAnswer[], examState: ExamState | null) => {
    if (!examState || !examState.questions) return { totalObtained: 0, feedback: [] };

    setIsLoading(true);
    
    try {
      const gradingPromises = answers.map(async (answer, index) => {
        if (!answer.submitted || !answer.answer.trim()) {
          return {
            index,
            marks: 0,
            feedback: "No answer submitted or empty answer."
          };
        }

        const question = examState.questions[index];
        const gradingPrompt = `
Question: ${question.question}
Question Type: ${question.questionType}
Max Marks: ${question.maxMarks}
Marking Criteria: ${question.markingCriteria.join(', ')}

Student's Answer: ${answer.answer.substring(0, 2000)} ${answer.answer.length > 2000 ? '... [truncated]' : ''}

Model Answer: ${question.modelAnswer.substring(0, 1000)} ${question.modelAnswer.length > 1000 ? '... [truncated]' : ''}

Please grade this answer based on:
1. Accuracy and completeness (0-${question.maxMarks * 0.4} marks)
2. Structure and organization (0-${question.maxMarks * 0.3} marks)
3. Relevance and analysis (0-${question.maxMarks * 0.3} marks)

Return ONLY valid JSON in this exact format:
{
  "marks": number (0-${question.maxMarks}),
  "feedback": "Detailed feedback here",
  "strengths": ["strength1", "strength2"],
  "improvements": ["improvement1", "improvement2"]
}`;

        const systemMessage = `You are an expert examiner grading theory answers. Return ONLY valid JSON. 
IMPORTANT: The JSON must be properly formatted with double quotes. 
Do NOT include any text before or after the JSON object.`;

        try {
          const response = await callOpenRouterApi(gradingPrompt, userProfile, systemMessage);
          
          const cleanedJson = cleanJsonResponse(response);
          let parsedResult;
          
          try {
            parsedResult = JSON.parse(cleanedJson);
          } catch (parseError) {
            console.error('JSON parse error in grading:', parseError);
            console.log('Cleaned response:', cleanedJson);
            
            parsedResult = {
              marks: Math.round(question.maxMarks * 0.6),
              feedback: "Automatically graded - detailed feedback unavailable due to parsing error.",
              strengths: ["Answer submitted"],
              improvements: ["Could not generate detailed feedback"]
            };
          }
          
          const marks = Math.min(Math.max(Number(parsedResult.marks) || 0, 0), question.maxMarks);
          
          return {
            index,
            marks: marks,
            feedback: String(parsedResult.feedback || "No feedback provided.").substring(0, 500),
            strengths: Array.isArray(parsedResult.strengths) ? parsedResult.strengths.map(String).slice(0, 3) : [],
            improvements: Array.isArray(parsedResult.improvements) ? parsedResult.improvements.map(String).slice(0, 3) : []
          };
        } catch (error) {
          console.error('Error in grading promise:', error);
          return {
            index,
            marks: Math.round(question.maxMarks * 0.5),
            feedback: "Automatically graded - error in grading process.",
            strengths: ["Answer submitted"],
            improvements: ["Could not generate detailed feedback"]
          };
        }
      });

      const gradingResults = await Promise.all(gradingPromises);
      
      const feedbackArray = gradingResults.map(result => ({
        questionIndex: result.index,
        marks: result.marks,
        feedback: result.feedback,
        strengths: result.strengths,
        improvements: result.improvements
      }));

      const totalObtained = gradingResults.reduce((sum, result) => sum + result.marks, 0);
      
      return {
        totalObtained,
        feedback: feedbackArray
      };

    } catch (error) {
      console.error('Error in grading:', error);
      return {
        totalObtained: 0,
        feedback: []
      };
    } finally {
      setIsLoading(false);
    }
  };

  // Calculate score and save results
  const calculateScore = useCallback(async (answers: TheoryAnswer[], examState: ExamState | null) => {
    if (!examState) return;

    const gradingResults = await gradeTheoryAnswers(answers, examState);
    
    const totalPossible = examState.questions.reduce((sum, q) => sum + q.maxMarks, 0);
    const scorePercentage = totalPossible > 0 ? Math.round((gradingResults.totalObtained / totalPossible) * 100) : 0;
    const timeTaken = Math.round((Date.now() - examState.startTime.getTime()) / 1000 / 60);
    
    const resultsMessage = `## 📝 Theory Exam Grading Complete! 🎓\n\n**Total Marks:** ${gradingResults.totalObtained}/${totalPossible} (${scorePercentage}%)\n\n**Time Taken:** ${timeTaken} minutes\n\n**Question-wise Breakdown:**\n\n${gradingResults.feedback.map((fb, idx) => `**Q${idx + 1}:** ${fb.marks}/${examState.questions[idx].maxMarks} marks`).join('\n')}\n\n**Integrity Metrics:**\n- Copy attempts: ${copyAttemptsRef.current}\n- Paste attempts: ${pasteAttemptsRef.current}\n- Tab switches: ${tabSwitchesRef.current}`;

    const resultsChatMessage: ChatMessageType = {
      id: Date.now().toString(),
      role: 'assistant',
      content: resultsMessage,
      timestamp: new Date(),
      chat_type: 'theory-exam',
    };

    if (isMountedRef.current) {
      setMessages(prev => [...prev, resultsChatMessage]);
    }
    
    await saveChatMessage(currentSessionId, 'assistant', resultsMessage);

    const detailedFeedbackMarkdown = examState.questions.map((q, idx) => {
      const feedback = gradingResults.feedback[idx] || {
        marks: 0,
        feedback: "No feedback available",
        strengths: [],
        improvements: []
      };
      
      const studentAnswer = answers[idx]?.answer || 'No answer submitted';
      
      return `### Question ${idx + 1}: ${q.questionType.replace('-', ' ').toUpperCase()} (${feedback.marks}/${q.maxMarks} marks)\n\n` +
             `**Question:** ${q.question}\n\n` +
             `**Your Answer:**\n${studentAnswer.substring(0, 1000)}${studentAnswer.length > 1000 ? '...' : ''}\n\n` +
             `**Model Answer:**\n${q.modelAnswer.substring(0, 1000)}${q.modelAnswer.length > 1000 ? '...' : ''}\n\n` +
             `**Feedback:** ${feedback.feedback}\n\n` +
             `**Strengths:**\n${feedback.strengths.map((s: any) => `- ${s}`).join('\n') || 'None identified'}\n\n` +
             `**Areas for Improvement:**\n${feedback.improvements.map((i: any) => `- ${i}`).join('\n') || 'None identified'}\n\n` +
             `---\n\n`;
    }).join('');

    const detailedResultsMessage: ChatMessageType = {
      id: (Date.now() + 1).toString(),
      role: 'assistant',
      content: `## 📋 Detailed Assessment Report\n\n${detailedFeedbackMarkdown}`,
      timestamp: new Date(),
      chat_type: 'theory-exam',
    };

    if (isMountedRef.current) {
      setMessages(prev => [...prev, detailedResultsMessage]);
    }
    
    await saveChatMessage(currentSessionId, 'assistant', detailedResultsMessage.content);

    const updatedAnswers = answers.map((answer, idx) => ({
      ...answer,
      marks: gradingResults.feedback[idx]?.marks || 0,
      feedback: gradingResults.feedback[idx]?.feedback || "No feedback"
    }));

    await updateExamSessionResults(currentSessionId, {
      exam_completed: true,
      exam_results: resultsMessage,
      score_percentage: scorePercentage,
      total_marks: totalPossible,
      obtained_marks: gradingResults.totalObtained,
      total_questions: examState.questions.length,
      time_taken_minutes: timeTaken,
      integrity_metrics: {
        copy_attempts: copyAttemptsRef.current,
        paste_attempts: pasteAttemptsRef.current,
        tab_switches: tabSwitchesRef.current,
        focus_lost_count: 0
      },
      answers: updatedAnswers
    });

    if (isMountedRef.current) {
      setSessions(prev => prev.map(session => 
        session.id === currentSessionId 
          ? {
              ...session,
              exam_completed: true,
              exam_results: resultsMessage,
              total_marks: totalPossible,
              obtained_marks: gradingResults.totalObtained,
              total_questions: examState.questions.length,
              time_taken_minutes: timeTaken,
              integrity_metrics: {
                copy_attempts: copyAttemptsRef.current,
                paste_attempts: pasteAttemptsRef.current,
                tab_switches: tabSwitchesRef.current,
                focus_lost_count: 0
              },
              answers: updatedAnswers
            }
          : session
      ));

      setExamState(prev => prev ? {
        ...prev,
        answers: updatedAnswers,
        totalMarks: gradingResults.totalObtained,
        isComplete: true,
        endTime: new Date(),
        showResults: true,
        isGrading: false
      } : null);
    }

    setTimeout(() => {
      if (isMountedRef.current) {
        loadSessions();
      }
    }, 1000);

  }, [currentSessionId, gradeTheoryAnswers, userProfile, updateSessionMessages]);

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
                const updatedAnswers = examState.answers.map(answer => 
                  answer.submitted ? answer : { ...answer, submitted: true, submittedTime: new Date() }
                );
                
                setExamState(prevState => prevState ? {
                  ...prevState,
                  answers: updatedAnswers,
                  isComplete: true,
                  endTime: new Date(),
                  isGrading: true
                } : null);
                
                calculateScore(updatedAnswers, examState);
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

  // Step 1: Handle Exam Level Selection
  const handleLevelSelect = (level: 'secondary' | 'university' | 'professional') => {
    setExamConfig(prev => {
      const newConfig = {...prev, examLevel: level};
      
      switch(level) {
        case 'secondary':
          newConfig.questionCount = 3;
          newConfig.duration = 60;
          newConfig.secondary = {
            class: '',
            subject: '',
            topics: [],
            keywords: [],
            examBody: [],
            questionTypes: ['short-answer', 'essay']
          };
          delete newConfig.university;
          delete newConfig.professional;
          break;
        case 'university':
          newConfig.questionCount = 4;
          newConfig.duration = 120;
          newConfig.university = {
            fieldOfStudy: '',
            level: 'Undergraduate',
            course: '',
            topics: [],
            keywords: [],
            questionTypes: ['essay', 'problem-solving', 'case-study']
          };
          delete newConfig.secondary;
          delete newConfig.professional;
          break;
        case 'professional':
          newConfig.questionCount = 3;
          newConfig.duration = 180;
          newConfig.professional = {
            fieldOfStudy: '',
            professionalBody: '',
            examName: '',
            expectedAreas: [],
            keywords: [],
            questionTypes: ['case-study', 'essay', 'problem-solving']
          };
          delete newConfig.secondary;
          delete newConfig.university;
          break;
      }
      
      return newConfig;
    });
    
    setConfigStep('details');
  };

  // Handle number input changes with clear support - FIXED
  const handleQuestionCountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setTempQuestionCount(value);
    
    // If value is empty, don't update the actual config yet - wait for blur
    if (value === '') {
      // Do nothing, just show empty field
      return;
    }
    
    // Parse and validate only if value is not empty
    const num = parseInt(value);
    if (!isNaN(num)) {
      const maxQuestions = examConfig.examLevel === 'secondary' ? 5 : 
                          examConfig.examLevel === 'university' ? 6 : 4;
      const minQuestions = 1;
      const clampedNum = Math.min(maxQuestions, Math.max(minQuestions, num));
      handleConfigChange('questionCount', clampedNum);
    }
  };

  const handleDurationChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setTempDuration(value);
    
    // If value is empty, don't update the actual config yet - wait for blur
    if (value === '') {
      // Do nothing, just show empty field
      return;
    }
    
    // Parse and validate only if value is not empty
    const num = parseInt(value);
    if (!isNaN(num)) {
      const maxDuration = examConfig.examLevel === 'secondary' ? 180 : 
                         examConfig.examLevel === 'university' ? 240 : 360;
      const minDuration = examConfig.examLevel === 'secondary' ? 30 : 
                         examConfig.examLevel === 'university' ? 60 : 90;
      const clampedNum = Math.min(maxDuration, Math.max(minDuration, num));
      handleConfigChange('duration', clampedNum);
    }
  };

  const handleQuestionCountFocus = () => {
    setQuestionCountFocused(true);
  };

  const handleQuestionCountBlur = () => {
    setQuestionCountFocused(false);
    
    // If field is empty on blur, restore default value
    if (tempQuestionCount === '') {
      const defaultValue = 3;
      setTempQuestionCount(defaultValue.toString());
      handleConfigChange('questionCount', defaultValue);
    } else {
      // Ensure the value is within bounds on blur
      const num = parseInt(tempQuestionCount);
      if (!isNaN(num)) {
        const maxQuestions = examConfig.examLevel === 'secondary' ? 5 : 
                            examConfig.examLevel === 'university' ? 6 : 4;
        const minQuestions = 1;
        const clampedNum = Math.min(maxQuestions, Math.max(minQuestions, num));
        setTempQuestionCount(clampedNum.toString());
        handleConfigChange('questionCount', clampedNum);
      }
    }
  };

  const handleDurationFocus = () => {
    setDurationFocused(true);
  };

  const handleDurationBlur = () => {
    setDurationFocused(false);
    
    // If field is empty on blur, restore default value
    if (tempDuration === '') {
      const defaultValue = examConfig.examLevel === 'secondary' ? 60 : 
                          examConfig.examLevel === 'university' ? 120 : 180;
      setTempDuration(defaultValue.toString());
      handleConfigChange('duration', defaultValue);
    } else {
      // Ensure the value is within bounds on blur
      const num = parseInt(tempDuration);
      if (!isNaN(num)) {
        const maxDuration = examConfig.examLevel === 'secondary' ? 180 : 
                           examConfig.examLevel === 'university' ? 240 : 360;
        const minDuration = examConfig.examLevel === 'secondary' ? 30 : 
                           examConfig.examLevel === 'university' ? 60 : 90;
        const clampedNum = Math.min(maxDuration, Math.max(minDuration, num));
        setTempDuration(clampedNum.toString());
        handleConfigChange('duration', clampedNum);
      }
    }
  };

  // Handle comma-separated input blur events
  const handleTopicsBlur = () => {
    const topics = parseCommaSeparated(tempTopics);
    if (examConfig.examLevel === 'secondary' && examConfig.secondary) {
      handleConfigChange('secondary.topics', topics);
    } else if (examConfig.examLevel === 'university' && examConfig.university) {
      handleConfigChange('university.topics', topics);
    } else if (examConfig.examLevel === 'professional' && examConfig.professional) {
      handleConfigChange('professional.expectedAreas', topics);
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

  // Handle configuration changes
  const handleConfigChange = (field: string, value: any) => {
    setExamConfig(prev => {
      const newConfig = {...prev};
      
      if (field.startsWith('secondary.')) {
        const subField = field.split('.')[1];
        if (!newConfig.secondary) {
          newConfig.secondary = {
            class: '',
            subject: '',
            topics: [],
            keywords: [],
            examBody: [],
            questionTypes: ['short-answer', 'essay']
          };
        }
        newConfig.secondary = {...newConfig.secondary, [subField]: value};
      } else if (field.startsWith('university.')) {
        const subField = field.split('.')[1];
        if (!newConfig.university) {
          newConfig.university = {
            fieldOfStudy: '',
            level: 'Undergraduate',
            course: '',
            topics: [],
            keywords: [],
            questionTypes: ['essay', 'problem-solving', 'case-study']
          };
        }
        newConfig.university = {...newConfig.university, [subField]: value};
      } else if (field.startsWith('professional.')) {
        const subField = field.split('.')[1];
        if (!newConfig.professional) {
          newConfig.professional = {
            fieldOfStudy: '',
            professionalBody: '',
            examName: '',
            expectedAreas: [],
            keywords: [],
            questionTypes: ['case-study', 'essay', 'problem-solving']
          };
        }
        newConfig.professional = {...newConfig.professional, [subField]: value};
      } else {
        (newConfig as any)[field] = value;
      }
      
      return newConfig;
    });
  };

  // Validate configuration
  const validateConfig = () => {
    setErrorDetails('');
    
    if (examConfig.examLevel === 'secondary' && examConfig.secondary) {
      if (!examConfig.secondary.class?.trim()) {
        setErrorMessage('Class/Grade is required');
        return false;
      }
      if (!examConfig.secondary.subject?.trim()) {
        setErrorMessage('Subject is required');
        return false;
      }
    } else if (examConfig.examLevel === 'university' && examConfig.university) {
      if (!examConfig.university.fieldOfStudy?.trim()) {
        setErrorMessage('Field of Study is required');
        return false;
      }
      if (!examConfig.university.course?.trim()) {
        setErrorMessage('Course/Module is required');
        return false;
      }
    } else if (examConfig.examLevel === 'professional' && examConfig.professional) {
      if (!examConfig.professional.fieldOfStudy?.trim()) {
        setErrorMessage('Field of Study is required');
        return false;
      }
      if (!examConfig.professional.professionalBody?.trim()) {
        setErrorMessage('Professional Body is required');
        return false;
      }
      if (!examConfig.professional.examName?.trim()) {
        setErrorMessage('Exam Name is required');
        return false;
      }
    }
    
    if (examConfig.questionCount < 1 || examConfig.questionCount > 10) {
      setErrorMessage('Number of questions must be between 1 and 10');
      return false;
    }
    
    const maxDuration = examConfig.examLevel === 'secondary' ? 180 : 
                       examConfig.examLevel === 'university' ? 240 : 360;
    const minDuration = examConfig.examLevel === 'secondary' ? 30 : 
                       examConfig.examLevel === 'university' ? 60 : 90;
    if (examConfig.duration < minDuration || examConfig.duration > maxDuration) {
      setErrorMessage(`Duration must be between ${minDuration} and ${maxDuration} minutes`);
      return false;
    }
    
    return true;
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
      title = `${examConfig.secondary.class} ${examConfig.secondary.subject} Theory Practice`;
    } else if (examConfig.examLevel === 'university' && examConfig.university) {
      title = `${examConfig.university.course} Theory Exam Practice`;
    } else if (examConfig.examLevel === 'professional' && examConfig.professional) {
      title = `${examConfig.professional.examName} Theory Test`;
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
        'theory',
        `Theory Exam: ${title}`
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

    const configMessage = `Starting ${examConfig.questionCount}-question ${examConfig.examLevel} theory exam...`;
    const userMessage: ChatMessageType = {
      id: Date.now().toString(),
      role: 'user',
      content: configMessage,
      timestamp: new Date(),
      chat_type: 'theory-exam',
    };

    const newMessages = [...messages, userMessage];
    if (isMountedRef.current) {
      setMessages(newMessages);
    }
    
    await saveChatMessage(newSessionId, 'user', userMessage.content);

    try {
      const examPrompt = getTheoryExamPrompt(examConfig, userProfile);
      
      console.log('Sending exam prompt with config:', examConfig);
      
      const systemMessage = `You are a Theory Exam Generator for BB EdTech. Generate exactly ${examConfig.questionCount} theory-based questions based on the provided configuration.

CRITICAL: Return ONLY valid JSON. Do NOT include any text before or after the JSON.

IMPORTANT JSON FORMATTING RULES:
1. Use double quotes for all strings
2. Escape double quotes inside strings with \\"
3. Use \\\\ for backslashes in LaTeX expressions (e.g., \\\\frac{1}{2})
4. No trailing commas in arrays or objects

Format your response as this exact JSON structure:
{
  "questions": [
    {
      "question": "The question text here. Use **bold** for emphasis.",
      "questionType": "short-answer|essay|problem-solving|case-study",
      "maxMarks": 10,
      "estimatedTime": 15,
      "markingCriteria": ["Criterion 1", "Criterion 2", "Criterion 3"],
      "modelAnswer": "The model answer here. For LaTeX use $\\\\frac{1}{2}$ for inline or $$\\\\int_a^b f(x) dx$$ for display."
    }
  ]
}

Rules for questions:
- Questions should test theoretical understanding
- Provide comprehensive model answers
- Use proper Markdown formatting
- Include clear marking criteria`;

      const response = await callOpenRouterApi(examPrompt, userProfile, systemMessage);
      
      console.log('Raw API response received, length:', response.length);
      console.log('First 1000 chars:', response.substring(0, 1000));
      
      const examData = parseExamResponse(response);

      console.log('Parsed exam data:', {
        questionCount: examData.questions.length,
        questions: examData.questions.map(q => ({
          questionPreview: q.question.substring(0, 100),
          type: q.questionType
        }))
      });

      if (isMountedRef.current) {
        setExamState({
          questions: examData.questions,
          currentQuestion: 0,
          answers: Array(examData.questions.length).fill(null).map(() => ({
            answer: '',
            submitted: false
          })),
          isComplete: false,
          totalMarks: 0,
          startTime: new Date(),
          endTime: null,
          showResults: false,
          isGrading: false
        });

        setTimeLeft(examConfig.duration * 60);
        setExamStarted(true);
      }

      const assistantMessage: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: `## 📚 Theory Exam Started! ⏱️\n\nYou have **${examConfig.duration} minutes** to complete **${examData.questions.length}** theory questions.\n\n### Instructions:\n1. Read each question carefully\n2. Write detailed answers in your own words\n3. Use the answer box to write your response\n4. Click "Save Answer" to save your progress\n5. Submit when you're ready\n6. Timer will auto-submit when time expires\n\n**Writing Tips:**\n- Structure your answers clearly\n- Support arguments with evidence/examples\n- Use proper terminology\n- Show your working for calculations\n\n**Good luck!** 🖋️`,
        timestamp: new Date(),
        chat_type: 'theory-exam',
      };

      const updatedMessages = [...newMessages, assistantMessage];
      if (isMountedRef.current) {
        setMessages(updatedMessages);
      }
      
      await saveChatMessage(newSessionId, 'assistant', assistantMessage.content);

    } catch (error: any) {
      console.error('Error generating exam:', error);
      console.error('Error stack:', error.stack);
      
      let userFriendlyMessage = 'Failed to generate exam. ';
      let detailedError = '';
      
      if (error.message.includes('JSON')) {
        userFriendlyMessage = 'The AI response had invalid JSON formatting. ';
        detailedError = 'Please try again with different topics.';
      } else if (error.message.includes('rate limit')) {
        userFriendlyMessage = 'The system is currently busy. ';
        detailedError = 'Please wait a moment and try again.';
      } else {
        userFriendlyMessage = 'An unexpected error occurred. ';
        detailedError = 'Please try again with different configuration.';
      }
      
      setErrorMessage(userFriendlyMessage);
      setErrorDetails(detailedError);
      
      const errorMsg: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: `Sorry, I encountered an error while generating the exam. ${userFriendlyMessage}${detailedError}`,
        timestamp: new Date(),
        chat_type: 'theory-exam',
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

  // Handle exam answer change
  const handleAnswerChange = (answer: string) => {
    if (!examState || examState.isComplete) return;

    const newAnswers = [...examState.answers];
    newAnswers[examState.currentQuestion] = {
      ...newAnswers[examState.currentQuestion],
      answer
    };

    if (isMountedRef.current) {
      setExamState(prev => prev ? {
        ...prev,
        answers: newAnswers
      } : null);
    }
  };

  // Save current answer
  const saveCurrentAnswer = () => {
    if (!examState || examState.isComplete) return;

    const newAnswers = [...examState.answers];
    newAnswers[examState.currentQuestion] = {
      ...newAnswers[examState.currentQuestion],
      submitted: true,
      submittedTime: new Date()
    };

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
  const handleSubmitExam = async () => {
    if (!examState || isLoading) return;
    
    const unsavedAnswers = examState.answers.filter(a => !a.submitted && a.answer.trim() !== '');
    if (unsavedAnswers.length > 0) {
      if (!window.confirm(`You have ${unsavedAnswers.length} unsaved answers. Do you want to submit anyway?`)) {
        return;
      }
    }
    
    if (isMountedRef.current) {
      setIsLoading(true);
    }
    
    const finalAnswers = examState.answers.map(answer => 
      answer.answer.trim() && !answer.submitted 
        ? { ...answer, submitted: true, submittedTime: new Date() }
        : answer
    );
    
    if (isMountedRef.current) {
      setExamState(prev => prev ? {
        ...prev,
        answers: finalAnswers,
        isComplete: true,
        endTime: new Date(),
        isGrading: true
      } : null);
    }
    
    await calculateScore(finalAnswers, examState);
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
    return examState.answers.filter(a => a.answer.trim() !== '').length;
  };

  // Calculate saved count
  const calculateSavedCount = () => {
    if (!examState) return 0;
    return examState.answers.filter(a => a.submitted).length;
  };

  // Switch to a different session - load messages properly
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
          
          if (session.answers && session.total_questions) {
            setExamState({
              questions: Array(session.total_questions || 3).fill({
                question: "Review your exam results in the chat below",
                questionType: "essay" as const,
                maxMarks: 10,
                estimatedTime: 15,
                markingCriteria: ["Review detailed feedback"],
                modelAnswer: "See model answers in chat messages"
              }),
              currentQuestion: 0,
              answers: session.answers,
              isComplete: true,
              totalMarks: session.obtained_marks || 0,
              startTime: session.timestamp,
              endTime: new Date(session.timestamp.getTime() + (session.time_taken_minutes || 60) * 60000),
              showResults: true,
              isGrading: false
            });
          }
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

  // Handle chat submission with sidebar update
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
      chat_type: 'theory-exam',
    };
    
    const newMessages = [...messages, userMessage];
    if (isMountedRef.current) {
      setMessages(newMessages);
    }
    
    await saveChatMessage(currentSessionId, 'user', chatInput);
    setChatInput('');
    
    try {
      const systemMessage = "You are a helpful assistant for BB EdTech's Theory Exam Simulator. Provide detailed feedback on answers, explain concepts, and help improve writing skills.";
      
      const response = await callOpenRouterApi(chatInput, userProfile, systemMessage);
      
      const assistantMessage: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: response,
        timestamp: new Date(),
        chat_type: 'theory-exam',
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
          {examState.questions.map((q, index) => {
            const isAnswered = examState.answers[index]?.answer.trim() !== '';
            const isSaved = examState.answers[index]?.submitted;
            const isCurrent = examState.currentQuestion === index;
            
            let boxClass = 'question-box';
            if (isCurrent) boxClass += ' current';
            if (isSaved) boxClass += ' saved';
            else if (isAnswered) boxClass += ' answered';
            else boxClass += ' unanswered';
            
            return (
              <button
                key={index}
                className={boxClass}
                onClick={() => navigateToQuestion(index)}
                disabled={examState.isComplete}
              >
                {index + 1}
                <div className="question-type-indicator">
                  {q.questionType === 'short-answer' ? 'SA' : 
                   q.questionType === 'essay' ? 'ES' :
                   q.questionType === 'problem-solving' ? 'PS' : 'CS'}
                </div>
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
            <div className="legend-color saved"></div>
            <span>Saved</span>
          </div>
          <div className="legend-item">
            <div className="legend-color answered"></div>
            <span>Unsaved</span>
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
    const isWarning = timeLeft < 600;
    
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
    const savedCount = calculateSavedCount();
    const totalQuestions = examState.questions.length;
    
    return (
      <div className="progress-stats">
        <div className="stat-item">
          <strong>Answered</strong>
          <span>{answeredCount}/{totalQuestions}</span>
        </div>
        <div className="stat-item">
          <strong>Saved</strong>
          <span>{savedCount}/{totalQuestions}</span>
        </div>
        <div className="stat-item">
          <strong>Integrity</strong>
          <span>{copyAttemptsRef.current} / {pasteAttemptsRef.current} / {tabSwitchesRef.current}</span>
        </div>
      </div>
    );
  };

  // Render Sidebar
  const renderSidebar = () => (
    <div className={`sidebar ${sidebarOpen ? 'open' : 'closed'} ${theme}`}>
      <div className="sidebar-header">
        <div className="logo">📝</div>
        {sidebarOpen && <span className="app-name">Theory Exams</span>}
      </div>
      
      {sidebarOpen && (
        <>
          <div className="theme-toggle-sidebar">
            <button 
              className={`theme-toggle-btn ${theme}`}
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
            >
              {theme === 'dark' ? '☀️ Light' : '🌙 Dark'}
            </button>
          </div>
          
          {renderCreditDisplay()}
          
          <button className="new-exam-btn" onClick={createNewSession}>
            ➕ New Theory Exam
          </button>
          
          <div className="search-container">
            <input
              type="text"
              placeholder="Search theory exams..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className={`search-input ${theme}`}
            />
          </div>
          
          <div className="exam-history">
            <h4>Theory Exam History</h4>
            {sessions
              .filter(session => 
                session.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
                session.examLevel.toLowerCase().includes(searchQuery.toLowerCase())
              )
              .map((session) => (
                <div
                  key={session.id}
                  className={`exam-session-item ${currentSessionId === session.id ? 'active' : ''} ${theme}`}
                  onClick={() => switchToSession(session.id)}
                >
                  <div className="session-title">
                    {session.exam_completed && session.obtained_marks !== undefined && (
                      <span className={`score-indicator ${(session.obtained_marks / (session.total_marks || 100)) * 100 >= 70 ? 'pass' : 'fail'}`}>
                        {session.obtained_marks}/{session.total_marks || 100}
                      </span>
                    )}
                    {session.title}
                    {session.isTemporary && ' (New)'}
                  </div>
                  <div className="session-info">
                    <span className="session-timestamp">
                      {new Date(session.timestamp).toLocaleDateString()}
                    </span>
                    <span className={`exam-level-badge ${session.examLevel} ${theme}`}>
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
        <p className="step-description">Choose your theory exam category:</p>
      </div>
      
      <div className="level-selection-grid">
        <div
          className={`level-card ${examConfig.examLevel === 'secondary' ? 'selected' : ''} ${theme}`}
          onClick={() => handleLevelSelect('secondary')}
        >
          <div className="level-icon">🏫</div>
          <h4>Secondary School Exam</h4>
          <p>Short answer and essay questions for high school</p>
          <div className="level-tag">Theoretical Questions</div>
        </div>
        
        <div
          className={`level-card ${examConfig.examLevel === 'university' ? 'selected' : ''} ${theme}`}
          onClick={() => handleLevelSelect('university')}
        >
          <div className="level-icon">🎓</div>
          <h4>University Exam</h4>
          <p>Essay, problem-solving, and case study questions</p>
          <div className="level-tag">Analytical Writing</div>
        </div>
        
        <div
          className={`level-card ${examConfig.examLevel === 'professional' ? 'selected' : ''} ${theme}`}
          onClick={() => handleLevelSelect('professional')}
        >
          <div className="level-icon">💼</div>
          <h4>Professional Exam</h4>
          <p>Case studies and complex problem-solving questions</p>
          <div className="level-tag">Advanced Analysis</div>
        </div>
      </div>
    </div>
  );

  // Render Theory Question
  const renderTheoryQuestion = () => {
    if (!examState || !examState.questions[examState.currentQuestion]) return null;
    
    const currentQuestion = examState.questions[examState.currentQuestion];
    const currentAnswer = examState.answers[examState.currentQuestion];
    
    return (
      <>
        <div className="theory-question-header">
          <div className="question-metadata">
            <span className="question-type-badge">{currentQuestion.questionType.replace('-', ' ').toUpperCase()}</span>
            <span className="question-marks">Max Marks: {currentQuestion.maxMarks}</span>
            <span className="question-time">Est. Time: {currentQuestion.estimatedTime} min</span>
          </div>
          <div className="question-number">Question {examState.currentQuestion + 1} of {examState.questions.length}</div>
        </div>
        
        <div className="theory-question">
          <MarkdownRenderer content={currentQuestion.question} theme={theme} />
        </div>
        
        <div className="marking-criteria">
          <h4>Marking Criteria:</h4>
          <ul>
            {currentQuestion.markingCriteria.map((criterion, idx) => (
              <li key={idx}>{criterion}</li>
            ))}
          </ul>
        </div>
        
        <div className="theory-answer-container">
          <h4>Your Answer:</h4>
          {examState.isComplete ? (
            <div className="graded-answer">
              <div className="answer-content">
                <MarkdownRenderer content={currentAnswer?.answer || "No answer submitted"} theme={theme} />
              </div>
              {currentAnswer?.marks !== undefined && (
                <div className="answer-feedback">
                  <div className="marks-awarded">
                    <strong>Marks Awarded:</strong> {currentAnswer.marks}/{currentQuestion.maxMarks}
                  </div>
                  <div className="feedback-text">
                    <strong>Feedback:</strong> {currentAnswer.feedback}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <>
              <textarea
                className={`theory-answer-input ${theme}`}
                value={currentAnswer?.answer || ''}
                onChange={(e) => handleAnswerChange(e.target.value)}
                placeholder="Write your answer here... Use Markdown formatting and LaTeX for mathematical expressions."
                disabled={examState.isComplete}
                rows={8}
                onCopy={(e) => {
                  e.preventDefault();
                  copyAttemptsRef.current += 1;
                  setExamIntegrity(prev => ({ ...prev, copyAttempts: copyAttemptsRef.current }));
                }}
                onPaste={(e) => {
                  e.preventDefault();
                  pasteAttemptsRef.current += 1;
                  setExamIntegrity(prev => ({ ...prev, pasteAttempts: pasteAttemptsRef.current }));
                }}
              />
              <div className="answer-tools">
                <div className="word-count">
                  Words: {currentAnswer?.answer.split(/\s+/).filter(word => word.length > 0).length || 0}
                </div>
                <div className="answer-status">
                  {currentAnswer?.submitted ? (
                    <span className="status-saved">✓ Saved</span>
                  ) : (
                    <span className="status-unsaved">○ Unsaved</span>
                  )}
                </div>
              </div>
              {!currentAnswer?.submitted && (
                <button
                  className="save-answer-btn"
                  onClick={saveCurrentAnswer}
                  disabled={!currentAnswer?.answer.trim()}
                >
                  💾 Save Answer
                </button>
              )}
            </>
          )}
        </div>
      </>
    );
  };

  // Progress indicator
  const renderProgressIndicator = () => (
    <div className={`progress-indicator ${theme}`}>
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

  // Render config details based on exam level - FIXED with WAEC correction and proper number inputs
  const renderConfigDetails = () => {
    switch(examConfig.examLevel) {
      case 'secondary':
        return (
          <div className="config-step">
            <div className="step-header">
              <h3>Step 2: Configure Secondary School Theory Exam</h3>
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
                    className={`form-input ${theme}`}
                  />
                </div>
                
                <div className="form-group">
                  <label>Subject *</label>
                  <input
                    type="text"
                    value={examConfig.secondary?.subject || ''}
                    onChange={(e) => handleConfigChange('secondary.subject', e.target.value)}
                    placeholder="e.g., Mathematics, Physics, Biology"
                    className={`form-input ${theme}`}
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
                  className={`form-input ${theme}`}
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
                  className={`form-input ${theme}`}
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
                  className={`form-input ${theme}`}
                />
              </div>
              
              <div className="form-group full-width">
                <label>Question Types (select multiple)</label>
                <div className="checkbox-group">
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={examConfig.secondary?.questionTypes?.includes('short-answer') || false}
                      onChange={(e) => {
                        const current = examConfig.secondary?.questionTypes || [];
                        const newTypes = e.target.checked 
                          ? [...current, 'short-answer']
                          : current.filter(t => t !== 'short-answer');
                        handleConfigChange('secondary.questionTypes', newTypes);
                      }}
                    />
                    Short Answer
                  </label>
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={examConfig.secondary?.questionTypes?.includes('essay') || false}
                      onChange={(e) => {
                        const current = examConfig.secondary?.questionTypes || [];
                        const newTypes = e.target.checked 
                          ? [...current, 'essay']
                          : current.filter(t => t !== 'essay');
                        handleConfigChange('secondary.questionTypes', newTypes);
                      }}
                    />
                    Essay
                  </label>
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={examConfig.secondary?.questionTypes?.includes('problem-solving') || false}
                      onChange={(e) => {
                        const current = examConfig.secondary?.questionTypes || [];
                        const newTypes = e.target.checked 
                          ? [...current, 'problem-solving']
                          : current.filter(t => t !== 'problem-solving');
                        handleConfigChange('secondary.questionTypes', newTypes);
                      }}
                    />
                    Problem Solving
                  </label>
                </div>
              </div>
              
              <div className="form-row">
                <div className="form-group">
                  <label>Number of Questions</label>
                  <input
                    type="number"
                    min="1"
                    max="5"
                    value={tempQuestionCount}
                    onChange={handleQuestionCountChange}
                    onFocus={handleQuestionCountFocus}
                    onBlur={handleQuestionCountBlur}
                    placeholder="3"
                    className={`form-input ${theme}`}
                  />
                  <div className="form-hint">Range: 1-5</div>
                </div>
                
                <div className="form-group">
                  <label>Duration (minutes)</label>
                  <input
                    type="number"
                    min="30"
                    max="180"
                    value={tempDuration}
                    onChange={handleDurationChange}
                    onFocus={handleDurationFocus}
                    onBlur={handleDurationBlur}
                    placeholder="60"
                    className={`form-input ${theme}`}
                  />
                  <div className="form-hint">Range: 30-180</div>
                </div>
              </div>
            </div>
          </div>
        );
      case 'university':
        return (
          <div className="config-step">
            <div className="step-header">
              <h3>Step 2: Configure University Theory Exam</h3>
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
                    className={`form-input ${theme}`}
                  />
                </div>
                
                <div className="form-group">
                  <label>Level</label>
                  <select
                    value={examConfig.university?.level || 'Undergraduate'}
                    onChange={(e) => handleConfigChange('university.level', e.target.value)}
                    className={`form-input ${theme}`}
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
                  className={`form-input ${theme}`}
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
                  className={`form-input ${theme}`}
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
                  className={`form-input ${theme}`}
                />
              </div>
              
              <div className="form-group full-width">
                <label>Question Types (select multiple)</label>
                <div className="checkbox-group">
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={examConfig.university?.questionTypes?.includes('essay') || false}
                      onChange={(e) => {
                        const current = examConfig.university?.questionTypes || [];
                        const newTypes = e.target.checked 
                          ? [...current, 'essay']
                          : current.filter(t => t !== 'essay');
                        handleConfigChange('university.questionTypes', newTypes);
                      }}
                    />
                    Essay
                  </label>
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={examConfig.university?.questionTypes?.includes('problem-solving') || false}
                      onChange={(e) => {
                        const current = examConfig.university?.questionTypes || [];
                        const newTypes = e.target.checked 
                          ? [...current, 'problem-solving']
                          : current.filter(t => t !== 'problem-solving');
                        handleConfigChange('university.questionTypes', newTypes);
                      }}
                    />
                    Problem Solving
                  </label>
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={examConfig.university?.questionTypes?.includes('case-study') || false}
                      onChange={(e) => {
                        const current = examConfig.university?.questionTypes || [];
                        const newTypes = e.target.checked 
                          ? [...current, 'case-study']
                          : current.filter(t => t !== 'case-study');
                        handleConfigChange('university.questionTypes', newTypes);
                      }}
                    />
                    Case Study
                  </label>
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={examConfig.university?.questionTypes?.includes('short-answer') || false}
                      onChange={(e) => {
                        const current = examConfig.university?.questionTypes || [];
                        const newTypes = e.target.checked 
                          ? [...current, 'short-answer']
                          : current.filter(t => t !== 'short-answer');
                        handleConfigChange('university.questionTypes', newTypes);
                      }}
                    />
                    Short Answer
                  </label>
                </div>
              </div>
              
              <div className="form-row">
                <div className="form-group">
                  <label>Number of Questions</label>
                  <input
                    type="number"
                    min="1"
                    max="6"
                    value={tempQuestionCount}
                    onChange={handleQuestionCountChange}
                    onFocus={handleQuestionCountFocus}
                    onBlur={handleQuestionCountBlur}
                    placeholder="4"
                    className={`form-input ${theme}`}
                  />
                  <div className="form-hint">Range: 1-6</div>
                </div>
                
                <div className="form-group">
                  <label>Duration (minutes)</label>
                  <input
                    type="number"
                    min="60"
                    max="240"
                    value={tempDuration}
                    onChange={handleDurationChange}
                    onFocus={handleDurationFocus}
                    onBlur={handleDurationBlur}
                    placeholder="120"
                    className={`form-input ${theme}`}
                  />
                  <div className="form-hint">Range: 60-240</div>
                </div>
              </div>
            </div>
          </div>
        );
      case 'professional':
        return (
          <div className="config-step">
            <div className="step-header">
              <h3>Step 2: Configure Professional Theory Exam</h3>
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
                    className={`form-input ${theme}`}
                  />
                </div>
                
                <div className="form-group">
                  <label>Professional Body/Association *</label>
                  <input
                    type="text"
                    value={examConfig.professional?.professionalBody || ''}
                    onChange={(e) => handleConfigChange('professional.professionalBody', e.target.value)}
                    placeholder="e.g., ACCA, BAR, IEEE"
                    className={`form-input ${theme}`}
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
                  className={`form-input ${theme}`}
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
                  className={`form-input ${theme}`}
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
                  className={`form-input ${theme}`}
                />
              </div>
              
              <div className="form-group full-width">
                <label>Question Types (select multiple)</label>
                <div className="checkbox-group">
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={examConfig.professional?.questionTypes?.includes('case-study') || false}
                      onChange={(e) => {
                        const current = examConfig.professional?.questionTypes || [];
                        const newTypes = e.target.checked 
                          ? [...current, 'case-study']
                          : current.filter(t => t !== 'case-study');
                        handleConfigChange('professional.questionTypes', newTypes);
                      }}
                    />
                    Case Study
                  </label>
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={examConfig.professional?.questionTypes?.includes('essay') || false}
                      onChange={(e) => {
                        const current = examConfig.professional?.questionTypes || [];
                        const newTypes = e.target.checked 
                          ? [...current, 'essay']
                          : current.filter(t => t !== 'essay');
                        handleConfigChange('professional.questionTypes', newTypes);
                      }}
                    />
                    Essay
                  </label>
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={examConfig.professional?.questionTypes?.includes('problem-solving') || false}
                      onChange={(e) => {
                        const current = examConfig.professional?.questionTypes || [];
                        const newTypes = e.target.checked 
                          ? [...current, 'problem-solving']
                          : current.filter(t => t !== 'problem-solving');
                        handleConfigChange('professional.questionTypes', newTypes);
                      }}
                    />
                    Problem Solving
                  </label>
                </div>
              </div>
              
              <div className="form-row">
                <div className="form-group">
                  <label>Number of Questions</label>
                  <input
                    type="number"
                    min="1"
                    max="4"
                    value={tempQuestionCount}
                    onChange={handleQuestionCountChange}
                    onFocus={handleQuestionCountFocus}
                    onBlur={handleQuestionCountBlur}
                    placeholder="3"
                    className={`form-input ${theme}`}
                  />
                  <div className="form-hint">Range: 1-4</div>
                </div>
                
                <div className="form-group">
                  <label>Duration (minutes)</label>
                  <input
                    type="number"
                    min="90"
                    max="360"
                    value={tempDuration}
                    onChange={handleDurationChange}
                    onFocus={handleDurationFocus}
                    onBlur={handleDurationBlur}
                    placeholder="180"
                    className={`form-input ${theme}`}
                  />
                  <div className="form-hint">Range: 90-360</div>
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
                      Creating Theory Exam...
                    </>
                  ) : userCredits < 1 ? (
                    '❌ Insufficient Credits'
                  ) : (
                    `📝 Start Theory Practice (1 credit)`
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
    
    if (examState.isGrading) {
      return (
        <div className="grading-in-progress">
          <div className="grading-spinner"></div>
          <h3>📝 Grading Your Answers</h3>
          <p>Your answers are being analyzed by our AI examiner...</p>
          <p className="grading-note">This may take a few moments. Please don't close this page.</p>
        </div>
      );
    }
    
    if (!examState.isComplete) {
      return (
        <>
          {/* Header with timer and stats */}
          <div className="exam-header">
            {renderTimer()}
            {renderProgressStats()}
          </div>
          
          {/* Main exam content */}
          <div className="exam-content-wrapper">
            <div className="exam-question-container">
              {renderTheoryQuestion()}
              
              <div className="exam-navigation">
                <button
                  className="nav-btn prev-btn"
                  onClick={goToPrevious}
                  disabled={examState.currentQuestion === 0}
                >
                  ← Previous Question
                </button>
                
                <button
                  className="save-all-btn"
                  onClick={() => {
                    examState.answers.forEach((answer, idx) => {
                      if (answer.answer.trim() && !answer.submitted) {
                        const newAnswers = [...examState.answers];
                        newAnswers[idx] = {
                          ...newAnswers[idx],
                          submitted: true,
                          submittedTime: new Date()
                        };
                        if (isMountedRef.current) {
                          setExamState(prev => prev ? {
                            ...prev,
                            answers: newAnswers
                          } : null);
                        }
                      }
                    });
                    alert('All unsaved answers have been saved!');
                  }}
                >
                  💾 Save All Answers
                </button>
                
                <button
                  className="nav-btn next-btn"
                  onClick={goToNext}
                  disabled={examState.currentQuestion === examState.questions.length - 1}
                >
                  Next Question →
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
                    '📤 Submit Exam for Grading'
                  )}
                </button>
                <div className="submit-note">
                  {examState.answers.filter(a => !a.submitted && a.answer.trim()).length} unsaved answers | 
                  Auto-submit in {formatTime(timeLeft)}
                </div>
              </div>
            </div>
            
            {/* Question boxes sidebar */}
            {renderQuestionBoxes()}
          </div>
        </>
      );
    } else {
      // After submission - show chat interface
      return (
        <div className="exam-chat-interface">
          <div className="results-header">
            <h3>📊 Exam Results & Feedback Discussion</h3>
            <div className="final-score">
              Final Score: {examState.totalMarks}/{examState.questions.reduce((sum, q) => sum + q.maxMarks, 0)}
            </div>
          </div>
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
              placeholder="Ask for clarification on feedback, request additional examples, or discuss your answers..."
            />
          </div>
        </div>
      );
    }
  }

  return (
    <div className={`theory-exam-simulator ${theme}`}>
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

      <div className="theory-exam-layout">
        {renderSidebar()}

        <div className={`main-content ${sidebarOpen ? 'sidebar-open' : ''}`}>
          <button
            className="sidebar-toggle"
            onClick={() => setSidebarOpen(!sidebarOpen)}
          >
            {sidebarOpen ? '◀' : '▶'}
          </button>

          <div className="exam-header-section">
            <h1 className="exam-main-title">📝 Theory Exam Simulator</h1>
            <p className="exam-subtitle">Practice writing and get AI-powered feedback on your answers</p>
            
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

          <div className="exam-main-area" key={`theory-content-${examStarted}-${currentSessionId}-${configStep}`}>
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
              <div className="note-icon">💡</div>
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

export default TheoryExamSimulator;