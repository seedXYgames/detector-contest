// Stringhe dell'interfaccia IT/EN. Ogni chiave deve esistere in entrambe le lingue (vedi tests/strings.test.ts).
export type Lang = 'it' | 'en';

export const GAME_TITLE = 'DETECTOR CONTEST';

export const STRINGS: Record<Lang, Record<string, string>> = {
  it: {
    'title.status': 'In sviluppo',
  },
  en: {
    'title.status': 'In development',
  },
};

export function t(lang: Lang, key: string): string {
  return STRINGS[lang][key] ?? key;
}
