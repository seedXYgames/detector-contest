import type { Lang } from '../i18n/strings';

/** Italiano se il browser è in italiano, altrimenti inglese. */
export function detectLang(browserLang: string): Lang {
  return /^it\b/i.test(browserLang) ? 'it' : 'en';
}
