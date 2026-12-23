import { describe, expect, it } from 'vitest';
import { detectLang } from '../src/core/lang';
import { STRINGS } from '../src/i18n/strings';

describe('lingua', () => {
  it('ha le stesse chiavi in italiano e in inglese', () => {
    expect(Object.keys(STRINGS.it).sort()).toEqual(Object.keys(STRINGS.en).sort());
  });

  it('usa l\'italiano solo per i browser in italiano', () => {
    expect(detectLang('it-IT')).toBe('it');
    expect(detectLang('en-GB')).toBe('en');
    expect(detectLang('fr')).toBe('en');
  });
});
