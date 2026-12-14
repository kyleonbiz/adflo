-- Supabase gives the API roles (anon, authenticated) every privilege on new public tables by default, including TRUNCATE,
-- REFERENCES and TRIGGER. Row security does not stop TRUNCATE, so a signed-in or anonymous request could empty a table outright.
-- The app never needs those three privileges: its reads and writes use select, insert, update and delete behind row security,
-- and the server uses the service role. Take them away from every existing public table and from tables created later.
revoke truncate, references, trigger on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke truncate, references, trigger on tables from anon, authenticated;
