import { getToken, getWebSyncBaseUrl } from './WebSyncService';

export async function authedFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined ?? {}),
  };
  if (token) headers.Authorization = `Bearer ${token}`;
  return fetch(`${getWebSyncBaseUrl()}${path}`, { ...init, headers });
}

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function parseErrorAndThrow(res: Response, fallback: string): Promise<never> {
  const body = await res.json().catch(() => ({} as any));
  throw new HttpError(res.status, body?.message || body?.error || fallback);
}
