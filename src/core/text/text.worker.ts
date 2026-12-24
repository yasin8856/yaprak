import { DocumentText } from './DocumentText';
import type { WorkerRequest, WorkerResponse } from './TextClient';

const text = new DocumentText();

self.onmessage = ({ data }: MessageEvent<WorkerRequest>) => {
  let response: WorkerResponse;
  try {
    // The method name is constrained to TextApi on the client side.
    const method = text[data.method] as (...args: unknown[]) => unknown;
    response = { id: data.id, result: method.apply(text, data.args) };
  } catch (error) {
    response = { id: data.id, error: String(error) };
  }
  self.postMessage(response);
};
