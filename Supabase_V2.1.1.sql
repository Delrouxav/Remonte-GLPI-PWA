-- Remonte GLPI V2.1.1 : paramètres par compte, sans modification des fiches.
create table if not exists public.glpi_notification_settings (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 settings jsonb not null check (jsonb_typeof(settings) = 'object'),
 revision uuid not null default gen_random_uuid()
);
alter table public.glpi_notification_settings enable row level security;
revoke all on public.glpi_notification_settings from anon;
grant select, insert, update on public.glpi_notification_settings to authenticated;
drop policy if exists glpi_notification_own on public.glpi_notification_settings;
create policy glpi_notification_own on public.glpi_notification_settings for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
