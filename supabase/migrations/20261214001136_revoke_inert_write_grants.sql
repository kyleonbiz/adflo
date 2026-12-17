-- Revokes write privileges that the signed-in role held on three tables: insert on documents, update on document_tags and
-- update on document_tag_assignments. This file records a change already applied to the production database, so the repo
-- matches what is live. Running it again is harmless.
revoke insert on public.documents from authenticated;
revoke update on public.document_tags from authenticated;
revoke update on public.document_tag_assignments from authenticated;
