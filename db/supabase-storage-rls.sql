-- Supabase Storage hardening for the `profile-media` bucket.
-- Run in the Supabase SQL editor (project dashboard) — this is NOT part of
-- the D1 migrations. The app's media gateway (supabase/profile-media) uses
-- the service_role key server-side, which bypasses RLS; everyone else must
-- get NO direct access, so that a leaked anon key cannot read/write photos.
--
-- Rollback: re-create the intended storage policies in the dashboard.
-- The statements below are intentionally conservative: they make the bucket
-- private and remove any permissive object policies for this bucket.

-- 1. Bucket must be private (direct public URLs then return 400/404).
UPDATE storage.buckets SET public = false WHERE id = 'profile-media';

-- 2. Ensure RLS is enabled on storage.objects (it is by default in
--    Supabase; enabling again is a harmless no-op).
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;

-- 3. Drop any existing policies on storage.objects that reference the
--    profile-media bucket, leaving only the service_role path (which does
--    not need a policy). Dynamic block: safe when no such policies exist.
DO $$
DECLARE pol record;
BEGIN
  FOR pol IN
    SELECT policyname FROM pg_policies
    WHERE schemaname = 'storage' AND tablename = 'objects'
      AND (qual LIKE '%profile-media%' OR with_check LIKE '%profile-media%')
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', pol.policyname);
  END LOOP;
END $$;

-- 4. Verify afterwards (expect: public = false, and no rows returned):
--    SELECT id, public FROM storage.buckets WHERE id = 'profile-media';
--    SELECT policyname, cmd, roles FROM pg_policies
--      WHERE schemaname='storage' AND tablename='objects';
