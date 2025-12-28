import { useCallback } from 'react';
import { HealthKitAuthorizationError } from '../../services/HealthKitErrors';

/**
 * Error handler utility hook for consistent error handling across hooks
 * 
 * @returns Object with handleError function
 * 
 * @example
 * const { handleError } = useErrorHandler();
 * const errorMessage = handleError(error, 'Failed to fetch data', {
 *   showAlert: true,
 *   skipAuthErrors: true,
 * });
 */
export interface ErrorHandlerOptions {
  /**
   * Whether to show an alert dialog for the error
   */
  showAlert?: boolean;
  
  /**
   * Skip handling HealthKit authorization errors (these are handled separately)
   */
  skipAuthErrors?: boolean;
  
  /**
   * Custom error message formatter
   */
  formatMessage?: (error: unknown) => string;
}

export const useErrorHandler = () => {
  /**
   * Handle and format errors consistently
   * 
   * @param error - The error to handle
   * @param defaultMessage - Default message if error doesn't have one
   * @param options - Error handling options
   * @returns Formatted error message
   */
  const handleError = useCallback((
    error: unknown,
    defaultMessage: string,
    options: ErrorHandlerOptions = {}
  ): string => {
    const {
      showAlert = false,
      skipAuthErrors = true,
      formatMessage,
    } = options;
    
    // Skip auth errors if requested (these are handled separately)
    if (skipAuthErrors && error instanceof HealthKitAuthorizationError) {
      return '';
    }
    
    // Use custom formatter if provided
    if (formatMessage) {
      const message = formatMessage(error);
      if (message) return message;
    }
    
    // Extract error message
    let errorMessage: string;
    if (error instanceof Error) {
      errorMessage = error.message;
    } else if (typeof error === 'string') {
      errorMessage = error;
    } else if (error && typeof error === 'object' && 'message' in error) {
      errorMessage = String(error.message);
    } else {
      errorMessage = String(error);
    }
    
    // Use default message if error message is empty
    const finalMessage = errorMessage || defaultMessage;
    
    // Log error for debugging
    console.error('[Error Handler]', finalMessage, error);
    
    // Show alert if requested
    if (showAlert && finalMessage) {
      // Note: Alert would need to be imported from react-native if needed
      // For now, we'll just log it and let the caller handle alerts
      console.warn('[Error Handler] Alert requested but not shown - implement Alert in component');
    }
    
    return finalMessage;
  }, []);
  
  return { handleError };
};






