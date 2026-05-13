import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, useParams } from 'react-router-dom';
import { useAuth } from '@clerk/clerk-react';

const DOCS_SECTIONS = [
  {
    category: 'Platform Features',
    items: [
      { id: 'roadmaps', label: 'Career Roadmaps' },
      { id: 'counseling', label: 'AI Career Counseling' },
      { id: 'learning', label: 'Skill Learning & Quizzes' },
      { id: 'certificates', label: 'Verified Certificates' },
      { id: 'community', label: 'Community Forum' },
    ]
  },
  {
    category: 'About & Support',
    items: [
      { id: 'about', label: 'About NextOrbit' },
      { id: 'faq', label: 'Frequently Asked Questions' },
      { id: 'contact', label: 'Contact Support' }
    ]
  },
  {
    category: 'Legal',
    items: [
      { id: 'terms', label: 'Terms of Service' },
      { id: 'privacy', label: 'Privacy Policy' },
    ]
  }
];

const ContactForm = () => {
  const [formData, setFormData] = useState({ name: '', email: '', message: '' });
  const [status, setStatus] = useState('idle');

  const handleSubmit = (e) => {
    e.preventDefault();
    setStatus('sending');
    // Simulate sending email
    setTimeout(() => {
      setStatus('success');
      setFormData({ name: '', email: '', message: '' });
    }, 1500);
  };

  return (
    <div className="mt-8 bg-slate-50 border border-slate-200 rounded-xl p-6 sm:p-8">
      {status === 'success' ? (
        <div className="text-center p-6">
          <div className="w-12 h-12 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
          </div>
          <h3 className="text-lg font-bold text-slate-900 mb-2">Message Sent!</h3>
          <p className="text-slate-600">Thank you for reaching out. We will get back to you shortly.</p>
          <button 
            autoFocus 
            onClick={() => setStatus('idle')}
            className="mt-6 px-4 py-2 bg-black text-white text-sm font-medium rounded-lg hover:bg-slate-800 transition-colors"
          >
            Send Another Message
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label htmlFor="name" className="block text-sm font-medium text-slate-700 mb-1">Full Name</label>
              <input
                id="name"
                required
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({...formData, name: e.target.value})}
                className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-black focus:ring-1 focus:ring-black outline-none transition-all placeholder:text-slate-400"
                placeholder="John Doe"
              />
            </div>
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-slate-700 mb-1">Email Address</label>
              <input
                id="email"
                required
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({...formData, email: e.target.value})}
                className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-black focus:ring-1 focus:ring-black outline-none transition-all placeholder:text-slate-400"
                placeholder="john@example.com"
              />
            </div>
          </div>
          <div>
            <label htmlFor="message" className="block text-sm font-medium text-slate-700 mb-1">Message</label>
            <textarea
              id="message"
              required
              rows={4}
              value={formData.message}
              onChange={(e) => setFormData({...formData, message: e.target.value})}
              className="w-full px-4 py-2.5 rounded-lg border border-slate-200 focus:border-black focus:ring-1 focus:ring-black outline-none transition-all resize-none placeholder:text-slate-400"
              placeholder="How can we help you?"
            />
          </div>
          <button
            type="submit"
            disabled={status === 'sending'}
            className="w-full sm:w-auto px-6 py-2.5 bg-black text-white text-sm font-medium rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-70 flex justify-center items-center gap-2"
          >
            {status === 'sending' ? (
              <>
                <svg className="animate-spin -ml-1 mr-2 h-4 w-4 text-white" fill="none" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                </svg>
                Sending...
              </>
            ) : 'Send Message'}
          </button>
        </form>
      )}
    </div>
  );
};

