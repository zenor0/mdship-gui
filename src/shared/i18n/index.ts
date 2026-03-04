import i18n, { type Resource } from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next } from 'react-i18next';

import { LanguageOption } from '../types';
import en from './locales/en';
import ja from './locales/ja';
import zh from './locales/zh';

type ResolvedLanguage = 'en' | 'zh' | 'ja';

const resources: Resource = {
  en,
  zh,
  ja,
};

export const resolveLanguagePreference = (value: LanguageOption): ResolvedLanguage | undefined => {
  return value === 'system' ? undefined : value;
};

if (!i18n.isInitialized) {
  i18n
    .use(LanguageDetector)
    .use(initReactI18next)
    .init({
      resources,
      fallbackLng: 'en',
      supportedLngs: ['en', 'zh', 'ja'],
      nonExplicitSupportedLngs: true,
      interpolation: {
        escapeValue: false,
      },
      detection: {
        order: ['navigator'],
        caches: [],
      },
    });
}

export default i18n;
