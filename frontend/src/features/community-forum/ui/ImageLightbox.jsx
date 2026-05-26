import React, { useState, useEffect, useCallback } from 'react';
import { X, ChevronLeft, ChevronRight } from 'lucide-react';

export default function ImageLightbox({ isOpen, onClose, images = [], initialIndex = 0 }) {
  const [currentIndex, setCurrentIndex] = useState(initialIndex);
  
  useEffect(() => {
    if (isOpen) {
      setCurrentIndex(initialIndex);
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => {
      document.body.style.overflow = 'unset';
    };
  }, [isOpen, initialIndex]);

  const handlePrev = useCallback((e) => {
    e?.stopPropagation();
    if (currentIndex > 0) setCurrentIndex(prev => prev - 1);
  }, [currentIndex]);

  const handleNext = useCallback((e) => {
    e?.stopPropagation();
    if (currentIndex < images.length - 1) setCurrentIndex(prev => prev + 1);
  }, [currentIndex, images.length]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!isOpen) return;
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft') handlePrev();
      if (e.key === 'ArrowRight') handleNext();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, handlePrev, handleNext, onClose]);

  // Swipe logic
  const [touchStart, setTouchStart] = useState(null);
  const [touchEnd, setTouchEnd] = useState(null);
  const minSwipeDistance = 50;

  const onTouchStart = (e) => {
    setTouchEnd(null);
    setTouchStart(e.targetTouches[0].clientX);
  };

  const onTouchMove = (e) => setTouchEnd(e.targetTouches[0].clientX);

  const onTouchEnd = () => {
    if (!touchStart || !touchEnd) return;
    const distance = touchStart - touchEnd;
    const isLeftSwipe = distance > minSwipeDistance;
    const isRightSwipe = distance < -minSwipeDistance;
    if (isLeftSwipe) handleNext(); // Swiping left moves to next image
    if (isRightSwipe) handlePrev(); // Swiping right moves to previous image
  };

  if (!isOpen || images.length === 0) return null;

  return (
    <div 
      className="fixed inset-0 z-[110] flex items-center justify-center bg-black/95 backdrop-blur-md transition-opacity"
      onClick={onClose}
    >
      {/* Top Bar Navigation / Close */}
      <div className="absolute top-4 right-4 z-[120] flex items-center gap-4">
        {images.length > 1 && (
          <span className="text-white/80 font-medium text-sm bg-slate-900/50 px-3 py-1.5 rounded-full border border-white/10">
            {currentIndex + 1} / {images.length}
          </span>
        )}
        <button 
          onClick={(e) => { e.stopPropagation(); onClose(); }}
          className="p-2 bg-slate-900/50 hover:bg-white/20 text-white rounded-full backdrop-blur-md transition-colors border border-white/10"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Main Image Area */}
      <div 
        className="relative w-full h-full flex items-center justify-center p-2 sm:p-12"
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        {/* Previous Button */}
        {images.length > 1 && currentIndex > 0 && (
          <button 
            onClick={handlePrev}
            className="absolute left-4 p-3 bg-slate-900/50 hover:bg-white/20 text-white rounded-full backdrop-blur-md transition-colors z-[120] hidden sm:flex border border-white/10"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}

        {/* Current Image */}
        <img 
          src={images[currentIndex]?.url || images[currentIndex]} 
          alt={`Fullscreen view ${currentIndex + 1}`} 
          className="max-w-full max-h-full object-contain select-none animate-in fade-in zoom-in-95 duration-200 drop-shadow-2xl"
          onClick={(e) => e.stopPropagation()} 
        />

        {/* Next Button */}
        {images.length > 1 && currentIndex < images.length - 1 && (
          <button 
            onClick={handleNext}
            className="absolute right-4 p-3 bg-slate-900/50 hover:bg-white/20 text-white rounded-full backdrop-blur-md transition-colors z-[120] hidden sm:flex border border-white/10"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}
      </div>
    </div>
  );
}
