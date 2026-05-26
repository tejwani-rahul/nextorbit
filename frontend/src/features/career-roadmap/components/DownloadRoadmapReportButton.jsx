import { useState } from 'react';
import { Download, FileText, Loader2, Share2, Copy, Check, Twitter, Linkedin } from 'lucide-react';
import apiClient from '../../../api/axios';

/**
 * DownloadRoadmapReportButton
 *
 * Shows a report download button for completed career roadmaps.
 */
const DownloadRoadmapReportButton = ({ enrollmentId, careerName = 'Career_Roadmap', compact = false }) => {
  const [isDownloading, setIsDownloading] = useState(false);
  const [error, setError] = useState('');
  const [shareMenuOpen, setShareMenuOpen] = useState(false);
  const [shareCopied, setShareCopied] = useState(false);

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

  const getShareUrl = () => `${window.location.origin}/roadmap-reports/verify/${enrollmentId}`;

  const handleCopyShareLink = async (event) => {
    event.stopPropagation();
    const url = getShareUrl();
    try {
      await navigator.clipboard.writeText(url);
    } catch (err) {
      const textArea = document.createElement('textarea');
      textArea.value = url;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
    }
    setShareCopied(true);
    setTimeout(() => setShareCopied(false), 2000);
    setShareMenuOpen(false);
  };

  const handleShareTwitter = (event) => {
    event.stopPropagation();
    const url = getShareUrl();
    const text = 'I completed my NextOrbit career roadmap!';
    window.open(
      `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`,
      '_blank'
    );
    setShareMenuOpen(false);
  };

  const handleShareLinkedIn = (event) => {
    event.stopPropagation();
    const url = getShareUrl();
    window.open(
      `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
      '_blank'
    );
    setShareMenuOpen(false);
  };

  if (compact) {
    return (
      <div className="flex flex-col items-end gap-1">
        <div className="flex items-center gap-1">
          <button
            onClick={handleDownload}
            disabled={isDownloading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-70 transition-colors"
            title="Download Progress Report"
          >
            {isDownloading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
            <span>{isDownloading ? 'Preparing...' : 'Report'}</span>
          </button>
          <div className="relative">
            <button
              onClick={(event) => {
                event.stopPropagation();
                setShareMenuOpen((prev) => !prev);
              }}
              className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-white text-slate-500 border border-slate-200 hover:bg-slate-50 transition-colors"
              title="Share report"
            >
              <Share2 className="w-3.5 h-3.5" />
            </button>

            {shareMenuOpen && (
              <div className="absolute right-0 bottom-[calc(100%+6px)] mb-1 w-48 bg-white rounded-xl shadow-xl border border-slate-100 py-2 z-50 overflow-hidden">
                <button
                  onClick={handleCopyShareLink}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-[13px] text-gray-700 hover:bg-slate-50 transition-colors"
                >
                  {shareCopied ? (
                    <>
                      <Check className="w-[16px] h-[16px] text-green-600" />
                      <span className="text-green-700 font-medium">Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-[16px] h-[16px] text-gray-500" />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>
                <div className="h-[1px] bg-slate-100 my-0"></div>
                <button
                  onClick={handleShareTwitter}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-[13px] text-gray-700 hover:bg-slate-50 transition-colors"
                >
                  <Twitter className="w-[16px] h-[16px] text-gray-500" />
                  <span>Share on Twitter</span>
                </button>
                <button
                  onClick={handleShareLinkedIn}
                  className="w-full flex items-center gap-3 px-4 py-2.5 text-[13px] text-gray-700 hover:bg-slate-50 transition-colors"
                >
                  <Linkedin className="w-[16px] h-[16px] text-gray-500" />
                  <span>Share on LinkedIn</span>
                </button>
              </div>
            )}
          </div>
        </div>
        {error ? <p className="text-[10px] text-red-500">{error}</p> : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex items-center gap-2">
        <button
          onClick={handleDownload}
          disabled={isDownloading}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold bg-slate-900 text-white hover:bg-slate-800 disabled:opacity-70 transition-colors"
        >
          {isDownloading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
          <span>{isDownloading ? 'Generating Report...' : 'Download Report'}</span>
        </button>
        <div className="relative">
          <button
            onClick={(event) => {
              event.stopPropagation();
              setShareMenuOpen((prev) => !prev);
            }}
            className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white text-slate-500 border border-slate-200 hover:bg-slate-50 transition-colors"
            title="Share report"
          >
            <Share2 className="w-4 h-4" />
          </button>

          {shareMenuOpen && (
            <div className="absolute right-0 bottom-[calc(100%+8px)] mb-2 w-52 bg-white rounded-2xl shadow-xl border border-slate-100 py-2 z-50 overflow-hidden">
              <button
                onClick={handleCopyShareLink}
                className="w-full flex items-center gap-3 px-4 py-3 text-[14px] text-gray-700 hover:bg-slate-50 transition-colors"
              >
                {shareCopied ? (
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
                onClick={handleShareTwitter}
                className="w-full flex items-center gap-3 px-4 py-3 text-[14px] text-gray-700 hover:bg-slate-50 transition-colors"
              >
                <Twitter className="w-[18px] h-[18px] text-gray-500" />
                <span>Share on Twitter</span>
              </button>
              <button
                onClick={handleShareLinkedIn}
                className="w-full flex items-center gap-3 px-4 py-3 text-[14px] text-gray-700 hover:bg-slate-50 transition-colors"
              >
                <Linkedin className="w-[18px] h-[18px] text-gray-500" />
                <span>Share on LinkedIn</span>
              </button>
            </div>
          )}
        </div>
      </div>
      {error ? <p className="text-[10px] text-red-500">{error}</p> : null}
    </div>
  );
};

export default DownloadRoadmapReportButton;
