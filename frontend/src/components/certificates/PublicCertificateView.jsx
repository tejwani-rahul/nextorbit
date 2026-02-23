import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Award, Calendar, CheckCircle, XCircle, Loader2, ExternalLink, ArrowLeft, Download } from 'lucide-react';
import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

/**
 * PublicCertificateView Component
 * 
 * Public page for viewing and verifying certificates.
 * Displays certificate in the same professional design as the PDF.
 * Accessible without authentication via shareable link.
 */
const PublicCertificateView = () => {
  const { certificateId } = useParams();
  const [certificate, setCertificate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [valid, setValid] = useState(false);

  useEffect(() => {
    const verifyCertificate = async () => {
      try {
        setLoading(true);
        const { data } = await axios.get(`${API_BASE_URL}/certificates/verify/${certificateId}`);
        
        if (data.success && data.valid) {
          setCertificate(data.certificate);
          setValid(true);
        } else {
          setValid(false);
          setError('Certificate not found or invalid.');
        }
      } catch (err) {
        console.error('[Certificate Verify] Error:', err);
        setValid(false);
        setError(err.response?.data?.message || 'Failed to verify certificate.');
      } finally {
        setLoading(false);
      }
    };

    if (certificateId) {
      verifyCertificate();
    }
  }, [certificateId]);

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  // Loading state
  if (loading) {
    return (
      <div className="min-h-screen bg-[#FFFEF7] flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-12 h-12 animate-spin text-[#B8860B] mx-auto mb-4" />
          <p className="text-gray-600">Verifying certificate...</p>
        </div>
      </div>
    );
  }

  // Invalid certificate
  if (!valid || error) {
    return (
      <div className="min-h-screen bg-[#FFFEF7] flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-2xl shadow-xl p-8 text-center border-2 border-red-200">
          <div className="w-16 h-16 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4">
            <XCircle className="w-8 h-8 text-red-500" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Invalid Certificate</h1>
          <p className="text-gray-600 mb-6">{error || 'This certificate could not be verified.'}</p>
          <p className="text-sm text-gray-500 mb-6">
            Certificate ID: <span className="font-mono">{certificateId}</span>
          </p>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-6 py-3 bg-[#1e3a5f] text-white rounded-xl hover:bg-[#2d4a6f] transition"
          >
            <ArrowLeft className="w-4 h-4" />
            Go to NextOrbit
          </Link>
        </div>
      </div>
    );
  }

  // Valid certificate display - matching PDF design
  return (
    <div className="min-h-screen bg-[#FFFEF7] py-8 px-4">
      {/* Verification Badge */}
      <div className="flex items-center justify-center gap-2 mb-6">
        <div className="flex items-center gap-2 px-4 py-2 bg-emerald-100 text-emerald-700 rounded-full shadow-md">
          <CheckCircle className="w-5 h-5" />
          <span className="font-medium">Verified Certificate</span>
        </div>
      </div>

      {/* Certificate - PDF Style */}
      <div className="max-w-4xl mx-auto">
        <div 
          className="relative bg-[#FFFEF7] mx-auto shadow-2xl"
          style={{ aspectRatio: '1.414/1', maxWidth: '900px' }}
        >
          {/* Outer Gold Border */}
          <div className="absolute inset-4 border-4 border-[#B8860B] rounded-sm"></div>
          
          {/* Inner Navy Border */}
          <div className="absolute inset-6 border-2 border-[#1e3a5f] rounded-sm"></div>
          
          {/* Decorative Inner Line */}
          <div className="absolute inset-8 border border-[#B8860B] rounded-sm opacity-50"></div>

          {/* Corner Ornaments */}
          <div className="absolute top-10 left-10 w-10 h-10 border-l-2 border-t-2 border-[#B8860B]">
            <div className="absolute -top-1 -left-1 w-2 h-2 rounded-full bg-[#B8860B]"></div>
          </div>
          <div className="absolute top-10 right-10 w-10 h-10 border-r-2 border-t-2 border-[#B8860B]">
            <div className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-[#B8860B]"></div>
          </div>
          <div className="absolute bottom-10 left-10 w-10 h-10 border-l-2 border-b-2 border-[#B8860B]">
            <div className="absolute -bottom-1 -left-1 w-2 h-2 rounded-full bg-[#B8860B]"></div>
          </div>
          <div className="absolute bottom-10 right-10 w-10 h-10 border-r-2 border-b-2 border-[#B8860B]">
            <div className="absolute -bottom-1 -right-1 w-2 h-2 rounded-full bg-[#B8860B]"></div>
          </div>

          {/* Certificate Content */}
          <div className="absolute inset-12 flex flex-col items-center justify-between py-4 text-center">
            
            {/* Logo Section */}
            <div className="flex flex-col items-center">
              {/* Orbit Logo */}
              <div className="relative w-14 h-14 mb-2">
                <div className="absolute inset-0 border-2 border-[#1e3a5f] rounded-full"></div>
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-4 h-4 bg-[#10B981] rounded-full"></div>
                <div className="absolute top-2 right-1 w-2 h-2 bg-[#B8860B] rounded-full"></div>
              </div>
              <h1 className="text-2xl md:text-3xl font-bold text-[#1e3a5f] tracking-wide">NextOrbit</h1>
              <p className="text-xs text-gray-500 mt-1">Your Journey to Excellence</p>
            </div>

            {/* Decorative Divider */}
            <div className="flex items-center gap-4 w-full max-w-md">
              <div className="flex-1 h-px bg-[#B8860B]"></div>
              <div className="w-2 h-2 bg-[#B8860B] rounded-full"></div>
              <div className="flex-1 h-px bg-[#B8860B]"></div>
            </div>

            {/* Main Title */}
            <h2 className="text-3xl md:text-4xl font-bold text-[#1e3a5f]">
              Certificate of Completion
            </h2>

            {/* Subtitle */}
            <p className="text-gray-600">This certificate is proudly presented to</p>

            {/* User Name Box */}
            <div className="px-8 py-3 bg-[#F0FDF4] border border-[#10B981] rounded-lg">
              <h3 className="text-2xl md:text-3xl font-bold text-[#065F46]">
                {certificate.userName}
              </h3>
            </div>

            {/* Achievement Statement */}
            <p className="text-gray-600">
              for successfully completing the comprehensive career roadmap in
            </p>

            {/* Career Path */}
            <div className="flex flex-col items-center">
              <h4 className="text-xl md:text-2xl font-bold text-[#1e3a5f] mb-2">
                {certificate.careerPath}
              </h4>
              {certificate.skill?.category && (
                <span className="px-4 py-1 bg-[#EEF2FF] text-[#4F46E5] text-sm font-semibold rounded-full">
                  {certificate.skill.category.toUpperCase()}
                </span>
              )}
            </div>

            {/* Details Row */}
            <div className="flex items-center gap-8 text-sm">
              <div className="text-center">
                <p className="text-gray-500 mb-1">Date of Completion</p>
                <p className="font-semibold text-gray-900">{formatDate(certificate.completionDate)}</p>
              </div>
              <div className="w-px h-8 bg-gray-300"></div>
              <div className="text-center">
                <p className="text-gray-500 mb-1">Certificate ID</p>
                <p className="font-mono text-xs font-semibold text-gray-900">{certificate.certificateId}</p>
              </div>
            </div>

            {/* Signature Line */}
            <div className="flex flex-col items-center">
              <div className="w-40 h-px bg-gray-400 mb-2"></div>
              <p className="text-xs text-gray-500">Authorized Signature</p>
            </div>

            {/* Achievement Icons */}
            <div className="flex items-center gap-8">
              <div className="w-4 h-4 bg-[#B8860B] rounded-full"></div>
              <div className="relative">
                <div className="w-6 h-6 border-2 border-[#1e3a5f] rounded-full"></div>
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-3 bg-[#10B981] rounded-full"></div>
              </div>
              <div className="w-4 h-4 bg-[#B8860B] rounded-full"></div>
            </div>

            {/* Footer Text */}
            <div className="text-center">
              <p className="text-xs text-gray-500 mb-1">
                This certificate verifies successful completion of all Beginner, Intermediate, and Advanced levels.
              </p>
              <p className="text-xs text-gray-400">
                Verify at: nextorbit.com/certificates/verify/{certificate.certificateId}
              </p>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-center gap-4 mt-8">
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-6 py-3 bg-[#1e3a5f] text-white rounded-xl font-medium hover:bg-[#2d4a6f] transition shadow-lg"
          >
            <ArrowLeft className="w-4 h-4" />
            Explore NextOrbit
          </Link>
        </div>

        {/* Verification Footer */}
        <div className="text-center mt-6">
          <p className="text-sm text-gray-500">
            Issued by <span className="font-semibold text-[#1e3a5f]">NextOrbit</span> • 
            Verified on {formatDate(new Date())}
          </p>
        </div>
      </div>
    </div>
  );
};

export default PublicCertificateView;
