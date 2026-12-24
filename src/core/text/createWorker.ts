export const createWorker = () =>
  new Worker(new URL('./text.worker.ts', import.meta.url), { type: 'module' });
