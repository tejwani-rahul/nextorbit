import { AlertTriangle, CheckCircle2 } from 'lucide-react';

// ─── Status badge chip ────────────────────────────────────────────────────────

const StatusBadge = ({ status, progressPercent, badge, colorScheme }) => {
  if (status === 'failed') {
    return (
      <span className="flex items-center gap-1 bg-red-100 text-red-700 px-1.5 py-0.5 rounded-md font-bold text-[10px] flex-shrink-0">
        <AlertTriangle className="w-3 h-3" /> FAILED
      </span>
    );
  }
  if (status === 'completed') {
    return (
      <span className="flex items-center gap-1 bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded-md font-bold text-[10px] flex-shrink-0">
        <CheckCircle2 className="w-3 h-3" /> DONE
      </span>
    );
  }
  // generating — show numeric % for roadmap, phase badge for skill
  if (progressPercent != null) {
    return (
      <span className="tabular-nums font-bold px-1.5 py-0.5 rounded-md text-[10px] flex-shrink-0 bg-indigo-100 text-indigo-700">
        {progressPercent}%
      </span>
    );
  }
  if (badge) {
    return (
      <span className="tabular-nums font-bold px-1.5 py-0.5 rounded-md text-[10px] flex-shrink-0 bg-emerald-100 text-emerald-700">
        {badge}
      </span>
    );
  }
  // Fallback for early generating state before any progress data arrives
  const fallbackColor = colorScheme === 'emerald'
    ? 'bg-emerald-100 text-emerald-700'
    : 'bg-indigo-100 text-indigo-700';
  return (
    <span className={`tabular-nums font-bold px-1.5 py-0.5 rounded-md text-[10px] flex-shrink-0 ${fallbackColor}`}>
      ...
    </span>
  );
};

// ─── Progress bar ─────────────────────────────────────────────────────────────
// sizeVariant controls bar height: 'sidebar' → h-1.5, 'mobile' → h-1
// colorScheme controls indeterminate bar color: 'indigo' | 'emerald'
// status and progressPercent control bar content

const ProgressBar = ({ status, progressPercent, colorScheme, sizeVariant }) => {
  const h = sizeVariant === 'sidebar' ? 'h-1.5' : 'h-1';

  if (status === 'failed') {
    return <div className={`${h} w-full rounded-full bg-red-200 mt-1`} />;
  }
  if (status === 'completed') {
    return <div className={`${h} w-full rounded-full bg-emerald-400 mt-1`} />;
  }
  if (progressPercent != null) {
    // Determinate progress (roadmap builder phase)
    return (
      <div className={`${h} w-full rounded-full overflow-hidden mt-1 bg-indigo-100`}>
        <div
          className="h-full bg-indigo-600 rounded-full transition-all duration-500"
          style={{ width: `${progressPercent}%` }}
        />
      </div>
    );
  }
  // Indeterminate — used for skill generation and early roadmap phases
  const trackColor = colorScheme === 'emerald' ? 'bg-emerald-100' : 'bg-indigo-100';
  const barColor = colorScheme === 'emerald' ? 'bg-emerald-500' : 'bg-indigo-500';
  return (
    <div className={`${h} w-full rounded-full overflow-hidden mt-1 ${trackColor}`}>
      <div className={`h-full w-1/3 ${barColor} rounded-full animate-[slide-right_1.5s_ease-in-out_infinite_alternate]`} />
    </div>
  );
};

// ─── Collapsed dot (sidebar icon mode) ───────────────────────────────────────

/**
 * Renders the small icon button shown when the sidebar is collapsed.
 */
export const GenerationTrackerDot = ({ tracker, colorScheme, ariaLabel }) => {
  const { status, onNavigate } = tracker;
  const isFailed = status === 'failed';
  const isCompleted = status === 'completed';

  const bgClass = isFailed
    ? 'bg-red-50 border-red-200'
    : isCompleted
    ? 'bg-emerald-50 border-emerald-200'
    : colorScheme === 'emerald'
    ? 'bg-emerald-50 border-emerald-100'
    : 'bg-indigo-50 border-indigo-100';

  return (
    <button
      type="button"
      onClick={onNavigate}
      className={`flex items-center justify-center p-2 rounded-2xl border ${bgClass}`}
      aria-label={ariaLabel}
    >
      {isFailed ? (
        <AlertTriangle className="h-3.5 w-3.5 text-red-600 flex-shrink-0" />
      ) : isCompleted ? (
        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 flex-shrink-0" />
      ) : (
        <span
          className={`h-2 w-2 rounded-full flex-shrink-0 animate-pulse ${
            colorScheme === 'emerald' ? 'bg-emerald-600' : 'bg-indigo-600'
          }`}
        />
      )}
    </button>
  );
};

