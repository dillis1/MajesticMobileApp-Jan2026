/**
 * Healthspan v1.2 SEM (Structural Equation Model) Adjustment
 * 
 * Ridge-regularized inverse matrix multiplication to account for
 * correlations between health contributors.
 */

/**
 * Configuration for SEM adjustment.
 */
export interface SemConfig {
  lambda: number;      // Ridge strength (e.g., 0.3)
  sigma: number[][];   // Covariance-like matrix (NxN), must be symmetric
}

// ============================================================================
// MATRIX OPERATIONS (no external dependencies)
// ============================================================================

/**
 * Create n×n identity matrix.
 */
function identity(n: number): number[][] {
  const I: number[][] = [];
  for (let i = 0; i < n; i++) {
    I[i] = [];
    for (let j = 0; j < n; j++) {
      I[i][j] = i === j ? 1 : 0;
    }
  }
  return I;
}

/**
 * Add two matrices: A + B.
 */
function add(A: number[][], B: number[][]): number[][] {
  const n = A.length;
  const result: number[][] = [];
  for (let i = 0; i < n; i++) {
    result[i] = [];
    for (let j = 0; j < A[i].length; j++) {
      result[i][j] = A[i][j] + B[i][j];
    }
  }
  return result;
}

/**
 * Scale matrix by scalar: s * A.
 */
function scale(A: number[][], s: number): number[][] {
  const n = A.length;
  const result: number[][] = [];
  for (let i = 0; i < n; i++) {
    result[i] = [];
    for (let j = 0; j < A[i].length; j++) {
      result[i][j] = s * A[i][j];
    }
  }
  return result;
}

/**
 * Matrix-vector multiplication: A * v.
 */
function matVec(A: number[][], v: number[]): number[] {
  const n = A.length;
  const result: number[] = [];
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let j = 0; j < v.length; j++) {
      sum += A[i][j] * v[j];
    }
    result[i] = sum;
  }
  return result;
}

/**
 * Matrix inversion using Gauss-Jordan elimination.
 * For small matrices (9×9), this is sufficient.
 */
function invert(A: number[][]): number[][] {
  const n = A.length;

  // Create augmented matrix [A | I]
  const aug: number[][] = [];
  for (let i = 0; i < n; i++) {
    aug[i] = [...A[i]];
    for (let j = 0; j < n; j++) {
      aug[i].push(i === j ? 1 : 0);
    }
  }

  // Forward elimination with partial pivoting
  for (let col = 0; col < n; col++) {
    // Find pivot
    let maxRow = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(aug[row][col]) > Math.abs(aug[maxRow][col])) {
        maxRow = row;
      }
    }

    // Swap rows
    [aug[col], aug[maxRow]] = [aug[maxRow], aug[col]];

    // Check for singular matrix
    if (Math.abs(aug[col][col]) < 1e-10) {
      throw new Error("Matrix is singular or near-singular");
    }

    // Scale pivot row
    const pivot = aug[col][col];
    for (let j = 0; j < 2 * n; j++) {
      aug[col][j] /= pivot;
    }

    // Eliminate column
    for (let row = 0; row < n; row++) {
      if (row !== col) {
        const factor = aug[row][col];
        for (let j = 0; j < 2 * n; j++) {
          aug[row][j] -= factor * aug[col][j];
        }
      }
    }
  }

  // Extract inverse from augmented matrix
  const inv: number[][] = [];
  for (let i = 0; i < n; i++) {
    inv[i] = aug[i].slice(n);
  }

  return inv;
}

// ============================================================================
// MAIN SEM ADJUSTMENT FUNCTION
// ============================================================================

/**
 * Apply WHOOP-style SEM adjustment: v_adj = (I + λΣ)^(-1) * v
 * 
 * This reduces the impact of correlated contributors to avoid double-counting.
 * 
 * @param v - Vector of ln(HR) values for included contributors
 * @param config - SEM configuration with lambda and sigma matrix
 * @returns Adjusted ln(HR) vector
 */
export function semAdjustLnHr(v: number[], config: SemConfig): number[] {
  const n = v.length;

  if (n === 0) {
    return [];
  }

  // Validate sigma dimensions
  if (config.sigma.length !== n || config.sigma.some(row => row.length !== n)) {
    throw new Error(`Sigma dimension mismatch: expected ${n}×${n}`);
  }

  // Compute (I + λΣ)^(-1) * v
  const I = identity(n);
  const lambdaSigma = scale(config.sigma, config.lambda);
  const IplusLambdaSigma = add(I, lambdaSigma);
  const invMatrix = invert(IplusLambdaSigma);

  return matVec(invMatrix, v);
}


