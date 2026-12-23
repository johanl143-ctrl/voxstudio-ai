create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '' check (char_length(name) <= 80),
  email text not null default '',
  role text not null default 'usuario' check (role in ('usuario','admin')),
  created_at timestamptz not null default now()
);
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, user_id)
);
create table public.audios (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  project_id uuid not null,
  name text not null check (char_length(name) between 1 and 80),
  path text not null unique,
  size_bytes bigint not null default 0,
  duration_seconds real,
  created_at timestamptz not null default now(),
  foreign key (project_id, user_id) references public.projects(id, user_id) on delete cascade,
  check (split_part(path,'/',1) = user_id::text)
);
create index projects_user_idx on public.projects(user_id, updated_at desc);
create index audios_project_idx on public.audios(project_id, user_id);
create index audios_user_idx on public.audios(user_id, created_at desc);

create schema if not exists private;
create function private.is_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select exists(select 1 from public.profiles where id = auth.uid() and role = 'admin') $$;
grant usage on schema private to authenticated;
revoke all on function private.is_admin() from public;
grant execute on function private.is_admin() to authenticated;

create function private.new_user() returns trigger language plpgsql security definer set search_path = '' as
$$ begin
  insert into public.profiles(id, name, email) values (new.id, left(coalesce(new.raw_user_meta_data->>'name',''),80), coalesce(new.email,''));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.new_user();

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.audios enable row level security;

revoke all on public.profiles, public.projects, public.audios from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (name, role) on public.profiles to authenticated;
grant select, insert, update, delete on public.projects, public.audios to authenticated;

create policy perfil_ver on public.profiles for select to authenticated using (id = (select auth.uid()) or (select private.is_admin()));
create policy perfil_editar on public.profiles for update to authenticated using (id = (select auth.uid()) or (select private.is_admin())) with check (id = (select auth.uid()) or (select private.is_admin()));

create function private.protect_role() returns trigger language plpgsql set search_path = '' as
$$ begin
  if new.role is distinct from old.role and auth.uid() is not null and not private.is_admin() then
    raise exception 'Solo un administrador puede cambiar roles';
  end if;
  return new;
end $$;
create trigger protect_role before update on public.profiles for each row execute function private.protect_role();

create policy proyectos_propios on public.projects for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy audios_propios on public.audios for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create function private.touch_project() returns trigger language plpgsql set search_path = '' as
$$ begin
  update public.projects set updated_at = now() where id = coalesce(new.project_id, old.project_id);
  return null;
end $$;
create trigger touch_project after insert or update or delete on public.audios for each row execute function private.touch_project();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('audios','audios', false, 52428800, array['audio/*','video/webm','video/mp4']);
create policy audio_leer on storage.objects for select to authenticated using (bucket_id = 'audios' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy audio_subir on storage.objects for insert to authenticated with check (bucket_id = 'audios' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy audio_borrar on storage.objects for delete to authenticated using (bucket_id = 'audios' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- Etapa 4: consumo de generación de voz
create table public.tts_usage (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  chars integer not null check (chars > 0),
  created_at timestamptz not null default now()
);
create index tts_usage_user_idx on public.tts_usage(user_id, created_at);
alter table public.tts_usage enable row level security;
revoke all on public.tts_usage from anon, authenticated;
grant select on public.tts_usage to authenticated;
grant select, insert, delete on public.tts_usage to service_role;
create policy consumo_propio on public.tts_usage for select to authenticated using (user_id = (select auth.uid()));
create function public.reserve_tts(p_user uuid, p_chars int, p_limit int) returns bigint language plpgsql set search_path = '' as
$$ declare used bigint; new_id bigint;
begin
  perform pg_advisory_xact_lock(hashtext(p_user::text));
  select coalesce(sum(chars),0) into used from public.tts_usage where user_id = p_user and created_at >= date_trunc('month', now());
  if used + p_chars > p_limit then return null; end if;
  insert into public.tts_usage(user_id, chars) values (p_user, p_chars) returning id into new_id;
  return new_id;
end $$;
revoke all on function public.reserve_tts(uuid,int,int) from public, anon, authenticated;
grant execute on function public.reserve_tts(uuid,int,int) to service_role;

-- Etapa 5: voces clonadas y favoritas
create table public.voice_models (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider_voice_id text not null unique,
  name text not null check (char_length(name) between 1 and 60),
  description text not null default '' check (char_length(description) <= 200),
  language text not null,
  consent_text text not null,
  consent_at timestamptz not null default now()
);
create index voice_models_user_idx on public.voice_models(user_id);
create table public.favorites (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  voice_id text not null check (char_length(voice_id) <= 100),
  primary key (user_id, voice_id)
);
alter table public.voice_models enable row level security;
alter table public.favorites enable row level security;
revoke all on public.voice_models, public.favorites from anon, authenticated;
grant select on public.voice_models to authenticated;
grant select, insert, delete on public.voice_models to service_role;
grant select, insert, delete on public.favorites to authenticated;
create policy modelos_propios on public.voice_models for select to authenticated using (user_id = (select auth.uid()));
create policy favoritas_propias on public.favorites for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