// ─── Main card ────────────────────────────────────────────────────────────────

/**
 * GenerationTrackerCard
 *
 * A single clickable card that shows the live status of one generation job
 * (roadmap or skill). Shared across mobile header and sidebar (expanded).
 *
 * Props:
 *   tracker     – one entry from useGenerationTracking() (roadmap | skill)
 *   colorScheme – 'indigo' | 'emerald'  — controls colors for generating state
 *   variant     – 'mobile' | 'sidebar'  — controls size/padding
 */
const GenerationTrackerCard = ({ tracker, colorScheme = 'indigo', variant = 'sidebar' }) => {
  const {
    status,
    isGenerating,
    isCompleted,
    isFailed,
    label,
    progressPercent,
    progressLabel,
    phaseLabel,
    badge,
    onNavigate,
    onDismiss,
  } = tracker;

  // ── Card border/bg based on status and scheme ──
  const cardClass = (() => {
    if (isFailed)    return 'border-red-200 bg-red-50/60 hover:bg-red-50 focus-visible:ring-red-300';
    if (isCompleted) return 'border-emerald-200 bg-emerald-50/60 hover:bg-emerald-50 focus-visible:ring-emerald-300';
    if (colorScheme === 'emerald') return 'border-emerald-100 bg-white/90 hover:bg-white focus-visible:ring-emerald-300';
    return 'border-indigo-100 bg-white/90 hover:bg-white focus-visible:ring-indigo-300';
  })();

  const rounded = variant === 'sidebar' ? 'rounded-2xl' : 'rounded-xl';
  const padding = variant === 'sidebar' ? 'px-3 py-2.5' : 'px-3 py-2';

  // ── Label color ──
  const labelColor = isFailed
    ? 'text-red-900'
    : isCompleted
    ? 'text-emerald-900'
    : colorScheme === 'emerald'
    ? 'text-emerald-900'
    : 'text-indigo-900';

  // ── Footer hint text ──
  const hintText = isFailed
    ? 'Click to view error details'
    : isCompleted
    ? 'Click to view result'
    : progressLabel || phaseLabel || (colorScheme === 'emerald' ? 'Generating skill path…' : 'Generating roadmap…');

  const hintColor = isFailed
    ? 'text-red-600/80'
    : isCompleted
    ? 'text-emerald-600/80'
    : colorScheme === 'emerald'
    ? 'text-emerald-700/80'
    : 'text-indigo-600/80';

  return (
    <button
      type="button"
      onClick={onNavigate}
      className={`w-full ${rounded} border ${padding} text-left shadow-sm transition focus-visible:outline-none focus-visible:ring-2 ${cardClass}`}
      aria-label={`${isFailed ? 'Failed' : isCompleted ? 'Completed' : 'In progress'}: ${label}`}
    >
      {/* Top row: name + status badge */}
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className={`font-semibold truncate ${variant === 'sidebar' ? 'text-xs' : 'text-[10px]'} ${labelColor}`}>
          {label}
        </span>
        <StatusBadge
          status={status}
          progressPercent={isGenerating ? progressPercent : null}
          badge={isGenerating ? badge : null}
          colorScheme={colorScheme}
        />
      </div>

      {/* Progress bar — sizeVariant and colorScheme are separate concerns */}
      <ProgressBar
        status={status}
        progressPercent={isGenerating ? progressPercent : null}
        colorScheme={colorScheme}
        sizeVariant={variant}
      />

      {/* Footer: hint + dismiss */}
      <div className={`mt-1.5 text-[10px] font-medium flex items-center justify-between ${hintColor}`}>
        <span className="truncate">{hintText}</span>
        {(isFailed || isCompleted) && (
          <span
            role="button"
            tabIndex={0}
            onClick={onDismiss}
            onKeyDown={(e) => e.key === 'Enter' && onDismiss(e)}
            className="ml-1 underline opacity-60 hover:opacity-100 cursor-pointer flex-shrink-0 text-[10px]"
          >
            dismiss
          </span>
        )}
      </div>
    </button>
  );
};

export default GenerationTrackerCard;
