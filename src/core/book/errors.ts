export type BookErrorCode =
  | 'not-book'
  | 'drm'
  | 'corrupt'
  | 'password-required'
  | 'password-wrong'
  | 'too-large'
  | 'empty'
  | 'unknown';

/** Domain error; the UI maps `code` to a translated, human readable message. */
export class BookError extends Error {
  readonly code: BookErrorCode;

  constructor(code: BookErrorCode, cause?: unknown) {
    super(`Book error: ${code}`, { cause });
    this.name = 'BookError';
    this.code = code;
  }
}

export const MAX_FILE_BYTES = 300 * 1024 * 1024;

/** The PDF spec allows junk before the header, readers look for it in the first 1024 bytes. */
const HEADER_SEARCH_BYTES = 1024;

export type BookFormat = 'pdf' | 'epub';

export async function detectFormat(file: Blob): Promise<BookFormat> {
  if (file.size === 0) throw new BookError('empty');
  if (file.size > MAX_FILE_BYTES) throw new BookError('too-large');
  const head = new Uint8Array(await file.slice(0, HEADER_SEARCH_BYTES).arrayBuffer());
  const text = new TextDecoder('latin1').decode(head);
  if (text.includes('%PDF-')) return 'pdf';
  // Any ZIP is tried as an EPUB; reading its container then tells other archives apart.
  if (text.startsWith('PK\u0003\u0004')) return 'epub';
  throw new BookError('not-book');
}

/** pdf.js signals its error kinds through `name`; code 1 = password needed, 2 = wrong password. */
export function toBookError(error: unknown): BookError {
  if (error instanceof BookError) return error;
  const { name, code } = (error ?? {}) as { name?: string; code?: number };
  if (name === 'PasswordException') {
    return new BookError(code === 2 ? 'password-wrong' : 'password-required', error);
  }
  if (name === 'InvalidPDFException') return new BookError('corrupt', error);
  return new BookError('unknown', error);
}
