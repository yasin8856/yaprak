import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, expect, it } from 'vitest';
import { useSettings } from '../../shared/settings';
import { useViewer } from '../viewer/store';
import { saveBook } from './db';
import { LibraryScreen } from './LibraryScreen';

beforeEach(() => {
  useSettings.getState().set({ locale: 'tr' });
  useViewer.getState().setStatus({ kind: 'closed' });
});

it('explains why a dropped file cannot be opened', async () => {
  const { container } = render(<LibraryScreen />);
  const files = [new File(['hello'], 'not.txt')];
  fireEvent.drop(container.firstElementChild as Element, { dataTransfer: { files } });
  expect(await screen.findByRole('alert')).toHaveTextContent('PDF ya da EPUB değil');
});

it('lists saved books and removes them', async () => {
  const book = { id: 'x', name: 'x.pdf', size: 1, pageCount: 20, lastPage: 4, openedAt: 1 };
  await saveBook(book, new Blob(['x']));
  render(<LibraryScreen />);
  expect(await screen.findByRole('button', { name: /x\.pdf.*5 \/ 20/ })).toBeEnabled();
  await userEvent.click(screen.getByRole('button', { name: 'x.pdf dosyasını raftan kaldır' }));
  expect(screen.getByRole('button', { name: /x\.pdf.*5/ })).toBeEnabled();
  await userEvent.click(screen.getByRole('button', { name: 'Kaldır' }));
  expect(await screen.findByText(/burada durur/)).toBeInTheDocument();
});

it('asks for a password and reports a wrong one', () => {
  render(<LibraryScreen />);
  act(() => useViewer.getState().setStatus({ kind: 'password', name: 'gizli.pdf', wrong: true }));
  expect(screen.getByRole('heading', { name: 'gizli.pdf şifreli' })).toBeVisible();
  expect(screen.getByLabelText('PDF şifresi')).toHaveFocus();
  expect(screen.getByRole('alert')).toHaveTextContent('Şifre yanlış');
});
