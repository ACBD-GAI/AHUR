-- ARTECHMAN: enable database change notifications for live inquiry communication.
-- Safe to run more than once. This does NOT change table data, grants, or RLS policies.
-- Supabase Postgres Changes can publish these tables after they are added here.

DO $$
DECLARE
  table_name text;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    RAISE NOTICE 'Publication supabase_realtime does not exist. Create/enable the Supabase Realtime publication first.';
    RETURN;
  END IF;

  FOREACH table_name IN ARRAY ARRAY[
    'service_requests',
    'request_messages',
    'quotes',
    'payments'
  ]
  LOOP
    IF to_regclass('public.' || quote_ident(table_name)) IS NULL THEN
      RAISE NOTICE 'Skipping public.% because the table does not exist.', table_name;
    ELSIF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = table_name
    ) THEN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', table_name);
      RAISE NOTICE 'Enabled Realtime for public.%', table_name;
    ELSE
      RAISE NOTICE 'public.% is already enabled for Realtime.', table_name;
    END IF;
  END LOOP;
END $$;

-- Verify the four tables are present in the publication.
SELECT schemaname, tablename
FROM pg_publication_tables
WHERE pubname = 'supabase_realtime'
  AND schemaname = 'public'
  AND tablename IN ('service_requests','request_messages','quotes','payments')
ORDER BY tablename;
