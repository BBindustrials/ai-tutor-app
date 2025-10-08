import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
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
      description:
        "When concepts feel impossible, this tutor turns confusion into clarity using local analogies and clear storytelling.",
      icon: "🧩",
    },
    {
      title: "Socratic Tutor",
      description:
        "The art of learning through deep questions. It helps you reason, reflect, and discover answers that stick for life.",
      icon: "💭",
    },
    {
      title: "Adaptive Tutor",
      description:
        "A flexible guide that designs lessons at your pace and depth—perfect for teachers, students, and lifelong learners.",
      icon: "⚡",
    },
    {
      title: "Math Explainer",
      description:
        "From fractions to functions, it breaks equations into simple, step-by-step stories using clean LaTeX visuals.",
      icon: "📊",
    },
    {
      title: "Pro Mentor",
      description:
        "A career-minded coach for Government workers, officers, professionals, learners preping for professional exams.",
      icon: "🎓",
    },
    {
      title: "BB Preneur",
      description:
        "Your entrepreneurial strategist—validate ideas, design business models, plan marketing, and automate daily workflows.",
      icon: "🚀",
    },
  ];

  const features = [
    {
      title: "For the Curious & the Bold",
      description:
        "Built for problem solvers, answer seekers, professionals, and entrepreneurs who want to think deeper and create impact.",
    },
    {
      title: "Learn the Why. Know the How.",
      description:
        "We don’t just deliver answers—we help you understand why things work and how to apply them in the real world.",
    },
    {
      title: "AI That Teaches Like a Human",
      description:
        "Our tutors use empathy, humor, and cultural relevance to explain, not overwhelm. Every chat feels like a conversation, not a lecture.",
    },
    {
      title: "Real-World Problem Solving",
      description:
        "We bridge learning with innovation—turning classroom curiosity into professional, entrepreneurial, and life solutions.",
    },
  ];

  return (
    <div className="landing-container">
      {/* Hero Section */}
      <section className="hero-section">
        <div className={`hero-content ${isVisible ? 'fade-in' : ''}`}>
          <img src="/BB-logo.png" alt="BB-logo" className="hero-logo" />
          <div className={`hero-title ${isVisible ? 'fade-in' : ''}`}>
            <h1 className="main-title">
              <span className="brand-name">BB EDTECH AI</span>
            </h1>
            <p className="hero-subtitle">
              For the <strong>Optimistic</strong>, the <strong>Struggling</strong>, and the <strong>Crazy Learners</strong>.
              <br />
              <em>Learn the Why, Know the How.</em>
            </p>
          </div>

          <div className={`hero-description ${isVisible ? 'slide-up' : ''}`}>
            <p className="mission-text">
              BB EdTech AI is your intelligent learning and innovation companion. 
              Whether you’re mastering a subject, improving your teaching, growing your career, 
              or building a business—our AI tutors guide you from <em>confusion to creation</em>.
            </p>
          </div>

          <button className="cta-button pulse" onClick={handleNavigation}>
            Start Your Journey
            <span className="button-arrow">→</span>
          </button>
        </div>
      </section>

      {/* Features Section */}
      <section className="features-section">
        <div className="section-header">
          <h2 className="section-title">
            <span className="star-emoji">🌍</span> What Makes BB EdTech Different
          </h2>
        </div>

        <div className="features-grid">
          {features.map((feature, index) => (
            <div
              key={index}
              className={`feature-card slide-in-${index % 2 === 0 ? 'left' : 'right'}`}
            >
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
            <span className="robot-emoji">🤖</span> Meet the BB EdTech Tutors
          </h2>
          <p className="section-subtext">
            Each one crafted to guide thinkers, builders, and lifelong learners across every challenge.
          </p>
        </div>

        <div className="tutors-grid">
          {tutors.map((tutor, index) => (
            <div key={index} className="tutor-card hover-lift">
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
            <span className="rocket-emoji">🚀</span> Ready to Build, Learn & Innovate?
          </h2>
          <p className="cta-tagline">
            Join thousands of learners and creators turning knowledge into power with BB EDTECH AI.
          </p>
          <button className="final-cta-button glow" onClick={handleNavigation}>
            Login to Begin
          </button>
        </div>
      </section>
    </div>
  );
};

export default Landing;
