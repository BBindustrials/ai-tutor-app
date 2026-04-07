import React, { useState, useEffect } from 'react';
import { supabase } from '../services/supabase';
import { ChatMessage as ChatMessageType } from '../types';
import ChatMessage from '../components/common/ChatMessage';
import '../styles/components/History.css';

interface ExamSession {
  id: string;
  title: string;
  timestamp: Date;
  messages: ChatMessageType[];
  exam_type: 'mcq-exam' | 'theory-exam';
  score_percentage?: number;
  exam_level?: string;
  question_count?: number;
  total_questions?: number;
  correct_answers?: number;
  feedback_summary?: string;
  duration_minutes?: number;
  difficulty?: string;
}

const History: React.FC = () => {
  const [sessions, setSessions] = useState<ExamSession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [filter, setFilter] = useState<string>('all');
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    loadSessions();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  const loadSessions = async () => {
    setLoading(true);
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      setErrorMessage('Failed to authenticate user. Please log in again.');
      setLoading(false);
      return;
    }

    try {
      let allExamSessions: ExamSession[] = [];

      // Load MCQ exam sessions
      let mcqQuery = supabase
        .from('exam_sessions')
        .select('*')
        .eq('user_id', user.id)
        .eq('exam_type', 'mcq-simulator');

      if (filter !== 'all' && filter !== 'mcq-exam') {
        // If filter is not all or mcq-exam, don't load MCQ sessions
        mcqQuery = mcqQuery.eq('exam_type', 'none'); // This will return empty
      }

      const { data: mcqSessionsData, error: mcqError } = await mcqQuery.order('created_at', { ascending: false });

      if (mcqError) {
        console.error('Error loading MCQ sessions:', mcqError);
      }

      // Load Theory exam sessions
      let theoryQuery = supabase
        .from('exam_sessions')
        .select('*')
        .eq('user_id', user.id)
        .eq('exam_type', 'theory-simulator');

      if (filter !== 'all' && filter !== 'theory-exam') {
        theoryQuery = theoryQuery.eq('exam_type', 'none');
      }

      const { data: theorySessionsData, error: theoryError } = await theoryQuery.order('created_at', { ascending: false });

      if (theoryError) {
        console.error('Error loading Theory sessions:', theoryError);
      }

      // Process MCQ sessions
      const mcqProcessed = await Promise.all(
        (mcqSessionsData || []).map(session => loadExamSession(session, 'mcq-exam'))
      );

      // Process Theory sessions
      const theoryProcessed = await Promise.all(
        (theorySessionsData || []).map(session => loadExamSession(session, 'theory-exam'))
      );

      // Combine and filter out null values
      allExamSessions = [...mcqProcessed, ...theoryProcessed]
        .filter((session): session is ExamSession => session !== null);

      // Sort by timestamp (newest first)
      allExamSessions.sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());

      setSessions(allExamSessions);
    } catch (error: any) {
      setErrorMessage(error.message);
      console.error('Error loading sessions:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadExamSession = async (session: any, examType: 'mcq-exam' | 'theory-exam'): Promise<ExamSession | null> => {
    try {
      // Load messages for exam_session from exam_messages table
      const { data: msgs, error: msgError } = await supabase
        .from('exam_messages')
        .select('*')
        .eq('exam_session_id', session.id)
        .order('created_at', { ascending: true });

      if (msgError) {
        console.error('Error loading exam messages:', msgError);
      }

      // Load feedback if available from exam_feedback table
      const { data: feedback, error: feedbackError } = await supabase
        .from('exam_feedback')
        .select('*')
        .eq('exam_session_id', session.id)
        .single();

      if (feedbackError && feedbackError.code !== 'PGRST116') {
        console.error('Error loading feedback:', feedbackError);
      }

      // Format messages with proper structure for display
      const formattedMessages = (msgs || []).map(msg => ({
        id: msg.id?.toString() || Date.now().toString(),
        role: msg.role,
        content: msg.content,
        timestamp: new Date(msg.created_at),
        chat_type: examType,
      }));

      // If there's feedback, add it as a system message
      if (feedback && feedback.feedback_text) {
        formattedMessages.push({
          id: `feedback-${session.id}`,
          role: 'assistant',
          content: `📊 **Exam Feedback**\n\nScore: ${feedback.score_percentage || session.score_percentage}%\n\n${feedback.feedback_text}`,
          timestamp: new Date(session.created_at),
          chat_type: examType,
        });
      }

      return {
        id: session.id,
        title: session.title || `${examType === 'mcq-exam' ? 'MCQ Exam' : 'Theory Exam'} - ${new Date(session.created_at).toLocaleDateString()}`,
        timestamp: new Date(session.created_at),
        exam_type: examType,
        messages: formattedMessages,
        score_percentage: session.score_percentage || feedback?.score_percentage,
        exam_level: session.exam_level || session.difficulty,
        question_count: session.question_count,
        total_questions: session.total_questions || session.question_count,
        correct_answers: session.correct_answers,
        feedback_summary: feedback?.feedback_text,
        duration_minutes: session.duration_minutes,
        difficulty: session.difficulty,
      };
    } catch (error) {
      console.error('Error processing exam session:', error);
      return null;
    }
  };

  const handleSelectSession = (sessionId: string) => {
    setSelectedSessionId(sessionId);
  };

  const getExamTypeIcon = (examType: string) => {
    switch (examType) {
      case 'mcq-exam':
        return '📝';
      case 'theory-exam':
        return '📘';
      default:
        return '📋';
    }
  };

  const getExamTypeName = (examType: string) => {
    switch (examType) {
      case 'mcq-exam':
        return 'MCQ Exam Simulator';
      case 'theory-exam':
        return 'Theory Exam Simulator';
      default:
        return examType;
    }
  };

  const getScoreColor = (score: number | undefined) => {
    if (score === undefined) return 'score-unknown';
    if (score >= 80) return 'score-excellent';
    if (score >= 70) return 'score-pass';
    if (score >= 50) return 'score-average';
    return 'score-fail';
  };

  const getScoreLabel = (score: number | undefined) => {
    if (score === undefined) return 'Not graded';
    if (score >= 80) return 'Excellent';
    if (score >= 70) return 'Pass';
    if (score >= 50) return 'Needs Improvement';
    return 'Needs Significant Improvement';
  };

  const selectedSession = sessions.find(session => session.id === selectedSessionId);

  // Count sessions by type
  const sessionCounts = {
    all: sessions.length,
    'mcq-exam': sessions.filter(s => s.exam_type === 'mcq-exam').length,
    'theory-exam': sessions.filter(s => s.exam_type === 'theory-exam').length,
  };

  // Calculate average scores
  const mcqScores = sessions.filter(s => s.exam_type === 'mcq-exam' && s.score_percentage !== undefined).map(s => s.score_percentage!);
  const theoryScores = sessions.filter(s => s.exam_type === 'theory-exam' && s.score_percentage !== undefined).map(s => s.score_percentage!);
  
  const avgMcqScore = mcqScores.length > 0 ? (mcqScores.reduce((a, b) => a + b, 0) / mcqScores.length).toFixed(1) : 'N/A';
  const avgTheoryScore = theoryScores.length > 0 ? (theoryScores.reduce((a, b) => a + b, 0) / theoryScores.length).toFixed(1) : 'N/A';

  return (
    <div className="history-wrapper">
      {errorMessage && (
        <div className="error-message">
          <span className="error-icon">⚠️</span>
          <span>{errorMessage}</span>
        </div>
      )}
      
      <div className="history-header">
        <h1 className="history-title">📊 Exam History</h1>
        <p className="history-subtitle">Review your past exam attempts, scores, and feedback</p>
      </div>
      
      {/* Filter controls */}
      <div className="history-filters">
        <div className="filter-buttons">
          <button 
            className={`filter-btn ${filter === 'all' ? 'active' : ''}`}
            onClick={() => setFilter('all')}
          >
            All Exams ({sessionCounts.all})
          </button>
          <button 
            className={`filter-btn mcq ${filter === 'mcq-exam' ? 'active' : ''}`}
            onClick={() => setFilter('mcq-exam')}
          >
            📝 MCQ Exams ({sessionCounts['mcq-exam']})
          </button>
          <button 
            className={`filter-btn theory ${filter === 'theory-exam' ? 'active' : ''}`}
            onClick={() => setFilter('theory-exam')}
          >
            📘 Theory Exams ({sessionCounts['theory-exam']})
          </button>
        </div>
      </div>

      {loading ? (
        <div className="loading-container">
          <div className="loading-spinner"></div>
          <p>Loading your exam history...</p>
        </div>
      ) : (
        <div className="history-container">
          <div className="session-list">
            <div className="session-list-header">
              <h2>Your Exam Sessions</h2>
              <span className="session-count">{sessions.length} total</span>
            </div>
            {sessions.length === 0 ? (
              <div className="no-sessions">
                <div className="no-sessions-icon">📭</div>
                <p>No exam sessions found.</p>
                <p className="no-sessions-hint">Complete an exam to see your history here.</p>
              </div>
            ) : (
              <ul>
                {sessions.map(session => (
                  <li
                    key={session.id}
                    className={`session-item ${selectedSessionId === session.id ? 'selected' : ''}`}
                    onClick={() => handleSelectSession(session.id)}
                  >
                    <div className="session-header">
                      <span className="exam-type-icon">
                        {getExamTypeIcon(session.exam_type)}
                      </span>
                      <div className="session-title">
                        {session.title}
                      </div>
                    </div>
                    <div className="session-details">
                      <span className="exam-type-name">
                        {getExamTypeName(session.exam_type)}
                        {session.difficulty && (
                          <span className={`exam-difficulty ${session.difficulty}`}>
                            • {session.difficulty}
                          </span>
                        )}
                      </span>
                      <div className="session-score-info">
                        {session.score_percentage !== undefined && (
                          <span className={`session-score ${getScoreColor(session.score_percentage)}`}>
                            {session.score_percentage}%
                          </span>
                        )}
                        <span className="session-timestamp">
                          {session.timestamp.toLocaleDateString()} • {session.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
          
          <div className="session-messages">
            {selectedSession ? (
              <>
                <div className="session-messages-header">
                  <div className="session-header-info">
                    <span className="exam-type-icon-large">
                      {getExamTypeIcon(selectedSession.exam_type)}
                    </span>
                    <div>
                      <h2>{selectedSession.title}</h2>
                      <div className="session-meta">
                        <span className="exam-type-badge">
                          {getExamTypeName(selectedSession.exam_type)}
                        </span>
                        {selectedSession.difficulty && (
                          <span className={`difficulty-badge ${selectedSession.difficulty}`}>
                            {selectedSession.difficulty}
                          </span>
                        )}
                        {selectedSession.question_count && (
                          <span className="question-count-badge">
                            📊 {selectedSession.question_count} questions
                          </span>
                        )}
                        {selectedSession.duration_minutes && (
                          <span className="duration-badge">
                            ⏱️ {selectedSession.duration_minutes} min
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  
                  {selectedSession.score_percentage !== undefined && (
                    <div className="score-summary-card">
                      <div className="score-circle">
                        <div className="score-percentage">{selectedSession.score_percentage}%</div>
                        <div className="score-label">{getScoreLabel(selectedSession.score_percentage)}</div>
                      </div>
                      <div className="score-details">
                        <div className="score-detail-item">
                          <span className="detail-label">Correct Answers:</span>
                          <span className="detail-value">{selectedSession.correct_answers || Math.round((selectedSession.score_percentage / 100) * (selectedSession.question_count || 0))} / {selectedSession.question_count}</span>
                        </div>
                        <div className="score-detail-item">
                          <span className="detail-label">Exam Level:</span>
                          <span className="detail-value">{selectedSession.exam_level || selectedSession.difficulty || 'Standard'}</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                
                <div className="messages-container">
                  {selectedSession.messages.length === 0 ? (
                    <p className="no-messages">No messages in this session.</p>
                  ) : (
                    selectedSession.messages.map((message, index) => (
                      <ChatMessage key={`${selectedSession.id}-msg-${index}`} message={message} />
                    ))
                  )}
                </div>
              </>
            ) : (
              <div className="no-session-selected">
                <div className="welcome-message">
                  <div className="welcome-icon">📊</div>
                  <h3>Select an Exam Session</h3>
                  <p>Choose an exam from the list to view your performance, feedback, and detailed answers.</p>
                </div>
                <div className="session-stats">
                  <h4>Performance Summary</h4>
                  <div className="stats-grid">
                    <div className="stat-item">
                      <span className="stat-value">{sessionCounts.all}</span>
                      <span className="stat-label">Total Exams</span>
                    </div>
                    <div className="stat-item">
                      <span className="stat-value">{sessionCounts['mcq-exam']}</span>
                      <span className="stat-label">MCQ Exams</span>
                    </div>
                    <div className="stat-item">
                      <span className="stat-value">{sessionCounts['theory-exam']}</span>
                      <span className="stat-label">Theory Exams</span>
                    </div>
                    <div className="stat-item">
                      <span className="stat-value">{avgMcqScore}%</span>
                      <span className="stat-label">Avg MCQ Score</span>
                    </div>
                    <div className="stat-item">
                      <span className="stat-value">{avgTheoryScore}%</span>
                      <span className="stat-label">Avg Theory Score</span>
                    </div>
                    <div className="stat-item">
                      <span className="stat-value">{sessions.filter(s => s.score_percentage && s.score_percentage >= 70).length}</span>
                      <span className="stat-label">Passed Exams</span>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default History;