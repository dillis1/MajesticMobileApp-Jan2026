/**
 * Supabase client for app user metadata sync.
 * Set via setSupabaseConfig() or SUPABASE_URL/SUPABASE_ANON_KEY env vars (e.g. react-native-config).
 */
import { createClient, SupabaseClient } from '@supabase/supabase-js';

let SUPABASE_URL = (typeof process !== 'undefined' && process.env?.SUPABASE_URL) ?? '';
let SUPABASE_ANON_KEY = (typeof process !== 'undefined' && process.env?.SUPABASE_ANON_KEY) ?? '';

export function setSupabaseConfig(url: string, anonKey: string): void {
  SUPABASE_URL = url;
  SUPABASE_ANON_KEY = anonKey;
  _client = null;
}

let _client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return null;
  }
  if (!_client) {
    _client = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
  return _client;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
}
