import { computed, signal } from '@preact/signals';
import type { LocaleCode } from '../types/domain';
import { en } from './locales/en';
import { id, type DeepStringRecord } from './locales/id';

export type TranslationDictionary = DeepStringRecord<typeof id>;

const DICTIONARIES: Record<LocaleCode, TranslationDictionary> = {
  id,
  en,
};

export function detectSystemLocale(): LocaleCode {
  if (typeof navigator !== 'undefined') {
    const lang = (navigator.language || '').toLowerCase();
    if (lang.startsWith('id')) {
      return 'id';
    }
  }
  return 'en';
}

export const localeSignal = signal<LocaleCode>(detectSystemLocale());

export const t = computed<TranslationDictionary>(() => DICTIONARIES[localeSignal.value]);

export function setLocale(next: LocaleCode): void {
  localeSignal.value = next;
  if (typeof document !== 'undefined') {
    document.documentElement.lang = next;
  }
}

export function toggleLocale(): LocaleCode {
  const next: LocaleCode = localeSignal.value === 'id' ? 'en' : 'id';
  setLocale(next);
  return next;
}

export function interpolate(
  template: string,
  vars: Record<string, string | number>,
): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = vars[key];
    return value !== undefined ? String(value) : `{${key}}`;
  });
}

export { en, id };
