import { useState } from 'react';
import { Download, FileText, Loader2 } from 'lucide-react';
import apiClient from '../../api/axios';

/**
 * DownloadRoadmapReportButton
 *
 * Shows a report download button for completed career roadmaps.
 */
const DownloadRoadmapReportButton = ({ enrollmentId, careerName = 'Career_Roadmap', compact = false }) => {
  const [isDownloading, setIsDownloading] = useState(false);
  const [error, setError] = useState('');

  const handleDownload = async (event) => {
    event.stopPropagation();
    if (isDownloading) return;

    try {
      setIsDownloading(true);
      setError('');

      const response = await apiClient.get(`/roadmap/enrollment/${enrollmentId}/report`, {
        responseType: 'blob'
      });

      const blob = new Blob([response.data], { type: 'application/pdf' });
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `NextOrbit_Progress_Report_${careerName.replace(/\s+/g, '_')}.pdf`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('[Roadmap Report] Download failed:', err);
      setError(err.response?.data?.error || 'Failed to download report');
    } finally {
      setIsDownloading(false);
    }
  };

  if (compact) {
    return (
      <div className="flex flex-col items-end gap-1">
        <button
          onClick={handleDownload}
          disabled={isDownloading}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-70 transition-colors"
          title="Download Progress Report"
        >
          {isDownloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
          <span>{isDownloading ? 'Preparing...' : 'Report'}</span>
        </button>
        {error ? <p className="text-[10px] text-red-500">{error}</p> : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1.5">
      <button
        onClick={handleDownload}
        disabled={isDownloading}
        className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-70 transition-colors"
      >
        {isDownloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
        <span>{isDownloading ? 'Generating Report...' : 'Download Report'}</span>
      </button>
      {error ? <p className="text-[10px] text-red-500">{error}</p> : null}
    </div>
  );
};

export default DownloadRoadmapReportButton;
