import { authedFetch, HttpError, parseErrorAndThrow } from './authedFetch';
import type {
  HealthAreasResponse,
  HealthAreaDetail,
  GenerateSummaryResponse,
  AreaSummaryView,
} from '../types/functionalHealth';

export { HttpError };

const parseError = parseErrorAndThrow;

export async function fetchHealthAreas(signal?: AbortSignal): Promise<HealthAreasResponse> {
  const res = await authedFetch('/api/health-areas', { signal });
  if (!res.ok) await parseError(res, `Failed to load health areas (${res.status})`);
  return res.json();
}

export async function fetchHealthAreaDetail(
  areaName: string,
  signal?: AbortSignal,
): Promise<HealthAreaDetail> {
  const res = await authedFetch(
    `/api/health-areas/${encodeURIComponent(areaName)}/detail`,
    { signal },
  );
  if (!res.ok) await parseError(res, `Failed to load area detail (${res.status})`);
  return res.json();
}

export async function generateHealthAreaSummary(
  areaName: string,
  signal?: AbortSignal,
): Promise<GenerateSummaryResponse & { area_summary_view?: AreaSummaryView | null }> {
  const res = await authedFetch(
    `/api/health-areas/${encodeURIComponent(areaName)}/summary/generate`,
    { method: 'POST', signal },
  );
  if (!res.ok) await parseError(res, `Failed to generate summary (${res.status})`);
  return res.json();
}
