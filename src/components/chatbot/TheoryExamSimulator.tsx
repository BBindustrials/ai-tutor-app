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
import FeedbackDashboard from './FeedbackDashboard';
// import {CreditService} from '../../services/creditService'; // COMMENTED OUT
// import SubscriptionModal from '../common/SubscriptionModal'; // COMMENTED OUT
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
  // New fields for enhanced feedback
  performance?: {
    score: number;
    percentage: number;
    readinessScore: number;
    predictedOutcome: "Fail Risk" | "Borderline" | "Likely Pass";
  };
  markingBreakdown?: Array<{
    criteria: string;
    maxScore: number;
    scoreAwarded: number;
    examinerExpectation: string;
    userPerformance: string;
    marksLostReason: string;
  }>;
  cognitiveAnalysis?: {
    structure: number;
    clarity: number;
    conceptDepth: number;
    blankRisk: number;
  };
  missingPoints?: string[];
  strongPoints?: string[];
  studyPlan?: {
    focusAreas: string[];
    actions: string[];
    estimatedImprovement: string;
  };
  retestPlan?: {
    recommended: boolean;
    instructions: string;
  };
}

interface ExamSession {
  id: string;
  title: string;
  timestamp: Date;
  messages: ChatMessageType[];
  examLevel: 'university'; // Only university now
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
  score_percentage?: number;
  feedback_data?: any; // Store enhanced feedback JSON
}

interface ExamConfig {
  examLevel: 'university';
  questionCount: number;
  duration: number;
  showConfidenceCheck: boolean;
  university: {
    fieldOfStudy: string;
    level: 'Undergraduate' | 'Postgraduate' | 'Researcher';
    course: string;
    topics: string[];
    keywords: string[];
    questionTypes?: string[];
  };
}

interface TheoryExamSimulatorProps {
  userProfile: UserProfile;
  sessionId?: string;
}

