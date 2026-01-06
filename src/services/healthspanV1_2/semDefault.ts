/**
 * Healthspan v1.2 Default SEM Configuration
 * 
 * Default covariance matrix for SEM adjustment.
 * Captures correlations between health contributors.
 */

import { SemConfig } from './semAdjust';

/**
 * Default SEM configuration with 9×9 covariance matrix.
 * 
 * Key correlations:
 * - Sleep duration ↔ Sleep consistency (0.2)
 * - Steps ↔ HR zone time (0.4-0.6)
 * - VO2 max ↔ RHR (0.6) - better fitness = lower RHR
 * - Strength ↔ LBM (0.3) - strength training builds muscle
 */
export const DEFAULT_SEM_CONFIG: SemConfig = {
  lambda: 0.30,
  sigma: [
    // Column order: sd   sc   st  z13  z45  str  vo2  rhr  lbm
    //
    // Row 0: sleep_duration
    [1.0, 0.2, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
    // Row 1: sleep_consistency
    [0.2, 1.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0],
    // Row 2: steps
    [0.0, 0.0, 1.0, 0.6, 0.4, 0.2, 0.2, 0.0, 0.0],
    // Row 3: hrz_1_3
    [0.0, 0.0, 0.6, 1.0, 0.5, 0.1, 0.2, 0.0, 0.0],
    // Row 4: hrz_4_5
    [0.0, 0.0, 0.4, 0.5, 1.0, 0.1, 0.2, 0.0, 0.0],
    // Row 5: strength
    [0.0, 0.0, 0.2, 0.1, 0.1, 1.0, 0.0, 0.0, 0.3],
    // Row 6: vo2max
    [0.0, 0.0, 0.2, 0.2, 0.2, 0.0, 1.0, 0.6, 0.0],
    // Row 7: rhr
    [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.6, 1.0, 0.0],
    // Row 8: lbm
    [0.0, 0.0, 0.0, 0.0, 0.0, 0.3, 0.0, 0.0, 1.0],
  ],
};


