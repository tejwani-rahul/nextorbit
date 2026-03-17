import { Check } from 'lucide-react';

/**
 * Step Progress Indicator
 * Elegant glowing timeline with connected nodes.
 */
const StepProgressIndicator = ({ currentStep }) => {
  const steps = [
    { step: 1, label: 'Career Goal' },
    { step: 2, label: 'Configure Stack' },
    { step: 3, label: 'Review Plan' },
    { step: 4, label: 'Generate' }
  ];

  return (
    <div className="max-w-2xl mx-auto mb-16 mt-8 px-4 sm:px-8">
      <div className="relative px-2 sm:px-6"> {/* Padding ensures track starts at centers */}
        {/* Background track line */}
        <div className="absolute top-1/2 left-6 right-6 sm:left-12 sm:right-12 h-[3px] bg-slate-200 -translate-y-1/2 rounded-full" />

        {/* Active track line - animated */}
        <div
          className="absolute top-1/2 left-6 sm:left-12 h-[3px] bg-indigo-600 -translate-y-1/2 transition-all duration-700 ease-in-out rounded-full shadow-[0_0_10px_rgba(79,70,229,0.5)]"
          style={{ width: `calc((${((currentStep - 1) / (steps.length - 1)) * 100}% - ${((currentStep - 1) / (steps.length - 1)) * (window.innerWidth < 640 ? 3 : 6)}rem))` }}
        />

        {/* Nodes */}
        <div className="flex justify-between relative z-10 w-full px-4 sm:px-0">
          {steps.map((item) => {
            const isCompleted = item.step < currentStep;
            const isCurrent = item.step === currentStep;

            return (
              <div key={item.step} className="flex flex-col items-center justify-center relative group w-8 sm:w-12 cursor-default">
                {/* Node Circle */}
                <div
                  className={`w-8 h-8 sm:w-10 sm:h-10 flex items-center justify-center rounded-full border-[2px] sm:border-[3px] transition-all duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${isCurrent
                      ? 'border-indigo-600 bg-white text-indigo-700 shadow-[0_0_15px_rgba(79,70,229,0.4)] scale-110 sm:scale-[1.15]'
                      : isCompleted
                        ? 'border-indigo-600 bg-indigo-600 text-white hover:shadow-lg'
                        : 'border-slate-300 bg-white text-slate-400'
                    }`}
                >
                  {isCompleted ? (
                    <Check className="w-4 h-4 sm:w-5 sm:h-5 animate-in zoom-in" strokeWidth={3} />
                  ) : (
                    <span className="font-bold text-xs sm:text-sm">{item.step}</span>
                  )}
                </div>

                {/* Text Label - Absolute positioned to prevent layout shift of nodes */}
                <div className="absolute top-10 sm:top-12 left-1/2 -translate-x-1/2 mt-2 w-20 sm:w-32 text-center pointer-events-none">
                  <span
                    className={`text-[10px] leading-tight sm:leading-normal sm:text-sm font-bold tracking-tight sm:tracking-wide transition-colors duration-300 ${isCurrent
                        ? 'text-indigo-900'
                        : isCompleted
                          ? 'text-slate-800 hidden sm:block' // Hide completed labels on mobile to prevent clutter
                          : 'text-slate-400 hidden sm:block' // Hide upcoming labels on mobile
                      }`}
                  >
                    {item.label}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default StepProgressIndicator;
