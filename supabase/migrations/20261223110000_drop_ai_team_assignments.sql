-- The AI team feature was removed. Its assignment table was empty; drop it and its helper function.
drop table if exists public.ai_team_assignments;
drop function if exists public.ai_team_touch();
