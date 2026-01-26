import React from 'react';
import { AlertCircle, ChevronRight } from 'lucide-react';

/**
 * AmbiguousSelection Component
 * 
 * Displays a modal when multiple career matches are found,
 * allowing users to select the specific career they intended.
 * 
 * Props:
 * - matches: Array of career objects with { name, score, aliases, reasoning, fundamentals }
 * - originalQuery: The user's original search term
 * - message: Optional message to display
 * - onSelect: Callback function(name) when user selects a career
 * - onCancel: Callback function when user cancels selection
 */
const AmbiguousSelection = ({ 
  matches = [], 
  originalQuery = '',
  message,
  onSelect, 
  onCancel 
}) => {
  
  /**
   * Handle career card click
   * Passes the canonical name to parent for direct API lookup
   */
  const handleCardClick = (careerName) => {
    console.log('🎯 [Disambiguation] User selected:', careerName);
    onSelect(careerName);
  };

  return (
    <div className="max-w-auto mx-auto animate-fadeIn">
      {/* Header - Matching Dashboard Style */}
      <div className="text-center mb-8">
        {/* <div className="w-16 h-16 bg-indigo-100 rounded-full flex items-center justify-center mx-auto mb-4">
          <AlertCircle className="w-8 h-8 text-indigo-600" />
        </div> */}
        <h2 className="text-3xl font-bold text-gray-900 mb-2">
          Did you mean?
        </h2>
        <p className="text-gray-600">
          {message || `We found ${matches.length} careers matching "${originalQuery}". Select the one that best fits your goal:`}
        </p>
      </div>

      {/* Career Options Grid */}
      <div className="bg-white rounded-2xl shadow-xl p-8">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {matches.map((match, index) => (
              <button
                key={match._id || index}
                onClick={() => handleCardClick(match.name)}
                className="text-left p-6 bg-gradient-to-br from-white to-gray-50 border-2 border-gray-200 rounded-xl hover:border-indigo-500 hover:shadow-xl hover:scale-105 transition-all duration-200 group cursor-pointer"
              >
                <div className="space-y-3">
                  {/* Career Title */}
                  <h4 className="text-xl font-bold text-gray-900 group-hover:text-indigo-600 transition-colors">
                    {match.name}
                  </h4>
                  
                  {/* Confidence Score Bar */}
                  {match.score && (
                    <div className="flex items-center space-x-3">
                      <span className="text-xs text-gray-500 font-medium">
                        Confidence:
                      </span>
                      <div className="flex-1 bg-gray-200 rounded-full h-2.5 overflow-hidden">
                        <div 
                          className="bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 h-full transition-all duration-300"
                          style={{ width: `${(match.score * 100).toFixed(0)}%` }}
                        />
                      </div>
                      <span className="text-sm font-bold text-indigo-600">
                        {(match.score * 100).toFixed(0)}%
                      </span>
                    </div>
                  )}

                  {/* Aliases/Also Known As */}
                  {match.aliases && match.aliases.length > 0 && (
                    <div>
                      <p className="text-xs text-gray-500 font-medium mb-1.5">Also known as:</p>
                      <div className="flex flex-wrap gap-1.5">
                        {match.aliases.slice(0, 3).map((alias, i) => (
                          <span 
                            key={i}
                            className="px-2.5 py-1 bg-indigo-50 text-indigo-700 text-xs font-medium rounded-full border border-indigo-200"
                          >
                            {alias}
                          </span>
                        ))}
                        {match.aliases.length > 3 && (
                          <span className="px-2.5 py-1 bg-gray-100 text-gray-600 text-xs font-medium rounded-full border border-gray-300">
                            +{match.aliases.length - 3} more
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Reasoning Preview */}
                  {match.reasoning && (
                    <p className="text-sm text-gray-600 leading-relaxed line-clamp-2">
                      {match.reasoning}
                    </p>
                  )}

                  {/* Key Skills Preview (if available) */}
                  {match.fundamentals && match.fundamentals.length > 0 && (
                    <div>
                      <p className="text-xs text-gray-500 font-medium mb-1.5">Key skills:</p>
                      <div className="flex flex-wrap gap-1.5">
                        {match.fundamentals.slice(0, 3).map((skill, i) => (
                          <span 
                            key={i}
                            className="px-2 py-0.5 bg-gray-100 text-gray-700 text-xs rounded"
                          >
                            {skill}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                
              </button>
            ))}
          </div>

          {/* Footer */}
          <div className="mt-8 pt-6 border-t border-gray-200">
            <button
              onClick={onCancel}
              className="w-full px-4 py-3 text-gray-700 bg-white border-2 border-gray-300 rounded-lg hover:bg-gray-50 hover:border-gray-400 transition-colors font-semibold"
            >
              ← Back to Career Input
            </button>
          </div>
      </div>
    </div>
    
  );
};

export default AmbiguousSelection;
