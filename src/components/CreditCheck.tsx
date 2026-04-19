// components/common/SubscriptionModal.tsx
import React from 'react';
import { useNavigate } from 'react-router-dom';

interface SubscriptionModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentCredits?: number; // Kept for backward compatibility
  userSubscription?: {
    hasActiveSubscription: boolean;
    remainingCourses: number;
    remainingTheoryMarked: number;
    subscriptionTier: string;
    subscriptionExpiry: string | null;
  };
}

const SubscriptionModal: React.FC<SubscriptionModalProps> = ({ 
  isOpen, 
  onClose, 
  currentCredits,
  userSubscription 
}) => {
  const navigate = useNavigate();

  if (!isOpen) return null;

  const handleUpgrade = () => {
    onClose();
    navigate('/subscription');
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()}>
        <button className="modal-close" onClick={onClose}>×</button>
        
        <div className="modal-header">
          <span className="modal-icon">🚀</span>
          <h2>Upgrade Your Exam Prep</h2>
        </div>

        <div className="modal-body">
          {userSubscription?.hasActiveSubscription ? (
            <div className="usage-info">
              <h3>You've reached your limit</h3>
              <p>Your current {userSubscription.subscriptionTier} plan has been fully utilized.</p>
              
              <div className="usage-stats">
                <div className="stat">
                  <span className="stat-label">Theory Marking Slots Used:</span>
                  <span className="stat-value">All used</span>
                </div>
                <div className="stat">
                  <span className="stat-label">Plan Expires:</span>
                  <span className="stat-value">
                    {userSubscription.subscriptionExpiry 
                      ? new Date(userSubscription.subscriptionExpiry).toLocaleDateString()
                      : 'N/A'}
                  </span>
                </div>
              </div>
              
              <p className="recommendation">
                💡 <strong>Recommendation:</strong> Upgrade to a higher tier plan for more theory marking slots.
              </p>
            </div>
          ) : (
            <div className="no-subscription">
              <h3>Get Unlimited Access</h3>
              <p>Choose a pass that fits your needs:</p>
              
              <div className="plan-options">
                <div className="plan-option">
                  <h4>📚 EXAM-WEEK PASS</h4>
                  <p>₦1,450 - 2 days access</p>
                  <ul>
                    <li>1 course</li>
                    <li>2 theory answers marked</li>
                    <li>Unlimited MCQs</li>
                  </ul>
                </div>
                
                <div className="plan-option popular">
                  <div className="popular-badge">⭐ MOST POPULAR</div>
                  <h4>🎯 MULTI-COURSE PASS</h4>
                  <p>₦3,500 - 7 days access</p>
                  <ul>
                    <li>Up to 4 courses</li>
                    <li>8 theory answers marked</li>
                    <li>Unlimited MCQs</li>
                    <li>Performance heatmap</li>
                  </ul>
                </div>
                
                <div className="plan-option">
                  <h4>🏆 SEMESTER PASS</h4>
                  <p>₦6,000 - 30 days access</p>
                  <ul>
                    <li>Up to 10 courses</li>
                    <li>25 theory answers marked</li>
                    <li>Priority marking</li>
                    <li>Deeper feedback insights</li>
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <button className="cancel-btn" onClick={onClose}>
            Maybe Later
          </button>
          <button className="upgrade-btn" onClick={handleUpgrade}>
            {userSubscription?.hasActiveSubscription ? 'Upgrade Plan' : 'View All Plans →'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default SubscriptionModal;