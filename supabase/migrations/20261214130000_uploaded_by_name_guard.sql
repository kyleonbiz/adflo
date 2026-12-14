-- Security open item 14: "Uploaded by" label cannot be edited by clients.
--
-- dms_begin_upload already takes the uploader's name from the workspace membership. This adds the
-- missing half: the documents guard trigger now also refuses direct writes to uploaded_by_name, so an
-- editor cannot rename the uploader through the API. Only the upload RPCs (dms.rpc = '1') may set it.
-- The rest of the guard is unchanged from 20261023000007_dms_content_search.sql.

create or replace function public.dms_documents_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if coalesce(current_setting('dms.rpc', true), '') = '1' then
    return new;
  end if;
  if new.workspace_id is distinct from old.workspace_id
     or new.storage_key is distinct from old.storage_key
     or new.mime_type is distinct from old.mime_type
     or new.size_bytes is distinct from old.size_bytes
     or new.status is distinct from old.status
     or new.current_version is distinct from old.current_version
     or new.uploaded_by is distinct from old.uploaded_by
     or new.uploaded_by_name is distinct from old.uploaded_by_name
     or new.original_name is distinct from old.original_name
     or new.created_at is distinct from old.created_at
     or new.content_text is distinct from old.content_text
     or new.content_status is distinct from old.content_status
     or new.content_reason is distinct from old.content_reason
     or new.content_indexed_at is distinct from old.content_indexed_at
     or new.content_version is distinct from old.content_version then
    raise exception 'protected_column' using errcode = '42501';
  end if;
  return new;
end $$;
