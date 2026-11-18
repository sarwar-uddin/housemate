-- Local development only (runs on `supabase db reset`). Never used in production.
-- Sign up in the app as creator@test.local (any password, 8+ characters) to create
-- a household, then invite more test addresses from the House screen.
insert into public.app_creators (email, note)
values ('creator@test.local', 'local development account');
