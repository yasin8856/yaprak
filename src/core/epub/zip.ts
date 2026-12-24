import { BookError } from '../book/errors';

interface Entry {
  offset: number;
  compressedSize: number;
  size: number;
  method: number;
}

const END_OF_DIRECTORY = 0x06054b50;
const DIRECTORY_ENTRY = 0x02014b50;
/** No sane chapter, image or font is larger; protects against decompression bombs. */
const MAX_ENTRY_BYTES = 100 * 1024 * 1024;

/** Minimal read-only ZIP reader; the browser itself provides the inflate algorithm. */
export class ZipReader {
  private readonly file: Blob;
  private readonly entries: Map<string, Entry>;

  private constructor(file: Blob, entries: Map<string, Entry>) {
    this.file = file;
    this.entries = entries;
  }

  static async open(file: Blob): Promise<ZipReader> {
    // The end record is 22 bytes plus a comment of at most 64 KB.
    const tailStart = Math.max(0, file.size - 22 - 0xffff);
    const tail = new DataView(await file.slice(tailStart).arrayBuffer());
    let end = tail.byteLength - 22;
    while (end >= 0 && tail.getUint32(end, true) !== END_OF_DIRECTORY) end--;
    if (end < 0) throw new BookError('corrupt');

    const count = tail.getUint16(end + 10, true);
    const size = tail.getUint32(end + 12, true);
    const start = tail.getUint32(end + 16, true);
    const directory = new DataView(await file.slice(start, start + size).arrayBuffer());
    const entries = new Map<string, Entry>();
    const text = new TextDecoder();
    for (let i = 0, at = 0; i < count; i++) {
      if (at + 46 > directory.byteLength || directory.getUint32(at, true) !== DIRECTORY_ENTRY) {
        throw new BookError('corrupt');
      }
      const nameLength = directory.getUint16(at + 28, true);
      const name = text.decode(new Uint8Array(directory.buffer, at + 46, nameLength));
      entries.set(name, {
        method: directory.getUint16(at + 10, true),
        compressedSize: directory.getUint32(at + 20, true),
        size: directory.getUint32(at + 24, true),
        offset: directory.getUint32(at + 42, true),
      });
      at +=
        46 + nameLength + directory.getUint16(at + 30, true) + directory.getUint16(at + 32, true);
    }
    return new ZipReader(file, entries);
  }

  has(name: string): boolean {
    return this.entries.has(name);
  }

  async bytes(name: string): Promise<Uint8Array<ArrayBuffer>> {
    const entry = this.entries.get(name);
    if (!entry) throw new BookError('corrupt', `Missing entry: ${name}`);
    if (entry.size > MAX_ENTRY_BYTES) throw new BookError('too-large');
    const header = new DataView(
      await this.file.slice(entry.offset, entry.offset + 30).arrayBuffer(),
    );
    const start = entry.offset + 30 + header.getUint16(26, true) + header.getUint16(28, true);
    const data = this.file.slice(start, start + entry.compressedSize);
    if (entry.method === 0) return new Uint8Array(await data.arrayBuffer());
    if (entry.method !== 8) throw new BookError('corrupt', `Unknown method: ${entry.method}`);
    return inflate(data, entry.size);
  }

  async text(name: string): Promise<string> {
    return new TextDecoder().decode(await this.bytes(name));
  }
}

async function inflate(data: Blob, size: number): Promise<Uint8Array<ArrayBuffer>> {
  const output = new Uint8Array(size);
  let filled = 0;
  try {
    const reader = data.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    for (let part = await reader.read(); !part.done; part = await reader.read()) {
      // Throws when the entry expands beyond its declared size.
      output.set(part.value, filled);
      filled += part.value.length;
    }
  } catch (error) {
    throw new BookError('corrupt', error);
  }
  return output.subarray(0, filled);
}
