import React from 'react';
import { ChatMessage as ChatMessageType } from '../../types';
import MarkdownRenderer from './MarkdownRenderer';
import '../../styles/components/ChatMessage.css';

interface ChatMessageProps {
  message: ChatMessageType;
  onSpeak?: (text: string) => void;
  isSpeaking?: boolean;
}

const ChatMessage: React.FC<ChatMessageProps> = ({ message, onSpeak, isSpeaking = false }) => {
  const handleSpeak = () => {
    if (onSpeak) {
      onSpeak(message.content);
    }
  };

  return (
    <div className={`chat-message ${message.role === 'user' ? 'user-message' : 'assistant-message'}`}>
      <div className="message-avatar">
        <span className="avatar-icon">{message.role === 'user' ? '👤' : '🤖'}</span>
      </div>
      <div className="message-content-wrapper">
        <div className="message-bubble">
          <MarkdownRenderer content={message.content} />
        </div>
        <div className="message-footer">
          <span className="message-timestamp">
            {message.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
          </span>
          {message.role === 'assistant' && onSpeak && (
            <button
              className={`tts-button ${isSpeaking ? 'speaking' : ''}`}
              onClick={handleSpeak}
              aria-label={isSpeaking ? 'Stop reading' : 'Read aloud'}
              disabled={isSpeaking && !message.content}
              title={isSpeaking ? 'Stop reading' : 'Read aloud'}
            >
              <span className="tts-icon">{isSpeaking ? '⏹️' : '🔊'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ChatMessage;