-- Remonte GLPI V2.3.0 TEST.
-- Exécuter d'abord sur une copie de TEST de la base existante. Transaction atomique.
begin;
alter table public.glpi_postes
  add column if not exists deleted_by230 text,
  add column if not exists purged_at230 timestamptz;
-- Conserver les politiques existantes et imposer en plus le propriétaire du compte.
alter table public.glpi_postes enable row level security;
drop policy if exists glpi_owner_guard230 on public.glpi_postes;
create policy glpi_owner_guard230 on public.glpi_postes as restrictive for all to authenticated
 using (owner_id=auth.uid()) with check (owner_id=auth.uid());
create table if not exists public.glpi_audit230 (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  poste_id uuid not null,
  recorded_at timestamptz not null default clock_timestamp(),
  actor text not null,
  intervenant text not null default '',
  materiel text not null default '',
  inventaire text not null default '',
  numero_serie text not null default '',
  action text not null,
  operation_id uuid,
  changes jsonb not null
);
alter table public.glpi_audit230 add column if not exists inventaire text not null default '', add column if not exists numero_serie text not null default '';
create index if not exists glpi_audit230_owner_date on public.glpi_audit230(owner_id,recorded_at desc,id);
alter table public.glpi_audit230 enable row level security;
revoke all on public.glpi_audit230 from public,anon,authenticated;
grant select on public.glpi_audit230 to authenticated;
drop policy if exists glpi_audit230_read on public.glpi_audit230;
create policy glpi_audit230_read on public.glpi_audit230 for select to authenticated using (owner_id=auth.uid());
create table if not exists public.glpi_retention230 (
 owner_id uuid primary key references auth.users(id) on delete cascade,
 days integer not null default 30 check(days in (7,15,30,60,90,180,365)),
 revision uuid not null default gen_random_uuid()
);
alter table public.glpi_retention230 enable row level security;
revoke all on public.glpi_retention230 from public,anon,authenticated;
grant select,insert,update on public.glpi_retention230 to authenticated;
drop policy if exists glpi_retention230_own on public.glpi_retention230;
create policy glpi_retention230_own on public.glpi_retention230 for all to authenticated
 using (owner_id=auth.uid()) with check(owner_id=auth.uid());

-- Empêcher une ancienne application de réactiver une fiche supprimée par un PATCH ordinaire.
-- Les transitions de restauration/purge sont réservées à la fonction contrôlée ci-dessous.
create or replace function public.glpi_guard230() returns trigger
language plpgsql set search_path=pg_catalog,public as $$
begin
 if tg_op='UPDATE' then
   if old.owner_id is distinct from new.owner_id or old.id is distinct from new.id then
     raise exception 'Identité de fiche immuable';
   end if;
   if old.purged_at230 is not null then
     raise exception 'Fiche déjà supprimée définitivement';
   end if;
   if current_user in ('authenticated','anon') then
     if old.deleted_at is not null or new.purged_at230 is distinct from old.purged_at230 then
       raise exception 'Utiliser la corbeille V2.3.0';
     end if;
     if new.deleted_at is not null then new.deleted_by230 := coalesce(auth.jwt()->>'email',auth.uid()::text,'Inconnu');
     elsif new.deleted_by230 is distinct from old.deleted_by230 then raise exception 'Auteur de suppression réservé';
     end if;
   end if;
   new.updated_at := clock_timestamp();
 elsif new.purged_at230 is not null or new.deleted_at is not null then
   raise exception 'Création de fiche supprimée interdite';
 end if;
 return new;
end $$;
drop trigger if exists glpi_guard230 on public.glpi_postes;
create trigger glpi_guard230 before insert or update on public.glpi_postes for each row execute function public.glpi_guard230();

-- Instantanés d'audit : champs métier, contrôles et métadonnées des interventions.
-- Les photos elles-mêmes ne sont pas dupliquées dans l'audit.
create or replace function public.glpi_fields230(p public.glpi_postes) returns jsonb
language sql stable set search_path=pg_catalog,public as $$
 select jsonb_build_object('nom_asei',(p).nom_asei,'inventaire',(p).inventaire,'numero_serie',(p).numero_serie,
 'intervenant',(p).intervenant,'commentaire',(p).commentaire,
 'intervention',coalesce((p).historique::jsonb-> -1,'null'::jsonb),
 'nombre_interventions',jsonb_array_length(case when jsonb_typeof((p).historique::jsonb)='array' then (p).historique::jsonb else '[]'::jsonb end),
 'photos',coalesce((select jsonb_agg(jsonb_build_object('nom',x->>'name','empreinte',md5(coalesce(x->>'data','')))) from jsonb_array_elements(case when jsonb_typeof((p).photos::jsonb)='array' then (p).photos::jsonb else '[]'::jsonb end) x),'[]'::jsonb),
 'deleted_at',(p).deleted_at,'deleted_by230',(p).deleted_by230,'purged_at230',(p).purged_at230)
 || case when jsonb_typeof((p).controles::jsonb)='object' then (p).controles::jsonb else '{}'::jsonb end
