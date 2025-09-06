import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Helmet, HelmetProvider } from '@vuer-ai/react-helmet-async';
import './Landing.css';

const Landing: React.FC = () => {
  const navigate = useNavigate();
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    setIsVisible(true);
  }, []);

  const handleNavigation = () => {
    navigate('/login');
  };

  const tutors = [
    {
      title: "Confusion Solver",
      description: "When you're stuck, this tutor untangles complexity and gives you clarity in minutes.",
      icon: "🔍"
    },
    {
      title: "Socratic Tutor", 
      description: "Learn through guided questions that push you to think deeper—just like a great teacher would.",
      icon: "💭"
    },
    {
      title: "Adaptive Tutor",
      description: "Adjusts to your pace and level, ensuring you're always learning at the right speed—challenged but never overwhelmed.",
      icon: "⚡"
    },
    {
      title: "Math Explainer",
      description: "Breaks down tough equations and formulas into simple, visual, step-by-step explanations.",
      icon: "📊"
    },
    {
      title: "IDD Guide",
      description: "Supports teachers in planning, structuring, and refining individualized lessons and curricula for students with IDD, making learning inclusive and effective.",
      icon: "🎯"
    }
  ];

  const features = [
    {
      title: "Concepts Made Simple",
      description: "We break down complex topics into step-by-step explanations using examples drawn from your real-world environment—so learning feels natural."
    },
    {
      title: "Personalized for Every Learner", 
      description: "From high school to postgraduate research, we tailor content to your academic stage and area of study."
    },
    {
      title: "AI That Teaches Like a Human",
      description: "No robotic answers— we provide clear guidance that fills gaps in your understanding and helps you build lasting confidence."
    },
    {
      title: "Future-Proof Learning",
      description: "We don't just give answers like others. We help you think critically, apply abstract concepts, and connect learning to solving real-world challenges."
    }
  ];

  return (
    <>
      {/* ✅ SEO Head Section */}
      <Helmet>
        <title>BB EDTECH.AI | AI-Powered Academic Assistant</title>
        <meta
          name="description"
          content="BB EDTECH.AI simplifies learning with AI tutors that explain concepts using cultural analogies, step-by-step clarity, and storytelling for all academic levels."
        />
        <meta
          name="keywords"
          content="AI education, math explainer, confusion solver, socratic tutor, adaptive tutor, idd guide, inclusive education, academic assistant, BB EDTECH, BB EDTECH.AI"
        />
         <meta name="author" content="BB EDTECH.AI" />
        <meta property="og:title" content="BB EDTECH.AI | Learn Smarter with AI Tutors" />
        <meta
          property="og:description"
          content="Meet AI tutors that explain complex concepts clearly and relatably—secondary to postgraduate levels."
        />
        <meta property="og:url" content="https://bbedtech.com" />
        <meta property="og:type" content="website" />
        <meta property="og:image" content="https://bbedtech.com/preview.png" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content="BB EDTECH.AI - AI-Powered Learning Platform" />
        <meta
          name="twitter:description"
          content="Your AI-powered academic assistant—clear, relatable, and always ready."
        />
        <meta name="twitter:image" content="https://bbedtech.com/preview.png" />
      </Helmet>

      {/* Existing Landing Page */}
      <div className="landing-container">
        {/* Hero Section */}
        <section className="hero-section">
          <div className={`hero-content ${isVisible ? 'fade-in' : ''}`}>
            <img 
              src="/BB-EDTECH1.png" 
              alt="BB EDTECH.AI Logo" 
              className="hero-logo" 
            />
            <div className={`hero-title ${isVisible ? 'fade-in' : ''}`}>
              <h1 className="main-title">
                <span className="brand-name">BB EDTECH.AI</span>
              </h1>
              <p className="hero-subtitle">
                Your AI-powered academic assistant—<br /><em>clear</em>, <em>relatable</em>, and <strong>always ready</strong>.
              </p>
            </div>
            
            <div className={`hero-description ${isVisible ? 'slide-up' : ''}`}>
              <p className="mission-text">
                We're here to help you <em>understand</em>, not just memorize. Whether you're a secondary school student, undergraduate, postgraduate, or professional, our AI tutors adapt to your level, background, and learning style—just like your favorite teacher would.
              </p>
            </div>

            <button 
              className="cta-button pulse"
              onClick={handleNavigation}
            >
              TRY BB EDTECH.AI
              <span className="button-arrow">→</span>
            </button>
          </div>
        </section>

        {/* Features Section */}
        <section className="features-section">
          <div className="section-header">
            <h2 className="section-title">
              <span className="star-emoji">🌟</span> WHY CHOOSE BB EDTECH.AI?
            </h2>
          </div>
          
          <div className="features-grid">
            {features.map((feature, index) => (
              <div key={index} className={`feature-card slide-in-${index % 2 === 0 ? 'left' : 'right'}`}>
                <h3 className="feature-title">{feature.title}</h3>
                <p className="feature-description">{feature.description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Tutors Section */}
        <section className="tutors-section">
          <div className="section-header">
            <h2 className="section-title">
              <span className="robot-emoji">🤖</span> Meet Your Smart Tutors
            </h2>
          </div>
          
          <div className="tutors-grid">
            {tutors.map((tutor, index) => (
              <div key={index} className={`tutor-card hover-lift`}>
                <div className="tutor-icon">{tutor.icon}</div>
                <h3 className="tutor-title">{tutor.title}</h3>
                <p className="tutor-description">{tutor.description}</p>
              </div>
            ))}
          </div>
        </section>

        {/* CTA Section */}
        <section className="final-cta-section">
          <div className="cta-content">
            <h2 className="cta-title">
              <span className="rocket-emoji">🚀</span> Ready to Learn Smarter?
            </h2>
            <button 
              className="final-cta-button glow"
              onClick={handleNavigation}
            >
              Login to Get Started
            </button>
          </div>
        </section>
      </div>
    </>
  );
};

export default Landing;
