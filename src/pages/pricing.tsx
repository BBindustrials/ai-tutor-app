import React, { useState } from 'react';
import './pricing.css';

// Placeholder base64 SVG logo (simple book icon for edtech)
const logoBase64 = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTAwIiBoZWlnaHQ9IjEwMCIgdmlld0JveD0iMCAwIDEwMCAxMDAiIGZpbGw9Im5vbmUiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+CjxwYXRoIGQ9Ik01MCAxMUMzMi4zOTIgMTEgMTcuNSAyNS44OTIgMTcuNSAzNS41QzE3LjUgNDYuNjA4IDI4LjM5MiA1NiA1MCA1NkM3MS42MDggNTYgODIuNSA0Ni42MDggODIuNSAzNS41QzgyLjUgMjUuODkyIDY3LjYwOCAxMSA1MCAxMVoiIGZpbGw9IiMwMTZlOTkiLz4KPHBhdGggZD0iTTUwIDU2QzcxLjYwOCA1NiA4Mi41IDQ2LjYwOCA4Mi41IDM1LjVDODIuNSAyNS44OTIgNjcuNjA4IDExIDUwIDExQzMyLjM5MiAxMSA0Ni41IDExIDUwIDExQzY3LjYwOCAxMSA4Mi41IDI1Ljg5MiA4Mi41IDM1LjVDODIuNSAyNS44OTIgODIuNSA1NiA1MCA1NiIgc3Ryb2tlPSIjZmZmZmZmIiBzdHJva2Utd2lkdGg9IjQiLz4KPHJlY3QgeD0iMzAiIHk9IjM1IiB3aWR0aD0iNDAiIGhlaWdodD0iNTAiIGZpbGw9IiM2Y2Q0ZjciLz4KPC9zdmc+';

const Pricing: React.FC = () => {
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  const toggleFaq = (index: number) => {
    setOpenFaq(openFaq === index ? null : index);
  };

  return (
    <div className="pricing-container">
      {/* Header Section with Logo */}
      <header className="pricing-header">
        <img src="/BB-EDTECH1.png" alt="BB EdTech Logo" className="pricing-logo" />
        <h1>Pricing Plans for BB EdTech</h1>
        <p>Discover the perfect plan for your learning needs. Join our beta to test all features!</p>
      </header>

      {/* Pricing Cards Section */}
      <section className="pricing-cards">
        {/* Basic Plan */}
        <div className="pricing-card basic-plan">
          <h2>Basic</h2>
          <p>Ideal for individual learners exploring educational content.</p>
          <div className="pricing-price">Contact for Pricing</div>
          <ul>
            <li>Access to 10+ core courses</li>
            <li>Community forums and support</li>
            <li>Basic progress tracking dashboard</li>
            <li>Mobile app access</li>
          </ul>
          <a href="/signup" className="pricing-btn">Join Beta</a>
        </div>

        {/* Pro Plan */}
        <div className="pricing-card pro-plan">
          <h2>Pro</h2>
          <p>Perfect for dedicated learners seeking advanced tools.</p>
          <div className="pricing-price">Contact for Pricing</div>
          <ul>
            <li>All Basic features</li>
            <li>50+ advanced courses</li>
            <li>Personalized learning paths with AI recommendations</li>
            <li>Priority email and chat support</li>
            <li>Offline access to select content</li>
          </ul>
          <a href="/signup" className="pricing-btn">Join Beta</a>
        </div>

        {/* Enterprise Plan */}
        <div className="pricing-card enterprise-plan">
          <h2>Enterprise</h2>
          <p>Tailored for schools, universities, and large teams.</p>
          <div className="pricing-price">Contact for Pricing</div>
          <ul>
            <li>All Pro features</li>
            <li>Custom LMS integrations</li>
            <li>Dedicated account manager</li>
            <li>Advanced team analytics and reporting</li>
            <li>Bulk user management</li>
          </ul>
          <a href="/contact" className="pricing-btn">Contact Us</a>
        </div>
      </section>

      {/* FAQ Section */}
      <section className="pricing-faq">
        <h2>Frequently Asked Questions</h2>
        <div className="faq-item">
          <h3 onClick={() => toggleFaq(1)} className={openFaq === 1 ? 'active' : ''}>
            What is included in the beta program?
          </h3>
          <div className={`faq-content ${openFaq === 1 ? 'open' : ''}`}>
            <p>Our beta program gives you full access to all features across all plans. You'll be able to test courses, tools, and provide feedback to help shape BB EdTech before our official launch.</p>
          </div>
        </div>
        <div className="faq-item">
          <h3 onClick={() => toggleFaq(2)} className={openFaq === 2 ? 'active' : ''}>
            How do I join the beta?
          </h3>
          <div className={`faq-content ${openFaq === 2 ? 'open' : ''}`}>
            <p>Click "Join Beta" on any plan, sign up with your email, and we'll guide you through the onboarding process to start testing immediately.</p>
          </div>
        </div>
        <div className="faq-item">
          <h3 onClick={() => toggleFaq(3)} className={openFaq === 3 ? 'active' : ''}>
            When will pricing be available?
          </h3>
          <div className={`faq-content ${openFaq === 3 ? 'open' : ''}`}>
            <p>We're finalizing our pricing plans. Contact us to discuss options for your needs, and we'll notify you once pricing is officially announced.</p>
          </div>
        </div>
      </section>

      {/* CTA Section */}
      <section className="pricing-cta">
        <h2>Ready to Transform Learning?</h2>
        <p>Be among the first to experience BB EdTech. Sign up for our beta program today!</p>
        <a href="/signup" className="pricing-btn cta-btn">Get Started Now</a>
      </section>
    </div>
  );
};

export default Pricing;