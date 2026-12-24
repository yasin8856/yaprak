import { expect, it } from 'vitest';
import { translate } from '.';
import { en } from './en';
import { tr, type MessageKey } from './tr';

it('uses the same placeholders in every language', () => {
  const placeholders = (text: string) => (text.match(/\{\w+\}/g) ?? []).sort();
  for (const key of Object.keys(tr) as MessageKey[]) {
    expect(placeholders(en[key]), key).toEqual(placeholders(tr[key]));
  }
});

it('fills in parameters', () => {
  expect(translate('tr', 'pageOf', { page: 3, total: 9 })).toBe('3 / 9');
});
