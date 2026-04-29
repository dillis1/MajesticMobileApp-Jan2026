/**
 * populationRisksLocal — client-side port of the server's getPopulationRisks().
 *
 * Uses the bundled JSON (extracted from Sheet1 of top10risks_by_sex_age.xlsx)
 * instead of hitting the network. Returns the identical shape as the API:
 *   { risks: [{ diseaseName, rank, ageRange }] }
 *
 * Includes the server's age-range fallback: if no row exactly covers the given
 * age, we pick the closest range by distance to its nearest boundary.
 */

import type { RisksResponse } from '../types/topRisks';
import rawData from '../data/populationRisks.json';

interface RiskRow {
  sex: string;
  age_min: number;
  age_max: number;
  rank: number;
  disease_name: string;
}

const mortalityRisks = rawData as RiskRow[];

export function getPopulationRisksLocal(age: number, sex: string): RisksResponse {
  // Normalise sex to match stored values ("Male" / "Female")
  const normalizedSex =
    sex.charAt(0).toUpperCase() + sex.slice(1).toLowerCase();

  // 1. Exact range match
  const exactMatch = mortalityRisks.filter(
    row =>
      row.sex === normalizedSex &&
      age >= row.age_min &&
      age <= row.age_max,
  );

  if (exactMatch.length > 0) {
    return {
      risks: exactMatch
        .sort((a, b) => a.rank - b.rank)
        .slice(0, 10)
        .map(row => ({
          diseaseName: row.disease_name,
          rank: row.rank,
          ageRange: `${row.age_min}-${row.age_max}`,
        })),
    };
  }

  // 2. Fallback: closest age range (mirrors server logic)
  const forSex = mortalityRisks.filter(row => row.sex === normalizedSex);

  if (forSex.length === 0) {
    // Unknown sex — return empty rather than throwing, UI handles gracefully
    return { risks: [] };
  }

  const withDistance = forSex.map(row => ({
    ...row,
    distance:
      age < row.age_min
        ? row.age_min - age
        : age > row.age_max
          ? age - row.age_max
          : 0,
  }));

  const minDist = Math.min(...withDistance.map(r => r.distance));
  const closest = withDistance
    .filter(r => r.distance === minDist)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 10);

  return {
    risks: closest.map(row => ({
      diseaseName: row.disease_name,
      rank: row.rank,
      ageRange: `${row.age_min}-${row.age_max}`,
    })),
  };
}
