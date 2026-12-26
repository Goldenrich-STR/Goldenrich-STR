import React, { useState, useRef, useEffect } from 'react';
import { Smartphone, Download, ChevronLeft, ChevronRight } from 'lucide-react';
import { PLAY_STORE_URL, APP_STORE_URL, qrCodeFor } from '../../lib/appLinks';

// The card shows iPhone first and Android next. Swipe, tap the arrows or the tabs to move between them.
const STORES = [
  { key: 'ios', tab: 'iPhone', title: 'X-Space360 for iPhone', url: APP_STORE_URL, button: 'Download on App Store' },
  { key: 'android', tab: 'Android', title: 'X-Space360 for Android', url: PLAY_STORE_URL, button: 'Get it on Google Play' },
];

export default function DownloadAppButton({ isNavScrolled = false, className = '' }) {
  const [isOpen, setIsOpen] = useState(false);
  const [slide, setSlide] = useState(0);
  const dropdownRef = useRef(null);
  const touchStartX = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const go = (next) => setSlide(Math.max(0, Math.min(STORES.length - 1, next)));

  const open = () => {
    setSlide(0); // iPhone first, then Android
    setIsOpen(true);
  };

  const onTouchStart = (e) => { touchStartX.current = e.touches[0].clientX; };
  const onTouchEnd = (e) => {
    if (touchStartX.current === null) return;
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) < 40) return;
    go(dx < 0 ? slide + 1 : slide - 1);
  };

  return (
    <div className={`relative inline-block ${className}`} ref={dropdownRef}>
      {/* Download App Trigger Button with APP badge */}
      <div className="relative inline-block">
        <button
          type="button"
          onClick={() => (isOpen ? setIsOpen(false) : open())}
          onMouseEnter={() => { if (!isOpen) open(); }}
          className={`flex items-center gap-2 rounded-full px-5 py-2.5 transition font-sans font-semibold text-[15px] md:text-[16px] tracking-tight shadow-sm border cursor-pointer ${
            isNavScrolled
              ? 'border-gray-300 text-charcoal bg-white hover:bg-gray-50 hover:border-gray-400'
              : 'border-white/40 text-white bg-white/10 backdrop-blur-md hover:bg-white/20'
          }`}
          aria-label="Download X-Space360 App"
        >
          <Smartphone className="w-4 h-4 shrink-0" />
          <span className="whitespace-nowrap">Download App</span>
        </button>

        <span className="absolute -top-2 -right-1 bg-[#FF4F6D] text-white text-[9px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-wider shadow-md pointer-events-none animate-pulse">
          APP
        </span>
      </div>

      {isOpen && (
        <div
          onMouseLeave={() => setIsOpen(false)}
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
          className="absolute right-0 top-full mt-3 w-80 bg-white rounded-3xl p-5 shadow-[0_20px_50px_rgba(15,23,42,0.2)] border border-gray-150 z-50 text-left animate-fade-in"
          data-testid="download-app-card"
        >
          <div className="absolute -top-2 right-10 w-4 h-4 bg-white rotate-45 border-t border-l border-gray-150" />

          {/* iPhone | Android tabs */}
          <div className="relative z-10 mb-4 flex items-center gap-2">
            <button type="button" onClick={() => go(slide - 1)} disabled={slide === 0} aria-label="Previous" className="grid h-7 w-7 place-items-center rounded-full border border-gray-200 text-charcoal disabled:opacity-30">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="flex flex-1 rounded-full bg-gray-100 p-0.5">
              {STORES.map((store, index) => (
                <button
                  key={store.key}
                  type="button"
                  onClick={() => go(index)}
                  className={`flex-1 rounded-full px-3 py-1 text-[11px] font-bold transition ${slide === index ? 'bg-white text-charcoal shadow-sm' : 'text-gray-500'}`}
                >
                  {store.tab}
                </button>
              ))}
            </div>
            <button type="button" onClick={() => go(slide + 1)} disabled={slide === STORES.length - 1} aria-label="Next" className="grid h-7 w-7 place-items-center rounded-full border border-gray-200 text-charcoal disabled:opacity-30">
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {/* Slides */}
          <div className="relative z-10 overflow-hidden">
            <div className="flex transition-transform duration-300 ease-out" style={{ transform: `translateX(-${slide * 100}%)` }}>
              {STORES.map((store) => (
                <div key={store.key} className="flex w-full shrink-0 items-start gap-4" aria-hidden={STORES[slide].key !== store.key}>
                  <div className="bg-gray-50 p-2 rounded-2xl border border-gray-100 shrink-0 flex flex-col items-center justify-center">
                    <img
                      src={qrCodeFor(store.url)}
                      alt={`Scan to download X-Space360 for ${store.tab}`}
                      className="w-24 h-24 object-contain rounded-xl"
                      loading="lazy"
                    />
                    <span className="text-[9px] font-bold text-gray-400 uppercase tracking-widest mt-1">Scan QR</span>
                  </div>
                  <div className="flex-1 flex flex-col justify-between h-full py-0.5">
                    <div>
                      <h4 className="text-[15px] font-extrabold text-charcoal leading-tight tracking-tight">{store.title}</h4>
                      <p className="text-xs text-charcoal-muted font-medium mt-1 leading-snug">
                        Early access to luxury villas, venues & workspaces.
                      </p>
                    </div>
                    <a
                      href={store.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      tabIndex={STORES[slide].key === store.key ? 0 : -1}
                      onClick={() => setIsOpen(false)}
                      className="mt-3 inline-flex items-center justify-center gap-2 bg-[#1A1A1A] hover:bg-black text-white text-[11px] font-bold px-3 py-2.5 rounded-full transition-all duration-200 shadow-md active:scale-95 group w-full text-center"
                    >
                      <Download className="w-3.5 h-3.5 group-hover:translate-y-0.5 transition-transform" />
                      <span>{store.button}</span>
                    </a>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* dots */}
          <div className="relative z-10 mt-3 flex justify-center gap-1.5">
            {STORES.map((store, index) => (
              <span key={store.key} className={`h-1.5 rounded-full transition-all ${slide === index ? 'w-4 bg-charcoal' : 'w-1.5 bg-gray-300'}`} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
