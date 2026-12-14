-- Three write privileges that signed-in users held but no row-level-security policy allowed (found in the staging audit).
-- They did nothing, because RLS denied every attempt, but a grant with no policy behind it is a trap if someone adds a
-- permissive policy later. Documents are created by the service role during upload; tag links and tags are only
-- inserted and deleted from the app.
revoke insert on public.documents from authenticated;
revoke update on public.document_tags from authenticated;
revoke update on public.document_tag_assignments from authenticated;
