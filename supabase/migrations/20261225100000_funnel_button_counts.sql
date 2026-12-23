-- The anonymous daily counters also count which website buttons are pressed (see src/lib/funnel/events.ts). Still no cookie,
-- address or identifier: only "this button was pressed today". The list must match BUTTON_LABELS in that file.
alter table public.funnel_counts drop constraint if exists funnel_counts_event_check;
alter table public.funnel_counts add constraint funnel_counts_event_check check (event in (
  'visit', 'demo_open', 'signup_view',
  'cta_hero', 'cta_demo', 'cta_nav', 'cta_band', 'cta_tour', 'cta_pricing_standard', 'cta_pricing_ai', 'cta_sticky', 'cta_sales', 'calc_use'
));
