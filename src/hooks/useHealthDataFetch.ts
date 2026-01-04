/**
 * Generic data fetching hook that encapsulates common patterns:
 * - Loading state management
 * - Error handling
 * - Retry logic with exponential backoff
 * - Request cancellation
 * - Auto-refresh intervals
 * - Safe state updates (prevents updates after unmount)
 */

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useSafeState } from './utils/useSafeState';
import { useErrorHandler, ErrorHandlerOptions } from './utils/useErrorHandler';
import { useRetry, RetryOptions } from './utils/useRetry';
import { useCancellation } from './utils/useCancellation';

export interface FetchOptions<TData> {
  /**
   * Async function that fetches the data
   */
  fetchFn: () => Promise<TData>;
  
  /**
   * Initial data value (default: null)
   */
  initialData?: TData | null;
  
  /**
   * Whether fetching is enabled (default: true)
   * When false, hook will not fetch on mount or when dependencies change
   */
  enabled?: boolean;
  
  /**
   * Dependencies that trigger re-fetch when they change
   * Similar to useEffect dependencies
   */
  dependencies?: any[];
  
  /**
   * Callback called when fetch succeeds
   */
  onSuccess?: (data: TData) => void;
  
  /**
   * Callback called when fetch fails
   */
  onError?: (error: Error) => void;
  
  /**
   * Custom error handler function
   * Overrides default error formatting
   */
  errorHandler?: (error: unknown) => string;
  
  /**
   * Error handler options (passed to useErrorHandler)
   */
  errorOptions?: ErrorHandlerOptions;
  
  /**
   * Retry configuration
   * If provided, failed fetches will be retried
   */
  retry?: RetryOptions;
  
  /**
   * Whether to cancel requests on unmount (default: true)
   */
  cancelOnUnmount?: boolean;
  
  /**
   * Auto-refresh interval in milliseconds
   * If provided, hook will refetch at this interval
   */
  refreshInterval?: number;
  
  /**
   * Transform function applied to fetched data
   */
  transform?: (data: TData) => TData;
  
  /**
   * Validation function
   * If returns false, fetch is treated as failed
   */
  validate?: (data: TData) => boolean;
}

export interface UseHealthDataFetchReturn<TData> {
  /**
   * The fetched data (null if not yet loaded or error occurred)
   */
  data: TData | null;
  
  /**
   * Whether a fetch is currently in progress
   */
  loading: boolean;
  
  /**
   * Error message if fetch failed (null if no error)
   */
  error: string | null;
  
  /**
   * Manually trigger a refetch
   */
  refetch: () => Promise<void>;
  
  /**
   * Reset state to initial values
   */
  reset: () => void;
  
  /**
   * Cancel the current request
   */
  cancel: () => void;
  
  /**
   * Whether a fetch is currently in progress (alias for loading)
   */
  isFetching: boolean;
  
  /**
   * Whether fetch succeeded and data is available
   */
  isSuccess: boolean;
  
  /**
   * Whether fetch failed
   */
  isError: boolean;
  
  /**
   * Whether data is empty/null
   */
  isEmpty: boolean;
  
  /**
   * Number of fetch attempts (including retries)
   */
  fetchCount: number;
  
  /**
   * Timestamp of last successful fetch (null if never succeeded)
   */
  lastFetchTime: number | null;
}

/**
 * Generic hook for fetching health data with built-in patterns
 * 
 * @template TData - Type of data being fetched
 * @param options - Fetch configuration options
 * @returns Fetch state and control functions
 * 
 * @example
 * const { data, loading, error, refetch } = useHealthDataFetch({
 *   fetchFn: () => HealthKitService.getHeartRate(),
 *   retry: { maxAttempts: 3, delay: 1000 },
 *   refreshInterval: 5 * 60 * 1000, // 5 minutes
 * });
 */
