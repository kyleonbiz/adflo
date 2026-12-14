-- The text read from a document (for search and previews) can be fetched through one function that checks membership.
--
-- Note for later: the API roles can still select content_text and search_vector straight from public.documents. Closing that
-- means moving the search functions (dms_query_documents and six others, all SQL with invoker rights) to security definer
-- with their own role checks, which is a deliberate change to review on its own. Members can already download any file
-- they can read, so the text is not hidden from them in any case.
create or replace function public.dms_document_text(p_workspace uuid, p_document uuid)
returns text language sql stable security definer set search_path = '' as $$
  select left(d.content_text, 20000)
  from public.documents d
  where d.id = p_document and d.workspace_id = p_workspace and d.deleted_at is null
    and public.dms_role(p_workspace) is not null
$$;
revoke all on function public.dms_document_text(uuid, uuid) from public, anon;
grant execute on function public.dms_document_text(uuid, uuid) to authenticated;
