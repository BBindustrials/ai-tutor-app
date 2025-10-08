import React, { useState, useEffect } from 'react';
import { supabase } from '../services/supabase';
import { ChatMessage as ChatMessageType } from '../types';
import ChatMessage from '../components/common/ChatMessage';
import '../styles/components/History.css';

interface ChatSession {
  id: string;
  title: string;
  timestamp: Date;
  messages: ChatMessageType[];
  chat_type: string; // Add chat_type to track which bot it's from
}

const History: React.FC = () => {
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [filter, setFilter] = useState<string>('all'); // Add filter state

  useEffect(() => {
    const loadSessions = async () => {
      const { data: { user }, error: authError } = await supabase.auth.getUser();
      if (authError || !user) {
        setErrorMessage('Failed to authenticate user. Please log in again.');
        return;
      }

      // Build the query based on filter
      let query = supabase
        .from('chat_sessions')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      // Apply filter if not 'all'
      if (filter !== 'all') {
        query = query.eq('chat_type', filter);
      }

      const { data, error } = await query;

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
            chat_type: session.chat_type, // Include chat_type
            messages: msgs?.map(msg => ({
              id: msg.id?.toString() || Date.now().toString(),
              role: msg.role,
              content: msg.content,
              timestamp: new Date(msg.created_at),
              chat_type: session.chat_type, // Pass chat_type to messages
            })) || [],
          };
        })
      );

      setSessions(loadedSessions);
    };

    loadSessions();
  }, [filter]); // Reload when filter changes

  const handleSelectSession = (sessionId: string) => {
    setSelectedSessionId(sessionId);
  };

  const getChatTypeIcon = (chatType: string) => {
    switch (chatType) {
      case 'confusion-solver':
        return '🧠';
      case 'socratic-tutor':
        return '🏛️';
      case 'math-explainer':
        return '➗';
      case 'adaptive-tutor':
        return '🔬';
      case 'idd-guide':
        return '🗺️';
      case 'pro-mentor':
        return '🎓';
      case 'bb-preneur':
        return '💼';
      default:
        return '💬';
    }
  };

  const getChatTypeName = (chatType: string) => {
    switch (chatType) {
      case 'confusion-solver':
        return 'Confusion Solver';
      case 'socratic-tutor':
        return 'Socratic Tutor';
      case 'math-explainer':
        return 'Math Explainer';
      case 'adaptive-tutor':
        return 'Adaptive Tutor';
      case 'idd-guide':
        return 'IDD Guide';
      case 'pro-mentor':
        return 'Pro Mentor';
      case 'bb-preneur':
        return 'BB Preneur';
      default:
        return chatType;
    }
  };

  const selectedSession = sessions.find(session => session.id === selectedSessionId);

  // Filtered sessions based on current filter
  const filteredSessions = filter === 'all' 
    ? sessions 
    : sessions.filter(session => session.chat_type === filter);

  return (
    <div className="history-wrapper">
      {errorMessage && (
        <div className="error-message" style={{ color: 'red', padding: '10px' }}>
          {errorMessage}
        </div>
      )}
      <h1 className="history-title">Chat History</h1>
      
      {/* Filter controls */}
      <div className="history-filters">
        <label>Filter by chat type: </label>
        <select 
          value={filter} 
          onChange={(e) => setFilter(e.target.value)}
          className="filter-select"
        >
          <option value="all">All Chats</option>
          <option value="confusion-solver">Confusion Solver</option>
          <option value="socratic-tutor">Socratic Tutor</option>
          <option value="math-explainer">Math Explainer</option>
          <option value="adaptive-tutor">Adaptive Tutor</option>
          <option value="idd-guide">IDD Guide</option>
          <option value="pro-mentor">Pro Mentor</option>
          <option value="bb-preneur">BB Preneur</option>
        </select>
      </div>

      <div className="history-container">
        <div className="session-list">
          <h2>Sessions ({filteredSessions.length})</h2>
          {filteredSessions.length === 0 ? (
            <p>No chat sessions found.</p>
          ) : (
            <ul>
              {filteredSessions.map(session => (
                <li
                  key={session.id}
                  className={`session-item ${selectedSessionId === session.id ? 'selected' : ''}`}
                  onClick={() => handleSelectSession(session.id)}
                >
                  <div className="session-header">
                    <span className="chat-type-icon">
                      {getChatTypeIcon(session.chat_type)}
                    </span>
                    <div className="session-title">{session.title}</div>
                  </div>
                  <div className="session-details">
                    <span className="chat-type-name">
                      {getChatTypeName(session.chat_type)}
                    </span>
                    <div className="session-timestamp">
                      {session.timestamp.toLocaleDateString()} at{' '}
                      {session.timestamp.toLocaleTimeString()}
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
              <div className="session-header">
                <span className="chat-type-icon">
                  {getChatTypeIcon(selectedSession.chat_type)}
                </span>
                <h2>{selectedSession.title}</h2>
                <span className="chat-type-badge">
                  {getChatTypeName(selectedSession.chat_type)}
                </span>
              </div>
              <div className="messages-container">
                {selectedSession.messages.length === 0 ? (
                  <p>No messages in this session.</p>
                ) : (
                  selectedSession.messages.map(message => (
                    <ChatMessage key={message.id} message={message} />
                  ))
                )}
              </div>
            </>
          ) : (
            <div className="no-session-selected">
              <p>Select a session to view its messages.</p>
              <div className="session-stats">
                <p>Total sessions: {sessions.length}</p>
                <p>Confusion Solver: {sessions.filter(s => s.chat_type === 'confusion-solver').length}</p>
                <p>Socratic Tutor: {sessions.filter(s => s.chat_type === 'socratic-tutor').length}</p>
                <p>Math Explainer: {sessions.filter(s => s.chat_type === 'math-explainer').length}</p>
                <p>Adaptive Tutor: {sessions.filter(s => s.chat_type === 'adaptive-tutor').length}</p>
                <p>IDD Guide: {sessions.filter(s => s.chat_type === 'idd-guide').length}</p>
                <p>Pro Mentor: {sessions.filter(s => s.chat_type === 'pro-mentor').length}</p>
                <p>BB Preneur: {sessions.filter(s => s.chat_type === 'bb-preneur').length}</p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default History;