export const useHealthDataFetch = <TData>(
  options: FetchOptions<TData>
): UseHealthDataFetchReturn<TData> => {
  const {
    fetchFn,
    initialData = null,
    enabled = true,
    dependencies = [],
    onError,
    onSuccess,
    errorHandler: customErrorHandler,
    errorOptions,
    retry: retryOptions,
    cancelOnUnmount = true,
    refreshInterval,
    transform,
    validate,
  } = options;
  
  // State management using safe state
  interface FetchState {
    data: TData | null;
    loading: boolean;
    error: string | null;
    fetchCount: number;
    lastFetchTime: number | null;
  }
  
  const { state, setState, isMounted } = useSafeState<FetchState>({
    data: initialData,
    loading: false,
    error: null,
    fetchCount: 0,
    lastFetchTime: null,
  });
  
  // Utilities
  const { handleError } = useErrorHandler();
  const { retry } = useRetry();
  const { createController, cancel: cancelRequest } = useCancellation();
  
  // Track current fetch to prevent concurrent fetches
  const isFetchingRef = useRef(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  
  /**
   * Internal fetch function
   */
  const fetch = useCallback(async (): Promise<void> => {
    // Don't fetch if disabled
    if (!enabled) {
      return;
    }
    
    // Don't fetch if already fetching
    if (isFetchingRef.current) {
      return;
    }
    
    // Don't fetch if component is unmounted
    if (!isMounted()) {
      return;
    }
    
    isFetchingRef.current = true;
    setState({ loading: true, error: null });
    
    // Create abort controller if cancellation is enabled
    if (cancelOnUnmount) {
      const controller = createController();
      abortControllerRef.current = controller;
    }
    
    try {
      // Wrap fetch function with retry if configured
      const fetchPromise = retryOptions
        ? retry(fetchFn, retryOptions)
        : fetchFn();
      
      const result = await fetchPromise;
      
      // Check if request was cancelled
      if (abortControllerRef.current?.signal.aborted) {
        return;
      }
      
      // Check if component is still mounted
      if (!isMounted()) {
        return;
      }
      
      // Transform data if provided
      let transformedData = transform ? transform(result) : result;
      
      // Validate data if provided
      if (validate && !validate(transformedData)) {
        throw new Error('Data validation failed');
      }
      
      // Update state with fetched data
      setState({
        data: transformedData,
        loading: false,
        error: null,
        fetchCount: state.fetchCount + 1,
        lastFetchTime: Date.now(),
      });
      
      // Call success callback
      onSuccess?.(transformedData);
      
    } catch (error) {
      // Check if request was cancelled
      if (abortControllerRef.current?.signal.aborted) {
        return;
      }
      
      // Check if component is still mounted
      if (!isMounted()) {
        return;
      }
      
      // Handle error
      const errorMessage = customErrorHandler
        ? customErrorHandler(error)
        : handleError(
            error,
            'Failed to fetch data',
            errorOptions || {}
          );
      
      setState({
        loading: false,
        error: errorMessage,
        fetchCount: state.fetchCount + 1,
      });
      
      // Create error object for callback
      const errorObj = error instanceof Error
        ? error
        : new Error(errorMessage || 'Unknown error');
      
      // Call error callback
      onError?.(errorObj);
      
    } finally {
      isFetchingRef.current = false;
      abortControllerRef.current = null;
    }
  }, [
    enabled,
    fetchFn,
    isMounted,
    setState,
    state.fetchCount,
    retryOptions,
    cancelOnUnmount,
    createController,
    retry,
    transform,
    validate,
    customErrorHandler,
    errorOptions,
    handleError,
    onSuccess,
    onError,
    // Include dependencies in the dependency array
    // eslint-disable-next-line react-hooks/exhaustive-deps
    ...dependencies,
  ]);
  
  /**
   * Reset state to initial values
   */
  const reset = useCallback(() => {
    setState({
      data: initialData,
      loading: false,
      error: null,
    });
  }, [setState, initialData]);
  
  /**
   * Manually trigger a refetch
   */
  const refetch = useCallback(async () => {
    await fetch();
  }, [fetch]);
  
  /**
   * Cancel the current request
   */
  const cancel = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    cancelRequest();
    isFetchingRef.current = false;
    setState({ loading: false });
  }, [cancelRequest, setState]);
  
  // Initial fetch on mount
  useEffect(() => {
    if (enabled) {
      fetch();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, fetch]); // Only re-fetch when enabled changes or fetch function changes
  
  // Auto-refresh interval
  useEffect(() => {
    if (!refreshInterval || !enabled) {
      return;
    }
    
    const interval = setInterval(() => {
      // Only refetch if not currently loading
      if (!state.loading && !isFetchingRef.current) {
        fetch();
      }
    }, refreshInterval);
    
    return () => clearInterval(interval);
  }, [refreshInterval, enabled, state.loading, fetch]);
  
  // Computed values
  const isFetching = state.loading && isFetchingRef.current;
  const isSuccess = !!state.data && !state.error;
  const isError = !!state.error;
  const isEmpty = state.data === null || state.data === undefined;
  
  return {
    data: state.data,
    loading: state.loading,
    error: state.error,
    refetch,
    reset,
    cancel,
    isFetching,
    isSuccess,
    isError,
    isEmpty,
    fetchCount: state.fetchCount,
    lastFetchTime: state.lastFetchTime,
  };
};






