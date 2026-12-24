import { useViewer } from '../viewer/store';

/** Storage may be blocked (private mode, quota). Reading must keep working without it. */
export async function quietly<T>(operation: Promise<T>): Promise<T | undefined> {
  try {
    return await operation;
  } catch (error) {
    console.warn('Library storage unavailable', error);
    useViewer.getState().set({ storageFailed: true });
    return undefined;
  }
}
