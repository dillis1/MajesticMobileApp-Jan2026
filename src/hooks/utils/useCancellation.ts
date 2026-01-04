import { useRef, useEffect, useCallback } from 'react';

/**
 * Cancellation utility hook for aborting requests
 * 
 * @returns Object with createController and cancel functions
 * 
 * @example
 * const { createController, cancel } = useCancellation();
 * 
 * const controller = createController();
 * fetch(url, { signal: controller.signal });
 * 
 * // Cancel all requests
 * cancel();
 */
export const useCancellation = () => {
  const abortControllerRef = useRef<AbortController | null>(null);
  
  /**
   * Create a new AbortController and cancel the previous one
   * Useful for canceling previous requests when a new one starts
   * 
   * @returns New AbortController
   */
  const createController = useCallback(() => {
    // Cancel previous request if it exists
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    
    // Create new controller
    abortControllerRef.current = new AbortController();
    return abortControllerRef.current;
  }, []);
  
  /**
   * Cancel the current request
   */
  const cancel = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);
  
  // Cancel on unmount
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);
  
  return { createController, cancel };
};






