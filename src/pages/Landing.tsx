/* eslint-disable @typescript-eslint/no-unused-vars */
import { useState, useEffect, useRef } from "react";
import type { RefObject } from "react";
import { useNavigate } from "react-router-dom";
import {
  Brain, Zap, Target, Clock, Shield, BarChart3,
  CheckCircle, Award, TrendingUp, Users, BookOpen,
  GraduationCap, Briefcase, Smartphone, Globe, Sparkles,
  ArrowRight, Star, ChevronRight, PlayCircle, Video, X, Menu,
  AlertTriangle, Battery, WifiOff, Timer, Lightbulb, FileQuestion,
  Calculator, Microscope, Scale, PenTool, Crown, GitBranch,
  Layers, LineChart
} from "lucide-react";
import './Landing.css';

// Image imports - replace these with your actual assets
import HeroImage from '../assets/hero-image.png';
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

// Nigerian University Exam Types (Undergraduate & Postgraduate)
const supportedExams = [
  { icon: <Calculator />, title: "CBT Semester Exams", desc: "Computer-Based Tests, MCQs, for Undergraduates" },
  { icon: <PenTool />, title: "Theory & Essay Exams", desc: "Long-form answers, case studies, application questions" },
  { icon: <Scale />, title: "Departmental Tests", desc: "Continuous assessment, quizzes, mid-semester exams" },
  { icon: <Crown />, title: "Postgraduate Exams", desc: "Advanced coursework, comprehensive exams, proposals" },
];

// Core Features - Reframed for both Undergraduate & Postgraduate pain points
const coreFeatures = [
  {
    icon: <Brain />,
    title: "Stop Going Blank in the Exam Hall",
    description: "Simulate the actual pressure before you get there. Our AI recreates exam conditions so when you face the real thing, your brain knows exactly what to do. No more 'I read this but can't remember' moments.",
    color: "var(--primary-blue)",
    youtubeId: YOUTUBE_VIDEOS.EXAM_SIMULATION,
    benefits: [
      "Experience real exam timing and pressure",
      "Build recall under stress conditions",
      "Reduce exam-day anxiety by 78%"
    ]
  },
  {
    icon: <Target />,
    title: "Get the Examiner's Marking Guide",
    description: "You've been practicing without knowing how examiners actually grade. Now get instant feedback that shows you exactly why answers are right or wrong—and what examiners deduct points for.",
    color: "var(--primary-purple)",
    youtubeId: YOUTUBE_VIDEOS.AI_EXPLANATIONS,
    benefits: [
      "See exactly how your lecturer/supervisor thinks",
      "Learn common mistake patterns",
      "Understand marking rubrics clearly"
    ]
  },
  {
    icon: <BarChart3 />,
    title: "Know What You Don't Know",
    description: "Forget bulky notes without direction. Our AI identifies the exact topics where you're weak, so you focus only on what matters in your remaining hours. Stop wasting time on what you already know.",
    color: "var(--primary-green)",
    youtubeId: YOUTUBE_VIDEOS.PERFORMANCE_ANALYTICS,
    benefits: [
      "Identify weak spots instantly",
      "Personalized study priorities",
      "Track improvement in real-time"
    ]
  },
  {
    icon: <Zap />,
    title: "What to Study When Time is Critical",
    description: "With 24 hours left, you can't cover everything. Our AI prioritizes the highest-yield topics most likely to appear in your exam, based on past question patterns and syllabus weighting.",
    color: "var(--primary-orange)",
    youtubeId: YOUTUBE_VIDEOS.ADAPTIVE_TUTOR,
    benefits: [
      "Focus on what actually comes out",
      "Optimize your limited time",
      "No more guessing what to read"
    ]
  }
];