$$;
create or replace function public.glpi_log230() returns trigger
language plpgsql security definer set search_path=pg_catalog,public as $$
declare a jsonb := '{}'::jsonb; b jsonb; delta jsonb; kind text;
 op text := nullif(current_setting('glpi230.operation',true),'');
begin
 b:=public.glpi_fields230(new);
 if tg_op='INSERT' then kind:='creation';
 else
   a:=public.glpi_fields230(old);
   kind:=case when new.purged_at230 is not null and old.purged_at230 is null then 'purge'
              when old.deleted_at is null and new.deleted_at is not null then 'corbeille'
              when old.deleted_at is not null and new.deleted_at is null then 'restauration'
              when op is not null then 'groupe' else 'modification' end;
 end if;
 select coalesce(jsonb_object_agg(k,jsonb_build_object('avant',a->k,'apres',b->k)),'{}'::jsonb) into delta
 from (select jsonb_object_keys(a||b) k) keys where a->k is distinct from b->k;
 if delta='{}'::jsonb then return new; end if;
 insert into public.glpi_audit230(owner_id,poste_id,actor,intervenant,materiel,inventaire,numero_serie,action,operation_id,changes)
 values(new.owner_id,new.id,coalesce(auth.jwt()->>'email',auth.uid()::text,'Administration'),
 coalesce(nullif(new.intervenant,''),case when tg_op='UPDATE' then old.intervenant end,''),
 coalesce(nullif(new.nom_asei,''),nullif(new.inventaire,''),nullif(new.numero_serie,''),
   case when tg_op='UPDATE' then coalesce(nullif(old.nom_asei,''),nullif(old.inventaire,''),nullif(old.numero_serie,'')) end,new.id::text),
 coalesce(nullif(new.inventaire,''),case when tg_op='UPDATE' then old.inventaire end,''),
 coalesce(nullif(new.numero_serie,''),case when tg_op='UPDATE' then old.numero_serie end,''),
 kind,op::uuid,delta);
 return new;
end $$;
revoke all on function public.glpi_log230() from public,anon,authenticated;
drop trigger if exists glpi_log230 on public.glpi_postes;
create trigger glpi_log230 after insert or update on public.glpi_postes for each row execute function public.glpi_log230();

-- Toute opération est atomique : une seule fiche modifiée ailleurs annule le lot entier.
-- L'ancien contenu d'une fiche purgée est supprimé de la fiche active ; ID/tombstone
-- et audit subsistent pour empêcher une résurrection par un ancien appareil.
create or replace function public.glpi_batch230(
 p_action text, p_targets jsonb, p_patch jsonb, p_operation uuid
) returns setof public.glpi_postes
language plpgsql security definer set search_path=pg_catalog,public as $$
declare
 uid uuid:=auth.uid(); target jsonb; r public.glpi_postes%rowtype;
 c jsonb; h jsonb; tech text; comment text; statut text;
 count_targets integer; stamp timestamptz;
