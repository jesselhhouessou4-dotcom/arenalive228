ALTER TABLE public.sex ENABLE ROW LEVEL SECURITY;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.sex FROM anon, authenticated;
GRANT SELECT ON public.sex TO anon, authenticated;
GRANT ALL ON public.sex TO service_role;
DROP POLICY IF EXISTS "sex public read" ON public.sex;
CREATE POLICY "sex public read" ON public.sex FOR SELECT TO anon, authenticated USING (true);