const CONTENT_MAP = {
  roadmaps: {
    title: 'Career Roadmaps',
    content: (
      <div className="space-y-6 text-slate-600 leading-relaxed font-sans">
        <p className="text-lg">NextOrbit dynamically generates highly personalized step-by-step career roadmaps based on your skills, experience, and the current industry trends.</p>
        
        <h2 className="text-xl font-bold text-slate-900 mt-10 border-b border-slate-100 pb-2">How It Works</h2>
        <ul className="list-disc pl-6 space-y-2 mt-4">
          <li><strong>Input Generation:</strong> Share your aspirations, background, and target role with our AI generator.</li>
          <li><strong>Phase Breakdown:</strong> Your path is divided into sensible phases containing curated domains and sub-topics required for your goal.</li>
          <li><strong>Continuous Evolution:</strong> As you complete modules and the industry changes, your roadmap adjusts dynamically to keep you ahead of the curve.</li>
        </ul>
        
        <div className="p-4 bg-emerald-50 rounded-lg text-emerald-800 border border-emerald-100 mt-6">
          <strong>Pro Tip:</strong> Keep your profile up-to-date. The roadmap AI factors in your recently acquired certificates and completed modules to suggest optimized next steps.
        </div>
      </div>
    )
  },
  counseling: {
    title: 'AI Career Counseling',
    content: (
      <div className="space-y-6 text-slate-600 leading-relaxed font-sans">
        <p className="text-lg">Get 24/7 personalized career guidance through our highly advanced AI Career Counseling service, powered by state-of-the-art Large Language Models.</p>
        
        <h2 className="text-xl font-bold text-slate-900 mt-10 border-b border-slate-100 pb-2">Features</h2>
        <ul className="list-disc pl-6 space-y-2 mt-4">
          <li><strong>Mock Interviews:</strong> Practice behavioral and technical questions in a safe, stress-free environment.</li>
          <li><strong>Resume Reviews:</strong> Receive instant, actionable feedback on how to optimize your resume for applicant tracking systems and recruiters.</li>
          <li><strong>Industry Insights:</strong> Ask the AI about salary expectations, work-life balance, and typical growth trajectories for targeted career archetypes.</li>
        </ul>
      </div>
    )
  },
  learning: {
    title: 'Skill Learning & Quizzes',
    content: (
      <div className="space-y-6 text-slate-600 leading-relaxed font-sans">
        <p className="text-lg">Move from concepts to comprehension with our guided skill learning and integrated quiz modules.</p>
        
        <h2 className="text-xl font-bold text-slate-900 mt-10 border-b border-slate-100 pb-2">Structured Learning</h2>
        <p>Each technical or soft skill course provides structured, bite-sized lessons perfectly suited for daily consumption. Video summaries, articles, and interactive playgrounds help reinforce theoretical knowledge.</p>
        
        <h2 className="text-xl font-bold text-slate-900 mt-10 border-b border-slate-100 pb-2">Interactive Quizzes</h2>
        <p>At the end of modules, test your knowledge with adaptive AI-generated quizzes. Quizzes scale in difficulty based on your performance, ensuring you deeply understand the material instead of just memorizing the answers.</p>
      </div>
    )
  },
  certificates: {
    title: 'Verified Certificates',
    content: (
      <div className="space-y-6 text-slate-600 leading-relaxed font-sans">
        <p className="text-lg">Earn verifiable credentials automatically upon completing skill pathways and successfully passing knowledge checkpoints.</p>
        
        <h2 className="text-xl font-bold text-slate-900 mt-10 border-b border-slate-100 pb-2">Verification & Sharing</h2>
        <p>Each NextOrbit certificate features a unique cryptographic verification link. You can easily share your certificates directly to LinkedIn, include them in your digital portfolio, or provide the verification link to potential employers.</p>

        <h2 className="text-xl font-bold text-slate-900 mt-10 border-b border-slate-100 pb-2">Portfolio Integration</h2>
        <p>Completed certificates are permanently logged into your NextOrbit profile, boosting your community standing and unlocking advanced modules across your active roadmaps.</p>
      </div>
    )
  },
  community: {
    title: 'Community Forum',
    content: (
      <div className="space-y-6 text-slate-600 leading-relaxed font-sans">
        <p className="text-lg">Connect, collaborate, and grow with thousands of other learners and industry professionals.</p>
        
        <h2 className="text-xl font-bold text-slate-900 mt-10 border-b border-slate-100 pb-2">Engage and Grow</h2>
        <ul className="list-disc pl-6 space-y-2 mt-4">
          <li><strong>Interest Based Groups:</strong> Join specialized communities based on web development, data science, project management, and more.</li>
          <li><strong>Peer Review:</strong> Share your projects or code snippets to get feedback from fellow community members.</li>
          <li><strong>Mentorship:</strong> Connect with higher-level peers who can offer guidance on traversing your generated roadmaps.</li>
        </ul>
      </div>
    )
  },
  faq: {
    title: 'Frequently Asked Questions',
    content: (
      <div className="space-y-8 text-slate-600 leading-relaxed font-sans">
        <div>
          <h3 className="text-lg font-bold text-slate-900 mb-2">Is NextOrbit completely free to use?</h3>
          <p>We offer a generous free tier that covers roadmap generation and community access. Advanced AI counseling, unlimited quiz attempts, and expedited certificate rendering may require a premium subscription.</p>
        </div>
        <div>
          <h3 className="text-lg font-bold text-slate-900 mb-2">How accurate are the AI-generated roadmaps?</h3>
          <p>Our backend relies on multiple cascading LLMs combined with a robust database of current industry standards to ensure high accuracy. However, tech moves fast, so we always recommend validating specialized niches.</p>
        </div>
        <div>
          <h3 className="text-lg font-bold text-slate-900 mb-2">Can I add my own custom skills to a roadmap?</h3>
          <p>Yes. Premium users can request the AI to weave highly specific proprietary or niche skills directly into their learning trajectory.</p>
        </div>
      </div>
    )
  },
  terms: {
    title: 'Terms of Service',
    content: (
      <div className="space-y-6 text-slate-600 leading-relaxed font-sans">
        <p>Last updated: May 2026</p>
        <h2 className="text-xl font-bold text-slate-900 mt-10 border-b border-slate-100 pb-2">1. Acceptance of Terms</h2>
        <p>By accessing or using NextOrbit, you agree to be bound by these Terms of Service. If you disagree with any part of the terms, you may not access our services.</p>
        <h2 className="text-xl font-bold text-slate-900 mt-10 border-b border-slate-100 pb-2">2. Use of Service</h2>
        <p>You agree to use the service only for lawful purposes. You must not use the service to generate harmful, illegal, or misleading content.</p>
        <p>You are strictly prohibited from using the platform to: (a) violate any laws or regulations; (b) infringe upon the intellectual property of others; or (c) distribute malicious software or malware.</p>
        <h2 className="text-xl font-bold text-slate-900 mt-10 border-b border-slate-100 pb-2">3. User Accounts</h2>
        <p>You are responsible for safeguarding the password that you use to access the service and for any activities or actions under your password. We cannot and will not be liable for any loss or damage arising from your failure to comply with these security obligations.</p>
        <h2 className="text-xl font-bold text-slate-900 mt-10 border-b border-slate-100 pb-2">4. Modifications</h2>
        <p>We reserve the right to modify these terms at any time. We will notify users of significant changes through our platform or via email. Continuous use of our platform constitutes agreement to those modifications.</p>
      </div>
    )
  },
  privacy: {
    title: 'Privacy Policy',
    content: (
      <div className="space-y-6 text-slate-600 leading-relaxed font-sans">
        <p>Last updated: May 2026</p>
        <h2 className="text-xl font-bold text-slate-900 mt-10 border-b border-slate-100 pb-2">1. Information We Collect</h2>
        <p>We collect information you provide directly to us, including but not limited to your name, email address, interactions with our AI career counseling tools, and learning progress metadata.</p>
        <h2 className="text-xl font-bold text-slate-900 mt-10 border-b border-slate-100 pb-2">2. How We Use Your Information</h2>
        <p>We use the information to provide, maintain, and improve our services, communicate with you, and personalize your experience on NextOrbit. This includes generating insights based on your activities.</p>
        <h2 className="text-xl font-bold text-slate-900 mt-10 border-b border-slate-100 pb-2">3. Data Security</h2>
        <p>We implement appropriate technical and organizational security measures to protect your personal information from unauthorized access, disclosure, alteration, or loss.</p>
        <h2 className="text-xl font-bold text-slate-900 mt-10 border-b border-slate-100 pb-2">4. Third-Party Services</h2>
        <p>We use third-party services like Clerk for authentication and MongoDB for storage. Your use of those services is also governed by their respective privacy policies.</p>
      </div>
    )
  },
  about: {
    title: 'About NextOrbit',
    content: (
      <div className="space-y-6 text-slate-600 leading-relaxed font-sans">
        <p className="text-lg leading-relaxed text-slate-700">NextOrbit is an AI-powered career roadmap builder and learning platform tailored to modern industry demands.</p>
        
        <h2 className="text-xl font-bold text-slate-900 mt-10 border-b border-slate-100 pb-2">Our Mission</h2>
        <p>To help individuals navigate their careers intelligently through AI-driven insights, personalized learning paths, and an ever-evolving map of technological trends.</p>
        <p>We launched NextOrbit recognizing a significant gap between structured traditional learning and the rapidly shifting mechanics of the actual job market. By bringing together advanced LLM architectures (like Llama 3) and curated pathways, we ensure that every individual gets mentorship customized to their pace and potential.</p>

        <h2 className="text-xl font-bold text-slate-900 mt-10 border-b border-slate-100 pb-2">What We Offer</h2>
        <ul className="list-disc pl-6 space-y-2 mt-4 marker:text-slate-400">
          <li><strong>Dynamic Roadmaps:</strong> Step-by-step career path generation that adapts to industry requirements.</li>
          <li><strong>Skill Validations:</strong> Verified learning nodes that certify comprehension rather than just consumption.</li>
          <li><strong>Career Intelligence:</strong> Direct line to trends, metrics, and insights synthesized from real-world data points.</li>
          <li><strong>Active Community:</strong> Participate in forums to learn, help, and build networks with like-minded aspiring professionals.</li>
        </ul>
      </div>
    )
  },
  contact: {
    title: 'Contact Support',
    content: (
      <div className="space-y-8 text-slate-600 leading-relaxed font-sans">
        <div>
          <p className="text-lg">We'd love to hear from you. Please fill out the form below or reach us directly at <a href="mailto:support@nextorbit.com" className="text-blue-600 hover:underline">support@nextorbit.com</a>.</p>
        </div>
        <ContactForm />
      </div>
    )
  }
};

