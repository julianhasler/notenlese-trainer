import { detectLang, type Lang } from '../../core/i18n';
import { useStore } from '../store';
import { de, type Dict } from './de';
import { en } from './en';

const DICTS: Record<Lang, Dict> = { de, en };

export function browserLang(): Lang {
  if (typeof navigator === 'undefined') return 'en';
  return detectLang(navigator.languages?.length ? navigator.languages : [navigator.language]);
}

/** Effective language: the stored choice, else the browser language. */
export function useLang(): Lang {
  return useStore().data.settings.language ?? browserLang();
}

export function useT(): Dict {
  return DICTS[useLang()];
}
