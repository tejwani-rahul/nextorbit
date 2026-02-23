import React, { useState } from 'react';
import { Sparkles, Plus, X, ArrowLeft, CheckCircle } from 'lucide-react';

/**
 * AmbiguousSelection Component
 * 
 * Displays options when multiple career matches are found,
 * allowing users to select the specific career they intended.
 * 
 * Props:
 * - matches: Array of career objects with { name, score, aliases, reasoning, fundamentals }
 * - originalQuery: The user's original search term
 * - message: Optional message to display
 * - onSelect: Callback function(name) when user selects a career
 * - onCreateNew: Callback function(originalQuery) when user wants to create new career
 * - onCancel: Callback function when user cancels selection
 */
const AmbiguousSelection = ({ 
  matches = [], 
  originalQuery = '',
  message,
  onSelect,
  onCreateNew,
  onCancel 
}) => {
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [hoveredIndex, setHoveredIndex] = useState(null);
  
  /**
   * Handle career card click
   */
  const handleCardClick = (careerName) => {
    console.log('🎯 [Disambiguation] User selected:', careerName);
    onSelect(careerName);
  };

  /**
   * Handle create new career request
   */
  const handleCreateNewClick = () => {
    setShowConfirmation(true);
  };

  /**
   * Confirm new career creation
   */
  const handleConfirmCreate = () => {
    setShowConfirmation(false);
    onCreateNew(originalQuery);
  };

  /**
   * Cancel confirmation dialog
   */
  const handleCancelConfirmation = () => {
    setShowConfirmation(false);
  };

  return (
    <div className="w-full animate-fadeIn">
      {/* Confirmation Dialog */}
      {showConfirmation && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          {/* Backdrop */}
          <div 
            className="absolute inset-0 bg-slate-900/50 backdrop-blur-sm"
            onClick={handleCancelConfirmation}
          />
          
          {/* Dialog */}
          <div className="relative bg-white rounded-2xl shadow-xl max-w-md w-full p-8 animate-fadeIn">
            {/* Close button */}
            <button
              onClick={handleCancelConfirmation}
              className="absolute top-4 right-4 p-2 text-gray-400 hover:text-gray-600 hover:bg-slate-100 rounded-full transition-all"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Icon */}
            <div className="w-16 h-16 bg-gradient-to-br from-indigo-500 to-purple-600 rounded-2xl flex items-center justify-center mx-auto mb-6 shadow-lg">
              <Sparkles className="w-8 h-8 text-white" />
            </div>

            {/* Content */}
            <h3 className="text-2xl font-semibold text-gray-900 text-center mb-3">
              Create New Career Path
            </h3>
            <p className="text-gray-600 text-center mb-8 leading-relaxed">
              Our AI will generate a personalized learning roadmap for{' '}
              <span className="font-semibold text-gray-900">"{originalQuery}"</span>
            </p>

            {/* Actions */}
            <div className="flex gap-3">
              <button
                onClick={handleCancelConfirmation}
                className="flex-1 px-5 py-3 text-gray-700 bg-slate-100 rounded-full hover:bg-slate-200 transition-colors font-medium"
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmCreate}
                className="flex-1 px-5 py-3 text-white bg-gray-900 rounded-full hover:bg-gray-800 transition-colors font-medium"
              >
                Create Path
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="text-center mb-8">
        <p className="text-xs uppercase tracking-[0.3em] text-gray-500 mb-2">Similar Careers Found</p>
        <h2 className="text-3xl font-semibold text-gray-900 mb-3">
          Did you mean one of these?
        </h2>
        <p className="text-gray-600 max-w-xl mx-auto">
          {message || `We found ${matches.length} career paths similar to "${originalQuery}". Select the one that matches your goal.`}
        </p>
      </div>

      {/* Career Options - Card Grid */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {matches.map((match, index) => (
              <button
                key={match._id || index}
                onClick={() => handleCardClick(match.name)}
                onMouseEnter={() => setHoveredIndex(index)}
                onMouseLeave={() => setHoveredIndex(null)}
                className={`text-left p-5 rounded-xl border-2 transition-all duration-200 group cursor-pointer h-full ${
                  hoveredIndex === index 
                    ? 'border-indigo-500 bg-indigo-50/50 shadow-lg scale-[1.02]' 
                    : 'border-slate-100 bg-slate-50 hover:border-slate-200'
                }`}
              >
                <div className="flex flex-col h-full">
                  {/* Career Title */}
                  <h4 className={`text-lg font-semibold transition-colors mb-2 ${
                    hoveredIndex === index ? 'text-indigo-600' : 'text-gray-900'
                  }`}>
                    {match.name}
                  </h4>

                  {/* Match Score */}
                  {match.score && (
                    <div className="mb-3">
                      <span className={`inline-block px-2.5 py-1 text-xs font-medium rounded-full transition-colors ${
                        hoveredIndex === index 
                          ? 'bg-indigo-100 text-indigo-700' 
                          : 'bg-slate-200 text-slate-600'
                      }`}>
                        {(match.score * 100).toFixed(0)}% match
                      </span>
                    </div>
                  )}

                  {/* Reasoning */}
                  {match.reasoning && (
                    <p className="text-sm text-gray-600 leading-relaxed mb-4 line-clamp-2 flex-grow">
                      {match.reasoning}
                    </p>
                  )}

                  {/* Key Skills */}
                  {match.fundamentals && match.fundamentals.length > 0 && (
                    <div className="mt-auto">
                      <div className="flex flex-wrap gap-1.5">
                        {match.fundamentals.slice(0, 3).map((skill, i) => (
                          <span 
                            key={i}
                            className="px-2 py-1 bg-white text-gray-600 text-xs font-medium rounded-lg border border-slate-200"
                          >
                            {skill}
                          </span>
                        ))}
                        {match.fundamentals.length > 3 && (
                          <span className="px-2 py-1 text-xs text-gray-400">
                            +{match.fundamentals.length - 3}
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Divider */}
        <div className="border-t border-slate-100" />

        {/* Create New Option */}
        <div className="p-6">
          <button
            onClick={handleCreateNewClick}
            className="w-full p-4 rounded-xl border-2 border-dashed border-slate-200 hover:border-indigo-400 hover:bg-indigo-50/30 transition-all duration-200 group"
          >
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 rounded-xl bg-slate-100 group-hover:bg-indigo-100 flex items-center justify-center transition-colors">
                <Plus className="w-6 h-6 text-slate-500 group-hover:text-indigo-600 transition-colors" />
              </div>
              <div className="text-left">
                <p className="font-semibold text-gray-800 group-hover:text-indigo-700 transition-colors">
                  None of these? Create a new path
                </p>
                <p className="text-sm text-gray-500">
                  Generate AI-powered roadmap for "{originalQuery}"
                </p>
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* Back Button */}
      <button
        onClick={onCancel}
        className="mt-6 flex items-center gap-2 text-gray-600 hover:text-gray-900 transition-colors font-medium group"
      >
        <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
        Back to career input
      </button>
    </div>
  );
};

export default AmbiguousSelection;
