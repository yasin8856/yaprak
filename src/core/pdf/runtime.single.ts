import { GlobalWorkerOptions } from 'pdfjs-dist';
import rendererCode from 'pdfjs-dist/build/pdf.renderer.min.mjs?raw';
import workerCode from 'pdfjs-dist/build/pdf.worker.min.mjs?raw';
import assets from 'virtual:pdf-assets';

/**
 * Single-file build: a page opened from disk may not fetch, so everything is embedded.
 * Browsers also refuse module workers on file://, hence the conversion to classic scripts.
 */
const classicUrl = (code: string) => {
  const script = code
    .replace(/export\s*\{[^{}]*\};?\s*$/, '')
    .replaceAll('import.meta.url', 'self.location.href');
  return URL.createObjectURL(new Blob([script], { type: 'text/javascript' }));
};

const parserUrl = classicUrl(workerCode);
const rendererUrl = classicUrl(rendererCode);

/** Workers handed to pdf.js serve one document each and are ours to stop. */
export function startWorkers(): () => void {
  const parser = new Worker(parserUrl);
  const renderer = new Worker(rendererUrl);
  GlobalWorkerOptions.workerPort = parser;
  GlobalWorkerOptions.rendererPorts = [renderer];
  return () => {
    parser.terminate();
    renderer.terminate();
  };
}

class EmbeddedDataFactory {
  async fetch({ filename }: { kind: string; filename: string }): Promise<Uint8Array> {
    const data = assets[filename];
    if (data === undefined) throw new Error(`Not embedded: ${filename}`);
    return Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
  }
}

export const documentOptions = {
  // The URLs only switch the features on; the factory ignores them.
  cMapUrl: 'embedded/',
  standardFontDataUrl: 'embedded/',
  wasmUrl: 'embedded/',
  useWorkerFetch: false,
  // System font substitution would fall back to a URL that does not exist here.
  useSystemFonts: false,
  BinaryDataFactory: EmbeddedDataFactory,
};
