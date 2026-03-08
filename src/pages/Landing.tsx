/* eslint-disable @typescript-eslint/no-unused-vars */
import { useState, useEffect, useRef } from "react";
import type { RefObject } from "react";
import { useNavigate } from "react-router-dom";
import {
  Brain, Zap, Target, Clock, Shield, BarChart3,
  CheckCircle, Award, TrendingUp, Users, BookOpen,
  GraduationCap, Briefcase, Smartphone, Globe, Sparkles,
  ArrowRight, Star, ChevronRight, PlayCircle, Video, X, Menu
} from "lucide-react";
import './Landing.css';

// Image imports - replace these with your actual assets
import HeroImage from '../assets/hero-image.jpg';
import StudentImage from '../assets/student-image.jpg';
import ProfessionalImage from '../assets/professional-image.jpg';
import UniversityImage from '../assets/university-image.jpg';
import CorporateImage from '../assets/corporate-image.jpg';
import BBEdtechLogo from '../assets/bb-edtech-logo.png';
import FeatureDemoThumbnail from '../assets/feature-demo-thumbnail.png';
import ProductTourThumbnail from '../assets/product-tour-thumbnail.png';

// YouTube Video IDs (replace with your actual YouTube video IDs)
const YOUTUBE_VIDEOS = {
  PRODUCT_TOUR: "7ZeI00-4svE",
  EXAM_SIMULATION: "-tCoFMvRCEg",
  AI_EXPLANATIONS: "kmQMZMfUUrE",
  PERFORMANCE_ANALYTICS: "DSBK-oQSN9c",
  ADAPTIVE_TUTOR: "ZVibVSk60Po"
};

// Generate YouTube embed URLs
const getYouTubeEmbedUrl = (videoId: string, autoplay = false) => {
  return `https://www.youtube.com/embed/${videoId}?rel=0&modestbranding=1&showinfo=0&autoplay=${autoplay ? 1 : 0}`;
};

const getYouTubeThumbnailUrl = (videoId: string, quality = "hqdefault") => {
  return `https://img.youtube.com/vi/${videoId}/${quality}.jpg`;
};

// Supported Exam Types
const supportedExams = [
  { icon: <GraduationCap />, title: "University Semester Exams", desc: "MCQs, essays, case studies" },
  { icon: <Award />, title: "Professional Certifications", desc: "CPA, Bar, PMP, CFA, etc." },
  { icon: <BookOpen />, title: "Class Tests & School Exams", desc: "Terminal, promotion, entrance" },
  { icon: <Globe />, title: "Online University Assessments", desc: "Remote proctored exams" },
  { icon: <Briefcase />, title: "Corporate Training", desc: "Skill assessments, compliance tests" },
  { icon: <Smartphone />, title: "Competitive Exams", desc: "Government, scholarship tests" }
];

// Core Features with YouTube IDs
const coreFeatures = [
  {
    icon: <Clock />,
    title: "Real Exam Simulation",
    description: "Experience exam-day conditions with timed sessions, question navigation, and distraction-free interface. Feel exactly what it's like on exam day.",
    color: "var(--primary-blue)",
    youtubeId: YOUTUBE_VIDEOS.EXAM_SIMULATION
  },
  {
    icon: <Brain />,
    title: "AI Explanation Engine",
    description: "Understand why answers are right/wrong with examiner-style logic breakdowns and common mistake alerts. Learn the examiner's mindset.",
    color: "var(--primary-purple)",
    youtubeId: YOUTUBE_VIDEOS.AI_EXPLANATIONS
  },
  {
    icon: <BarChart3 />,
    title: "Performance Intelligence",
    description: "Get detailed insights on weak topics, error patterns, and personalized improvement recommendations. Track your progress in real-time.",
    color: "var(--primary-green)",
    youtubeId: YOUTUBE_VIDEOS.PERFORMANCE_ANALYTICS
  },
  {
    icon: <Globe />,
    title: "Adaptive Tutor",
    description: "Personalized learning paths that adapt to your progress and focus on your weak areas. AI adjusts difficulty based on your performance.",
    color: "var(--primary-orange)",
    youtubeId: YOUTUBE_VIDEOS.ADAPTIVE_TUTOR
  }
];

