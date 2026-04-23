import { getToken, getWebSyncBaseUrl } from './WebSyncService';
import { HttpError } from './authedFetch';

export interface MultipartUploadOptions {
  path: string;
  formData: FormData;
  onProgress?: (loaded: number, total: number) => void;
  signal?: AbortSignal;
  /** HTTP method. Default POST. */
  method?: 'POST' | 'PUT';
}

export interface MultipartUploadResult<T = unknown> {
  status: number;
  body: T;
}

/**
 * Multipart sibling of authedFetch. Uses XMLHttpRequest so we can surface
 * byte-level upload progress (fetch has no progress events). Does NOT set a
 * Content-Type header — RN generates the correct multipart/form-data boundary
 * for the FormData instance automatically when Content-Type is omitted.
 */
export function authedMultipart<T = unknown>(
  opts: MultipartUploadOptions,
): Promise<MultipartUploadResult<T>> {
  const { path, formData, onProgress, signal, method = 'POST' } = opts;

  return new Promise(async (resolve, reject) => {
    if (signal?.aborted) {
      reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
      return;
    }

    let token: string | null = null;
    try {
      token = await getToken();
    } catch {
      token = null;
    }

    const xhr = new XMLHttpRequest();
    const url = `${getWebSyncBaseUrl()}${path}`;

    const onAbort = () => {
      try {
        xhr.abort();
      } catch {
        /* noop */
      }
    };

    if (signal) signal.addEventListener('abort', onAbort);

    xhr.open(method, url);
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    // Intentionally: do NOT set Content-Type — RN fills the boundary.
    xhr.setRequestHeader('Accept', 'application/json');

    if (onProgress && xhr.upload) {
      xhr.upload.onprogress = evt => {
        if (evt.lengthComputable) onProgress(evt.loaded, evt.total);
      };
    }

    xhr.onabort = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
      reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
    };

    xhr.onerror = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
      reject(new Error('Network request failed'));
    };

    xhr.onload = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
      let body: any = null;
      try {
        body = xhr.responseText ? JSON.parse(xhr.responseText) : null;
      } catch {
        body = xhr.responseText;
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve({ status: xhr.status, body: body as T });
      } else {
        const msg =
          (body && (body.message || body.error)) ||
          `Request failed (${xhr.status})`;
        reject(new HttpError(xhr.status, msg));
      }
    };

    xhr.send(formData as any);
  });
}
