import TextWorker from './text.worker?worker&inline';

export const createWorker = () => new TextWorker();