// Target Audience with Images
const targetAudiences = [
  {
    title: "University Students",
    icon: <GraduationCap />,
    image: UniversityImage,
    needs: [
      "Prep for your CBT semester exams",
      "Evaluate your understanding and retention with MCQ practice",
      "Improve your essay writing skill for theory based exams"
    ]
  },
  {
    title: "Professional Exam Candidates",
    icon: <Briefcase />,
    image: ProfessionalImage,
    needs: [
      "CPA, Bar, PMP certification prep",
      "Scenario-based application practice",
      "Time management under exam pressure"
    ]
  },
  {
    title: "High School Students",
    icon: <BookOpen />,
    image: StudentImage,
    needs: [
      "Build exam confidence and reduce anxiety",
      "Understand marking rubrics clearly",
      "Develop structured answer techniques"
    ]
  },
  {
    title: "Corporate Trainees",
    icon: <Users />,
    image: CorporateImage,
    needs: [
      "Skill assessment and certification prep",
      "Application of theory to workplace scenarios",
      "Competency-based evaluation practice"
    ]
  }
];

// Benefits
const benefits = [
  { icon: <Zap />, stat: "60%", desc: "Reduced Study Time" },
  { icon: <TrendingUp />, stat: "40%", desc: "Average Score Improvement" },
  { icon: <Target />, stat: "90%", desc: "Exam Confidence Increase" },
  { icon: <Shield />, stat: "100%", desc: "Exam-Safe Methods" }
];

// How It Works Steps
const workflowSteps = [
  { number: "01", title: "Select Your Level", desc: "Choose your exam level and customize your learning path based on your current knowledge and goals." },
  { number: "02", title: "Simulate Your Exam", desc: "Experience real exam conditions with timed practice sessions that mimic actual testing environments." },
  { number: "03", title: "Get an AI-Powered Review", desc: "Receive detailed feedback with insights on strengths, weaknesses, and personalized improvement strategies." },
  { number: "04", title: "Know How It Applies in Real Life", desc: "Learn practical applications of concepts in real-world scenarios relevant to your field or workplace." }
];

// Testimonials
const testimonials = [
  {
    quote: "After failing my CPA exam twice, BB EDTECH AI helped me identify my weak areas. The AI review pointed out patterns in my mistakes I never noticed. Passed all sections on my third attempt!",
    author: "Michael Rodriguez",
    role: "CPA Candidate, Big 4 Accounting Firm",
    score: "Passed all 4 CPA sections"
  },
  {
    quote: "As a medical student with limited time, the adaptive tutor was a game-changer. It focused on exactly what I needed to review, cutting my study time by half while improving my scores.",
    author: "Dr. Sarah Johnson",
    role: "3rd Year Medical Student",
    score: "Scored 92% on final exams"
  },
  {
    quote: "The real exam simulation prepared me for the pressure of the actual bar exam. When I sat for the real thing, it felt like just another practice session. Can't recommend this enough!",
    author: "James Park",
    role: "Newly Licensed Attorney",
    score: "Top 15% in state bar exam"
  },
  {
    quote: "Our corporate training department implemented BB EDTECH AI for compliance certifications. Completion rates went from 65% to 95%, and employees actually retained the information.",
    author: "Lisa Chen",
    role: "Training Director, Fortune 500 Company",
    score: "95% certification completion rate"
  }
];

// Custom Hook for Scroll Animation
const useScrollAnimation = (threshold = 0.2) => {
  const ref = useRef<HTMLElement>(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const currentRef = ref.current;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) setIsVisible(true);
      },
      { threshold }
    );

    if (currentRef) observer.observe(currentRef);

    return () => {
      if (currentRef) observer.unobserve(currentRef);
    };
  }, [threshold]);

  return [ref, isVisible] as [RefObject<HTMLElement>, boolean];
};

