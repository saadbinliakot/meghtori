import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import bn from './bn.json';
import en from './en.json';

const savedLang = localStorage.getItem('meghtori_lang');
const initialLang = savedLang === 'en' || savedLang === 'bn' ? savedLang : 'bn';

i18n.use(initReactI18next).init({
  resources: {
    bn: { translation: bn },
    en: { translation: en },
  },
  lng: initialLang, // Bangla by default per CLAUDE.md
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
});

export default i18n;
