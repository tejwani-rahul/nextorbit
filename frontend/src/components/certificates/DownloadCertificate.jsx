import { useState, useEffect } from 'react';
import { Award, Download, Lock, CheckCircle, Loader2 } from 'lucide-react';
import apiClient from '../../api/axios';

/**
 * DownloadCertificate Component
 * 
 * Displays a certificate download button for completed skills.
 * Disables the button if user progress is less than 100%.
 * 
 * Props:
 * - skillId: MongoDB ObjectId of the skill
 * - skillName: Name of the skill for display
 * - progress: Current progress percentage (0-100)
 * - compact: Boolean for compact mode (smaller button)
 */
const DownloadCertificate = ({ 
  skillId, 
  skillName = 'Course', 
  progress = 0, 
  compact = false 
}) => {
  const [isDownloading, setIsDownloading] = useState(false);
  const [eligibility, setEligibility] = useState(null);
  const [error, setError] = useState(null);
  const [checkingEligibility, setCheckingEligibility] = useState(true);

  // Check certificate eligibility on mount
  useEffect(() => {
    const checkEligibility = async () => {
      if (!skillId) {
        setCheckingEligibility(false);
        return;
      }

      try {
        setCheckingEligibility(true);
        const { data } = await apiClient.get(`/certificates/check/${skillId}`);
        setEligibility(data);
        setError(null);
      } catch (err) {
        console.error('[Certificate] Eligibility check failed:', err);
        setEligibility({ eligible: false, progress: progress });
      } finally {
        setCheckingEligibility(false);
      }
    };

    checkEligibility();
  }, [skillId, progress]);

  const handleDownload = async () => {
    if (isDownloading || !eligibility?.eligible) return;

    try {
      setIsDownloading(true);
      setError(null);

      // Request PDF with proper response type
      const response = await apiClient.get(`/certificates/generate/${skillId}`, {
        responseType: 'blob',
      });

      // Create blob URL and trigger download
      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      
      // Create temporary link and trigger download
      const link = document.createElement('a');
      link.href = url;
      link.download = `NextOrbit_Certificate_${skillName.replace(/\s+/g, '_')}.pdf`;
      document.body.appendChild(link);
      link.click();
      
      // Cleanup
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);

    } catch (err) {
      console.error('[Certificate] Download failed:', err);
      setError(err.response?.data?.message || 'Failed to download certificate. Please try again.');
    } finally {
      setIsDownloading(false);
    }
  };

  // Show loading state while checking eligibility
  if (checkingEligibility) {
    return (
      <div className={`flex items-center gap-2 ${compact ? 'text-sm' : ''}`}>
        <Loader2 className="w-4 h-4 animate-spin text-gray-400" />
        <span className="text-gray-500">Checking eligibility...</span>
      </div>
    );
  }

  const isEligible = eligibility?.eligible || progress >= 100;
  const currentProgress = eligibility?.progress ?? progress;

  // Compact version for inline use
  if (compact) {
    return (
      <button
        onClick={handleDownload}
        disabled={!isEligible || isDownloading}
        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${
          isEligible
            ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white hover:from-emerald-600 hover:to-teal-600 shadow-sm hover:shadow-md'
            : 'bg-gray-100 text-gray-400 cursor-not-allowed'
        }`}
        title={isEligible ? 'Download Certificate' : `${100 - currentProgress}% more to unlock`}
      >
        {isDownloading ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : isEligible ? (
          <Download className="w-4 h-4" />
        ) : (
          <Lock className="w-4 h-4" />
        )}
        <span>{isDownloading ? 'Generating...' : 'Certificate'}</span>
      </button>
    );
  }

  // Full version with card layout
  return (
    <div className={`rounded-xl border ${isEligible ? 'border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50' : 'border-gray-200 bg-gray-50'} p-5`}>
      <div className="flex items-start gap-4">
        {/* Icon */}
        <div className={`flex-shrink-0 w-12 h-12 rounded-xl flex items-center justify-center ${
          isEligible ? 'bg-gradient-to-br from-emerald-500 to-teal-500' : 'bg-gray-200'
        }`}>
          {isEligible ? (
            <Award className="w-6 h-6 text-white" />
          ) : (
            <Lock className="w-6 h-6 text-gray-400" />
          )}
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0">
          <h3 className={`font-semibold ${isEligible ? 'text-emerald-900' : 'text-gray-700'}`}>
            {isEligible ? 'Certificate Ready!' : 'Certificate Locked'}
          </h3>
          
          <p className={`text-sm mt-1 ${isEligible ? 'text-emerald-700' : 'text-gray-500'}`}>
            {isEligible 
              ? `Congratulations! Download your ${skillName} certificate.`
              : `Complete ${100 - currentProgress}% more to unlock your certificate.`
            }
          </p>

          {/* Progress indicator when not eligible */}
          {!isEligible && (
            <div className="mt-3">
              <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
                <span>Progress</span>
                <span>{currentProgress}%</span>
              </div>
              <div className="h-2 bg-gray-200 rounded-full overflow-hidden">
                <div 
                  className="h-full bg-gradient-to-r from-blue-500 to-indigo-500 transition-all duration-300"
                  style={{ width: `${currentProgress}%` }}
                />
              </div>
            </div>
          )}

          {/* Already issued badge */}
          {eligibility?.alreadyIssued && (
            <div className="flex items-center gap-1.5 mt-2 text-sm text-emerald-600">
              <CheckCircle className="w-4 h-4" />
              <span>Previously issued: {eligibility.certificateId}</span>
            </div>
          )}

          {/* Error message */}
          {error && (
            <p className="mt-2 text-sm text-red-500">{error}</p>
          )}
        </div>

        {/* Download Button */}
        <button
          onClick={handleDownload}
          disabled={!isEligible || isDownloading}
          className={`flex-shrink-0 flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium transition-all ${
            isEligible
              ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white hover:from-emerald-600 hover:to-teal-600 shadow-md hover:shadow-lg transform hover:-translate-y-0.5'
              : 'bg-gray-200 text-gray-400 cursor-not-allowed'
          }`}
        >
          {isDownloading ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Generating...</span>
            </>
          ) : (
            <>
              <Download className="w-5 h-5" />
              <span>Download</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};

export default DownloadCertificate;
