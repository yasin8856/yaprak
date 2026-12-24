import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSettings } from '../../shared/settings';
import { BookmarksPanel } from './BookmarksPanel';
import { OutlinePanel } from './OutlinePanel';
import { PageControl } from './PageControl';
import { goToHit, runSearch, toggleBookmark } from './session';
import { useViewer, type OpenBook } from './store';
import { useShortcuts } from './useShortcuts';

const call = vi.fn();
const book = {
  id: 'id',
  name: 'a.pdf',
  pageCount: 10,
  pageSize: { width: 1, height: 1 },
  pdf: {},
  text: { call },
} as unknown as OpenBook;

const state = useViewer.getState;
const hit = (page: number) => ({
  page,
  rects: [],
  before: '',
  match: 'x',
  after: '',
});

beforeEach(() => {
  useSettings.getState().set({ locale: 'tr', viewMode: 'double', sound: true });
  state().setStatus({ kind: 'open', book });
  call.mockReset();
});

describe('PageControl', () => {
  it('shows the spread and moves by spread', async () => {
    render(<PageControl pageCount={10} mode="double" />);
    expect(screen.getByRole('button', { name: 'Önceki sayfa' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Sonraki sayfa' }));
    expect(screen.getByRole('textbox')).toHaveValue('2–3');
    expect(screen.getByRole('status')).toHaveTextContent('Sayfa 2–3, toplam 10');
  });

  it('jumps to a typed page, clamps it and ignores letters', async () => {
    render(<PageControl pageCount={10} mode="single" />);
    const input = screen.getByRole('textbox');
    await userEvent.clear(input);
    await userEvent.type(input, '7a{Enter}');
    expect(state().page).toBe(6);
    await userEvent.clear(input);
    await userEvent.type(input, '99{Enter}');
    expect(state().page).toBe(9);
  });

  it('leaves the page alone when the input is empty', async () => {
    state().goTo(4);
    render(<PageControl pageCount={10} mode="single" />);
    const input = screen.getByRole('textbox');
    await userEvent.clear(input);
    await userEvent.type(input, '{Enter}');
    expect(state().page).toBe(4);
  });
});

describe('shortcuts', () => {
  const press = (key: string, init: KeyboardEventInit = {}) =>
    act(() => void fireEvent.keyDown(document.body, { key, ...init }));

  it('drives navigation, zoom and toggles', () => {
    const help = vi.fn();
    renderHook(() => useShortcuts('single', help));
    press('ArrowRight');
    press(' ');
    expect(state().page).toBe(2);
    press(' ', { shiftKey: true });
    expect(state().page).toBe(1);
    press('End');
    expect(state().page).toBe(9);
    press('+');
    expect(state().zoom).toBeGreaterThan(1);
    press('0');
    expect(state().zoom).toBe(1);
    press('T');
    expect(state().selectMode).toBe(true);
    press('p');
    expect(state()).toMatchObject({ tool: 'pen', selectMode: false });
    press('s');
    expect(useSettings.getState().sound).toBe(false);
    press('?');
    expect(help).toHaveBeenCalledOnce();
  });

  it('stays out of the way while typing and for browser shortcuts', () => {
    renderHook(() => useShortcuts('single', vi.fn()));
    render(<input aria-label="field" />);
    fireEvent.keyDown(screen.getByLabelText('field'), { key: 'ArrowRight' });
    press('d', { ctrlKey: true });
    expect(state().page).toBe(0);
    expect(useSettings.getState().viewMode).toBe('double');
  });
});

describe('search session', () => {
  it('starts at the first hit after the current page and wraps around', async () => {
    state().goTo(3);
    call.mockResolvedValue({ hits: [hit(1), hit(5), hit(8)], truncated: false });
    await runSearch('x');
    expect(state().search.active).toBe(1);
    goToHit(3);
    expect(state().search.active).toBe(0);
    expect(state().page).toBe(1);
    goToHit(-1);
    expect(state().page).toBe(8);
  });

  it('drops the answer to an outdated query', async () => {
    let resolveSlow: (value: unknown) => void = () => undefined;
    call.mockReturnValueOnce(new Promise((resolve) => (resolveSlow = resolve)));
    call.mockResolvedValueOnce({ hits: [hit(2)], truncated: false });
    const slow = runSearch('a');
    await runSearch('ab');
    resolveSlow({ hits: [], truncated: false });
    await slow;
    expect(state().search).toMatchObject({ query: 'ab', hits: [hit(2)] });
  });
});

describe('panels', () => {
  it('lists bookmarks in page order and removes them', async () => {
    await act(async () => {
      await toggleBookmark(7);
      await toggleBookmark(2);
    });
    render(<BookmarksPanel />);
    expect(screen.getAllByRole('button', { name: /^Sayfa/ }).map((b) => b.textContent)).toEqual([
      'Sayfa 3',
      'Sayfa 8',
    ]);
    await userEvent.click(screen.getAllByRole('button', { name: 'Yer imini kaldır' })[0]);
    expect(state().bookmarks.map((b) => b.page)).toEqual([7]);
  });

  it('navigates nested outline entries and disables broken ones', async () => {
    state().set({
      outline: [
        { title: 'Bölüm', page: null, children: [{ title: 'Alt', page: 4, children: [] }] },
      ],
    });
    render(<OutlinePanel />);
    expect(screen.getByRole('button', { name: 'Bölüm' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: /Alt/ }));
    expect(state().page).toBe(4);
  });
});
