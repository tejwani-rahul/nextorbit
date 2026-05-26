import { useEffect, useState, useMemo } from 'react';
import { Award, Download, Calendar, Loader2, Share2, Copy, Check, Twitter, Linkedin, FileText as ReportIcon } from 'lucide-react';
import { useDispatch, useSelector } from 'react-redux';
import DashboardNavbar from '../../../components/layout/DashboardNavbar';
import useAuth from '../../../hooks/useAuth';
import apiClient from '../../../api/axios';
import DownloadRoadmapReportButton from '../../career-roadmap/components/DownloadRoadmapReportButton';
import {
  fetchCareerRoadmaps,
  selectCareerRoadmaps,
  selectCareerRoadmapsLoading,
  selectCareerRoadmapsError
} from '../../career-roadmap/store/careerRoadmapSlice';

// Smooth skeleton for certificates
const CertificateSkeleton = () => (
  <div className="bg-white rounded-[24px] shadow-[0_2px_8px_rgba(0,0,0,0.04)] border border-slate-100 overflow-hidden flex flex-col relative h-[420px]">
    <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-slate-100/50 to-transparent z-0" />
    <div className="h-[200px] bg-slate-50 relative z-10" />
    <div className="p-6 flex-1 flex flex-col bg-white relative z-10">
      <div className="h-7 bg- rounded-md w-3/4 mb-4" />
      <div className="space-y-2 mb-7">
        <div className="h-4 bg-white rounded-md w-1/2" />
        <div className="h-4 bg-slate-100 rounded-md w-1/3" />
      </div>
      <div className="flex gap-3 mt-auto">
        <div className="flex-1 h-[52px] bg-slate-100 rounded-[16px]" />
        <div className="w-[52px] h-[52px] flex-shrink-0 bg-slate-100 rounded-[16px]" />
      </div>
    </div>
  </div>
);

// LEVEL_CONFIG colors for certificates
const getLevelColors = (level) => {
  switch(level?.toLowerCase()) {
    case 'beginner':
      return {
        bg: 'bg-[#1A6B4A]',
        border: 'border-[#B8DEC9]',
        text: 'text-[#1A6B4A]',
        badgeBg: 'bg-[#EAF4EE]',
        innerBorder: 'border-[#14543A]'
      };
    case 'intermediate':
      return {
        bg: 'bg-[#1E4DA1]',
        border: 'border-[#BACBF0]',
        text: 'text-[#1E4DA1]',
        badgeBg: 'bg-[#EBF0FA]',
        innerBorder: 'border-[#163A80]'
      };
    case 'advanced':
      return {
        bg: 'bg-[#7A1F3E]',
        border: 'border-[#EDB9CB]',
        text: 'text-[#7A1F3E]',
        badgeBg: 'bg-[#F8EBF0]',
        innerBorder: 'border-[#5E1630]'
      };
    default:
      return {
        bg: 'bg-[#5EC278]',
        border: 'border-[#B8860B]',
        text: 'text-[#1e3a5f]',
        badgeBg: 'bg-[#4A90E2]',
        innerBorder: 'border-[#1e3a5f]'
      };
  }
};

/**
 * CertificatesPage Component
 * 
 * Displays all certificates earned by the user.
 * Allows downloading and sharing certificates for completed courses.
 */
