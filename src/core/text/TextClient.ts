import { createWorker } from './createWorker';
import type { DocumentText } from './DocumentText';

export type TextMethod = 'addPage' | 'hasText' | 'search' | 'textRange';

export interface WorkerRequest {
  id: number;
  method: TextMethod;
  args: unknown[];
}

export type WorkerResponse = { id: number; result: unknown } | { id: number; error: string };

type Pending = { resolve: (value: unknown) => void; reject: (error: Error) => void };

/** Promise based proxy to the `DocumentText` instance that lives in a Web Worker. */
export class TextClient {
  private readonly worker: Worker;
  private readonly pending = new Map<number, Pending>();
  private nextId = 0;

  constructor(worker = createWorker()) {
    this.worker = worker;
    worker.onmessage = ({ data }: MessageEvent<WorkerResponse>) => {
      const entry = this.pending.get(data.id);
      this.pending.delete(data.id);
      if ('error' in data) entry?.reject(new Error(data.error));
      else entry?.resolve(data.result);
    };
    worker.onerror = (event) => this.rejectAll(new Error(event.message || 'Text worker failed'));
  }

  call<M extends TextMethod>(
    method: M,
    ...args: Parameters<DocumentText[M]>
  ): Promise<ReturnType<DocumentText[M]>> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as Pending['resolve'], reject });
      this.worker.postMessage({ id, method, args } satisfies WorkerRequest);
    });
  }

  destroy(): void {
    this.worker.terminate();
    this.rejectAll(new DOMException('Text worker closed', 'AbortError'));
  }

  private rejectAll(error: Error): void {
    for (const { reject } of this.pending.values()) reject(error);
    this.pending.clear();
  }
}
