/**
 * Dev-only fixture for Screen C work. Gated by `LABS_FIXTURES` env flag in
 * LabResultsService.listPendingSuggestions(). Exercises the defensive parse
 * surface area: string-serialized ai_suggestions, parsed object, null, and a
 * length-mismatch case that forces name-based fallback.
 *
 * Revalidate against the live shape once the §7 server PR lands.
 */
import type { PendingSuggestionsResponse } from '../../types/labs';

// Note: some ai_suggestions values are intentionally `any` so we can mimic the
// raw wire shape (string | object | null) before parseJsonb normalizes them.
export const PENDING_SUGGESTIONS_FIXTURE: PendingSuggestionsResponse = {
  success: true,
  pending_suggestions: [
    {
      id: 101,
      upload_id: 501,
      status: 'pending',
      unmatched_metrics: [
        { name: 'HbA1c', value: '5.4', unit: '%', category: 'Metabolic', reference_range: '<5.7' },
        { name: 'ApoB', value: '82', unit: 'mg/dL', category: 'Lipids', reference_range: '<90' },
        { name: 'hsCRP', value: '0.8', unit: 'mg/L', category: 'Inflammation', reference_range: '<1.0' },
      ],
      // Parsed-object form (index-aligned, happy path)
      ai_suggestions: {
        suggestions: [
          {
            original_name: 'HbA1c',
            suggested_matches: [
              { standard_name: 'Hemoglobin A1c', confidence: 0.95, reason: 'Standard abbreviation for hemoglobin A1c.' },
            ],
            needs_clarification: false,
          },
          {
            original_name: 'ApoB',
            suggested_matches: [
              { standard_name: 'Apolipoprotein B', confidence: 0.82, reason: 'Common shorthand for Apolipoprotein B.' },
            ],
            needs_clarification: false,
          },
          {
            original_name: 'hsCRP',
            suggested_matches: [
              { standard_name: 'High-sensitivity C-reactive protein', confidence: 0.35, reason: 'Low confidence — verify unit.' },
            ],
            needs_clarification: false,
          },
        ],
      },
      created_at: '2026-04-15T12:00:00Z',
    },
    {
      id: 102,
      upload_id: 502,
      status: 'pending',
      unmatched_metrics: [
        { name: 'Vit D', value: '28', unit: 'ng/mL', category: 'Vitamins', reference_range: '30–100' },
        { name: 'Mystery Marker', value: '42', unit: null, category: null, reference_range: null },
      ],
      // String-serialized form (pg JSONB often surfaces like this) — parseJsonb must handle it
      ai_suggestions: JSON.parse(
        JSON.stringify({
          suggestions: [
            {
              original_name: 'Vit D',
              suggested_matches: [
                { standard_name: 'Vitamin D, 25-Hydroxy', confidence: 0.55, reason: 'Likely 25-OH Vitamin D based on clinical context.' },
              ],
              needs_clarification: true,
              clarification_note: 'Could be either Vitamin D 25-OH or 1,25-OH; unit is ambiguous.',
            },
            {
              original_name: 'Mystery Marker',
              // Empty matches → Approve disabled, mapping modal required
              suggested_matches: [],
              needs_clarification: true,
              clarification_note: 'Unable to match to a known canonical metric.',
            },
          ],
        }),
      ) as any,
      created_at: '2026-04-16T09:30:00Z',
    },
    {
      id: 103,
      upload_id: 503,
      status: 'pending',
      unmatched_metrics: [
        { name: 'LDL', value: '110', unit: 'mg/dL', category: 'Lipids', reference_range: '<100' },
        { name: 'HDL', value: '55', unit: 'mg/dL', category: 'Lipids', reference_range: '>40' },
      ],
      // Length mismatch — forces name-based fallback. suggestions[0] is for HDL (out of order).
      ai_suggestions: {
        suggestions: [
          {
            original_name: 'HDL',
            suggested_matches: [
              { standard_name: 'HDL Cholesterol', confidence: 0.98, reason: 'Direct match.' },
            ],
            needs_clarification: false,
          },
        ],
      },
      created_at: '2026-04-16T10:45:00Z',
    },
    {
      id: 104,
      upload_id: 504,
      status: 'pending',
      unmatched_metrics: [
        { name: 'Ferritin', value: '150', unit: 'ng/mL', category: 'Iron', reference_range: '30–400' },
      ],
      // null — every metric matched exactly (no LLM call made)
      ai_suggestions: null as any,
      created_at: '2026-04-17T08:15:00Z',
    },
  ],
};
