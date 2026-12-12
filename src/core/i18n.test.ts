import { describe, expect, it } from 'vitest';
import { detectLang } from './i18n';
import { parsePitch } from './model/pitch';
import { formatEnglish, formatNote } from './pitch/format';
import { answerButtons, keyToStep } from './pitch/answer';

describe('detectLang', () => {
  it('follows the first German or English browser language', () => {
    expect(detectLang(['de-CH', 'en'])).toBe('de');
    expect(detectLang(['en-US', 'de'])).toBe('en');
    expect(detectLang(['fr-CH', 'de-CH'])).toBe('de');
    expect(detectLang(['fr', 'it'])).toBe('en');
    expect(detectLang([])).toBe('en');
  });
});

describe('formatEnglish', () => {
  it.each([
    ['B4', 'B'],
    ['Bb4', 'B♭'],
    ['Eb4', 'E♭'],
    ['F#4', 'F♯'],
    ['C#4', 'C♯'],
    ['C4', 'C'],
  ])('%s → %s', (p, name) => {
    expect(formatEnglish(parsePitch(p))).toBe(name);
  });
  it('octave formats', () => {
    expect(formatEnglish(parsePitch('F#4'), 'scientific')).toBe('F♯4');
    expect(formatEnglish(parsePitch('C4'), 'helmholtz')).toBe('c¹');
    expect(formatEnglish(parsePitch('B5'), 'helmholtz')).toBe('b²');
    expect(formatEnglish(parsePitch('Bb2'), 'helmholtz')).toBe('B♭');
  });
  it('formatNote picks the language', () => {
    expect(formatNote(parsePitch('B4'), 'de')).toBe('H');
    expect(formatNote(parsePitch('B4'), 'en')).toBe('B');
    expect(formatNote(parsePitch('Eb4'), 'en', 'scientific')).toBe('E♭4');
  });
});

describe('English note keys', () => {
  it('B means B, H does nothing', () => {
    expect(keyToStep('b', false, 'en')).toBe('B');
    expect(keyToStep('h', true, 'en')).toBeNull();
    expect(keyToStep('c', false, 'en')).toBe('C');
  });
  it('answer buttons', () => {
    expect(
      answerButtons('en')
        .map((b) => b.label)
        .join(''),
    ).toBe('CDEFGAB');
    expect(
      answerButtons('de')
        .map((b) => b.label)
        .join(''),
    ).toBe('CDEFGAH');
  });
});
