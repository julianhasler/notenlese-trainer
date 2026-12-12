/** UI and content language. Core functions that produce text take a `Lang`. */
export type Lang = 'de' | 'en';
/** Static text in both languages, picked with `text[lang]`. */
export type Localized = Record<Lang, string>;

/** Inline choice for generated text: `tr(lang, 'Takt', 'bar')`. */
export const tr = (lang: Lang, de: string, en: string): string => (lang === 'en' ? en : de);

/** First browser language that is German or English decides; anything else falls back to English. */
export function detectLang(languages: readonly string[]): Lang {
  for (const l of languages) {
    const code = l.toLowerCase();
    if (code.startsWith('de')) return 'de';
    if (code.startsWith('en')) return 'en';
  }
  return 'en';
}
