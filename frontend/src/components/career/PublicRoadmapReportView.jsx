import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { CheckCircle, XCircle, Loader2, ArrowLeft, ShieldCheck } from 'lucide-react';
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
    <div className="min-h-screen bg-slate-50 py-10 px-4">
      <div className="max-w-3xl mx-auto">
        <div className="flex justify-center mb-6">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-100 text-emerald-700 border border-emerald-200">
            <CheckCircle className="w-4 h-4" />
            Verified Report
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-3xl shadow-xl p-8 md:p-10">
          <div className="text-center mb-8">
            <ShieldCheck className="w-10 h-10 text-slate-700 mx-auto mb-3" />
            <h1 className="text-3xl font-bold text-slate-900">NextOrbit</h1>
            <p className="text-slate-600 mt-1">Career Roadmap Report Verification</p>
          </div>

          <div className="space-y-4 text-sm md:text-base">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 md:gap-4 border-b border-slate-100 pb-3">
              <span className="font-semibold text-slate-600">Full Name</span>
              <span className="md:col-span-2 text-slate-900">{report.userName}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 md:gap-4 border-b border-slate-100 pb-3">
              <span className="font-semibold text-slate-600">Career Title</span>
              <span className="md:col-span-2 text-slate-900">{report.careerTitle}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 md:gap-4 border-b border-slate-100 pb-3">
              <span className="font-semibold text-slate-600">Selected Domain</span>
              <span className="md:col-span-2 text-slate-900">{report.selectedDomain}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 md:gap-4 border-b border-slate-100 pb-3">
              <span className="font-semibold text-slate-600">Completed Skills</span>
              <span className="md:col-span-2 text-slate-900">{report.selectedSkills}</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 md:gap-4 border-b border-slate-100 pb-3">
              <span className="font-semibold text-slate-600">Status</span>
              <span className="md:col-span-2 text-emerald-700 font-semibold">{report.status} ({report.progress}%)</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2 md:gap-4">
              <span className="font-semibold text-slate-600">Completion Date</span>
              <span className="md:col-span-2 text-slate-900">{formatDate(report.completedAt)}</span>
            </div>
          </div>

          <div className="mt-8 pt-5 border-t border-slate-100 text-center text-xs text-slate-500">
            Verified on {formatDate(report.verifiedAt)} • Ref {report.enrollmentId}
          </div>
        </div>
      </div>
    </div>
  );
};

export default PublicRoadmapReportView;
