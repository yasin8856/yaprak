import { GlobalWorkerOptions } from 'pdfjs-dist';
import rendererSrc from 'pdfjs-dist/build/pdf.renderer.min.mjs?url';
import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

/** Hosted build: workers and data files are separate, cacheable files next to the app. */
const asset = (dir: string) => new URL(`pdfjs/${dir}/`, document.baseURI).href;

// Parsing runs in `workerSrc`. Setting `rendererSrc` (new in pdf.js 6) additionally moves
// canvas painting off the main thread; pdf.js falls back by itself when unsupported.
GlobalWorkerOptions.workerSrc = workerSrc;
GlobalWorkerOptions.rendererSrc = rendererSrc;

/** pdf.js starts and stops its workers itself here; see the `.single` twin. */
export const startWorkers = () => () => undefined;

export const documentOptions = {
  cMapUrl: asset('cmaps'),
  standardFontDataUrl: asset('standard_fonts'),
  wasmUrl: asset('wasm'),
  iccUrl: asset('iccs'),
};