const CertificatesPage = () => {
  const dispatch = useDispatch();
  const { dataLoaded } = useAuth();
  const [certificates, setCertificates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [copiedId, setCopiedId] = useState(null);
  const [shareMenuOpen, setShareMenuOpen] = useState(null);
  const [activeTab, setActiveTab] = useState('certificates');

  const roadmaps = useSelector(selectCareerRoadmaps);
  const reportsLoading = useSelector(selectCareerRoadmapsLoading);
  const reportsError = useSelector(selectCareerRoadmapsError);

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

  useEffect(() => {
    if (!dataLoaded) return;
    dispatch(fetchCareerRoadmaps());
  }, [dataLoaded, dispatch]);

  const handleDownload = async (skillId, skillName, level = null) => {
    try {
      let url = `/certificates/generate/${skillId}`;
      if (level) {
        url += `?level=${level.toLowerCase()}`;
      }

      const response = await apiClient.get(url, {
        responseType: 'blob',
      });

      const blob = new Blob([response.data], { type: 'application/pdf' });
      const urlBlob = window.URL.createObjectURL(blob);
      
      const link = document.createElement('a');
      link.href = urlBlob;
      const fileName = level 
        ? `NextOrbit_${level.charAt(0).toUpperCase() + level.slice(1)}_Certificate_${skillName.replace(/\s+/g, '_')}.pdf`
        : `NextOrbit_Certificate_${skillName.replace(/\s+/g, '_')}.pdf`;
      
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      
      document.body.removeChild(link);
      window.URL.revokeObjectURL(urlBlob);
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

  const formatShortDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const getRoadmapProgress = (roadmap) => {
    const completedUnitsArr = roadmap.completedUnits || [];
    let totalUnits = 0;

    if (roadmap.roadmapData?.domains) {
      roadmap.roadmapData.domains.forEach((domain) => {
        domain.topics?.forEach((topic) => {
          totalUnits += topic.units?.length || 0;
        });
      });
    }

    const percent = totalUnits > 0
      ? Math.round((completedUnitsArr.length / totalUnits) * 100)
      : (roadmap.progress || 0);

    return {
      completed: completedUnitsArr.length,
      total: totalUnits,
      percent: Math.min(100, Math.max(0, percent))
    };
  };

  const reportItems = useMemo(() => {
    if (!Array.isArray(roadmaps)) return [];
    return roadmaps.filter((roadmap) => {
      const progress = getRoadmapProgress(roadmap);
      return progress.percent === 100;
    });
  }, [roadmaps]);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      <DashboardNavbar mobileTitle="Certificates" />

      <main className="flex-1 px-4 sm:px-6 lg:px-8 py-8 lg:py-10 pt-20 lg:pt-10 w-full overflow-x-hidden">
        <div className="max-w-7xl mx-auto w-full">
          {/* Header */}
          <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div>
              <p className="text-xs uppercase tracking-[0.4em] text-gray-500 mb-2">Achievements & Reports</p>
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-slate-900 mb-2">My Certificates & Reports</h1>
              <p className="text-gray-600 mt-2">
                View, download, and share your verified career accomplishments and roadmap progress reports.
              </p>
            </div>

            {!loading && !error && (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 md:px-6 md:py-5 flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-slate-50 flex items-center justify-center shrink-0 border border-slate-100">
                  <Award className="w-6 h-6 text-gray-700" />
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wider text-gray-500 font-medium mb-1">Total Earned</p>
                  <p className="text-2xl font-bold text-gray-900 leading-none">{certificates.length}</p>
                </div>
              </div>
            )}
          </div>

          {/* Slider Tabs */}
          <div className="mb-6 sm:mb-8 flex justify-center sm:justify-start">
            <div className="relative inline-flex p-1 bg-slate-100/80 rounded-xl shadow-inner border border-slate-200 w-full sm:w-auto min-w-[260px] sm:min-w-[280px]">
              <div
                className="absolute top-1 bottom-1 w-[calc(50%-4px)] bg-white rounded-lg shadow-sm border border-slate-200/50 transition-transform duration-300 ease-out"
                style={{
                  transform: activeTab === 'certificates' ? 'translateX(0)' : 'translateX(100%)'
                }}
              />
              <button
                onClick={() => setActiveTab('certificates')}
                className={`relative z-10 flex-1 px-4 sm:px-5 py-2 text-xs sm:text-sm font-semibold transition-colors duration-300 focus:outline-none ${activeTab === 'certificates' ? 'text-indigo-700' : 'text-slate-500 hover:text-slate-700'}`}
              >
                Certificates ({certificates.length})
              </button>
              <button
                onClick={() => setActiveTab('reports')}
                className={`relative z-10 flex-1 px-4 sm:px-5 py-2 text-xs sm:text-sm font-semibold transition-colors duration-300 focus:outline-none ${activeTab === 'reports' ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-700'}`}
              >
                Reports ({reportItems.length})
              </button>
            </div>
          </div>

          {activeTab === 'certificates' && (
            <>
              {/* Loading State */}
              {loading && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  <CertificateSkeleton />
                  <CertificateSkeleton />
                  <CertificateSkeleton />
                </div>
              )}

              {/* Error State */}
              {error && !loading && (
                <div className="bg-red-50 border border-red-100 rounded-2xl p-6 text-center max-w-2xl mx-auto">
                  <p className="text-red-600 font-medium">{error}</p>
                </div>
              )}

              {/* Empty State */}
              {!loading && !error && certificates.length === 0 && (
                <div className="bg-gradient-to-b from-white to-slate-50 rounded-3xl border border-slate-100 p-12 text-center shadow-sm max-w-2xl mx-auto mt-8">
                  <div className="w-20 h-20 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-6 text-3xl">
                    📜
                  </div>
                  <h3 className="text-2xl font-semibold text-gray-900 mb-3">
                    No Certificates Yet
                  </h3>
                  <p className="text-gray-600 max-w-md mx-auto">
                    Complete all levels of your career paths to earn your first certificate!
                  </p>
                </div>
              )}

              {/* Certificates Grid */}
              {!loading && !error && certificates.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {certificates.map((cert) => {
                    const colors = getLevelColors(cert.level);
                    const previewBorder = 'border-[#222]';
                    const previewInnerBorder = 'border-[#444]';

                    return (
                      <div
                        key={cert.id || cert._id || cert.certificateId}
                        className="bg-white rounded-[24px] shadow-[0_2px_8px_rgba(0,0,0,0.04)] border border-slate-100 overflow-visible flex flex-col hover:shadow-[0_8px_24px_rgba(0,0,0,0.08)] transition-all duration-300"
                      >
                  {/* Top Preview Section */}
                  <div className="h-[200px] bg-[#F4F7FB] relative flex items-center justify-center rounded-t-[24px] border-b border-slate-50 overflow-hidden group">
                    {/* Level / Specialization Badge overlaying preview area */}
                    <div className="absolute top-4 right-4 z-10">
                      {!cert.level ? (
                        <span className="text-[13px] font-semibold bg-[#4A90E2] text-white px-4 py-1.5 rounded-full shadow-sm">
                          Specialization
                        </span>
                      ) : (
                        <span className={`text-[13px] font-semibold ${colors.bg} text-white px-4 py-1.5 rounded-full shadow-[0_2px_8px_rgba(0,0,0,0.15)] capitalize`}>
                          {cert.level}
                        </span>
                      )}
                    </div>
                    
                    {/* Miniature Real Certificate Preview */}
                      <div className="w-[180px] h-[120px] bg-white shadow-sm border border-slate-200 rounded-[12px] p-2 flex flex-col relative transform group-hover:scale-105 transition-transform duration-500 overflow-hidden">
                       <div className={`relative bg-[#FFFEF7] w-full h-full border-[1.5px] ${previewBorder} rounded-[2px] flex flex-col items-center justify-center p-1`}>
                        {/* Inner Border (neutral) */}
                        <div className={`absolute inset-[3px] border-[0.5px] ${previewInnerBorder} rounded-[1px]`}></div>
                        {/* Decorative Elements (neutral) */}
                        <div className={`absolute top-[5px] left-[5px] w-2 h-2 border-l-[0.5px] border-t-[0.5px] ${previewBorder}`}></div>
                        <div className={`absolute top-[5px] right-[5px] w-2 h-2 border-r-[0.5px] border-t-[0.5px] ${previewBorder}`}></div>
                        <div className={`absolute bottom-[5px] left-[5px] w-2 h-2 border-l-[0.5px] border-b-[0.5px] ${previewBorder}`}></div>
                        <div className={`absolute bottom-[5px] right-[5px] w-2 h-2 border-r-[0.5px] border-b-[0.5px] ${previewBorder}`}></div>

                        {/* Miniature Content */}
                        <div className="z-10 flex flex-col items-center justify-center text-center w-full h-full pb-1">
                          {/* Orbit Logo Miniature (neutral) */}
                          <div className={`w-[12px] h-[12px] border-[0.5px] ${previewInnerBorder} rounded-full flex items-center justify-center relative mb-[2px]`}>
                            <div className={`w-[3px] h-[3px] bg-[#222] rounded-full`}></div>
                            <div className={`absolute top-[1px] right-0 w-[1px] h-[1px] bg-[#222] rounded-full`}></div>
                          </div>
                          <div className={`text-[6px] font-bold text-[#222] leading-none mb-[1px]`}>NextOrbit</div>
                          {/* Divider (neutral) */}
                          <div className="flex items-center gap-[2px] w-[60%] my-[2px]">
                            <div className="flex-1 h-[0.5px] bg-[#222]"></div>
                            <div className="w-[1.5px] h-[1.5px] bg-[#222] rounded-full"></div>
                            <div className="flex-1 h-[0.5px] bg-[#222]"></div>
                          </div>
                          {/* Title */}
                          <div className="text-[7.5px] font-bold text-[#222] leading-tight mb-[2px] whitespace-nowrap">Certificate of Completion</div>
                          <div className="text-[4px] text-gray-500 leading-tight mb-[3px]">presented to</div>
                          {/* Name Box (neutral) */}
                          <div className={`w-[70%] h-[8px] bg-slate-50 border-[0.5px] ${previewBorder} rounded-[2px] flex items-center justify-center mb-[3px]`}>
                            <div className="h-[2px] w-[50%] bg-[#222] rounded-full opacity-40"></div>
                          </div>
                          {/* Career Path */}
                          <div className="text-[5px] font-bold text-[#222] leading-[6px] px-2 w-[90%] text-center truncate capitalize">
                            {cert.careerPath}
                          </div>
                        </div>
                        {/* Footer details */}
                        <div className="absolute bottom-[8px] w-[75%] flex justify-between items-center px-1">
                          <div className="h-[1px] w-[14px] bg-gray-400 rounded-full"></div>
                          <div className="h-[1px] w-[14px] bg-gray-400 rounded-full"></div>
                        </div>
                       </div>
                    </div>
                  </div>

                  <div className="p-6 flex-1 flex flex-col bg-white rounded-b-[24px]">
                    <h3 className="text-[22px] font-bold text-gray-900 mb-4 capitalize">{cert.careerPath}</h3>

                    <div className="space-y-1 mb-7">
                      <p className="text-[#6B7280] text-[15px]">Issue Date: {formatDate(cert.completionDate)}</p>
                      <p className="text-[#6B7280] text-[15px]">ID: #{cert.certificateId}</p>
                    </div>

                    {/* Actions footer */}
                    <div className="flex gap-3 mt-auto relative border-t-0 p-0">
                      <button
                        onClick={() => handleDownload(cert.skill?._id, cert.careerPath, cert.level)}
                        className={`flex-1 flex items-center justify-center gap-2 px-4 py-[14px] ${colors.bg} text-white rounded-[16px] text-[16px] font-semibold hover:opacity-90 active:scale-[0.98] transition-all shadow-sm`}
                      >
                        Download
                      </button>

                      <div className="relative">
                        <button
                          onClick={() => setShareMenuOpen(shareMenuOpen === cert.certificateId ? null : cert.certificateId)}
                          className="flex items-center justify-center w-[52px] h-[52px] rounded-[16px] bg-white text-gray-500 border border-gray-200 hover:bg-gray-50 transition-colors shadow-sm"
                          title="Share"
                        >
                          <Share2 className="w-[20px] h-[20px]" />
                        </button>

                        {/* Dropdown Menu */}
                        {shareMenuOpen === cert.certificateId && (
                          <div className="absolute right-0 bottom-[calc(100%+8px)] mb-2 w-52 bg-white rounded-2xl shadow-xl border border-slate-100 py-2 z-50 overflow-hidden">
                            <button
                              onClick={() => handleCopyLink(cert.certificateId)}  
                              className="w-full flex items-center gap-3 px-4 py-3 text-[14px] text-gray-700 hover:bg-slate-50 transition-colors"
                            >
                              {copiedId === cert.certificateId ? (
                                <>
                                  <Check className="w-[18px] h-[18px] text-green-600" />
                                  <span className="text-green-700 font-medium">Copied!</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-[18px] h-[18px] text-gray-500" />      
                                  <span>Copy Link</span>
                                </>
                              )}
                            </button>
                            <div className="h-[1px] bg-slate-100 my-0"></div>        
                            <button
                              onClick={() => handleShareTwitter(cert)}
                              className="w-full flex items-center gap-3 px-4 py-3 text-[14px] text-gray-700 hover:bg-slate-50 transition-colors"
                            >
                              <Twitter className="w-[18px] h-[18px] text-gray-500" />       
                              <span>Share on Twitter</span>
                            </button>
                            <button
                              onClick={() => handleShareLinkedIn(cert)}
                              className="w-full flex items-center gap-3 px-4 py-3 text-[14px] text-gray-700 hover:bg-slate-50 transition-colors"
                            >
                              <Linkedin className="w-[18px] h-[18px] text-gray-500" />      
                              <span>Share on LinkedIn</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                    </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

          {activeTab === 'reports' && (
            <>
              {reportsLoading && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  <CertificateSkeleton />
                  <CertificateSkeleton />
                  <CertificateSkeleton />
                </div>
              )}

              {reportsError && !reportsLoading && (
                <div className="bg-red-50 border border-red-100 rounded-2xl p-6 text-center max-w-2xl mx-auto">
                  <p className="text-red-600 font-medium">{reportsError}</p>
                </div>
              )}

              {!reportsLoading && !reportsError && reportItems.length === 0 && (
                <div className="bg-gradient-to-b from-white to-slate-50 rounded-3xl border border-slate-100 p-12 text-center shadow-sm max-w-2xl mx-auto mt-8">
                  <div className="w-20 h-20 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-6">
                    <ReportIcon className="w-8 h-8 text-slate-500" />
                  </div>
                  <h3 className="text-2xl font-semibold text-gray-900 mb-3">
                    No Reports Yet
                  </h3>
                  <p className="text-gray-600 max-w-md mx-auto">
                    Complete a roadmap to unlock your verified progress report.
                  </p>
                </div>
              )}

              {!reportsLoading && !reportsError && reportItems.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                  {reportItems.map((roadmap) => {
                    const progress = getRoadmapProgress(roadmap);
                    return (
                      <div
                        key={roadmap.enrollmentId}
                        className="bg-white rounded-[24px] shadow-[0_2px_8px_rgba(0,0,0,0.04)] border border-slate-100 overflow-visible flex flex-col hover:shadow-[0_8px_24px_rgba(0,0,0,0.08)] transition-all duration-300"
                      >
                        <div className="p-6 border-b border-slate-100">
                          <div className="flex items-center justify-between mb-3">
                            <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center">
                              <ReportIcon className="w-5 h-5 text-emerald-600" />
                            </div>
                            <span className="text-xs font-semibold px-2.5 py-1 rounded-full border border-emerald-200 text-emerald-700 bg-emerald-50">
                              Completed
                            </span>
                          </div>
                          <h3 className="text-lg font-semibold text-slate-900 leading-tight line-clamp-2">
                            {roadmap.careerName || 'Career Roadmap'}
                          </h3>
                          <p className="text-slate-500 text-sm mt-2">
                            Completed on {formatShortDate(roadmap.completedAt || roadmap.lastAccessedAt || roadmap.createdAt || new Date())}
                          </p>
                        </div>
                        <div className="p-6 flex flex-col flex-1">
                          <div className="flex items-center justify-between text-xs text-slate-600 mb-5">
                            <span className="inline-flex items-center gap-1.5 font-medium">
                              <Calendar className="w-3.5 h-3.5" />
                              {progress.completed}/{progress.total} units
                            </span>
                            <span className="inline-flex items-center gap-1.5 font-medium">
                              <Award className="w-3.5 h-3.5" />
                              {progress.percent}%
                            </span>
                          </div>

                          <div className="mt-auto pt-4 border-t border-slate-100 flex items-center justify-between">
                            <span className="text-xs font-semibold text-gray-500">
                              {roadmap.roadmapData?.domains?.length || 0} Domains
                            </span>
                            <DownloadRoadmapReportButton
                              enrollmentId={roadmap.enrollmentId}
                              careerName={roadmap.careerName}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

        </div>
      </main>
    </div>
  );
};

export default CertificatesPage;