export default function LegalDocsPage({ initialTab = 'terms' }) {
  const { section } = useParams();
  const [activeTab, setActiveTab] = useState(section || initialTab);
  const navigate = useNavigate();
  const location = useLocation();
  const { isSignedIn } = useAuth();

  useEffect(() => {
    if (section) {
      if (CONTENT_MAP[section]) {
        setActiveTab(section);
      }
    } else {
      if (location.pathname === '/terms') setActiveTab('terms');
      else if (location.pathname === '/privacy') setActiveTab('privacy');
      else if (location.pathname === '/contact') setActiveTab('contact');
    }
  }, [location.pathname, section]);

  const handleTabChange = (id) => {
    setActiveTab(id);
    if (['terms', 'privacy', 'contact'].includes(id)) {
      navigate(`/${id}`);
    } else {
      navigate(`/docs/${id}`);
    }
  };

  const currentContent = CONTENT_MAP[activeTab] || CONTENT_MAP.terms;

  return (
    <div className="min-h-screen bg-white text-slate-900 flex flex-col font-sans">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/80 backdrop-blur-md backdrop-saturate-200">
        <div className="h-16 px-6 flex items-center justify-between">
          <div className="flex items-center gap-3 cursor-pointer" onClick={() => navigate('/')}>
            <div className="w-8 h-8 bg-black rounded flex items-center justify-center">
              <div className="w-4 h-4 border-2 border-white rounded-full border-t-transparent border-r-transparent transform rotate-45"></div>
            </div>
            <span className="font-semibold text-lg text-black">NextOrbit</span>
            <span className="text-sm text-slate-500 ml-2 hidden sm:block">Docs</span>
          </div>

          <div className="flex items-center gap-4">
             {isSignedIn ? (
                <button
                  onClick={() => navigate('/dashboard')}
                  className="text-sm font-medium text-slate-600 hover:text-black transition-colors"
                >
                  Dashboard
                </button>
             ) : (
                <>
                  <button
                    onClick={() => navigate('/sign-in')}
                    className="text-sm font-medium text-slate-600 hover:text-black transition-colors"
                  >
                    Sign In
                  </button>
                  <button
                    onClick={() => navigate('/sign-up')}
                    className="text-sm font-medium bg-black text-white px-4 py-1.5 rounded hover:bg-slate-800 transition-colors"
                  >
                    Sign Up
                  </button>
                </>
             )}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col md:flex-row w-full max-w-[1400px] mx-auto bg-white">
        {/* Left Sidebar */}
        <aside className="w-full md:w-64 flex-shrink-0 border-r border-slate-200 md:h-[calc(100vh-4rem)] md:sticky md:top-16 overflow-y-auto">
          <nav className="p-6">
            {DOCS_SECTIONS.map((sectionGroup, idx) => (
              <div key={idx} className="mb-8">
                <h3 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-3">
                  {sectionGroup.category}
                </h3>
                <ul className="space-y-1">
                  {sectionGroup.items.map((item) => (
                    <li key={item.id}>
                      <button
                        onClick={() => handleTabChange(item.id)}
                        className={`block w-full text-left px-3 py-2 rounded text-sm transition-colors ${
                          activeTab === item.id
                            ? 'bg-slate-100 text-black font-medium'
                            : 'text-slate-600 hover:text-black hover:bg-slate-50'
                        }`}
                      >
                        {item.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </nav>
        </aside>

        {/* Article Content */}
        <main className="flex-1 px-6 py-12 md:px-12 lg:px-24">
          <div className="max-w-3xl mx-auto text-slate-700 antialiased bg-white">
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900 mb-8">
              {currentContent.title}
            </h1>
            <div className="prose prose-slate max-w-none">
              {currentContent.content}
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}