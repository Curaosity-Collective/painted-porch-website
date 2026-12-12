DROP POLICY IF EXISTS "Site video slots publicly readable" ON public.site_video_slots;
CREATE POLICY "Admins or editors can view slots" ON public.site_video_slots
  FOR SELECT TO authenticated
  USING ((select public.is_admin_or_editor((select auth.uid()))));

REVOKE SELECT ON public.site_videos FROM anon;
GRANT SELECT (slot_key, video_url, poster_url) ON public.site_videos TO anon;