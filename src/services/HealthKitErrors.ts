/**
 * Custom error types for HealthKit operations
 */

export class HealthKitError extends Error {
  constructor(message: string, public metric: string, public originalError?: any) {
    super(message);
    this.name = 'HealthKitError';
  }
}

export class HealthKitAuthorizationError extends HealthKitError {
  constructor(metric: string, originalError?: any) {
    super(`${metric} authorization not granted`, metric, originalError);
    this.name = 'HealthKitAuthorizationError';
  }
}

export class HealthKitNoDataError extends HealthKitError {
  constructor(metric: string) {
    super(`No ${metric} data available`, metric);
    this.name = 'HealthKitNoDataError';
  }
}

export class HealthKitNotAvailableError extends HealthKitError {
  constructor() {
    super('HealthKit is not available on this device', 'system');
    this.name = 'HealthKitNotAvailableError';
  }
}

export class HealthKitNotInitializedError extends HealthKitError {
  constructor() {
    super('HealthKit is not initialized', 'system');
    this.name = 'HealthKitNotInitializedError';
  }
}

/**
 * Helper function to determine error type from HealthKit error messages
 */
export function parseHealthKitError(error: any, metric: string): HealthKitError {
  // Handle different error formats from HealthKit
  let errorMessage = '';
  
  if (typeof error === 'string') {
    errorMessage = error;
  } else if (error && typeof error === 'object') {
    // Handle error objects with message property
    errorMessage = error.message || error.toString();
  } else {
    errorMessage = String(error || 'Unknown error');
  }
  
  const lower = errorMessage.toLowerCase();
  // Authorization errors commonly surface as Code=5 or the phrase below
  if (lower.includes('authorization not determined') || lower.includes('code=5') || lower.includes('not authorized') || lower.includes('authorization')) {
    return new HealthKitAuthorizationError(metric, error);
  }
  
  if (errorMessage.includes('No data') || errorMessage.includes('Code=3')) {
    return new HealthKitNoDataError(metric);
  }
  
  return new HealthKitError(`HealthKit error for ${metric}: ${errorMessage}`, metric, error);
}
