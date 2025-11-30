import { useCallback } from 'react';

/**
 * Retry utility hook with exponential backoff support
 * 
 * @returns Object with retry function
 * 
 * @example
 * const { retry } = useRetry();
 * const result = await retry(
 *   () => fetchData(),
 *   {
 *     maxAttempts: 3,
 *     delay: 1000,
 *     backoff: true,
 *     onRetry: (attempt, error) => console.log(`Retry ${attempt}`),
 *   }
 * );
 */
export interface RetryOptions {
  /**
   * Maximum number of retry attempts (default: 3)
   */
  maxAttempts?: number;
  
  /**
   * Initial delay between retries in milliseconds (default: 1000)
   */
  delay?: number;
  
  /**
   * Whether to use exponential backoff (default: true)
   * If true, delay doubles with each retry attempt
   */
  backoff?: boolean;
  
  /**
   * Callback called before each retry attempt
   */
  onRetry?: (attempt: number, error: Error) => void;
  
  /**
   * Whether to retry on specific errors only
   */
  shouldRetry?: (error: Error) => boolean;
}

export const useRetry = () => {
  /**
   * Retry a function with configurable attempts and backoff
   * 
   * @param fn - The async function to retry
   * @param options - Retry configuration options
   * @returns Result of the function
   * @throws Last error if all retries fail
   */
  const retry = useCallback(async <T>(
    fn: () => Promise<T>,
    options: RetryOptions = {}
  ): Promise<T> => {
    const {
      maxAttempts = 3,
      delay = 1000,
      backoff = true,
      onRetry,
      shouldRetry,
    } = options;
    
    let lastError: Error | null = null;
    
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await fn();
      } catch (error) {
        lastError = error instanceof Error ? error : new Error(String(error));
        
        // Check if we should retry this error
        if (shouldRetry && !shouldRetry(lastError)) {
          throw lastError;
        }
        
        // Don't retry on last attempt
        if (attempt >= maxAttempts) {
          break;
        }
        
        // Calculate wait time
        const waitTime = backoff
          ? delay * Math.pow(2, attempt - 1)
          : delay;
        
        // Call onRetry callback
        onRetry?.(attempt, lastError);
        
        // Wait before retrying
        await new Promise(resolve => setTimeout(resolve, waitTime));
      }
    }
    
    // Throw last error if all retries failed
    throw lastError || new Error('Retry failed after all attempts');
  }, []);
  
  return { retry };
};

