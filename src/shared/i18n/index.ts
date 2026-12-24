import { useCallback } from 'react';
import { useSettings } from '../settings';
import { en } from './en';
import { tr, type MessageKey } from './tr';

export type { MessageKey };
export const LOCALES = { tr: 'Türkçe', en: 'English' } as const;
export type Locale = keyof typeof LOCALES;

const MESSAGES: Record<Locale, Record<MessageKey, string>> = { tr, en };

export type Params = Record<string, string | number>;

export function translate(locale: Locale, key: MessageKey, params: Params = {}): string {
  return MESSAGES[locale][key].replace(/\{(\w+)\}/g, (raw, name: string) =>
    name in params ? String(params[name]) : raw,
  );
}

export function useT() {
  const locale = useSettings((s) => s.locale);
  return useCallback(
    (key: MessageKey, params?: Params) => translate(locale, key, params),
    [locale],
  );
}