export default function LandingPage() {
  const navigate = useNavigate();
  const [activeTestimonial, setActiveTestimonial] = useState(0);
  const [scrolled, setScrolled] = useState(false);
  const [showVideoModal, setShowVideoModal] = useState(false);
  const [currentVideo, setCurrentVideo] = useState<string | null>(null);
  const [videoTitle, setVideoTitle] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [currentFeatureIndex, setCurrentFeatureIndex] = useState(0);

  // Navigation handlers
  const handleGetStarted = () => navigate('/signup');
  const handleLogin = () => navigate('/login');
  const handleTryDemo = () => navigate('/demo');
  const handleLearnMore = () => navigate('/features');

  // Header scroll effect
  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Auto-rotate testimonials
  useEffect(() => {
    const interval = setInterval(() => {
      setActiveTestimonial(prev => (prev + 1) % testimonials.length);
    }, 7000);
    return () => clearInterval(interval);
  }, []);

  // Auto-rotate features
  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentFeatureIndex(prev => (prev + 1) % coreFeatures.length);
    }, 10000); // Change feature every 10 seconds
    return () => clearInterval(interval);
  }, []);

  // Handle exam explore click
  const handleExamExplore = () => {
    navigate('/login');
  };

  // Handle video playback
  const playVideo = (youtubeId: string, title: string) => {
    setCurrentVideo(youtubeId);
    setVideoTitle(title);
    setShowVideoModal(true);
    // Prevent body scroll when modal is open
    document.body.style.overflow = 'hidden';
  };

  const closeVideoModal = () => {
    setShowVideoModal(false);
    setCurrentVideo(null);
    document.body.style.overflow = 'auto';
  };

  // Play feature demo video
  const handleFeatureDemo = (featureIndex: number) => {
    const feature = coreFeatures[featureIndex];
    if (feature.youtubeId) {
      playVideo(feature.youtubeId, `${feature.title} Demo`);
    }
  };

  // Play product tour video
  const handleProductTour = () => {
    playVideo(YOUTUBE_VIDEOS.PRODUCT_TOUR, "BB EDTECH AI Product Tour");
  };

  // Close modal on escape key
  useEffect(() => {
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeVideoModal();
    };
    
    if (showVideoModal) {
      window.addEventListener('keydown', handleEscape);
    }
    
    return () => {
      window.removeEventListener('keydown', handleEscape);
    };
  }, [showVideoModal]);

  // Close mobile menu when clicking a link
  const handleMobileNavClick = (sectionId: string) => {
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    setMobileMenuOpen(false);
  };

  // Section Refs
  const [heroRef, heroVisible] = useScrollAnimation(0.3);
  const [featuresRef, featuresVisible] = useScrollAnimation(0.3);
  const [audienceRef, audienceVisible] = useScrollAnimation(0.3);
  const [workflowRef, workflowVisible] = useScrollAnimation(0.3);
  const [testimonialsRef, testimonialsVisible] = useScrollAnimation(0.3);

  return (
    <div className="landing-page">
      {/* Video Modal */}
      {showVideoModal && currentVideo && (
        <div className="video-modal-overlay" onClick={closeVideoModal}>
          <div className="video-modal" onClick={(e) => e.stopPropagation()}>
            <div className="video-modal-header">
              <h3>{videoTitle}</h3>
              <button className="close-modal-btn" onClick={closeVideoModal}>
                <X size={24} />
              </button>
            </div>
            <div className="video-container">
              <iframe
                src={getYouTubeEmbedUrl(currentVideo, true)}
                title={videoTitle}
                frameBorder="0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="youtube-iframe"
              />
            </div>
            <div className="video-modal-footer">
              <p>Watch more videos on our <a href={`https://www.youtube.com/watch?v=${currentVideo}`} target="_blank" rel="noopener noreferrer">YouTube channel</a></p>
            </div>
          </div>
        </div>
      )}

      {/* Header/Navigation */}
      <header className={`header ${scrolled ? 'scrolled' : ''}`}>
        <div className="header-container">
          <div className="logo-section">
            <div className="logo-placeholder">
              <img 
                src={BBEdtechLogo} 
                alt="BB EDTECH AI Logo" 
                className="logo-image"
              />
              <div className="logo-text">
                <span className="logo-main">BB EDTECH</span>
                <span className="logo-sub"><sup>AI</sup></span>
              </div>
            </div>
          </div>
          
          {/* Desktop Navigation */}
          <nav className="nav-menu desktop-nav">
            <button 
              className="nav-link" 
              onClick={() => document.getElementById('features')?.scrollIntoView({ behavior: 'smooth' })}
            >
              Features
            </button>
            <button 
              className="nav-link" 
              onClick={() => document.getElementById('exams')?.scrollIntoView({ behavior: 'smooth' })}
            >
              Exams
            </button>
            <button 
              className="nav-link" 
              onClick={() => document.getElementById('who-its-for')?.scrollIntoView({ behavior: 'smooth' })}
            >
              Who It's For
            </button>
            <button 
              className="nav-link" 
              onClick={() => document.getElementById('testimonials')?.scrollIntoView({ behavior: 'smooth' })}
            >
              Success Stories
            </button>
          </nav>
          
          {/* Header Actions - Removed Sign Up button, kept only Sign In */}
          <div className="header-actions">
            <button className="login-btn" onClick={handleLogin}>
              Sign In
            </button>
            
            {/* Mobile Menu Button */}
            <button 
              className="mobile-menu-btn" 
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            >
              <Menu size={24} />
            </button>
          </div>
        </div>

        {/* Mobile Navigation Menu */}
        {mobileMenuOpen && (
          <div className="mobile-nav-menu">
            <button 
              className="mobile-nav-link" 
              onClick={() => handleMobileNavClick('features')}
            >
              Features
            </button>
            <button 
              className="mobile-nav-link" 
              onClick={() => handleMobileNavClick('exams')}
            >
              Exams
            </button>
            <button 
              className="mobile-nav-link" 
              onClick={() => handleMobileNavClick('who-its-for')}
            >
              Who It's For
            </button>
            <button 
              className="mobile-nav-link" 
              onClick={() => handleMobileNavClick('testimonials')}
            >
              Success Stories
            </button>
          </div>
        )}
      </header>

      {/* Hero Section */}
      <section
        ref={heroRef}
        className={`hero-section ${heroVisible ? "fade-in" : "fade-hidden"}`}
      >
        <div className="hero-container">
          <div className="hero-content">
            <div className="hero-badge">
              <Sparkles size={16} />
              <span>AI-Powered Exam Training Simulator</span>
            </div>
            
            <h1 className="hero-title">
              Prepare for your Exams
              <span className="gradient-text"> The way examiners mark them</span>
            </h1>
            
            <p className="hero-description"> 
              Simulate your next exam with AI, get feedback that teaches you 
              what examiners want, how to apply correct methods, and how to avoid common mistakes.
            </p>
            
            <div className="hero-stats">
              {benefits.map((benefit, index) => (
                <div key={index} className="stat-item">
                  <div className="stat-icon">{benefit.icon}</div>
                  <div className="stat-value">{benefit.stat}</div>
                  <div className="stat-label">{benefit.desc}</div>
                </div>
              ))}
            </div>
            
            <div className="hero-actions">
              <button className="cta-primary" onClick={handleGetStarted}>
                Get Started
              </button>
              <button className="cta-secondary" onClick={handleProductTour}>
                <Video size={20} />
                Watch Product Tour
              </button>
            </div>
            
            <div className="hero-trust">
              <div className="trust-item">
                <Shield size={20} />
                <span>100% Exam-Safe Methods</span>
              </div>
              <div className="trust-item">
                <Target size={20} />
                <span>Examiner-Approved Content</span>
              </div>
              <div className="trust-item">
                <Clock size={20} />
                <span>Real-Time Performance Tracking</span>
              </div>
            </div>
          </div>
          
          <div className="hero-visual">
            <div className="hero-image-container">
              <img 
                src={HeroImage} 
                alt="Student mastering exams with AI assistance" 
                className="hero-main-image"
              />
              <div className="hero-image-overlay">
                <div className="floating-card exam-card">
                  <Brain size={24} />
                  <span>AI Exam Simulation</span>
                </div>
                <div className="floating-card score-card">
                  <TrendingUp size={24} />
                  <span>40% Score Improvement</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Supported Exams Section */}
      <section id="exams" className="exams-section">
        <div className="container">
          <div className="section-header">
            <h2 className="section-title">Exam Types You Can Simulate</h2>
            <p className="section-subtitle">
              From class tests to professional certifications, we've got you covered
            </p>
          </div>
          
          <div className="exams-grid">
            {supportedExams.map((exam, index) => (
              <div key={index} className="exam-card">
                <div className="exam-icon">{exam.icon}</div>
                <h3 className="exam-title">{exam.title}</h3>
                <p className="exam-desc">{exam.desc}</p>
                <button className="exam-link" onClick={handleExamExplore}>
                  Explore <ChevronRight size={16} />
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Core Features with Auto-rotation */}
      <section
        id="features"
        ref={featuresRef}
        className={`features-section ${featuresVisible ? "fade-in" : "fade-hidden"}`}
      >
        <div className="container">
          <div className="section-header">
            <h2 className="section-title">How We Transform Your Exam Prep</h2>
            <p className="section-subtitle">
              Four pillars of intelligent exam training
            </p>
          </div>
          
          {/* Auto-rotating Feature Display - Removed tabs */}
          <div className="feature-detail">
            <div className="feature-content">
              <div className="feature-icon-large" style={{ color: coreFeatures[currentFeatureIndex].color }}>
                {coreFeatures[currentFeatureIndex].icon}
              </div>
              <h3 className="feature-detail-title">{coreFeatures[currentFeatureIndex].title}</h3>
              <p className="feature-detail-desc">{coreFeatures[currentFeatureIndex].description}</p>
              <ul className="feature-benefits">
                <li><CheckCircle size={18} /> Understand how concepts work in real life scenarios</li>
                <li><CheckCircle size={18} /> Apply every new concept to improve your workplace</li>
                <li><CheckCircle size={18} /> Become a more effective and confident professional</li>
              </ul>
              <button 
                className="learn-more-btn"
                onClick={() => handleFeatureDemo(currentFeatureIndex)}
              >
                <PlayCircle size={16} />
                Watch Feature Demo <ArrowRight size={16} />
              </button>
            </div>
            <div className="feature-visual">
              <div className="feature-demo-container">
                <div className="demo-video-placeholder">
                  <div 
                    className="demo-play-button"
                    onClick={() => handleFeatureDemo(currentFeatureIndex)}
                  >
                    <div className="play-icon-wrapper">
                      <PlayCircle size={48} />
                    </div>
                    <div className="demo-text">
                      <h4>Watch {coreFeatures[currentFeatureIndex].title} Demo</h4>
                      <p>See how this feature works in action</p>
                    </div>
                  </div>
                  <div className="demo-thumbnail">
                    {/* Use YouTube thumbnail if available, otherwise fallback to local */}
                    {coreFeatures[currentFeatureIndex].youtubeId ? (
                      <img 
                        src={getYouTubeThumbnailUrl(coreFeatures[currentFeatureIndex].youtubeId, "maxresdefault")}
                        alt={`${coreFeatures[currentFeatureIndex].title} Demo`}
                        onError={(e) => {
                          // Fallback to local thumbnail if YouTube fails
                          e.currentTarget.src = FeatureDemoThumbnail;
                        }}
                      />
                    ) : (
                      <img 
                        src={FeatureDemoThumbnail} 
                        alt={`${coreFeatures[currentFeatureIndex].title} Demo`} 
                      />
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
          
          {/* Feature Indicators */}
          <div className="feature-indicators">
            {coreFeatures.map((_, index) => (
              <button
                key={index}
                className={`feature-dot ${index === currentFeatureIndex ? 'active' : ''}`}
                onClick={() => setCurrentFeatureIndex(index)}
                aria-label={`View feature ${index + 1}`}
              />
            ))}
          </div>
        </div>
      </section>

      {/* Who It's For - Now visible on all devices */}
      <section
        id="who-its-for"
        ref={audienceRef}
        className={`audience-section ${audienceVisible ? "fade-in" : "fade-hidden"}`}
      >
        <div className="container">
          <div className="section-header">
            <h2 className="section-title">Who Benefits Most from BB EDTECH<sup>AI</sup></h2>
            <p className="section-subtitle">
              Designed for serious learners who want results
            </p>
          </div>
          
          <div className="audience-grid">
            {targetAudiences.map((audience, index) => (
              <div key={index} className="audience-card">
                <div className="audience-image">
                  <img 
                    src={audience.image} 
                    alt={audience.title} 
                    className="audience-img"
                  />
                  <div className="audience-icon-overlay">
                    {audience.icon}
                  </div>
                </div>
                <div className="audience-content">
                  <h3 className="audience-title">{audience.title}</h3>
                  <ul className="audience-needs">
                    {audience.needs.map((need, idx) => (
                      <li key={idx} className="need-item">
                        <Star size={16} />
                        <span>{need}</span>
                      </li>
                    ))}
                  </ul>
                  <button className="audience-cta" onClick={handleGetStarted}>
                    Get Started for {audience.title}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section
        id="how-it-works"
        ref={workflowRef}
        className={`workflow-section ${workflowVisible ? "fade-in" : "fade-hidden"}`}
      >
        <div className="container">
          <div className="section-header">
            <h2 className="section-title">4-Step Journey to Exam Success</h2>
            <p className="section-subtitle">
              From novice to exam-ready in record time
            </p>
          </div>
          
          <div className="workflow-steps">
            {workflowSteps.map((step, index) => (
              <div key={index} className="step-card">
                <div className="step-number">{step.number}</div>
                <div className="step-content">
                  <h3 className="step-title">{step.title}</h3>
                  <p className="step-desc">{step.desc}</p>
                </div>
                {index < workflowSteps.length - 1 && (
                  <div className="step-connector">
                    <ArrowRight size={24} />
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Product Tour Section */}
      <section className="product-tour-section">
        <div className="container">
          <div className="section-header">
            <h2 className="section-title">See BB EDTECH<sup>AI</sup> in Action</h2>
            <p className="section-subtitle">
              Watch our product tour to see how our platform transforms exam preparation
            </p>
          </div>
          
          <div className="tour-container">
            <div className="tour-video-container">
              <div className="tour-video-wrapper">
                <div 
                  className="tour-play-overlay" 
                  onClick={handleProductTour}
                >
                  <div className="play-button-large">
                    <PlayCircle size={64} />
                  </div>
                  <div className="tour-play-text">
                    <h3>Watch Full Product Tour</h3>
                    <p>3-minute overview of all features</p>
                  </div>
                </div>
                <div className="video-thumbnail">
                  {YOUTUBE_VIDEOS.PRODUCT_TOUR ? (
                    <img 
                      src={getYouTubeThumbnailUrl(YOUTUBE_VIDEOS.PRODUCT_TOUR, "maxresdefault")}
                      alt="Product Tour Thumbnail"
                      className="tour-thumbnail-img"
                      onError={(e) => {
                        e.currentTarget.src = ProductTourThumbnail;
                      }}
                    />
                  ) : (
                    <img 
                      src={ProductTourThumbnail} 
                      alt="Product Tour Thumbnail" 
                      className="tour-thumbnail-img"
                    />
                  )}
                </div>
              </div>
            </div>
            
            <div className="tour-highlights">
              <h3>What You'll See in the Tour:</h3>
              <ul className="highlight-list">
                <li><CheckCircle size={18} /> Complete exam simulation walkthrough</li>
                <li><CheckCircle size={18} /> AI-powered review in action</li>
                <li><CheckCircle size={18} /> Adaptive tutor personalization</li>
                <li><CheckCircle size={18} /> Real-time performance analytics</li>
                <li><CheckCircle size={18} /> Mobile and desktop experience</li>
                <li><CheckCircle size={18} /> Real user testimonials and results</li>
              </ul>
              <button className="tour-cta-btn" onClick={handleProductTour}>
                <Video size={20} />
                Start Watching Now
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section
        id="testimonials"
        ref={testimonialsRef}
        className={`testimonials-section ${testimonialsVisible ? "fade-in" : "fade-hidden"}`}
      >
        <div className="container">
          <div className="section-header">
            <h2 className="section-title">Trusted by Thousands of Successful Candidates</h2>
            <p className="section-subtitle">
              Real results from real users
            </p>
          </div>
          
          <div className="testimonials-container">
            <div className="testimonials-slider">
              {testimonials.map((testimonial, index) => (
                <div
                  key={index}
                  className={`testimonial-card ${index === activeTestimonial ? 'active' : ''}`}
                >
                  <div className="quote-mark">"</div>
                  <p className="testimonial-text">{testimonial.quote}</p>
                  <div className="testimonial-author">
                    <div className="author-info">
                      <strong>{testimonial.author}</strong>
                      <span>{testimonial.role}</span>
                    </div>
                    <div className="testimonial-score">
                      <Award size={20} />
                      <span>{testimonial.score}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            
            <div className="testimonial-dots">
              {testimonials.map((_, index) => (
                <button
                  key={index}
                  className={`dot ${index === activeTestimonial ? 'active' : ''}`}
                  onClick={() => setActiveTestimonial(index)}
                  aria-label={`View testimonial ${index + 1}`}
                />
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="final-cta">
        <div className="container">
          <div className="cta-content">
            <h2 className="cta-title">Ready to Transform Your Exam Performance?</h2>
            <p className="cta-subtitle">
              Join thousands of successful candidates who've mastered their exams with AI guidance.
            </p>
            <div className="cta-buttons">
              <button className="cta-btn-primary" onClick={handleGetStarted}>
                Get Started
              </button>
              <button className="cta-btn-secondary" onClick={handleProductTour}>
                <Video size={20} />
                Watch Product Tour
              </button>
            </div>
            <div className="cta-features">
              <div className="feature-item">
                <CheckCircle size={20} />
                <span>Get Started</span>
              </div>
              <div className="feature-item">
                <CheckCircle size={20} />
                <span>Personalized learning paths</span>
              </div>
              <div className="feature-item">
                <CheckCircle size={20} />
                <span>Real-time progress tracking</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer - Updated with responsive 2-column layout for mobile */}
      <footer className="footer">
        <div className="container">
          <div className="footer-content">
            <div className="footer-brand">
              <div className="footer-logo">
                <img 
                  src={BBEdtechLogo} 
                  alt="BB EDTECH AI Logo" 
                  className="footer-logo-image"
                />
                <div className="footer-logo-text">
                  <span className="logo-main">BB EDTECH</span>
                  <span className="logo-sub"><sup>AI</sup></span>
                </div>
              </div>
              <p className="footer-tagline">
                AI-powered exam training that bridges understanding and performance.
              </p>
              <div className="footer-social">
                {/* Add social icons here */}
              </div>
            </div>
            
            <div className="footer-links">
              <div className="footer-column">
                <h4>Product</h4>
                <ul>
                  <li><button onClick={handleLearnMore}>Features</button></li>
                  <li><button onClick={() => navigate('/pricing')}>Pricing</button></li>
                  <li><button onClick={handleProductTour}>Product Tour</button></li>
                  <li><button onClick={() => navigate('/integrations')}>Integrations</button></li>
                </ul>
              </div>
              
              <div className="footer-column">
                <h4>Resources</h4>
                <ul>
                  <li><button onClick={() => navigate('/blog')}>Blog</button></li>
                  <li><button onClick={() => navigate('/guides')}>Guides</button></li>
                  <li><button onClick={() => navigate('/webinars')}>Webinars</button></li>
                  <li><button onClick={() => navigate('/support')}>Help Center</button></li>
                </ul>
              </div>
              
              <div className="footer-column">
                <h4>Company</h4>
                <ul>
                  <li><button onClick={() => navigate('/about')}>About Us</button></li>
                  <li><button onClick={() => navigate('/contact')}>Contact</button></li>
                  <li><button onClick={() => navigate('/careers')}>Careers</button></li>
                  <li><button onClick={() => navigate('/privacy')}>Privacy</button></li>
                </ul>
              </div>
              
              <div className="footer-column">
                <h4>Exams</h4>
                <ul>
                  <li><button onClick={() => navigate('/exams/university')}>University</button></li>
                  <li><button onClick={() => navigate('/exams/professional')}>Professional</button></li>
                  <li><button onClick={() => navigate('/exams/school')}>School</button></li>
                  <li><button onClick={() => navigate('/exams/corporate')}>Corporate</button></li>
                </ul>
              </div>
            </div>
          </div>
          
          <div className="footer-bottom">
            <p>© {new Date().getFullYear()} BB EDTECH<sup>AI</sup>. All rights reserved.</p>
            <div className="legal-links">
              <button onClick={() => navigate('/terms')}>Terms</button>
              <button onClick={() => navigate('/privacy')}>Privacy</button>
              <button onClick={() => navigate('/cookies')}>Cookies</button>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}