begin
 if uid is null then raise exception 'Connexion requise'; end if;
 if p_action is null or p_action not in ('edit','trash','restore','purge','expire') or p_operation is null then raise exception 'Opération inconnue'; end if;
 if p_targets is null or jsonb_typeof(p_targets)<>'array' then raise exception 'Sélection invalide'; end if;
 count_targets:=jsonb_array_length(p_targets);
 if count_targets<1 or count_targets>500 then raise exception 'Sélection de 1 à 500 fiches requise'; end if;
 if (select count(distinct (x->>'id')::uuid) from jsonb_array_elements(p_targets) x)<>count_targets then raise exception 'Identifiants invalides ou doublons'; end if;
 if p_action='edit' then
   if p_patch is null or jsonb_typeof(p_patch)<>'object' or p_patch='{}'::jsonb then raise exception 'Choisir au moins un champ'; end if;
   if exists(select 1 from jsonb_object_keys(p_patch) k where k not in ('tech','comment','controles')) then raise exception 'Champ interdit'; end if;
   if (p_patch ? 'tech' and jsonb_typeof(p_patch->'tech')<>'string') or (p_patch ? 'comment' and jsonb_typeof(p_patch->'comment')<>'string') then raise exception 'Valeur invalide'; end if;
   if p_patch ? 'controles' then
     if jsonb_typeof(p_patch->'controles')<>'object' then raise exception 'Contrôles invalides'; end if;
     if exists(select 1 from jsonb_each(p_patch->'controles') e where e.key !~ '^[B-L]$' or jsonb_typeof(e.value)<>'string') then raise exception 'Contrôle interdit'; end if;
   end if;
 end if;
 -- Sérialiser la vérification d'identifiants d'une restauration avec les insertions.
 if p_action='restore' then lock table public.glpi_postes in share row exclusive mode; end if;
 -- Verrouillage dans un ordre stable, avec contrôle du propriétaire et de la révision.
 for target in select value from jsonb_array_elements(p_targets) order by value->>'id' loop
   select * into r from public.glpi_postes where id=(target->>'id')::uuid and owner_id=uid for update;
   if not found or r.updated_at is distinct from (target->>'updated_at')::timestamptz then raise exception 'Conflit : une fiche a changé. Aucun changement appliqué.'; end if;
   if r.purged_at230 is not null or ((p_action in ('edit','trash')) <> (r.deleted_at is null)) then raise exception 'État de fiche incompatible. Aucun changement appliqué.'; end if;
   if p_action='expire' and r.deleted_at > clock_timestamp()-make_interval(days=>coalesce((select days from public.glpi_retention230 where owner_id=uid),30)) then
     raise exception 'Conservation non échue. Aucun changement appliqué.';
   end if;
 end loop;
 perform set_config('glpi230.operation',p_operation::text,true);
 for target in select value from jsonb_array_elements(p_targets) order by value->>'id' loop
   select * into strict r from public.glpi_postes where id=(target->>'id')::uuid and owner_id=uid;
   stamp:=clock_timestamp();
   if p_action='edit' then
     c:=coalesce(r.controles::jsonb,'{}'::jsonb)||coalesce(p_patch->'controles','{}'::jsonb);
     tech:=case when p_patch ? 'tech' then p_patch->>'tech' else coalesce(r.intervenant,'') end;
     comment:=case when p_patch ? 'comment' then p_patch->>'comment' else coalesce(r.commentaire,'') end;
     if c is not distinct from r.controles::jsonb and tech is not distinct from coalesce(r.intervenant,'') and comment is not distinct from coalesce(r.commentaire,'') then
       return next r; continue;
     end if;
     statut:=case when c->>'B'='ko v1,10' or c->>'H'='ko' or c->>'E'='non' then 'Anomalie'
       when c->>'B'='ok v1,17' and c->>'C' in ('oui','non') and c->>'E'='oui' and c->>'H'='ok' then 'Conforme' else 'À vérifier' end;
     h:=coalesce(r.historique::jsonb,'[]'::jsonb)||jsonb_build_array(jsonb_build_object('date',stamp,'tech',tech,'comment',comment,'status',statut));
     update public.glpi_postes set controles=c,intervenant=tech,commentaire=comment,historique=h,updated_at=stamp where id=r.id returning * into r;
   elsif p_action='trash' then
     update public.glpi_postes set deleted_at=stamp,deleted_by230=coalesce(auth.jwt()->>'email',uid::text),updated_at=stamp where id=r.id returning * into r;
   elsif p_action='restore' then
     if exists(select 1 from public.glpi_postes q where q.owner_id=uid and q.id<>r.id and q.deleted_at is null and (
       (nullif(upper(btrim(r.nom_asei)),'') is not null and upper(btrim(q.nom_asei))=upper(btrim(r.nom_asei))) or
       (nullif(upper(btrim(r.inventaire)),'') is not null and upper(btrim(q.inventaire))=upper(btrim(r.inventaire))) or
       (nullif(upper(btrim(r.numero_serie)),'') is not null and upper(btrim(q.numero_serie))=upper(btrim(r.numero_serie))))) then
         raise exception 'Doublon à la restauration. Aucun changement appliqué.';
     end if;
     update public.glpi_postes set deleted_at=null,deleted_by230=null,updated_at=stamp where id=r.id returning * into r;
   else
     update public.glpi_postes set nom_asei='',inventaire='',numero_serie='',controles='{}'::jsonb,
       intervenant='',commentaire='',historique='[]'::jsonb,photos='[]'::jsonb,purged_at230=stamp,updated_at=stamp where id=r.id returning * into r;
   end if;
   return next r;
 end loop;
 perform set_config('glpi230.operation','',true);
end $$;
revoke all on function public.glpi_batch230(text,jsonb,jsonb,uuid) from public,anon,authenticated;
grant execute on function public.glpi_batch230(text,jsonb,jsonb,uuid) to authenticated;
-- Aucune suppression physique via l'API : éviter les résurrections par une ancienne copie.
revoke delete on public.glpi_postes from public,anon,authenticated;
notify pgrst,'reload schema';
commit;
