import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { en } from './locales/en';
import {
  DEFAULT_LANGUAGE,
  LANGUAGE_MAP,
  LANGUAGE_STORAGE_KEY,
  isValidLanguageCode,
} from './languages';
import type { LanguageCode, LanguageMeta, TranslationDict } from './types';
import type { StockStatus } from '../types/pharmacy';

type LocaleLoader = () => Promise<TranslationDict>;

const localeLoaders: Record<Exclude<LanguageCode, 'en'>, LocaleLoader> = {
  hi: () => import('./locales/hi').then((m) => m.hi),
  hinglish: () => import('./locales/hinglish').then((m) => m.hinglish),
  bn: () => import('./locales/bn').then((m) => m.bn),
  mr: () => import('./locales/mr').then((m) => m.mr),
  ta: () => import('./locales/ta').then((m) => m.ta),
  te: () => import('./locales/te').then((m) => m.te),
  gu: () => import('./locales/gu').then((m) => m.gu),
  pa: () => import('./locales/pa').then((m) => m.pa),
  es: () => import('./locales/es').then((m) => m.es),
  fr: () => import('./locales/fr').then((m) => m.fr),
  ar: () => import('./locales/ar').then((m) => m.ar),
  de: () => import('./locales/de').then((m) => m.de),
  zh: () => import('./locales/zh').then((m) => m.zh),
  ja: () => import('./locales/ja').then((m) => m.ja),
};

const localeCache = new Map<LanguageCode, TranslationDict>([['en', en]]);

export function interpolate(
  template: string,
  vars?: Record<string, string | number>
): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, key) =>
    key in vars ? String(vars[key]) : match
  );
}

function getInitialLanguage(): LanguageCode {
  try {
    const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved && isValidLanguageCode(saved)) {
      return saved;
    }
  } catch {
    // Ignore storage access errors (private browsing / iframe restrictions)
  }
  return DEFAULT_LANGUAGE;
}

interface I18nContextValue {
  lang: LanguageCode;
  meta: LanguageMeta;
  dict: TranslationDict;
  isLoadingLocale: boolean;
  setLanguage: (code: LanguageCode) => void;
  formatCategory: (category: string) => string;
  formatStockStatus: (status: StockStatus) => string;
  tr: (template: string, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLang] = useState<LanguageCode>(() => getInitialLanguage());
  const [dict, setDict] = useState<TranslationDict>(() => localeCache.get(lang) || en);
  const [isLoadingLocale, setIsLoadingLocale] = useState<boolean>(false);

  const meta = LANGUAGE_MAP[lang] || LANGUAGE_MAP[DEFAULT_LANGUAGE];

  useEffect(() => {
    document.documentElement.lang = meta.htmlLang;
    document.documentElement.dir = meta.dir;
  }, [meta.htmlLang, meta.dir]);

  useEffect(() => {
    let active = true;
    const cached = localeCache.get(lang);
    if (cached) {
      setDict(cached);
      setIsLoadingLocale(false);
      return () => {
        active = false;
      };
    }

    if (lang === 'en') {
      setDict(en);
      setIsLoadingLocale(false);
      return () => {
        active = false;
      };
    }

    setIsLoadingLocale(true);
    localeLoaders[lang]()
      .then((loaded) => {
        localeCache.set(lang, loaded);
        if (active) {
          setDict(loaded);
          setIsLoadingLocale(false);
        }
      })
      .catch(() => {
        if (active) {
          setDict(en);
          setIsLoadingLocale(false);
        }
      });

    return () => {
      active = false;
    };
  }, [lang]);

  const setLanguage = useCallback((code: LanguageCode) => {
    if (!isValidLanguageCode(code)) return;
    setLang(code);
    try {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, code);
    } catch {
      // Ignore storage write errors
    }
  }, []);

  const formatCategory = useCallback(
    (category: string): string => {
      const table = dict.categories as Record<string, string>;
      return table[category] || category;
    },
    [dict]
  );

  const formatStockStatus = useCallback(
    (status: StockStatus): string => {
      if (status === 'in_stock') return dict.common.inStock;
      if (status === 'low_stock') return dict.common.lowStock;
      return dict.common.outOfStock;
    },
    [dict]
  );

  const tr = useCallback(
    (template: string, vars?: Record<string, string | number>) => interpolate(template, vars),
    []
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      meta,
      dict,
      isLoadingLocale,
      setLanguage,
      formatCategory,
      formatStockStatus,
      tr,
    }),
    [lang, meta, dict, isLoadingLocale, setLanguage, formatCategory, formatStockStatus, tr]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within an I18nProvider');
  }
  return ctx;
}
