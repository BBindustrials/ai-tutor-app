import { motion } from "framer-motion";
import { useState, useEffect } from "react";
import './Landing.css';

export default function Landing() {
    const [isVisible, setIsVisible] = useState(false);
    
    useEffect(() => {
        setIsVisible(true);
    }, []);

    const handleNavigation = () => {
        window.location.href = "/login";
    };

    // AI Tutor icons data
    const tutorIcons = [
        { name: "Confusion Solver", icon: "🤔", desc: "Breaks down difficult concepts into simple, everyday explanations you can immediately understand." },
        { name: "Socratic Tutor", icon: "🧠", desc: "Asks guiding questions that help you develop strong reasoning and critical thinking skills." },
        { name: "Adaptive Tutor", icon: "🔄", desc: "Adjusts explanations to your level — beginner, intermediate or advanced." },
        { name: "Math Explainer", icon: "📐", desc: "Transforms complex mathematics into relatable, spoken, step-by-step local examples." },
        { name: "IDD Guide", icon: "💙", desc: "Supports special learners including autism spectrum, helping them understand in a calm, structured way." },
        { name: "Pro Mentor", icon: "💼", desc: "Helps professionals connect theory to workplace tasks, policies and productivity." },
        { name: "BB Preneur", icon: "⭐", desc: "Your entrepreneurial strategist—validate ideas, design business models, plan marketing, and automate daily workflows." }
    ];

    return (
        <div className="landing-container">

            {/* HERO SECTION with Logo */}
            <section className="hero-section">
                <div className={`hero-content ${isVisible ? 'fade-in' : ''}`}>
                    {/* Logo Section */}
                    <img src="/BB-logo.png" alt="BB-logo" className="hero-logo" />
                    
                    {/* Hero Title */}
                    <div className={`hero-title ${isVisible ? 'fade-in' : ''}`}>
                        <h1 className="main-title">
                            <motion.span 
                                initial={{opacity: 0, y: 40}}
                                animate={{opacity: 1, y: 0}}
                                transition={{duration: 0.6}}
                                className="brand-name"
                            >
                                BB EDTECH AI
                            </motion.span>
                        </h1>
                    </div>

                    <motion.p
                        initial={{opacity: 0, y: 40}}
                        animate={{opacity: 1, y: 0}}
                        transition={{duration: 0.7}}
                        className="hero-subtitle"
                    >
                        Your personal AI tutor that connects <span className="highlight-text">classroom knowledge</span> to <span className="highlight-text">real life</span>.
                    </motion.p>

                    <motion.p
                        initial={{opacity: 0, y: 40}}
                        animate={{opacity: 1, y: 0}}
                        transition={{duration: 0.8}}
                        className="mission-text"
                    >
                        BB EdTech AI is your personalized AI home-lesson tutor that helps you understand complex ideas, think critically, and apply the acquired knowledge directly to your <span className="highlight-text">immediate environment</span>.
                    </motion.p>

                    {/* GET STARTED BUTTON */}
                    <motion.button
                        initial={{opacity: 0, y: 40}}
                        animate={{opacity: 1, y: 0}}
                        transition={{duration: 0.9}}
                        onClick={handleNavigation}
                        className="cta-button"
                    >
                        Get Started
                    </motion.button>
                </div>
            </section>


            {/* WHO IS IT FOR */}
            <section className="who-section">
                <div className="section-header">
                    <h2 className="section-title">Who Is It For?</h2>
                </div>

                <div className="who-grid">
                    <motion.div
                        initial={{opacity: 0, y: 40}}
                        whileInView={{opacity: 1, y: 0}}
                        viewport={{once: true}}
                        transition={{duration: 0.5}}
                        className="who-card"
                    >
                        <h3>Students</h3>
                        <p>
                            Designed for college learners, undergraduates, postgraduates and special students who need clarity, practical understanding and stronger critical thinking.
                        </p>
                    </motion.div>

                    <motion.div
                        initial={{opacity: 0, y: 40}}
                        whileInView={{opacity: 1, y: 0}}
                        viewport={{once: true}}
                        transition={{duration: 0.55}}
                        className="who-card"
                    >
                        <h3>Office Professionals</h3>
                        <p>
                            Government staff, teachers and working professionals who want quick, personalized explanations and real-world application of concepts.
                        </p>
                    </motion.div>

                    <motion.div
                        initial={{opacity: 0, y: 40}}
                        whileInView={{opacity: 1, y: 0}}
                        viewport={{once: true}}
                        transition={{duration: 0.6}}
                        className="who-card"
                    >
                        <h3>Entrepreneurs</h3>
                        <p>
                            Business owners and startup founders who need practical guidance that connects theories and strategies to everyday African business reality.
                        </p>
                    </motion.div>
                </div>
            </section>


            {/* HOW IT WORKS */}
            <section className="how-it-works-section">
                <div className="section-header">
                    <h2 className="section-title">How It Works</h2>
                </div>
                <div className="how-it-works-content">
                    <p>
                        BB EDTECH AI explains concepts with <strong>you at the centre</strong>.
                        It brings your environment, background and everyday experiences into the explanation — then shows you exactly how to apply that same knowledge back into your immediate world.
                    </p>
                </div>
            </section>


            {/* MEET THE TUTORS */}
            <section className="tutors-section">
                <div className="section-header">
                    <h2 className="section-title">Meet Our 7 AI Tutors</h2>
                </div>

                <div className="tutors-grid">
                    {/* First Row - 3 Tutors */}
                    <div className="tutors-row first-row">
                        {tutorIcons.slice(0, 3).map((tutor, index) => (
                            <TutorCard 
                                key={tutor.name}
                                name={tutor.name}
                                icon={tutor.icon}
                                desc={tutor.desc}
                                index={index}
                            />
                        ))}
                    </div>
                    
                    {/* Second Row - 4 Tutors */}
                    <div className="tutors-row second-row">
                        {tutorIcons.slice(3, 7).map((tutor, index) => (
                            <TutorCard 
                                key={tutor.name}
                                name={tutor.name}
                                icon={tutor.icon}
                                desc={tutor.desc}
                                index={index + 3}
                            />
                        ))}
                    </div>
                </div>
            </section>


            {/* SIMPLE FOOTER */}
            <footer className="simple-footer">
                <div className="footer-content">
                    <p className="footer-copyright">© {new Date().getFullYear()} BB EDTECH AI. All rights reserved.</p>
                    <button
                        onClick={handleNavigation}
                        className="footer-login-button"
                    >
                        Login
                    </button>
                </div>
            </footer>
        </div>
    );
}

// Updated Tutor Card Component
function TutorCard({ name, icon, desc, index }: { name: string; icon: string; desc: string; index: number }) {
    return (
        <motion.div
            initial={{ opacity: 0, y: 40 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.55, delay: index * 0.1 }}
            className="tutor-card"
        >
            <div className="tutor-icon">{icon}</div>
            <h3 className="tutor-title">{name}</h3>
            <p className="tutor-description">{desc}</p>
        </motion.div>
    );
}