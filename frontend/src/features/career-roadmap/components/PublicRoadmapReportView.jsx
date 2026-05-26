import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { XCircle, Loader2, ArrowLeft, ShieldCheck } from 'lucide-react';
import axios from 'axios';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api';

const PublicRoadmapReportView = () => {
  const { enrollmentId } = useParams();
  const [loading, setLoading] = useState(true);
  const [valid, setValid] = useState(false);
  const [error, setError] = useState('');
  const [report, setReport] = useState(null);

  useEffect(() => {
    const verifyReport = async () => {
      try {
        setLoading(true);
        const { data } = await axios.get(`${API_BASE_URL}/roadmap/report/verify/${enrollmentId}`);

        if (data?.success && data?.valid) {
          setReport(data.report);
          setValid(true);
        } else {
          setValid(false);
          setError('This report reference is invalid.');
        }
      } catch (err) {
        setValid(false);
        setError(err.response?.data?.message || 'Unable to verify this report.');
      } finally {
        setLoading(false);
      }
    };

    if (enrollmentId) {
      verifyReport();
    }
  }, [enrollmentId]);

  const formatDate = (value) => {
    if (!value) return 'N/A';
    return new Date(value).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    });
  };

  const formatStatus = (value) => {
    if (!value) return 'Completed';
    return value.charAt(0).toUpperCase() + value.slice(1);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
        <div className="text-center">
          <Loader2 className="w-11 h-11 animate-spin text-slate-700 mx-auto mb-3" />
          <p className="text-slate-600">Verifying report...</p>
        </div>
      </div>
    );
  }

  if (!valid || !report) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
        <div className="w-full max-w-lg bg-white rounded-2xl border border-red-200 shadow-lg p-8 text-center">
          <XCircle className="w-14 h-14 text-red-500 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-slate-900 mb-2">Invalid Report</h1>
          <p className="text-slate-600 mb-5">{error || 'This report could not be verified.'}</p>
          <p className="text-xs text-slate-500 mb-6">Reference: {enrollmentId}</p>
          <Link
            to="/"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 text-white font-medium hover:bg-slate-800 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to NextOrbit
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-100 py-8 px-4">
      <div className="max-w-4xl mx-auto">
        <div className="bg-white border border-slate-200 shadow-sm rounded-2xl overflow-hidden">
          <div className="px-6 sm:px-10 pt-8 pb-4">
            <div className="flex flex-col items-center text-center">
              <img
                src="/NextOrbit-Logo.png"
                alt="NextOrbit"
                className="h-12 w-auto"
              />
              <p className="mt-3 text-sm font-semibold text-slate-900">NextOrbit</p>
              <h1 className="mt-2 text-2xl sm:text-3xl font-semibold text-slate-800 font-serif">
                Career Roadmap Completion Report
              </h1>
            </div>

            <div className="mt-5 flex items-center justify-center gap-4 text-slate-300">
              <span className="h-px w-28 bg-slate-300" />
              <span className="h-2 w-2 rotate-45 border border-slate-400" />
              <span className="h-px w-28 bg-slate-300" />
            </div>
          </div>

          <div className="px-6 sm:px-10 py-8">
            <div className="border border-slate-200 rounded-xl">
              <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <h2 className="text-sm font-semibold text-slate-800">Official Completion Record</h2>
                <div className="text-xs text-slate-500 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-slate-400" />
                  Verified: {formatDate(report.verifiedAt)}
                </div>
              </div>

              <div className="divide-y divide-slate-200 text-sm sm:text-base">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2 md:gap-4 px-6 py-4">
                  <span className="font-semibold text-slate-600">Full Name</span>
                  <span className="md:col-span-2 text-slate-900">{report.userName}</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2 md:gap-4 px-6 py-4">
                  <span className="font-semibold text-slate-600">Career Interest / Title</span>
                  <span className="md:col-span-2 text-slate-900">{report.careerTitle}</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2 md:gap-4 px-6 py-4">
                  <span className="font-semibold text-slate-600">Completion Status</span>
                  <span className="md:col-span-2 text-slate-900">{formatStatus(report.status)}</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-2 md:gap-4 px-6 py-4">
                  <span className="font-semibold text-slate-600">Completion Date</span>
                  <span className="md:col-span-2 text-slate-900">{formatDate(report.completedAt)}</span>
                </div>
              </div>
            </div>

            <div className="mt-8 border border-slate-200 rounded-xl">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-sm font-semibold uppercase tracking-[0.18em] text-slate-600">Completed Skills</h2>
              </div>
              <div className="px-6 py-5 space-y-6 text-sm sm:text-base">
                {report.fullSkills && Object.keys(report.fullSkills).length > 0 ? (
                  Object.entries(report.fullSkills).map(([category, skills]) => (
                    skills && skills.length > 0 && (
                      <div key={category} className="space-y-2">
                        <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">
                          {category.charAt(0).toUpperCase() + category.slice(1)}
                        </h3>
                        <p className="text-slate-800">
                          <span className="mr-2">&bull;</span>
                          {skills.join(', ')}
                        </p>
                      </div>
                    )
                  ))
                ) : (
                  <span className="text-slate-900">{report.selectedSkills}</span>
                )}
              </div>
            </div>

            <div className="mt-8 pt-4 border-t border-slate-200 text-xs text-slate-500 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <span>Verification reference: {report.enrollmentId}</span>
              <span>Verified on {formatDate(report.verifiedAt)}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PublicRoadmapReportView;