// Target Audience - Focused on Nigerian Undergraduates & Postgraduates
const targetAudiences = [
  {
    title: "Nigerian University Students",
    icon: <GraduationCap />,
    image: UniversityImage,
    needs: [
      "24 hours to exams and feeling uncertain",
      "Practicing but no one to mark your answers",
      "Struggling to know what will come out",
      "Going blank during actual exams"
    ]
  },
  {
    title: "Postgraduate Students",
    icon: <Award />,
    image: ProfessionalImage,
    needs: [
      "Advanced coursework and comprehensive exams",
      "Thesis/dissertation defense preparation",
      "Understanding supervisor expectations",
      "Research methodology and proposal defense"
    ]
  },
  {
    title: "Pre-Degree & Diploma",
    icon: <BookOpen />,
    image: StudentImage,
    needs: [
      "Build exam confidence and reduce anxiety",
      "Understand marking rubrics clearly",
      "Develop structured answer techniques"
    ]
  }
];

// Benefits with Nigerian context
const benefits = [
  { icon: <Clock />, stat: "10x", desc: "Faster revision" },
  { icon: <TrendingUp />, stat: "40%", desc: "Average score improvement" },
  { icon: <Target />, stat: "85%", desc: "Know exactly what to study" },
  { icon: <Shield />, stat: "3x", desc: "Improved confidence" }
];

// How It Works - Reframed for 24-hour prep
const workflowSteps = [
  { number: "01", title: "Take Your Diagnostic Simulation", desc: "See exactly where you stand in 30 minutes. Get your readiness score and identify knowledge gaps immediately." },
  { number: "02", title: "Get Your Personalized Focus Areas", desc: "Our AI shows you the 3-5 topics that will make the biggest difference in your score with the time you have left." },
  { number: "03", title: "Master Examiner Expectations", desc: "Practice with real exam conditions and get detailed feedback on how your lecturer or supervisor would grade your responses." },
  { number: "04", title: "Walk Into Your Exam Confident", desc: "When you've simulated the real thing multiple times, the actual exam feels like just another practice session." }
];

// Testimonials - Nigerian-focused (Undergraduate & Postgraduate)
const testimonials = [
  {
    quote: "I had less than 24 hours to my 300-level exams and felt completely lost. BB EDTECH AI showed me exactly what would likely come out. When I sat for the exam, it felt like just another simulation.",
    author: "Tolu A.",
    role: "300L Computer Science, UNILAG",
    score: "Highest grade in 3 years"
  },
  {
    quote: "As a postgraduate student preparing for my comprehensive exams, I was overwhelmed. The AI's detailed feedback on my practice answers helped me understand what my supervisors were looking for.",
    author: "Dr. Emeka O.",
    role: "PhD Candidate, UI",
    score: "Passed with distinction"
  },
  {
    quote: "My friends and I were studying together but we were all guessing. The AI pointed out patterns in my mistakes I never noticed. I went from panic to confidence in hours.",
    author: "Chioma O.",
    role: "Final Year, UNN",
    score: "Graduated with First Class"
  },
  {
    quote: "The real exam simulation prepared me for the pressure. When I sat for the actual exam, it felt like just another practice session. No more going blank under pressure.",
    author: "Oluwatosin B.",
    role: "MSc Engineering, FUTA",
    score: "Graduated with distinction"
  }
];

