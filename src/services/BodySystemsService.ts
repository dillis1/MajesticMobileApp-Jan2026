import { authedFetch, HttpError, parseErrorAndThrow } from './authedFetch';
import type {
  DashboardResponse,
  SystemDetailResponse,
  SystemSymptomsResponse,
  SystemContextResponse,
  TrendsResponse,
} from '../types/bodySystems';

export { HttpError };

export async function fetchDashboard(signal?: AbortSignal): Promise<DashboardResponse> {
  const res = await authedFetch('/api/dashboard', { signal });
  if (!res.ok) await parseErrorAndThrow(res, `Failed to load body systems (${res.status})`);
  return res.json();
}

export async function fetchSystemDetail(
  systemId: number,
  signal?: AbortSignal,
): Promise<SystemDetailResponse> {
  const res = await authedFetch(`/api/dashboard/systems/${systemId}`, { signal });
  if (!res.ok) await parseErrorAndThrow(res, `Failed to load system detail (${res.status})`);
  return res.json();
}

export async function fetchSystemSymptoms(
  systemId: number,
  signal?: AbortSignal,
): Promise<SystemSymptomsResponse> {
  const res = await authedFetch(`/api/dashboard/systems/${systemId}/symptoms`, { signal });
  if (!res.ok) await parseErrorAndThrow(res, `Failed to load symptoms (${res.status})`);
  return res.json();
}

export async function fetchSystemContext(
  systemId: number,
  signal?: AbortSignal,
): Promise<SystemContextResponse> {
  const res = await authedFetch(`/api/dashboard/system-context/${systemId}`, { signal });
  if (!res.ok) await parseErrorAndThrow(res, `Failed to load system context (${res.status})`);
  return res.json();
}

export async function fetchSystemTrends(
  systemId: number,
  signal?: AbortSignal,
): Promise<TrendsResponse> {
  const res = await authedFetch(`/api/metrics/system/${systemId}/trends`, { signal });
  if (!res.ok) await parseErrorAndThrow(res, `Failed to load trends (${res.status})`);
  return res.json();
}

export async function generateAdditionalInsights(
  systemId: number,
  signal?: AbortSignal,
): Promise<{ message: string }> {
  const res = await authedFetch(
    `/api/dashboard/systems/${systemId}/additional-insights/generate`,
    { method: 'POST', signal },
  );
  if (!res.ok) await parseErrorAndThrow(res, `Failed to generate insights (${res.status})`);
  return res.json();
}

export async function refreshSystemInsights(
  systemId: number,
  signal?: AbortSignal,
): Promise<{ message: string }> {
  const res = await authedFetch(
    `/api/dashboard/systems/${systemId}/insights/refresh`,
    { method: 'POST', signal },
  );
  if (!res.ok) await parseErrorAndThrow(res, `Failed to refresh insights (${res.status})`);
  return res.json();
}

export async function refreshSystemContext(
  systemId: number,
  signal?: AbortSignal,
): Promise<void> {
  const res = await authedFetch(
    `/api/dashboard/systems/${systemId}/context/refresh`,
    { method: 'POST', signal },
  );
  if (!res.ok) await parseErrorAndThrow(res, `Failed to refresh context (${res.status})`);
}

export async function refreshAdditionalInsights(
  systemId: number,
  signal?: AbortSignal,
): Promise<void> {
  const res = await authedFetch(
    `/api/dashboard/systems/${systemId}/additional-insights/refresh`,
    { method: 'POST', signal },
  );
  if (!res.ok) await parseErrorAndThrow(res, `Failed to refresh additional insights (${res.status})`);
}
