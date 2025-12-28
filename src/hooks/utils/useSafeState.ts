import { useState, useCallback, useRef, useEffect } from 'react';

/**
 * Safe state hook that prevents state updates after component unmounts
 * 
 * @template T - The type of the state
 * @param initialState - Initial state value
 * @returns Object with state, safe setState function, and mounted check
 * 
 * @example
 * const { state, setState, isMounted } = useSafeState({ data: null, loading: false });
 * 
 * // Safe to call even if component unmounts
 * setState({ loading: true });
 */
export const useSafeState = <T>(initialState: T) => {
  const isMountedRef = useRef(true);
  const [state, setState] = useState<T>(initialState);
  
  // Mark component as unmounted on cleanup
  useEffect(() => {
    return () => {
      isMountedRef.current = false;
    };
  }, []);
  
  /**
   * Safe setState that checks if component is still mounted before updating
   */
  const safeSetState = useCallback((updates: Partial<T> | ((prev: T) => T)) => {
    if (!isMountedRef.current) {
      console.warn('[useSafeState] Attempted to update state after unmount');
      return;
    }
    
    setState(prev => {
      if (typeof updates === 'function') {
        return updates(prev);
      }
      return { ...prev, ...updates };
    });
  }, []);
  
  /**
   * Check if component is still mounted
   */
  const isMounted = useCallback(() => {
    return isMountedRef.current;
  }, []);
  
  return {
    state,
    setState: safeSetState,
    isMounted,
  };
};






