import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import dayjs from 'dayjs';
import 'dayjs/locale/ar';
import ar from './ar';
import en from './en';

const saved = localStorage.getItem('samar.lang');
const initial = saved === 'en' || saved === 'ar' ? saved : 'ar';

export function applyDirection(lang) {
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.documentElement.setAttribute('lang', lang);
  document.documentElement.setAttribute('dir', dir);
  dayjs.locale(lang === 'ar' ? 'ar' : 'en');
}

i18n.use(initReactI18next).init({
  resources: { ar: { translation: ar }, en: { translation: en } },
  lng: initial,
  fallbackLng: 'ar',
  interpolation: { escapeValue: false },
  returnNull: false,
});

applyDirection(initial);

i18n.on('languageChanged', (lng) => {
  localStorage.setItem('samar.lang', lng);
  applyDirection(lng);
});

/** Translate an enum value (falls back to the raw value). */
export const tEnum = (t, value) => (value === null || value === undefined || value === '' ? '—' : t(`ev.${value}`, { defaultValue: String(value) }));

/** Pick localized name from an object having nameAr/nameEn/name/fullName/title. */
export function displayName(obj, lang = i18n.language) {
  if (!obj) return '—';
  if (typeof obj === 'string') return obj;
  if (obj.fullName) return obj.fullName;
  const ar = obj.nameAr || obj.fullNameAr;
  const en = obj.nameEn || obj.fullNameEn || obj.name;
  const label = lang === 'en' ? en || ar || obj.name : ar || obj.name || en;
  const fallback = obj.title || obj.reference || obj.caseNumber || obj.referenceCode || obj.code || obj.employeeNumber;
  const prefix = obj.code && label ? `${obj.code} — ` : obj.employeeNumber && label ? `${obj.employeeNumber} — ` : '';
  return label ? `${prefix}${label}` : fallback || '—';
}

export default i18n;
