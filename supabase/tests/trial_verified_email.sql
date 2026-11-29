-- A free trial belongs to a confirmed email: signing up with someone else's address proves nothing.
\set ON_ERROR_STOP 1
\set QUIET 1
set client_min_messages = notice;
\set unconf '''ee000000-0000-4000-8000-0000000000a1'''
\set conf '''ee000000-0000-4000-8000-0000000000a2'''
insert into auth.users (id, email, email_confirmed_at) values (:unconf, 'victim@verify.test', null), (:conf, 'real@verify.test', now());
update public.signup_settings set open = true;
set adflo.test_fixture = off;

select t.as_user(:unconf::uuid);
select t.fails('an unconfirmed email cannot start a trial', $$select * from public.start_trial('Squat Co', 'Squatter')$$, 'Confirm your email');
select t.as_user(:conf::uuid);
select t.ok('a confirmed email can', (select count(*) from public.start_trial('Real Co', 'Real Person')) = 1);
select t.ok('...and finds its own trial', (select count(*) from public.my_trial()) = 1);

-- The unconfirmed account holds the trial's address as far as the account table goes: it must not find or activate it.
reset role;
update auth.users set email = 'real@verify.test', email_confirmed_at = null where id = :unconf;
select t.as_user(:unconf::uuid);
select t.ok('an unconfirmed account cannot look up that trial', (select count(*) from public.my_trial()) = 0);
reset role;
update public.clients set stripe_subscription_id = 'sub_test', billing_status = 'active' where lower(owner_email) = 'real@verify.test';
select t.fails('...nor activate its workspace', format($$select public.activate_trial_workspace(%L, %L)$$, (select id from public.clients where lower(owner_email) = 'real@verify.test'), :unconf), 'does not own this trial');
reset role;
\echo ALL TRIAL VERIFIED EMAIL TESTS PASSED