const TheoryExamSimulator: React.FC<TheoryExamSimulatorProps> = ({userProfile, sessionId}) => {
  // State declarations
  const [sessions, setSessions] = useState<ExamSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string>('');
  const [messages, setMessages] = useState<ChatMessageType[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');
  const [sidebarOpen, setSidebarOpen] = useState(false); // Closed by default
  const [searchQuery, setSearchQuery] = useState('');
  const [showCorrectAnswers, setShowCorrectAnswers] = useState(false);
  
  // Exam configuration states - DIRECT TO UNIVERSITY CONFIG
  const [examConfig, setExamConfig] = useState<ExamConfig>({
    examLevel: 'university',
    questionCount: 4,
    duration: 120,
    showConfidenceCheck: true,
    university: {
      fieldOfStudy: '',
      level: 'Undergraduate',
      course: '',
      topics: [],
      keywords: [],
      questionTypes: ['essay', 'problem-solving', 'case-study', 'short-answer']
    }
  });
  
  // Temporary state for number inputs (allowing empty values)
  const [tempQuestionCount, setTempQuestionCount] = useState<string>('4');
  const [tempDuration, setTempDuration] = useState<string>('120');
  const [tempTopics, setTempTopics] = useState<string>('');
  const [tempKeywords, setTempKeywords] = useState<string>('');
  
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
  const [showConfidenceCheck, setShowConfidenceCheck] = useState(true);
  const [confidenceLevels, setConfidenceLevels] = useState<('High' | 'Medium' | 'Low' | null)[]>([]);

  // Chat functionality
  const [chatInput, setChatInput] = useState('');
  const {speak, isMessageSpeaking} = useTTS();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  
  // Timer interval ref
  const timerIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const isMountedRef = useRef(true);

  // Sync temporary states with config
  useEffect(() => {
    setTempQuestionCount(examConfig.questionCount.toString());
    setTempDuration(examConfig.duration.toString());
    setTempTopics(examConfig.university.topics?.join(', ') || '');
    setTempKeywords(examConfig.university.keywords?.join(', ') || '');
  }, [examConfig]);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({behavior: 'smooth'});
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    isMountedRef.current = true;
    
    const loadData = async () => {
      if (isMountedRef.current) {
        await loadSessions();
      }
    };
    
    loadData();
    
    // Always create a new session on mount
    createNewSession();
    
    const handleResize = () => {
      if (isMountedRef.current) {
        setSidebarOpen(false);
      }
    };
    
    window.addEventListener('resize', handleResize);
    
    return () => {
      isMountedRef.current = false;
      window.removeEventListener('resize', handleResize);
    };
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

          let feedbackData = null;
          if (session.feedback_data) {
            try {
              feedbackData = typeof session.feedback_data === 'string'
                ? JSON.parse(session.feedback_data)
                : session.feedback_data;
            } catch (e) {
              console.error('Error parsing feedback data:', e);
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
            examLevel: 'university',
            config: session.config,
            exam_completed: session.exam_completed,
            exam_results: session.exam_results,
            total_marks: session.total_marks,
            obtained_marks: session.obtained_marks,
            total_questions: session.total_questions,
            time_taken_minutes: session.time_taken_minutes,
            integrity_metrics: session.integrity_metrics,
            answers: answers,
            score_percentage: session.score_percentage,
            feedback_data: feedbackData,
            isTemporary: false
          };
          
          loadedSessions.push(sessionObj);
        } catch (error) {
          console.error('Error processing session:', error);
        }
      }

      if (isMountedRef.current) {
        setSessions(loadedSessions);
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
      examLevel: 'university',
      config: examConfig,
      isTemporary: true,
      exam_completed: false,
    };
    
    if (isMountedRef.current) {
      setSessions(prev => [tempSession, ...prev]);
      setCurrentSessionId(tempSession.id);
      setMessages([]);
      setExamStarted(false);
      setExamState(null);
      setConfidenceLevels([]);
      setShowCorrectAnswers(false);
    }
  };

  const saveChatMessage = async (sessionId: string, role: 'user' | 'assistant', content: string) => {
    if (!sessionId || sessionId.startsWith('temp-')) return null;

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
          exam_type: 'theory-simulator',
          created_at: session.timestamp.toISOString(),
          exam_level: session.examLevel,
          config: session.config,
          question_count: session.config.questionCount,
          duration_minutes: session.config.duration,
          exam_completed: session.exam_completed || false,
          exam_results: session.exam_results,
          score_percentage: session.score_percentage,
          total_marks: session.total_marks,
          obtained_marks: session.obtained_marks,
          total_questions: session.total_questions,
          time_taken_minutes: session.time_taken_minutes,
          integrity_metrics: session.integrity_metrics,
          answers: session.answers || [],
          feedback_data: session.feedback_data || null,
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

  // Enhanced grading function with structured feedback
  const gradeTheoryAnswers = async (answers: TheoryAnswer[], examState: ExamState | null, confidenceLevels: ('High' | 'Medium' | 'Low' | null)[]) => {
    if (!examState || !examState.questions) return { totalObtained: 0, feedback: [], enhancedFeedback: null };

    setIsLoading(true);
    
    try {
      // Get topics from config for context
      const topics = examConfig.university.topics?.length
        ? examConfig.university.topics
        : ['General Concepts', 'Key Principles', 'Applications'];
      
      const gradingPromises = answers.map(async (answer, index) => {
        if (!answer.submitted || !answer.answer.trim()) {
          return {
            index,
            marks: 0,
            feedback: "No answer submitted or empty answer.",
            strengths: [],
            improvements: [],
            enhancedFeedback: {
              markingBreakdown: [],
              cognitiveAnalysis: { structure: 0, clarity: 0, conceptDepth: 0, blankRisk: 100 },
              missingPoints: ["No answer provided"],
              strongPoints: [],
              studyPlan: { focusAreas: topics, actions: ["Review the material and attempt the question"], estimatedImprovement: "20-30%" }
            }
          };
        }

        const question = examState.questions[index];
        const confidence = confidenceLevels[index] || null;
        
        const gradingPrompt = `
You are an expert examiner grading a theory exam answer.

**Topics Covered in This Exam:** ${topics.join(', ')}

**Question:** ${question.question}
**Question Type:** ${question.questionType}
**Max Marks:** ${question.maxMarks}
**Marking Criteria:** ${question.markingCriteria.join(', ')}
${confidence ? `**Student's Self-Reported Confidence:** ${confidence}` : ''}

**Student's Answer:** ${answer.answer}

**Model Answer for Reference:** ${question.modelAnswer}

Please provide a detailed, structured evaluation. IMPORTANT: Base your evaluation on the topics listed above. Identify which topics the student mastered and which they need to improve on.

Return ONLY valid JSON in this exact format:
{
  "marks": number,
  "feedback": "brief overall feedback",
  "strengths": ["strength1", "strength2"],
  "improvements": ["improvement1", "improvement2"],
  "enhancedFeedback": {
    "markingBreakdown": [
      {
        "criteria": "criteria name",
        "maxScore": number,
        "scoreAwarded": number,
        "examinerExpectation": "what examiner expected to see",
        "userPerformance": "what student actually wrote",
        "marksLostReason": "why marks were lost"
      }
    ],
    "cognitiveAnalysis": {
      "structure": number (0-100),
      "clarity": number (0-100),
      "conceptDepth": number (0-100),
      "blankRisk": number (0-100)
    },
    "missingPoints": ["key point related to topics that was missed"],
    "strongPoints": ["strong point related to topics mastered"],
    "studyPlan": {
      "focusAreas": ["specific topics to focus on from the exam topics list"],
      "actions": ["actionable steps to improve"],
      "estimatedImprovement": "estimated score improvement percentage"
    }
  }
}`;

        const systemMessage = "You are an expert examiner. Provide detailed, structured feedback that helps students improve. Be fair and constructive. Base your evaluation on the topics provided.";

        try {
          const response = await callOpenRouterApi(gradingPrompt, userProfile, systemMessage);
          let cleanResponse = response.trim();
          cleanResponse = cleanResponse.replace(/```json\s*/g, '');
          cleanResponse = cleanResponse.replace(/```\s*/g, '');
          
          const parsedResult = JSON.parse(cleanResponse);
          
          return {
            index,
            marks: Math.min(Math.max(parsedResult.marks || 0, 0), question.maxMarks),
            feedback: parsedResult.feedback || "No feedback provided.",
            strengths: parsedResult.strengths || [],
            improvements: parsedResult.improvements || [],
            enhancedFeedback: parsedResult.enhancedFeedback || null
          };
        } catch (parseError) {
          console.error('Error parsing grading response:', parseError);
          return {
            index,
            marks: Math.round(question.maxMarks * 0.5),
            feedback: "Automatically graded - detailed feedback unavailable.",
            strengths: ["Answer submitted"],
            improvements: ["Could not generate detailed feedback"],
            enhancedFeedback: null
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
      const totalPossible = examState.questions.reduce((sum, q) => sum + q.maxMarks, 0);
      const percentage = totalPossible > 0 ? (totalObtained / totalPossible) * 100 : 0;
      
      // Calculate readiness score - based on percentage and confidence
      const avgConfidence = confidenceLevels.filter(c => c !== null).length > 0
        ? confidenceLevels.reduce((acc, c) => {
            if (c === 'High') return acc + 100;
            if (c === 'Medium') return acc + 60;
            if (c === 'Low') return acc + 30;
            return acc + 50;
          }, 0) / confidenceLevels.filter(c => c !== null).length
        : 50;
      
      const readinessScore = Math.min(100, Math.max(0, Math.round(percentage * 0.7 + avgConfidence * 0.3)));
      
      let predictedOutcome: "Fail Risk" | "Borderline" | "Likely Pass";
      if (readinessScore >= 70) predictedOutcome = "Likely Pass";
      else if (readinessScore >= 50) predictedOutcome = "Borderline";
      else predictedOutcome = "Fail Risk";
      
      // Aggregate enhanced feedback from all questions
      const allMissingPoints = gradingResults.flatMap(r => r.enhancedFeedback?.missingPoints || []);
      const allStrongPoints = gradingResults.flatMap(r => r.enhancedFeedback?.strongPoints || []);
      
      const enhancedFeedback = {
        performance: {
          score: totalObtained,
          percentage: Math.round(percentage),
          readinessScore,
          predictedOutcome
        },
        markingBreakdown: gradingResults.flatMap(r => r.enhancedFeedback?.markingBreakdown || []),
        cognitiveAnalysis: {
          structure: Math.round(gradingResults.reduce((acc, r) => acc + (r.enhancedFeedback?.cognitiveAnalysis?.structure || 50), 0) / gradingResults.length),
          clarity: Math.round(gradingResults.reduce((acc, r) => acc + (r.enhancedFeedback?.cognitiveAnalysis?.clarity || 50), 0) / gradingResults.length),
          conceptDepth: Math.round(gradingResults.reduce((acc, r) => acc + (r.enhancedFeedback?.cognitiveAnalysis?.conceptDepth || 50), 0) / gradingResults.length),
          blankRisk: Math.round(gradingResults.reduce((acc, r) => acc + (r.enhancedFeedback?.cognitiveAnalysis?.blankRisk || 0), 0) / gradingResults.length)
        },
        missingPoints: [...new Set(allMissingPoints)].slice(0, 8),
        strongPoints: [...new Set(allStrongPoints)].slice(0, 5),
        studyPlan: {
          focusAreas: [...new Set(gradingResults.flatMap(r => r.enhancedFeedback?.studyPlan?.focusAreas || []))].slice(0, 5),
          actions: [...new Set(gradingResults.flatMap(r => r.enhancedFeedback?.studyPlan?.actions || []))].slice(0, 5),
          estimatedImprovement: gradingResults[0]?.enhancedFeedback?.studyPlan?.estimatedImprovement || "15-25%"
        },
        retestPlan: {
          recommended: readinessScore < 70,
          instructions: readinessScore < 70 
            ? `Focus on the ${readinessScore < 50 ? 'critical' : 'key'} areas identified above: ${[...new Set(allMissingPoints)].slice(0, 3).join(', ')}. Review these topics and retake this practice exam to improve your score.`
            : "Great job! You're ready for the actual exam. Consider reviewing the areas where you lost marks to perfect your understanding."
        }
      };
      
      return {
        totalObtained,
        feedback: feedbackArray,
        enhancedFeedback
      };

    } catch (error) {
      console.error('Error in grading:', error);
      return {
        totalObtained: 0,
        feedback: [],
        enhancedFeedback: null
      };
    } finally {
      setIsLoading(false);
    }
  };

  // Calculate score and save results with enhanced feedback
  const calculateScore = useCallback(async (answers: TheoryAnswer[], examState: ExamState | null, confidenceLevels: ('High' | 'Medium' | 'Low' | null)[]) => {
    if (!examState) return;

    const gradingResults = await gradeTheoryAnswers(answers, examState, confidenceLevels);
    
    const totalPossible = examState.questions.reduce((sum, q) => sum + q.maxMarks, 0);
    const timeTaken = Math.round((Date.now() - examState.startTime.getTime()) / 1000 / 60);
    
    const ef = gradingResults.enhancedFeedback;
    
    // Update exam state with enhanced feedback
    if (isMountedRef.current) {
      setExamState(prev => prev ? {
        ...prev,
        answers: answers.map((answer, idx) => ({
          ...answer,
          marks: gradingResults.feedback[idx]?.marks || 0,
          feedback: gradingResults.feedback[idx]?.feedback || "No feedback"
        })),
        totalMarks: gradingResults.totalObtained,
        isComplete: true,
        endTime: new Date(),
        showResults: true,
        isGrading: false,
        performance: ef?.performance,
        markingBreakdown: ef?.markingBreakdown,
        cognitiveAnalysis: ef?.cognitiveAnalysis,
        missingPoints: ef?.missingPoints,
        strongPoints: ef?.strongPoints,
        studyPlan: ef?.studyPlan,
        retestPlan: ef?.retestPlan
      } : null);
    }

    // Save to database with feedback data
    const updatedAnswers = answers.map((answer, idx) => ({
      ...answer,
      marks: gradingResults.feedback[idx]?.marks || 0,
      feedback: gradingResults.feedback[idx]?.feedback || "No feedback"
    }));

    await updateExamSessionResults(currentSessionId, {
      exam_completed: true,
      score_percentage: Math.round(gradingResults.totalObtained/totalPossible*100),
      total_marks: totalPossible,
      obtained_marks: gradingResults.totalObtained,
      total_questions: examState.questions.length,
      time_taken_minutes: timeTaken,
      integrity_metrics: {
        copy_attempts: examIntegrity.copyAttempts,
        paste_attempts: examIntegrity.pasteAttempts,
        tab_switches: examIntegrity.tabSwitches,
        focus_lost_count: 0
      },
      answers: updatedAnswers,
      feedback_data: ef ? JSON.stringify(ef) : null
    });

    // Update local sessions list
    if (isMountedRef.current) {
      setSessions(prev => prev.map(session => 
        session.id === currentSessionId 
          ? {
              ...session,
              exam_completed: true,
              total_marks: totalPossible,
              obtained_marks: gradingResults.totalObtained,
              total_questions: examState.questions.length,
              time_taken_minutes: timeTaken,
              score_percentage: Math.round(gradingResults.totalObtained/totalPossible*100),
              integrity_metrics: {
                copy_attempts: examIntegrity.copyAttempts,
                paste_attempts: examIntegrity.pasteAttempts,
                tab_switches: examIntegrity.tabSwitches,
                focus_lost_count: 0
              },
              answers: updatedAnswers,
              feedback_data: ef
            }
          : session
      ));
    }

    setTimeout(() => {
      if (isMountedRef.current) {
        loadSessions();
      }
    }, 1000);

  }, [currentSessionId, examIntegrity, gradeTheoryAnswers, userProfile]);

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
                
                calculateScore(updatedAnswers, examState, confidenceLevels);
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
  }, [examState, timeLeft, calculateScore, confidenceLevels]);

  const handleConfigChange = (field: string, value: any) => {
    setExamConfig(prev => {
      const newConfig = {...prev};
      
      if (field.startsWith('university.')) {
        const subField = field.split('.')[1];
        newConfig.university = {...newConfig.university, [subField]: value};
      } else {
        (newConfig as any)[field] = value;
      }
      
      return newConfig;
    });
  };

  // Handle number inputs with empty values
  const handleQuestionCountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setTempQuestionCount(value);
    
    if (value !== '') {
      const num = parseInt(value);
      if (!isNaN(num) && num > 0) {
        handleConfigChange('questionCount', num);
      }
    }
  };

  const handleDurationChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setTempDuration(value);
    
    if (value !== '') {
      const num = parseInt(value);
      if (!isNaN(num) && num > 0) {
        handleConfigChange('duration', num);
      }
    }
  };

  const handleQuestionCountBlur = () => {
    if (tempQuestionCount === '') {
      const defaultValue = 4;
      setTempQuestionCount(defaultValue.toString());
      handleConfigChange('questionCount', defaultValue);
    }
  };

  const handleDurationBlur = () => {
    if (tempDuration === '') {
      const defaultValue = 120;
      setTempDuration(defaultValue.toString());
      handleConfigChange('duration', defaultValue);
    }
  };

  const handleTopicsBlur = () => {
    const topics = tempTopics.split(',').map(t => t.trim()).filter(t => t);
    handleConfigChange('university.topics', topics);
  };

  const handleKeywordsBlur = () => {
    const keywords = tempKeywords.split(',').map(k => k.trim()).filter(k => k);
    handleConfigChange('university.keywords', keywords);
  };

  const validateConfig = () => {
    if (!examConfig.university.fieldOfStudy?.trim()) {
      setErrorMessage('Field of Study is required');
      return false;
    }
    if (!examConfig.university.course?.trim()) {
      setErrorMessage('Course/Module is required');
      return false;
    }
    
    return true;
  };

  // Start Exam - ALWAYS creates new session
  const handleStartExam = async () => {
    if (!validateConfig()) return;
    
    setIsLoading(true);
    setErrorMessage('');
    
    // ALWAYS create a new session for each exam
    createNewSession();
    
    const title = `${examConfig.university.course} Theory Exam Practice`;

    const tempSessionId = `temp-${Date.now()}`;
    const sessionToSave = {
      id: tempSessionId,
      title,
      timestamp: new Date(),
      messages: [],
      examLevel: 'university' as const,
      config: examConfig,
      isTemporary: true,
      exam_completed: false,
    };
    
    if (isMountedRef.current) {
      setSessions(prev => [sessionToSave, ...prev]);
      setCurrentSessionId(tempSessionId);
    }

    const configMessage = `Starting ${examConfig.questionCount}-question university theory exam...`;
    const userMessage: ChatMessageType = {
      id: Date.now().toString(),
      role: 'user',
      content: configMessage,
      timestamp: new Date(),
      chat_type: 'theory-exam',
    };

    const newMessages = [userMessage];
    if (isMountedRef.current) {
      setMessages(newMessages);
    }

    try {
      // Get topics from config
      const topics = examConfig.university.topics?.length
        ? examConfig.university.topics
        : ['General Concepts', 'Key Principles', 'Applications', 'Problem Solving'];
      
      const examPrompt = getTheoryExamPrompt(examConfig, userProfile);
      
      const systemMessage = `You are a Theory Exam Generator for BB EdTech. Generate exactly ${examConfig.questionCount} theory-based questions.

CRITICAL: 
- Generate EXACTLY ${examConfig.questionCount} questions - no more, no less.
- Each question should cover the topics: ${topics.join(', ')}
- Use proper Markdown formatting and LaTeX for mathematical expressions.

Format your response as valid JSON:
{
  "questions": [
    {
      "question": "Clear theory question text",
      "questionType": "short-answer|essay|problem-solving|case-study",
      "maxMarks": 10,
      "estimatedTime": 15,
      "markingCriteria": ["Criterion 1", "Criterion 2", "Criterion 3"],
      "modelAnswer": "Detailed model answer"
    }
  ]
}

Rules:
- Questions must directly relate to the topics provided
- Each question should have 3-5 marking criteria
- Model answers should be comprehensive and structured`;

      const response = await callOpenRouterApi(examPrompt, userProfile, systemMessage);
      
      let cleanResponse = response.trim();
      cleanResponse = cleanResponse.replace(/```json\n?/g, '').replace(/```\n?/g, '');
      
      const examData = JSON.parse(cleanResponse);

      if (!examData.questions || examData.questions.length !== examConfig.questionCount) {
        console.error(`Expected ${examConfig.questionCount} questions, got ${examData.questions?.length || 0}`);
        throw new Error(`Failed to generate the requested number of questions. Please try again.`);
      }

      if (isMountedRef.current) {
        setExamState({
          questions: examData.questions,
          currentQuestion: 0,
          answers: Array(examConfig.questionCount).fill(null).map(() => ({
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

        setConfidenceLevels(Array(examConfig.questionCount).fill(null));
        setTimeLeft(examConfig.duration * 60);
        setExamStarted(true);
      }

      const assistantMessage: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: `## 📚 Theory Exam Started! ⏱️\n\nYou have **${examConfig.duration} minutes** to complete **${examConfig.questionCount}** theory questions.\n\n### Instructions:\n1. Read each question carefully\n2. Write detailed answers in your own words\n3. ${showConfidenceCheck ? 'Rate your confidence after each answer' : ''}\n4. Click "Save Answer" to save your progress\n5. Submit when you're ready\n6. Timer will auto-submit when time expires\n\n**Good luck!** 🖋️`,
        timestamp: new Date(),
        chat_type: 'theory-exam',
      };

      const updatedMessages = [...newMessages, assistantMessage];
      if (isMountedRef.current) {
        setMessages(updatedMessages);
      }

    } catch (error: any) {
      console.error('Error generating exam:', error);
      setErrorMessage(`Failed to generate exam: ${error.message || 'Please try again with different topics or fewer questions.'}`);
      
      const errorMsg: ChatMessageType = {
        id: (Date.now() + 1).toString(),
        role: 'assistant',
        content: `Sorry, I encountered an error while generating the exam: ${error.message || 'Please try again with different configuration.'}`,
        timestamp: new Date(),
        chat_type: 'theory-exam',
      };
      
      const updatedMessages = [...newMessages, errorMsg];
      if (isMountedRef.current) {
        setMessages(updatedMessages);
      }
    } finally {
      if (isMountedRef.current) {
        setIsLoading(false);
      }
    }
  };

  // Handle confidence rating
  const handleConfidenceRating = (rating: 'High' | 'Medium' | 'Low') => {
    if (!examState || examState.isComplete) return;

    const newConfidenceLevels = [...confidenceLevels];
    newConfidenceLevels[examState.currentQuestion] = rating;

    if (isMountedRef.current) {
      setConfidenceLevels(newConfidenceLevels);
    }
  };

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

  const navigateToQuestion = (index: number) => {
    if (!examState || examState.isComplete) return;
    
    if (isMountedRef.current) {
      setExamState(prev => prev ? {
        ...prev,
        currentQuestion: index
      } : null);
    }
  };

  const goToPrevious = () => {
    if (!examState || examState.currentQuestion === 0) return;
    
    if (isMountedRef.current) {
      setExamState(prev => prev ? {
        ...prev,
        currentQuestion: prev.currentQuestion - 1
      } : null);
    }
  };

  const goToNext = () => {
    if (!examState || examState.currentQuestion === examState.questions.length - 1) return;
    
    if (isMountedRef.current) {
      setExamState(prev => prev ? {
        ...prev,
        currentQuestion: prev.currentQuestion + 1
      } : null);
    }
  };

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
    
    await calculateScore(finalAnswers, examState, confidenceLevels);
  };

  const handleTakeAnotherPractice = () => {
    createNewSession();
    setShowCorrectAnswers(false);
  };

  const handleSeeCorrectAnswers = () => {
    setShowCorrectAnswers(true);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const calculateAnsweredCount = () => {
    if (!examState) return 0;
    return examState.answers.filter(a => a.answer.trim() !== '').length;
  };

  const calculateSavedCount = () => {
    if (!examState) return 0;
    return examState.answers.filter(a => a.submitted).length;
  };

  const switchToSession = async (sessionId: string) => {
    const session = sessions.find(s => s.id === sessionId);
    if (session) {
      if (isMountedRef.current) {
        setCurrentSessionId(sessionId);
        setMessages(session.messages);
        setExamStarted(false);
        setExamState(null);
        setShowCorrectAnswers(false);
        
        if (session.config) {
          setExamConfig(session.config);
        }
        
        // If session has feedback data, restore exam state with it
        if (session.feedback_data && session.exam_completed && session.answers) {
          const totalQuestions = session.total_questions || 0;
          const questions = Array(totalQuestions).fill({
            question: "Review your exam results in the chat",
            questionType: "essay" as const,
            maxMarks: 10,
            estimatedTime: 15,
            markingCriteria: ["Review detailed feedback"],
            modelAnswer: "See model answers in chat messages"
          });
          
          setExamState({
            questions: questions,
            currentQuestion: 0,
            answers: session.answers,
            isComplete: true,
            totalMarks: session.obtained_marks || 0,
            startTime: session.timestamp,
            endTime: new Date(),
            showResults: true,
            isGrading: false,
            performance: session.feedback_data?.performance,
            markingBreakdown: session.feedback_data?.markingBreakdown,
            cognitiveAnalysis: session.feedback_data?.cognitiveAnalysis,
            missingPoints: session.feedback_data?.missingPoints,
            strongPoints: session.feedback_data?.strongPoints,
            studyPlan: session.feedback_data?.studyPlan,
            retestPlan: session.feedback_data?.retestPlan
          });
          setExamStarted(true);
        }
      }
    }
  };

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
      const systemMessage = "You are a helpful assistant for BB EdTech's Theory Exam Simulator. Provide detailed feedback on answers, explain concepts, and help improve writing skills. Use proper Markdown formatting and LaTeX for mathematical expressions.";
      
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

  // Render confidence rating component
  const renderConfidenceRating = () => {
    if (!showConfidenceCheck || !examState || examState.isComplete) return null;
    
    const currentConfidence = confidenceLevels[examState.currentQuestion];
    
    return (
      <div className="confidence-rating-container">
        <div className="confidence-prompt">
          <span className="confidence-icon">🤔</span>
          <span className="confidence-label">How confident were you about this answer?</span>
        </div>
        <div className="confidence-buttons">
          <button
            className={`confidence-btn high ${currentConfidence === 'High' ? 'active' : ''}`}
            onClick={() => handleConfidenceRating('High')}
          >
            <span className="confidence-emoji">😊</span>
            <span>High</span>
          </button>
          <button
            className={`confidence-btn medium ${currentConfidence === 'Medium' ? 'active' : ''}`}
            onClick={() => handleConfidenceRating('Medium')}
          >
            <span className="confidence-emoji">😐</span>
            <span>Medium</span>
          </button>
          <button
            className={`confidence-btn low ${currentConfidence === 'Low' ? 'active' : ''}`}
            onClick={() => handleConfidenceRating('Low')}
          >
            <span className="confidence-emoji">😰</span>
            <span>Low</span>
          </button>
        </div>
      </div>
    );
  };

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
            const confidence = confidenceLevels[index];
            
            let boxClass = 'question-box';
            if (isCurrent) boxClass += ' current';
            if (isSaved) boxClass += ' saved';
            else if (isAnswered) boxClass += ' answered';
            else boxClass += ' unanswered';
            if (confidence === 'High') boxClass += ' high-confidence';
            if (confidence === 'Medium') boxClass += ' medium-confidence';
            if (confidence === 'Low') boxClass += ' low-confidence';
            
            return (
              <button
                key={index}
                className={boxClass}
                onClick={() => navigateToQuestion(index)}
                disabled={examState.isComplete}
                title={confidence ? `Confidence: ${confidence}` : 'Not rated'}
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
            <span>Answered</span>
          </div>
          <div className="legend-item">
            <div className="legend-color unanswered"></div>
            <span>Unanswered</span>
          </div>
          {showConfidenceCheck && (
            <>
              <div className="legend-item">
                <div className="legend-color high"></div>
                <span>High Confidence</span>
              </div>
              <div className="legend-item">
                <div className="legend-color medium"></div>
                <span>Medium Confidence</span>
              </div>
              <div className="legend-item">
                <div className="legend-color low"></div>
                <span>Low Confidence</span>
              </div>
            </>
          )}
        </div>
      </div>
    );
  };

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
          <strong>Confidence</strong>
          <span>{confidenceLevels.filter(c => c !== null).length}</span>
        </div>
        <div className="stat-item">
          <strong>Integrity</strong>
          <span>{examIntegrity.tabSwitches}</span>
        </div>
      </div>
    );
  };

  const renderSidebar = () => (
    <div className={`sidebar ${sidebarOpen ? 'open' : 'closed'}`}>
      <div className="sidebar-header">
        <div className="logo">📝</div>
        {sidebarOpen && <span className="app-name">Theory Exams</span>}
        <div className="sidebar-header-controls">
          <button
            className="theme-toggle-sidebar"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          >
            {theme === 'dark' ? '☀️' : '🌙'}
          </button>
          {sidebarOpen && (
            <button
              className="sidebar-toggle-inside"
              onClick={() => setSidebarOpen(false)}
              title="Close sidebar"
            >
              ◀
            </button>
          )}
        </div>
      </div>
      
      {sidebarOpen && (
        <>
          <div className="user-profile-sidebar">
            <div className="user-avatar">
              {userProfile.name?.charAt(0) || 'U'}
            </div>
            <div className="user-info">
              <div className="user-name" title={userProfile.name}>
                {userProfile.name}
              </div>
              <div className="user-level">{userProfile.level || 'Beginner'}</div>
            </div>
          </div>
          
          <button className="new-exam-btn" onClick={createNewSession}>
            ➕ New Theory Exam
          </button>
          
          <div className="search-container">
            <input
              type="text"
              placeholder="Search theory exams..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="search-input"
            />
          </div>
          
          <div className="exam-history">
            <h4>Theory Exam History</h4>
            {sessions
              .filter(session => 
                session.title.toLowerCase().includes(searchQuery.toLowerCase())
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
                    <span className="session-title-text">{session.title}</span>
                    {session.isTemporary && ' (New)'}
                  </div>
                  <div className="session-info">
                    <span className="session-timestamp">
                      {new Date(session.timestamp).toLocaleDateString()}
                    </span>
                    <span className="exam-level-badge university">
                      University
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

  const renderConfigDetails = () => {
    return (
      <div className="config-step">
        <div className="step-header">
          <h3>Configure Your University Theory Exam</h3>
          <p className="step-description">Fill in the details below to generate your personalized theory exam</p>
        </div>
        
        <div className="config-form">
          <div className="form-row">
            <div className="form-group">
              <label>Field of Study *</label>
              <input
                type="text"
                value={examConfig.university.fieldOfStudy}
                onChange={(e) => handleConfigChange('university.fieldOfStudy', e.target.value)}
                placeholder="e.g., Computer Science, Medicine, Business"
                className="form-input"
              />
            </div>
            
            <div className="form-group">
              <label>Level</label>
              <select
                value={examConfig.university.level}
                onChange={(e) => handleConfigChange('university.level', e.target.value as any)}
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
              value={examConfig.university.course}
              onChange={(e) => handleConfigChange('university.course', e.target.value)}
              placeholder="e.g., Data Structures, Pharmacology, Financial Accounting"
              className="form-input"
            />
          </div>
          
          <div className="form-group full-width">
            <label>Topics (comma-separated) - This will be used as your course synopsis</label>
            <input
              type="text"
              value={tempTopics}
              onChange={(e) => setTempTopics(e.target.value)}
              onBlur={handleTopicsBlur}
              placeholder="e.g., Algorithms, Drug Interactions, Balance Sheets"
              className="form-input"
            />
            <div className="form-hint">Separate topics with commas. These topics will be used to generate questions and feedback.</div>
          </div>
          
          <div className="form-group full-width">
            <label>Keywords (comma-separated)</label>
            <input
              type="text"
              value={tempKeywords}
              onChange={(e) => setTempKeywords(e.target.value)}
              onBlur={handleKeywordsBlur}
              placeholder="e.g., complexity, dosage, depreciation"
              className="form-input"
            />
            <div className="form-hint">Add keywords to focus on specific concepts.</div>
          </div>
          
          <div className="form-group full-width">
            <label>Question Types (select multiple)</label>
            <div className="checkbox-group">
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={examConfig.university.questionTypes?.includes('short-answer') || false}
                  onChange={(e) => {
                    const current = examConfig.university.questionTypes || [];
                    const newTypes = e.target.checked 
                      ? [...current, 'short-answer']
                      : current.filter(t => t !== 'short-answer');
                    handleConfigChange('university.questionTypes', newTypes);
                  }}
                />
                Short Answer
              </label>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={examConfig.university.questionTypes?.includes('essay') || false}
                  onChange={(e) => {
                    const current = examConfig.university.questionTypes || [];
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
                  checked={examConfig.university.questionTypes?.includes('problem-solving') || false}
                  onChange={(e) => {
                    const current = examConfig.university.questionTypes || [];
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
                  checked={examConfig.university.questionTypes?.includes('case-study') || false}
                  onChange={(e) => {
                    const current = examConfig.university.questionTypes || [];
                    const newTypes = e.target.checked 
                      ? [...current, 'case-study']
                      : current.filter(t => t !== 'case-study');
                    handleConfigChange('university.questionTypes', newTypes);
                  }}
                />
                Case Study
              </label>
            </div>
          </div>
          
          <div className="form-row">
            <div className="form-group">
              <label>Number of Questions</label>
              <input
                type="number"
                min="1"
                value={tempQuestionCount}
                onChange={handleQuestionCountChange}
                onBlur={handleQuestionCountBlur}
                placeholder="4"
                className="form-input"
              />
              <div className="form-hint">No upper limit - set your preference</div>
            </div>
            
            <div className="form-group">
              <label>Duration (minutes)</label>
              <input
                type="number"
                min="1"
                value={tempDuration}
                onChange={handleDurationChange}
                onBlur={handleDurationBlur}
                placeholder="120"
                className="form-input"
              />
              <div className="form-hint">No upper limit - set your preference</div>
            </div>
          </div>
          
          <div className="form-group checkbox-group">
            <label className="checkbox-label">
              <input
                type="checkbox"
                checked={showConfidenceCheck}
                onChange={(e) => setShowConfidenceCheck(e.target.checked)}
              />
              <span>Enable confidence tracking after each question</span>
            </label>
            <div className="form-hint">Helps identify anxiety patterns and weak areas.</div>
          </div>
        </div>
        
        <div className="config-navigation">
          <button
            className="start-exam-btn"
            onClick={handleStartExam}
            disabled={isLoading}
          >
            {isLoading ? (
              <>
                <span className="loading-spinner"></span>
                Creating Theory Exam...
              </>
            ) : (
              `📝 Start Theory Practice`
            )}
          </button>
        </div>
      </div>
    );
  };

  const renderTheoryQuestion = () => {
    if (!examState || !examState.questions[examState.currentQuestion]) return null;
    
    const currentQuestion = examState.questions[examState.currentQuestion];
    const currentAnswer = examState.answers[examState.currentQuestion];
    const currentConfidence = confidenceLevels[examState.currentQuestion];
    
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
        
        {renderConfidenceRating()}
        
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
                className="theory-answer-input"
                value={currentAnswer?.answer || ''}
                onChange={(e) => handleAnswerChange(e.target.value)}
                placeholder="Write your answer here... Use Markdown formatting and LaTeX for mathematical expressions."
                disabled={examState.isComplete}
                rows={10}
              />
              <div className="answer-tools">
                <div className="word-count">
                  Words: {currentAnswer?.answer.split(/\s+/).filter(word => word.length > 0).length || 0}
                </div>
                {currentConfidence && (
                  <div className={`confidence-indicator ${currentConfidence.toLowerCase()}`}>
                    Confidence: {currentConfidence}
                  </div>
                )}
                <div className="answer-status">
                  {currentAnswer?.submitted ? (
                    <span className="status-saved">✓ Saved</span>
                  ) : (
                    <span className="status-unsaved">○ Unsaved</span>
                  )}
                </div>
              </div>
              {!currentAnswer?.submitted && currentAnswer?.answer.trim() && (
                <button
                  className="save-answer-btn"
                  onClick={saveCurrentAnswer}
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

  const renderMainContent = () => {
    if (examStarted && examState) {
      return renderExamInterface();
    } else {
      return renderConfigDetails();
    }
  };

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
          <div className="exam-header">
            {renderTimer()}
            {renderProgressStats()}
          </div>
          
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
            
            {renderQuestionBoxes()}
          </div>
        </>
      );
    } else {
      // Show premium feedback dashboard when exam is complete
      return (
        <div className="exam-results-container">
          {examState.performance && (
            <FeedbackDashboard
              performance={examState.performance}
              markingBreakdown={examState.markingBreakdown}
              cognitiveAnalysis={examState.cognitiveAnalysis}
              missingPoints={examState.missingPoints}
              strongPoints={examState.strongPoints}
              studyPlan={examState.studyPlan}
              retestPlan={examState.retestPlan}
              questions={examState.questions}
              answers={examState.answers}
              theme={theme}
              onTakeAnother={handleTakeAnotherPractice}
              onSeeCorrectAnswers={handleSeeCorrectAnswers}
              onChat={() => {
                chatContainerRef.current?.scrollIntoView({ behavior: 'smooth' });
              }}
            />
          )}
          
          {/* Keep chat interface for additional discussion */}
          <div className="exam-chat-interface">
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

      <div className="theory-exam-layout">
        {renderSidebar()}

        <div className={`main-content ${sidebarOpen ? 'sidebar-open' : ''}`}>
          {!sidebarOpen && (
            <button
              className="sidebar-toggle"
              onClick={() => setSidebarOpen(true)}
              title="Open sidebar"
            >
              ▶
            </button>
          )}

          <div className="exam-header-section">
            <h1 className="exam-main-title">📝 Theory Exam Simulator</h1>
            <p className="exam-subtitle">Practice writing and get AI-powered feedback on your answers</p>
          </div>

          {errorMessage && (
            <div className="error-alert">
              <span className="error-icon">⚠️</span>
              <span className="error-text">{errorMessage}</span>
            </div>
          )}

          <div className="exam-main-area" key={`theory-content-${examStarted}-${currentSessionId}`}>
            {renderMainContent()}
          </div>
        </div>
      </div>
    </div>
  );
};

export default TheoryExamSimulator;