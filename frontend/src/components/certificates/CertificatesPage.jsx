import { useEffect, useState } from 'react';
import { Award, Download, Calendar, ExternalLink, Loader2, FileText, Share2, Copy, Check, Twitter, Linkedin } from 'lucide-react';
import DashboardNavbar from '../dashboard/DashboardNavbar';
import useAuth from '../../hooks/useAuth';
import apiClient from '../../api/axios';

/**
 * CertificatesPage Component
 * 
 * Displays all certificates earned by the user.
 * Allows downloading and sharing certificates for completed courses.
 */
const CertificatesPage = () => {
  const { dataLoaded } = useAuth();
  const [certificates, setCertificates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [shareMenuOpen, setShareMenuOpen] = useState(null);

  useEffect(() => {
    const fetchCertificates = async () => {
      if (!dataLoaded) return;
      
      try {
        setLoading(true);
        const { data } = await apiClient.get('/certificates/my-certificates');
        setCertificates(data.data || []);
        setError(null);
      } catch (err) {
        console.error('[Certificates] Failed to fetch:', err);
        setError(err.response?.data?.message || 'Failed to load certificates');
      } finally {
        setLoading(false);
      }
    };

    fetchCertificates();
  }, [dataLoaded]);

  const handleDownload = async (skillId, skillName) => {
    try {
      const response = await apiClient.get(`/certificates/generate/${skillId}`, {
        responseType: 'blob',
      });

      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      
      const link = document.createElement('a');
      link.href = url;
      link.download = `NextOrbit_Certificate_${skillName.replace(/\s+/g, '_')}.pdf`;
      document.body.appendChild(link);
      link.click();
      
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('[Certificates] Download failed:', err);
      alert(err.response?.data?.message || 'Failed to download certificate');
    }
  };

  const getShareUrl = (certificateId) => {
    return `${window.location.origin}/certificates/verify/${certificateId}`;
  };

  const handleCopyLink = async (certificateId) => {
    const url = getShareUrl(certificateId);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(certificateId);
      setTimeout(() => setCopiedId(null), 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
      // Fallback for older browsers
      const textArea = document.createElement('textarea');
      textArea.value = url;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      setCopiedId(certificateId);
      setTimeout(() => setCopiedId(null), 2000);
    }
    setShareMenuOpen(null);
  };

  const handleShareTwitter = (cert) => {
    const url = getShareUrl(cert.certificateId);
    const text = `I just completed the ${cert.careerPath} career roadmap on NextOrbit! 🎉🚀`;
    window.open(
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
      '_blank'
    );
    setShareMenuOpen(null);
  };

  const handleShareLinkedIn = (cert) => {
    const url = getShareUrl(cert.certificateId);
    const title = `${cert.careerPath} - Certificate of Completion`;
    const summary = `I successfully completed the ${cert.careerPath} career roadmap including all Beginner, Intermediate, and Advanced levels on NextOrbit!`;
    window.open(
      `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
      '_blank'
    );
    setShareMenuOpen(null);
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      <DashboardNavbar mobileTitle="Certificates" />

      <main className="flex-1 px-4 lg:px-6 py-10 pt-20 lg:pt-10">
        <div className="max-w-7xl mx-auto">
          {/* Header */}
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 flex items-center justify-center shadow-lg">
                <Award className="w-6 h-6 text-white" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-gray-900">My Certificates</h1>
                <p className="text-gray-500">
                  Download and share your achievements
                </p>
              </div>
            </div>
          </div>

          {/* Loading State */}
          {loading && (
            <div className="flex items-center justify-center py-20">
              <div className="text-center">
                <Loader2 className="w-12 h-12 animate-spin text-gray-400 mx-auto mb-4" />
                <p className="text-gray-500">Loading your certificates...</p>
              </div>
            </div>
          )}

          {/* Error State */}
          {error && !loading && (
            <div className="bg-white/80 backdrop-blur-xl border border-red-200 rounded-2xl p-6 text-center shadow-xl">
              <p className="text-red-600">{error}</p>
            </div>
          )}

          {/* Empty State */}
          {!loading && !error && certificates.length === 0 && (
            <div className="bg-white/80 backdrop-blur-xl border border-gray-200 rounded-2xl p-12 text-center shadow-xl">
              <div className="w-20 h-20 rounded-2xl bg-gray-100 flex items-center justify-center mx-auto mb-4">
                <FileText className="w-10 h-10 text-gray-400" />
              </div>
              <h3 className="text-xl font-semibold text-gray-900 mb-2">
                No Certificates Yet
              </h3>
              <p className="text-gray-500 max-w-md mx-auto">
                Complete all levels (Beginner, Intermediate, and Advanced) of a skill to earn your certificate!
              </p>
            </div>
          )}

          {/* Certificates Grid */}
          {!loading && !error && certificates.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {certificates.map((cert) => (
                <div
                  key={cert.id}
                  className="bg-white/80 backdrop-blur-xl border border-gray-200 rounded-2xl overflow-hidden shadow-xl hover:shadow-2xl transition-all"
                >
                  {/* Certificate Header - Decorative */}
                  <div className="bg-gradient-to-r from-emerald-500 to-teal-500 p-6 text-white">
                    <div className="flex items-center justify-between mb-4">
                      <Award className="w-8 h-8" />
                      <span className="text-xs font-medium bg-white/20 px-3 py-1 rounded-full">
                        {cert.skill?.icon || '📜'}
                      </span>
                    </div>
                    <h3 className="text-xl font-bold mb-1">{cert.careerPath}</h3>
                    <p className="text-emerald-100 text-sm">Certificate of Completion</p>
                  </div>

                  {/* Certificate Details */}
                  <div className="p-6">
                    <div className="space-y-3 mb-6">
                      <div className="flex items-center gap-2 text-sm text-gray-600">
                        <Calendar className="w-4 h-4" />
                        <span>Completed: {formatDate(cert.completionDate)}</span>
                      </div>
                      <div className="flex items-center gap-2 text-sm text-gray-500">
                        <ExternalLink className="w-4 h-4" />
                        <span className="font-mono text-xs">{cert.certificateId}</span>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex gap-2">
                      {/* Download Button */}
                      <button
                        onClick={() => handleDownload(cert.skill?._id, cert.careerPath)}
                        className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-gradient-to-r from-emerald-500 to-teal-500 text-white rounded-xl font-medium hover:from-emerald-600 hover:to-teal-600 transition-all shadow-md hover:shadow-lg"
                      >
                        <Download className="w-5 h-5" />
                        <span>Download</span>
                      </button>

                      {/* Share Button */}
                      <div className="relative">
                        <button
                          onClick={() => setShareMenuOpen(shareMenuOpen === cert.certificateId ? null : cert.certificateId)}
                          className="flex items-center justify-center gap-2 px-4 py-3 bg-gray-100 text-gray-700 rounded-xl font-medium hover:bg-gray-200 transition-all"
                          title="Share Certificate"
                        >
                          <Share2 className="w-5 h-5" />
                        </button>

                        {/* Share Dropdown Menu */}
                        {shareMenuOpen === cert.certificateId && (
                          <div className="absolute right-0 bottom-full mb-2 w-48 bg-white rounded-xl shadow-xl border border-gray-200 py-2 z-10">
                            <button
                              onClick={() => handleCopyLink(cert.certificateId)}
                              className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition"
                            >
                              {copiedId === cert.certificateId ? (
                                <>
                                  <Check className="w-4 h-4 text-emerald-500" />
                                  <span className="text-emerald-600">Link Copied!</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-4 h-4" />
                                  <span>Copy Link</span>
                                </>
                              )}
                            </button>
                            <button
                              onClick={() => handleShareTwitter(cert)}
                              className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition"
                            >
                              <Twitter className="w-4 h-4 text-sky-500" />
                              <span>Share on Twitter</span>
                            </button>
                            <button
                              onClick={() => handleShareLinkedIn(cert)}
                              className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 transition"
                            >
                              <Linkedin className="w-4 h-4 text-blue-600" />
                              <span>Share on LinkedIn</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Stats Summary */}
          {!loading && !error && certificates.length > 0 && (
            <div className="mt-8 bg-white/80 backdrop-blur-xl border border-gray-200 rounded-2xl p-6 shadow-xl">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-gray-500 text-sm">Total Certificates Earned</p>
                  <p className="text-3xl font-bold text-gray-900">{certificates.length}</p>
                </div>
                <div className="flex items-center gap-2 text-emerald-600">
                  <Award className="w-5 h-5" />
                  <span className="font-medium">Keep learning to earn more!</span>
                </div>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default CertificatesPage;
