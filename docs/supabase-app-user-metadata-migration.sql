-- Run this migration in your Supabase SQL editor to create app_user_metadata table.
-- See docs/plan-app-user-metadata.md for full spec.

CREATE TABLE IF NOT EXISTS app_user_metadata (
  app_install_id UUID NOT NULL,
  auth_user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  anon_user_id TEXT NOT NULL,
  anon_label TEXT NOT NULL,
  timezone TEXT,
  device_model TEXT,
  ios_version TEXT,
  app_build TEXT,
  install_at TIMESTAMPTZ NOT NULL,
  session_index INTEGER NOT NULL DEFAULT 0,
  last_active_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  PRIMARY KEY (app_install_id, auth_user_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_app_user_metadata_anon_user_id ON app_user_metadata(anon_user_id);

ALTER TABLE app_user_metadata ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS app_user_metadata_rls ON app_user_metadata;
CREATE POLICY app_user_metadata_rls ON app_user_metadata
  FOR ALL
  USING (auth.uid() = auth_user_id)
  WITH CHECK (auth.uid() = auth_user_id);
