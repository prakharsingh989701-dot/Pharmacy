import type { LanguageCode, LanguageMeta } from './types';

export const DEFAULT_LANGUAGE: LanguageCode = 'en';
export const LANGUAGE_STORAGE_KEY = 'arogya_lang_v1';

export const LANGUAGES: LanguageMeta[] = [
  { code: 'en', nativeName: 'English', englishName: 'English', shortLabel: 'EN', htmlLang: 'en-IN', dir: 'ltr' },
  { code: 'hi', nativeName: 'हिन्दी', englishName: 'Hindi', shortLabel: 'हिं', htmlLang: 'hi-IN', dir: 'ltr' },
  { code: 'hinglish', nativeName: 'Hinglish', englishName: 'Hindi in Latin', shortLabel: 'HI-EN', htmlLang: 'en-IN', dir: 'ltr' },
  { code: 'bn', nativeName: 'বাংলা', englishName: 'Bengali', shortLabel: 'বাং', htmlLang: 'bn-IN', dir: 'ltr' },
  { code: 'mr', nativeName: 'मराठी', englishName: 'Marathi', shortLabel: 'मरा', htmlLang: 'mr-IN', dir: 'ltr' },
  { code: 'ta', nativeName: 'தமிழ்', englishName: 'Tamil', shortLabel: 'தமி', htmlLang: 'ta-IN', dir: 'ltr' },
  { code: 'te', nativeName: 'తెలుగు', englishName: 'Telugu', shortLabel: 'తెలు', htmlLang: 'te-IN', dir: 'ltr' },
  { code: 'gu', nativeName: 'ગુજરાતી', englishName: 'Gujarati', shortLabel: 'ગુજ', htmlLang: 'gu-IN', dir: 'ltr' },
  { code: 'pa', nativeName: 'ਪੰਜਾਬੀ', englishName: 'Punjabi', shortLabel: 'ਪੰਜ', htmlLang: 'pa-IN', dir: 'ltr' },
  { code: 'es', nativeName: 'Español', englishName: 'Spanish', shortLabel: 'ES', htmlLang: 'es', dir: 'ltr' },
  { code: 'fr', nativeName: 'Français', englishName: 'French', shortLabel: 'FR', htmlLang: 'fr', dir: 'ltr' },
  { code: 'ar', nativeName: 'العربية', englishName: 'Arabic', shortLabel: 'ع', htmlLang: 'ar', dir: 'rtl' },
  { code: 'de', nativeName: 'Deutsch', englishName: 'German', shortLabel: 'DE', htmlLang: 'de', dir: 'ltr' },
  { code: 'zh', nativeName: '中文', englishName: 'Chinese', shortLabel: '中', htmlLang: 'zh-CN', dir: 'ltr' },
  { code: 'ja', nativeName: '日本語', englishName: 'Japanese', shortLabel: '日', htmlLang: 'ja', dir: 'ltr' },
];

export const LANGUAGE_MAP: Record<LanguageCode, LanguageMeta> = LANGUAGES.reduce(
  (acc, item) => {
    acc[item.code] = item;
    return acc;
  },
  {} as Record<LanguageCode, LanguageMeta>
);

export function isValidLanguageCode(value: string | null | undefined): value is LanguageCode {
  return Boolean(value && value in LANGUAGE_MAP);
}
