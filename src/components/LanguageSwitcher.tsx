import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { LANGUAGES } from '../i18n/languages';
import { useI18n } from '../i18n/I18nContext';

interface LanguageSwitcherProps {
  compact?: boolean;
  className?: string;
}

export const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({
  compact = false,
  className = '',
}) => {
  const { lang, meta, dict, setLanguage, isLoadingLocale } = useI18n();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className={`relative inline-block shrink-0 ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${dict.common.selectLanguage}: ${meta.nativeName}`}
        className={`inline-flex items-center gap-1.5 border border-[#D7E1EC] bg-white font-semibold text-[#0B1B2B] hover:border-[#0B4F8A] hover:text-[#0B4F8A] focus:outline-none focus:ring-2 focus:ring-[#0B4F8A]/30 transition-colors cursor-pointer whitespace-nowrap ${
          compact ? 'px-2 py-1.5 text-[11px] rounded-md' : 'px-2.5 sm:px-3 py-2 text-xs rounded-md'
        }`}
      >
        <Globe className={`w-3.5 h-3.5 text-[#0B4F8A] shrink-0 ${isLoadingLocale ? 'animate-spin' : ''}`} />
        <span className="sm:hidden">{meta.shortLabel}</span>
        <span className="hidden sm:inline">{meta.nativeName}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-[#51647A] shrink-0 transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      <div
        role="listbox"
        aria-label={dict.common.selectLanguage}
        aria-hidden={!open}
        className={`absolute right-0 rtl:left-0 rtl:right-auto mt-2 w-64 max-w-[calc(100vw-1.5rem)] rounded-lg border border-[#D7E1EC] bg-white shadow-xl shadow-[#081726]/12 z-50 overflow-hidden origin-top-right rtl:origin-top-left transition-all duration-200 ${
          open
            ? 'opacity-100 translate-y-0 scale-100 pointer-events-auto'
            : 'opacity-0 -translate-y-1.5 scale-95 pointer-events-none'
        }`}
      >
        <div className="px-3.5 py-2.5 bg-[#F6F8FB] border-b border-[#D7E1EC] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#51647A]">
            <Globe className="w-3.5 h-3.5 text-[#0B4F8A]" />
            <span>{dict.common.selectLanguage}</span>
          </div>
          <span className="text-[10px] font-mono text-[#51647A]">{LANGUAGES.length}</span>
        </div>

        <ul className="max-h-[min(70vh,22rem)] overflow-y-auto py-1 divide-y divide-[#EEF3F8]">
          {LANGUAGES.map((item) => {
            const isSelected = item.code === lang;
            return (
              <li key={item.code} role="option" aria-selected={isSelected}>
                <button
                  type="button"
                  onClick={() => {
                    setLanguage(item.code);
                    setOpen(false);
                  }}
                  className={`w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left rtl:text-right transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#EAF3FA] text-[#0B4F8A]'
                      : 'text-[#0B1B2B] hover:bg-[#F6F8FB]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div
                      dir={item.dir}
                      className={`text-sm leading-tight truncate ${
                        isSelected ? 'font-bold text-[#0B4F8A]' : 'font-semibold text-[#0B1B2B]'
                      }`}
                    >
                      {item.nativeName}
                    </div>
                    <div className="text-[11px] text-[#51647A] truncate mt-0.5">
                      {item.englishName}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isSelected ? (
                      <Check className="w-4 h-4 text-[#0B4F8A]" />
                    ) : (
                      <span className="text-[10px] font-mono font-semibold text-[#8A9BB0] uppercase">
                        {item.shortLabel}
                      </span>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
};
