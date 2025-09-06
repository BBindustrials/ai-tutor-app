import React from 'react';
import './supportus.css';

const SupportUs: React.FC = () => {
  return (
    <div className="container">
      <div className="header">
        <span className="emoji">🌍</span>
        <h1>Support Our Mission</h1>
      </div>
      
      <div className="mission-section">
        <p className="section-content">
          At <strong>BB EDTECH</strong>, we are building an AI-powered learning platform designed to simplify abstract concepts for students at all levels across all fields of study.
        </p>
        <br />
        <p className="section-content">
          Our vision is to empower struggling learners—including those often overlooked or left behind, such as students with learning challenges and intellectual disabilities—by turning confusion into clarity and giving every learner a chance to shine.
        </p>
      </div>
      
      <div className="funding-section">
        <div className="funding-card">
          <div className="section-title">
            <span className="emoji">🎯</span>
            Why We're Raising Funds
          </div>
          <p style={{ marginBottom: '1.5rem' }}>
            We are currently raising a <span className="fund-amount">₦5 million</span> pre-seed fund to:
          </p>
          <ul className="funding-breakdown">
            <li>
              <span className="percentage">30%</span> → Provide API credits so early users can test the app freely.
            </li>
            <li>
              <span className="percentage">40%</span> → Expand development by bringing in expert hands to make the platform more robust.
            </li>
            <li>
              <span className="percentage">30%</span> → Drive marketing and awareness to reach 1,000 early learners.
            </li>
          </ul>
        </div>
        
        <div className="funding-card">
          <div className="section-title">
            <span className="emoji">💡</span>
            How You Can Help
          </div>
          <p style={{ marginBottom: '1.5rem' }}>Your support will help us:</p>
          <ul className="impact-list">
            <li>Give <span className="highlight">1,000 students</span> early access to the platform.</li>
            <li>Build inclusive tools that make education more accessible, relatable, and impactful.</li>
            <li>Create a sustainable pathway for learners across Nigeria and beyond.</li>
          </ul>
        </div>
      </div>
      
      <div className="contact-section">
        <div className="section-title" style={{ justifyContent: 'center' }}>
          <span className="emoji">🤝</span>
          Partner With Us Today
        </div>
        
        <p style={{ fontSize: '1.2rem', marginBottom: '2rem' }}>
          You can send your support seed fund through any of the accounts below:
        </p>
        
        <div className="account-grid">
          <div className="account-card">
            <h3>Naira Account</h3>
            <div className="account-details">
              <strong>UBA</strong> – 2366958782<br />
              <strong>Ajayi Taiwo Bright</strong>
            </div>
            <button className="copy-button" onClick={() => navigator.clipboard.writeText('2366958782')}>
              Copy Account Number
            </button>
          </div>
          
          <div className="account-card">
            <h3>Dollar Account</h3>
            <div className="account-details">
              <strong>GTBank</strong> – 063417101<br />
              <strong>Ajayi Banji</strong>
            </div>
            <button className="copy-button" onClick={() => navigator.clipboard.writeText('063417101')}>
              Copy Account Number
            </button>
          </div>
        </div>
        
        <div className="contact-info">
          <strong>📞 Call/WhatsApp:</strong> 08130458020
          <button className="contact-button" onClick={() => window.open('tel:08130458020')}>
            Call Now
          </button>
          <button className="contact-button whatsapp" onClick={() => window.open('https://wa.me/2348130458020')}>
            WhatsApp
          </button>
        </div>
        
        <div className="call-to-action">
          Every contribution, big or small, brings us one step closer to redefining education with AI.
        </div>
        
        <button className="donate-button">
          <span className="emoji">🚀</span>
          Support BB EDTECH Today
        </button>
      </div>
    </div>
  );
};

export default SupportUs;