import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Award, ChevronRight, Loader2 } from 'lucide-react';
import apiClient from '../../api/axios';
import useAuth from '../../hooks/useAuth';

const RecentCertificates = () => {
  const { dataLoaded } = useAuth();
  const navigate = useNavigate();
  const [certificates, setCertificates] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchCertificates = async () => {
      if (!dataLoaded) return;
      try {
        setLoading(true);
        const { data } = await apiClient.get('/certificates/my-certificates');
        if (data.success) {
          // Get the latest 2 certificates
          const sorted = (data.data || []).sort(
            (a, b) => new Date(b.completionDate) - new Date(a.completionDate)
          );
          setCertificates(sorted.slice(0, 2));
        }
      } catch (err) {
        console.error('[Dashboard] Failed to fetch certificates:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchCertificates();
  }, [dataLoaded]);

  // LEVEL_CONFIG colors for badges and icons
  const getLevelBadgeStyles = (level) => {
    switch (level?.toLowerCase()) {
      case 'beginner': return 'text-[#1A6B4A] bg-[#EAF4EE] border border-[#B8DEC9]';
      case 'intermediate': return 'text-[#1E4DA1] bg-[#EBF0FA] border border-[#BACBF0]';
      case 'advanced': return 'text-[#7A1F3E] bg-[#F8EBF0] border border-[#EDB9CB]';
      default: return 'text-emerald-600 bg-emerald-50 border border-emerald-100';
    }
  };

  const getLevelIconStyles = (level) => {
    switch (level?.toLowerCase()) {
      case 'beginner': return 'text-[#1A6B4A] bg-[#B8DEC9]';
      case 'intermediate': return 'text-[#1E4DA1] bg-[#BACBF0]';
      case 'advanced': return 'text-[#7A1F3E] bg-[#EDB9CB]';
      default: return 'text-emerald-600 bg-emerald-100';
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6 relative overflow-hidden h-56">
        <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.5s_infinite] bg-gradient-to-r from-transparent via-slate-100/50 to-transparent" />
        <div className="w-1/4 h-4 bg-slate-100 rounded-md mb-2 block" />
        <div className="w-1/3 h-6 bg-slate-100 rounded-md mb-6 block" />
        <div className="w-full h-24 bg-slate-50 rounded-xl block" />
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl shadow-sm border border-slate-100 p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-xs uppercase tracking-[0.2em] font-semibold text-emerald-500">Achievements</p>
          <h4 className="text-lg font-bold text-slate-800 mt-1">Certificates</h4>
        </div>
        {certificates.length > 0 && (
          <button
            onClick={() => navigate('/certificates')}
            className="text-sm font-medium text-slate-500 hover:text-emerald-600 transition-colors flex items-center"
          >
            View all
            <ChevronRight className="w-4 h-4 ml-1" />
          </button>
        )}
      </div>

      <div className="flex-1 flex flex-col justify-center">
        {certificates.length === 0 ? (
          <div className="bg-slate-50 border border-slate-100 rounded-xl p-6 text-center">
            <Award className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-sm text-slate-500">
              Complete all levels of a skill to earn your first certificate!
            </p>
          </div>
        ) : (
          <div className="space-y-3 mt-2">
            {certificates.map((cert) => (
              <div
                key={cert.id || cert.certificateId}
                className="group flex items-center justify-between p-4 rounded-xl border border-slate-100 hover:border-slate-300 hover:bg-slate-50 transition-all cursor-pointer shadow-sm hover:shadow-md"
                onClick={() => navigate('/certificates')}
              >
                <div className="flex items-center gap-3 overflow-hidden">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${getLevelIconStyles(cert.level)}`}>
                    <Award className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h5 className="text-[15px] font-semibold text-slate-800 transition-colors truncate">
                      {cert.careerPath}
                    </h5>
                    <div className="flex items-center gap-2 mt-0.5">
                      <p className="text-xs text-slate-500 whitespace-nowrap">
                        {new Date(cert.completionDate).toLocaleDateString('en-US', {
                          month: 'short',
                          year: 'numeric'
                        })}
                      </p>
                      {cert.level && (
                        <>
                          <span className="w-1 h-1 rounded-full bg-slate-300"></span>
                          <span className={`text-[11px] font-medium uppercase tracking-wide px-1.5 py-0.5 rounded ${getLevelBadgeStyles(cert.level)}`}>
                            {cert.level}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                <div className="ml-2 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                  <span className="bg-white text-slate-500 hover:text-slate-700 p-1.5 rounded-full shadow-sm flex items-center justify-center">
                    <ChevronRight className="w-3 h-3" />
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default RecentCertificates;
