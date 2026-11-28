-- Remove Letterboxd verification-code reviews that were synced into the feed as posts.
delete from public.items
where source = 'letterboxd'
  and coalesce(payload->>'review', '') ~* 'TAP-?[A-Z2-9]{4}-?[A-Z2-9]{4}';
