import { useState, useEffect, useCallback, useRef } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY_OPENED        = 'health_tab_opened_once';
const KEY_POST_SESSIONS = 'post_open_pulse_sessions_shown';

export function useTabPulse(): { shouldPulse: boolean; markEngaged: () => void } {
  const [shouldPulse, setShouldPulse] = useState(false);
  const countedThisSessionRef = useRef(false);

  useEffect(() => {
    (async () => {
      const opened = await AsyncStorage.getItem(KEY_OPENED);
      if (!opened) {
        // Phase 1: user has never opened Health tab — pulse every session
        setShouldPulse(true);
        return;
      }
      // Phase 2: opened before — pulse for 2 more sessions then stop
      if (countedThisSessionRef.current) return;
      countedThisSessionRef.current = true;
      const raw = await AsyncStorage.getItem(KEY_POST_SESSIONS);
      const count = parseInt(raw ?? '0', 10);
      if (count >= 2) return;
      await AsyncStorage.setItem(KEY_POST_SESSIONS, String(count + 1));
      setShouldPulse(true);
    })();
  }, []);

  const markEngaged = useCallback(async () => {
    setShouldPulse(false);
    await AsyncStorage.setItem(KEY_OPENED, 'true');
    // KEY_POST_SESSIONS intentionally not touched here —
    // follow-up session counting starts from the next app open
  }, []);

  return { shouldPulse, markEngaged };
}
