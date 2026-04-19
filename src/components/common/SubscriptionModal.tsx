/* eslint-disable @typescript-eslint/no-unused-vars */
// src/components/SubscriptionModal.tsx
import React, { useState, useEffect } from 'react';
import SubscriptionPage from '../../pages/SubscriptionPage';
import './SubscriptionModal.css';

interface SubscriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubscriptionSuccess: () => void;
  requiredAction: 'exam' | 'course' | 'feature';
  message?: string;
}

const SubscriptionModal: React.FC<SubscriptionModalProps> = ({
  isOpen,
  onClose,
  onSubscriptionSuccess,
  requiredAction,
  message
}) => {
  const [showSubscriptionPage, setShowSubscriptionPage] = useState(false);
  
  // Get appropriate message based on required action
  const getDefaultMessage = () => {
    switch (requiredAction) {
      case 'exam':
        return "You've reached your exam attempt limit. Upgrade your plan to continue taking exams!";
      case 'course':
        return "This course requires a premium subscription. Upgrade to access more courses!";
      case 'feature':
        return "This feature is available on premium plans only. Upgrade to unlock!";
      default:
        return "Upgrade your plan to continue accessing premium features!";
    }
  };
  
  const handleSubscriptionSuccess = () => {
    onSubscriptionSuccess();
    setShowSubscriptionPage(false);
    onClose();
  };
  
  if (!isOpen) return null;
  
  return (
    <div className="subscription-modal-overlay" onClick={onClose}>
      <div className="subscription-modal-container" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close-btn" onClick={onClose}>×</button>
        
        {!showSubscriptionPage ? (
          <div className="modal-content">
            <div className="modal-icon">🚀</div>
            <h2>Upgrade Required</h2>
            <p className="modal-message">{message || getDefaultMessage()}</p>
            
            <div className="usage-stats">
              <div className="stat">
                <span className="stat-label">Free Plan Limits:</span>
                <span className="stat-value">2 Exam Attempts • 1 Course</span>
              </div>
            </div>
            
            <div className="modal-buttons">
              <button className="btn-secondary" onClick={onClose}>
                Maybe Later
              </button>
              <button 
                className="btn-primary" 
                onClick={() => setShowSubscriptionPage(true)}
              >
                View Plans
              </button>
            </div>
            
            <p className="modal-footer-text">
              Get unlimited access with our premium plans starting from ₦1,000
            </p>
          </div>
        ) : (
          <div className="subscription-embed">
            <SubscriptionPage />
          </div>
        )}
      </div>
    </div>
  );
};

export default SubscriptionModal;