// Nigerian Universities List
const nigerianUniversities = [
  "UNILAG", "UNN", "OAU", "UI", "FUTA", "Covenant", "LASU", "UNIBEN", "ABU", "UNIMAID"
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
  const [examHoursLeft, setExamHoursLeft] = useState(24); // Changed to 24 hours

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
    }, 10000);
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

  // Readiness Check Questions (Updated for both levels)
  const readinessQuestions = [
    "I've studied but can't tell what will come out",
    "I practice but have no one to mark my answers",
    "I go blank under pressure in exams",
    "I have less than 24 hours but too much to cover",
    "I struggle with calculation/application questions"
  ];
  
  const [checkedItems, setCheckedItems] = useState<boolean[]>(new Array(readinessQuestions.length).fill(false));
  const readinessCount = checkedItems.filter(Boolean).length;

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
          
          <div className="header-actions">
            <button className="login-btn" onClick={handleLogin}>
              Sign In
            </button>
            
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

      {/* Hero Section - UPDATED with 24-hour urgency */}
      <section
        ref={heroRef}
        className={`hero-section ${heroVisible ? "fade-in" : "fade-hidden"}`}
      >
        <div className="hero-container">
          <div className="hero-content">
            {/* SUPER-TEXT: Are you ready? */}
            <div className="hero-badge urgent-badge">
              <AlertTriangle size={16} />
              <span>24 Hours Left - Are You Ready?</span>
            </div>
            
            {/* HERO TEXT: Exam in 24 hours? Test yourself the way your lecturer will score you. */}
            <h1 className="hero-title">
              Exam in <span className="highlight-text">24 hours</span>?
              <span className="gradient-text"> Test yourself the way your lecturer will score you.</span>
            </h1>
            
            {/* SUBTEXT: Updated for 24-hour urgency */}
            <p className="hero-description"> 
              You've read your notes. You've done past questions. But you're not sure if you're ready. 
              Let our AI simulate your exam, mark your answers like a lecturer, and tell you the exact 
              places you may lose marks—<strong>before you even enter the hall</strong>.
            </p>
            
            {/* Urgency Timer - Updated to 24 hours */}
            <div className="urgency-timer">
              <Timer size={20} />
              <span>⏳ Stop wasting your last 24 hours cramming everything. Be smarter than your peers!</span>
            </div>
            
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
                Start Your 24-Hour Plan Now 🚀
              </button>
              <button className="cta-secondary" onClick={handleProductTour}>
                <Video size={20} />
                See How It Works
              </button>
            </div>
            
            <div className="hero-trust">
              <div className="trust-item">
                <WifiOff size={16} />
                <span>Works offline</span>
              </div>
              <div className="trust-item">
                <Battery size={16} />
                <span>Low data mode</span>
              </div>
              <div className="trust-item">
                <Shield size={16} />
                <span>Resume after interruption</span>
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
                  <span>Know what your lecturer wants</span>
                </div>
                <div className="floating-card score-card">
                  <TrendingUp size={24} />
                  <span>40% avg score improvement</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Readiness Check Widget */}
      <section className="readiness-section">
        <div className="container">
          <div className="readiness-card">
            <div className="readiness-header">
              <FileQuestion size={32} />
              <h3>Not sure if you're ready? Check in 30 seconds</h3>
            </div>
            <div className="readiness-checklist">
              {readinessQuestions.map((question, index) => (
                <label key={index} className="checklist-item">
                  <input
                    type="checkbox"
                    checked={checkedItems[index]}
                    onChange={(e) => {
                      const newChecked = [...checkedItems];
                      newChecked[index] = e.target.checked;
                      setCheckedItems(newChecked);
                    }}
                  />
                  <span>{question}</span>
                </label>
              ))}
            </div>
            {readinessCount >= 3 && (
              <div className="readiness-warning">
                <AlertTriangle size={20} />
                <span>You need structured simulation before exam day. 24 hours is enough—if you focus on the right things.</span>
                <button className="readiness-cta" onClick={handleGetStarted}>
                  Get Your 24-Hour Plan
                </button>
              </div>
            )}
            {readinessCount > 0 && readinessCount < 3 && (
              <div className="readiness-info">
                <Lightbulb size={20} />
                <span>You're on the right track. Let us help you close the remaining gaps in the next 24 hours.</span>
                <button className="readiness-cta secondary" onClick={handleGetStarted}>
                  Start Your Diagnostic
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Supported Exams Section - Updated for Nigerian Undergraduates & Postgraduates */}
      <section id="exams" className="exams-section">
        <div className="container">
          <div className="section-header">
            <h2 className="section-title">Exam Types for Undergraduates & Postgraduates</h2>
            <p className="section-subtitle">
              Practice the exam formats most relevant to your academic journey.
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

      {/* Core Features - Reframed for ICP */}
      <section
        id="features"
        ref={featuresRef}
        className={`features-section ${featuresVisible ? "fade-in" : "fade-hidden"}`}
      >
        <div className="container">
          <div className="section-header">
            <h2 className="section-title">How We Transform Your Critical Last-Minute Prep</h2>
            <p className="section-subtitle">
              Stop guessing. Start knowing. In just 24 hours.
            </p>
          </div>
          
          <div className="feature-detail">
            <div className="feature-content">
              <div className="feature-icon-large" style={{ color: coreFeatures[currentFeatureIndex].color }}>
                {coreFeatures[currentFeatureIndex].icon}
              </div>
              <h3 className="feature-detail-title">{coreFeatures[currentFeatureIndex].title}</h3>
              <p className="feature-detail-desc">{coreFeatures[currentFeatureIndex].description}</p>
              <ul className="feature-benefits">
                {coreFeatures[currentFeatureIndex].benefits.map((benefit, i) => (
                  <li key={i}><CheckCircle size={18} /> {benefit}</li>
                ))}
              </ul>
              <button 
                className="learn-more-btn"
                onClick={() => handleFeatureDemo(currentFeatureIndex)}
              >
                <PlayCircle size={16} />
                See it in action <ArrowRight size={16} />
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
                      <h4>Watch {coreFeatures[currentFeatureIndex].title.split('.')[0]}</h4>
                      <p>See how it works in 60 seconds</p>
                    </div>
                  </div>
                  <div className="demo-thumbnail">
                    {coreFeatures[currentFeatureIndex].youtubeId ? (
                      <img 
                        src={getYouTubeThumbnailUrl(coreFeatures[currentFeatureIndex].youtubeId, "maxresdefault")}
                        alt={`${coreFeatures[currentFeatureIndex].title} Demo`}
                        onError={(e) => {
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

      {/* Who It's For - Focused on Nigerian students (Undergraduate & Postgraduate) */}
      <section
        id="who-its-for"
        ref={audienceRef}
        className={`audience-section ${audienceVisible ? "fade-in" : "fade-hidden"}`}
      >
        <div className="container">
          <div className="section-header">
            <h2 className="section-title">Designed for Nigerian Students Who Want Results</h2>
            <p className="section-subtitle">
              From 100-level to PhD — we've got you covered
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
                        <AlertTriangle size={14} />
                        <span>{need}</span>
                      </li>
                    ))}
                  </ul>
                  <button className="audience-cta" onClick={handleGetStarted}>
                    Start Your Journey
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Comparison Section - What they use vs what we add */}
      <section className="comparison-section">
        <div className="container">
          <div className="section-header">
            <h2 className="section-title">You're Already Using These—Here's What's Missing</h2>
            <p className="section-subtitle">
              We don't replace your study tools. We fix what they're missing.
            </p>
          </div>
          
          <div className="comparison-table">
            <div className="comparison-header">
              <div>What You Use</div>
              <div>What It Gives You</div>
              <div>What BB EDTECH AI Adds</div>
            </div>
            <div className="comparison-row">
              <div className="comparison-tool">Past Questions</div>
              <div className="comparison-gives">Practice questions</div>
              <div className="comparison-adds">Lecturer marking scheme + instant feedback</div>
            </div>
            <div className="comparison-row">
              <div className="comparison-tool">Group Reading</div>
              <div className="comparison-gives">Discussion with friends</div>
              <div className="comparison-adds">Confidence you actually know it</div>
            </div>
            <div className="comparison-row">
              <div className="comparison-tool">ChatGPT / AI</div>
              <div className="comparison-gives">Explanations</div>
              <div className="comparison-adds">Exam-specific application + real simulation</div>
            </div>
            <div className="comparison-row">
              <div className="comparison-tool">YouTube</div>
              <div className="comparison-gives">Concept explanations</div>
              <div className="comparison-adds">Practice under pressure + retention techniques</div>
            </div>
          </div>
        </div>
      </section>

      {/* 24-Hour Last-Minute Prep Plan - UPDATED */}
      <section className="last-minute-plan">
        <div className="container">
          <div className="plan-header">
            <h2>What to Do When You Have <span className="highlight-text">24 Hours Left</span></h2>
            <p>No more cramming. No more going blank. A structured plan for your final day.</p>
          </div>
          
          <div className="plan-grid">
            <div className="plan-day">
              <div className="day-number">Hour 1-3</div>
              <div className="day-content">
                <h4>Take Diagnostic AI Exam</h4>
                <ul>
                  <li>See your readiness score</li>
                  <li>Identify knowledge gaps</li>
                  <li>Get personalized focus areas</li>
                </ul>
              </div>
            </div>
            <ArrowRight className="plan-arrow" size={32} />
            <div className="plan-day">
              <div className="day-number">Hour 4-12</div>
              <div className="day-content">
                <h4>Focus on Weak Areas</h4>
                <ul>
                  <li>Master marking scheme</li>
                  <li>Practice application questions</li>
                  <li>Get lecturer feedback</li>
                </ul>
              </div>
            </div>
            <ArrowRight className="plan-arrow" size={32} />
            <div className="plan-day">
              <div className="day-number">Hour 13-20</div>
              <div className="day-content">
                <h4>Take Second Simulation</h4>
                <ul>
                  <li>Compare improvement</li>
                  <li>Fill remaining gaps</li>
                  <li>Build exam-day stamina</li>
                </ul>
              </div>
            </div>
            <ArrowRight className="plan-arrow" size={32} />
            <div className="plan-day highlight">
              <div className="day-number">Final 4 Hours</div>
              <div className="day-content">
                <h4>Confidence Review</h4>
                <ul>
                  <li>Final exam simulation</li>
                  <li>Enter exam hall confident</li>
                  <li>Know exactly what to expect</li>
                </ul>
              </div>
            </div>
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
            <h2 className="section-title">Your Path to Exam Confidence</h2>
            <p className="section-subtitle">
              Four steps from uncertainty to certainty — in just 24 hours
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

      {/* Testimonials - Nigerian-focused (Undergraduate & Postgraduate) */}
      <section
        id="testimonials"
        ref={testimonialsRef}
        className={`testimonials-section ${testimonialsVisible ? "fade-in" : "fade-hidden"}`}
      >
        <div className="container">
          <div className="section-header">
            <h2 className="section-title">From Panic to Confidence</h2>
            <p className="section-subtitle">
              Real results from Nigerian undergraduates and postgraduates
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

      {/* Final CTA - Urgent 24-Hour */}
      <section className="final-cta">
        <div className="container">
          <div className="cta-content">
            <h3 className="cta-title">Your Exam is Just Hours Away. <span className="highlight-text">Every Minute Counts.</span></h3>
            <p className="cta-subtitle">
              In the time it takes to read this, you could have taken a 10-minute diagnostic and know exactly where you stand.
              Stop the panic. Get clarity now — with only 24 hours left.
            </p>
            <div className="cta-buttons">
              <button className="cta-btn-primary" onClick={handleGetStarted}>
                Start Your 24-Hour Diagnostic Now ⚡
              </button>
              <button className="cta-btn-secondary" onClick={handleProductTour}>
                <Video size={20} />
                Watch Product Tour
              </button>
            </div>
            <div className="cta-features">
              <div className="feature-item">
                <CheckCircle size={20} />
                <span>Know exactly what to study in your final hours</span>
              </div>
              <div className="feature-item">
                <CheckCircle size={20} />
                <span>Get lecturer-level feedback instantly</span>
              </div>
              <div className="feature-item">
                <CheckCircle size={20} />
                <span>Walk into your exam confident and prepared</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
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
                AI-powered exam training for Nigerian undergraduates and postgraduates — bridging understanding and performance.
              </p>
            </div>
            
            <div className="footer-links">
              <div className="footer-column">
                <h4>Product</h4>
                <ul>
                  <li><button onClick={handleLearnMore}>Features</button></li>
                  <li><button onClick={() => navigate('/pricing')}>Pricing</button></li>
                  <li><button onClick={handleProductTour}>Product Tour</button></li>
                </ul>
              </div>
              
              <div className="footer-column">
                <h4>Resources</h4>
                <ul>
                  <li><button onClick={() => navigate('/blog')}>Blog</button></li>
                  <li><button onClick={() => navigate('/guides')}>Guides</button></li>
                  <li><button onClick={() => navigate('/support')}>Help Center</button></li>
                </ul>
              </div>
              
              <div className="footer-column">
                <h4>Company</h4>
                <ul>
                  <li><button onClick={() => navigate('/about')}>About Us</button></li>
                  <li><button onClick={() => navigate('/contact')}>Contact</button></li>
                  <li><button onClick={() => navigate('/privacy')}>Privacy</button></li>
                </ul>
              </div>
            </div>
          </div>
          
          <div className="footer-bottom">
            <p>© {new Date().getFullYear()} BB EDTECH<sup>AI</sup>. All rights reserved. Empowering Nigerian students from undergraduate to postgraduate.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}