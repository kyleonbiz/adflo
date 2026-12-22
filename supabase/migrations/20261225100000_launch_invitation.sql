-- When each person on the launch list was sent their January 15 invitation. Set just before sending, so it is sent once.
alter table public.launch_list_signups add column if not exists invitation_sent_at timestamptz;
