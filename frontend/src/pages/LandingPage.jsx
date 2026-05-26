import React from 'react';
import { Book, Lock, Layout, Briefcase, TrendingUp, Award, MessageCircle, Layers, Activity, Users } from 'lucide-react';

import LandingNavbar from '../components/layout/LandingNavbar';


function LandingPage() {
  // Hero Section Component
  const Hero = () => (
    <section className="relative bg-gradient-to-br from-slate-900 via-blue-900 to-blue-600 text-white overflow-hidden min-h-[600px]">
      {/* Animated Background */}
      <div className="absolute inset-0 opacity-30">
        <div className="absolute top-1/2 left-1/5 w-60 h-60 bg-blue-400 rounded-full blur-3xl animate-pulse"></div>
        <div className="absolute bottom-1/4 right-1/5 w-40 h-40 bg-blue-800 rounded-full blur-3xl animate-pulse delay-1000"></div>
      </div>

      <div className="max-w-7xl mx-auto px-5 relative z-10">
        <div className="grid md:grid-cols-2 gap-16 items-center min-h-[600px] py-16">
          {/* Hero Content */}
          <div className="text-center md:text-left animate-fadeIn">
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-bold mb-6 leading-tight">
              Skill Learning & Career Guidance System
            </h1>
            <p className="text-lg md:text-xl mb-10 text-slate-200 leading-relaxed">
              A comprehensive platform designed to help students develop structured skills, explore career pathways, and track their academic progress through guided learning modules and community support.
            </p>
            <a
              href="/sign-up"
              className="inline-block bg-white text-blue-900 px-14 py-4 rounded-lg font-semibold hover:-translate-y-1 hover:shadow-2xl transition-all duration-300 text-lg"
            >
              Get Started
            </a>
          </div>

          {/* Orbit Visualization */}
          <div className="hidden md:flex items-center justify-center animate-fadeIn">
            <div className="relative w-96 h-96">
              {/* Center */}
              <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-20 h-20 bg-gradient-to-br from-blue-400 to-blue-500 rounded-full shadow-2xl animate-pulse"></div>
              
              {/* Orbits */}
              {[
                { size: 200, duration: 20, icon: <Book className="w-6 h-6 text-blue-900" /> },
                { size: 280, duration: 30, icon: <Briefcase className="w-6 h-6 text-blue-900" /> },
                { size: 360, duration: 40, icon: <Award className="w-6 h-6 text-blue-900" /> }
              ].map((orbit, index) => (
                <div
                  key={index}
                  className="absolute top-1/2 left-1/2 border-2 border-white/20 rounded-full -translate-x-1/2 -translate-y-1/2"
                  style={{
                    width: `${orbit.size}px`,
                    height: `${orbit.size}px`,
                    animation: `spin ${orbit.duration}s linear infinite ${index % 2 === 0 ? '' : 'reverse'}`
                  }}
                >
                  <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 w-12 h-12 bg-gradient-to-br from-white to-blue-100 rounded-full shadow-lg flex items-center justify-center">
                    {orbit.icon}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );

  // Features Section Component
  const Features = () => {
    const features = [
      {
        icon: Lock,
        title: 'Authentication Module',
        description: 'Secure user registration and login system with email validation. The module ensures data privacy and maintains individual user profiles with personalized learning histories.'
      },
      {
        icon: Layout,
        title: 'Dashboard',
        description: 'Centralized overview displaying current progress, quick access to skill modules, roadmap previews, and earned badges. Provides students with a clear snapshot of their learning journey.'
      },
      {
        icon: Book,
        title: 'Skill Learning Module',
        description: 'Structured learning paths organized into Beginner, Intermediate, and Advanced levels. Each skill contains topic-wise lessons, static quizzes, and progression locks to ensure systematic learning.'
      },
      {
        icon: Briefcase,
        title: 'Career Counseling Module',
        description: 'Provides static career suggestions through an intuitive interface. Students receive guidance on potential career paths based on their skill selections and learning progress.'
      },
      {
        icon: TrendingUp,
        title: 'Career Roadmap Module',
        description: 'Visual representation of career milestones and required skill groups. Includes a static completion tracker that shows students their progress toward career readiness.'
      },
      {
        icon: Award,
        title: 'Gamification Module',
        description: 'Motivates learners through achievement badges and certificates awarded upon completing learning stages. Recognizes student accomplishments and encourages continued engagement.'
      },
      {
        icon: MessageCircle,
        title: 'Community Forum',
        description: 'Enables peer-to-peer interaction where students can create posts, reply to discussions, like content, and sort by topics. Fosters collaborative learning and knowledge sharing.'
      }
    ];

    return (
      <section id="features" className="py-20">
        <div className="max-w-7xl mx-auto px-5">
          <h2 className="text-4xl md:text-5xl font-semibold text-center mb-4 text-slate-900">
            Platform Modules
          </h2>
          <p className="text-center text-lg text-slate-600 max-w-3xl mx-auto mb-16 leading-relaxed">
            The system integrates multiple modules to provide a complete learning and career development experience.
          </p>
          
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {features.map((feature, index) => (
              <div key={index} className="bg-white p-10 rounded-xl shadow-sm hover:-translate-y-2 hover:shadow-xl transition-all duration-300 border border-slate-200">
                <div className="w-16 h-16 bg-gradient-to-br from-blue-900 to-blue-500 rounded-xl flex items-center justify-center mb-7">
                  <feature.icon className="w-8 h-8 text-white" />
                </div>
                <h3 className="text-2xl font-semibold mb-4 text-slate-900">
                  {feature.title}
                </h3>
                <p className="text-slate-600 leading-relaxed">
                  {feature.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  };

  // Unique Points Section Component
  const UniquePoints = () => {
    const points = [
      {
        title: 'Structured Level-Based Learning',
        description: 'Unlike unstructured online resources, the platform enforces a progressive learning flow from beginner to advanced levels, ensuring foundational knowledge is established before advancing to complex topics.'
      },
      {
        title: 'Integrated Career Roadmap',
        description: 'The system connects skill learning directly with career planning, allowing students to see how their current learning efforts align with long-term professional goals.'
      },
      {
        title: 'Thoughtful Counseling Suggestions',
        description: 'While static, the career counseling module provides carefully curated guidance that considers student profiles and completed skill modules, offering relevant career pathway recommendations.'
      },
      {
        title: 'Simple Yet Effective Gamification',
        description: 'The badge and certificate system provides meaningful recognition without overwhelming students with complex point systems, maintaining focus on actual learning outcomes.'
      },
      {
        title: 'Collaborative Learning Environment',
        description: 'The community forum integrates peer interaction into the learning process, enabling students to discuss concepts, share insights, and learn from collective experiences.'
      }
    ];

    return (
      <section id="unique" className="py-20 bg-white">
        <div className="max-w-7xl mx-auto px-5">
          <h2 className="text-4xl md:text-5xl font-semibold text-center mb-4 text-slate-900">
            What Makes This Platform Unique
          </h2>
          <p className="text-center text-lg text-slate-600 max-w-3xl mx-auto mb-16 leading-relaxed">
            This system distinguishes itself through integrated features designed specifically for student development and career preparation.
          </p>
          
          <div className="max-w-5xl mx-auto">
            {points.map((point, index) => (
              <div key={index} className="flex flex-col md:flex-row items-start gap-8 mb-10 p-8 bg-slate-50 rounded-xl border-l-4 border-blue-900 hover:translate-x-2 hover:shadow-md transition-all duration-300">
                <div className="w-12 h-12 bg-gradient-to-br from-blue-900 to-blue-500 text-white rounded-xl flex items-center justify-center font-semibold text-xl flex-shrink-0">
                  {index + 1}
                </div>
                <div>
                  <h4 className="text-xl font-semibold mb-3 text-slate-900">
                    {point.title}
                  </h4>
                  <p className="text-slate-600 leading-relaxed">
                    {point.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    );
  };

  // Goal Section Component
  const GoalSection = () => {
    const stats = [
      {
        icon: Layers,
        title: 'Centralized Learning',
        description: 'Integrate multiple learning resources and career guidance tools in one unified platform'
      },
      {
        icon: Activity,
        title: 'Structured Progression',
        description: 'Guide students through systematic skill development with clear milestones and tracking'
      },
      {
        icon: Users,
        title: 'Community Engagement',
        description: 'Foster peer-to-peer learning through interactive forums and collaborative discussions'
      }
    ];

    const features = [
      'Systematic learning pathways with progressive difficulty levels',
      'Evidence-based career counseling and roadmap planning',
      'Comprehensive progress tracking and achievement recognition',
      'Collaborative learning environment for knowledge exchange'
    ];

    return (
      <section id="goal" className="py-20 bg-slate-50 relative overflow-hidden">
        {/* Animated background shimmer */}
        <div className="absolute inset-0 bg-gradient-to-r from-transparent via-blue-900/5 to-transparent animate-shimmer"></div>
        
        <div className="max-w-7xl mx-auto px-5 relative z-10">
          <h2 className="text-4xl md:text-5xl font-semibold text-center mb-16 text-slate-900">
            Project Goal
          </h2>
          
          <div className="grid md:grid-cols-2 gap-16 items-center">
            {/* Left Side - Stats */}
            <div className="flex flex-col gap-8">
              {stats.map((stat, index) => (
                <div key={index} className="bg-white p-8 rounded-xl shadow-md hover:translate-x-2 hover:shadow-xl transition-all duration-300 border-l-4 border-blue-900 flex items-center gap-6">
                  <div className="w-15 h-15 bg-gradient-to-br from-blue-900 to-blue-500 rounded-xl flex items-center justify-center flex-shrink-0">
                    <stat.icon className="w-7 h-7 text-white" />
                  </div>
                  <div>
                    <h4 className="text-xl font-semibold text-slate-900 mb-1">
                      {stat.title}
                    </h4>
                    <p className="text-slate-600 text-sm leading-relaxed">
                      {stat.description}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Right Side - Main Content */}
            <div className="bg-gradient-to-br from-blue-900 to-blue-600 p-12 rounded-2xl text-white shadow-2xl relative overflow-hidden">
              <div className="absolute top-0 right-0 w-96 h-96 bg-white/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2"></div>
              
              <div className="relative z-10">
                <h3 className="text-3xl md:text-4xl font-semibold mb-6">
                  Bridging Academic Learning & Professional Preparation
                </h3>
                <p className="text-lg mb-8 text-slate-100 leading-relaxed">
                  This project addresses the fragmented nature of current educational resources by providing students with a centralized environment that seamlessly integrates skill development, career planning, and community support.
                </p>
                
                <div className="flex flex-col gap-4">
                  {features.map((feature, index) => (
                    <div
                      key={index}
                      className="flex items-center gap-4 bg-white/10 backdrop-blur-sm p-4 rounded-lg hover:bg-white/15 hover:translate-x-1 transition-all duration-300"
                    >
                      <div className="w-6 h-6 bg-white rounded-full flex items-center justify-center flex-shrink-0">
                        <span className="text-blue-900 font-bold text-sm">✓</span>
                      </div>
                      <p className="text-sm leading-relaxed">{feature}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  };

  // Footer Component
  const Footer = () => {
    const links = [
      { label: 'About Project', href: '#features' },
      { label: 'Modules', href: '#features' },
      { label: 'Contact', href: '#goal' }
    ];

    return (
      <footer id="footer" className="bg-slate-800 text-white py-14">
        <div className="max-w-7xl mx-auto px-5">
          <div className="flex flex-col md:flex-row justify-between items-center gap-8 mb-10">
            {/* Logo */}
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 bg-gradient-to-br from-blue-500 to-blue-400 rounded-lg flex items-center justify-center relative">
                <div className="w-4 h-4 border-2 border-white rounded-full border-t-transparent border-r-transparent transform rotate-45"></div>
              </div>
              <div className="text-xl font-semibold text-white">
                NextOrbit
              </div>
            </div>
            
            <ul className="flex flex-col md:flex-row gap-4 md:gap-10">
              {links.map((link) => (
                <li key={link.label}>
                  <a
                    href={link.href}
                    className="text-slate-300 hover:text-white transition-colors font-medium"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
          
          <div className="text-center pt-8 border-t border-slate-700 text-slate-400 text-sm">
            <p>Final Year Project - Skill Learning & Career Guidance System</p>
          </div>
        </div>
      </footer>
    );
  };

  return (
    <>
      <LandingNavbar />
      <Hero />
      <Features />
      <UniquePoints />
      <GoalSection />
      <Footer />
    </>
  );
};

export default LandingPage;