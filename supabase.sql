-- Im Supabase SQL Editor einmal komplett ausführen.
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text not null check (username ~ '^[A-Za-z0-9_]{3,16}$'),
  xp int not null default 0,
  skin text not null default 'braun' check (char_length(skin) < 20),
  hat text not null default 'keiner' check (char_length(hat) < 20),
  last_xp timestamptz
);
create unique index profiles_name on public.profiles (lower(username));

create table public.friendships (
  a uuid not null references public.profiles(id) on delete cascade,
  b uuid not null references public.profiles(id) on delete cascade,
  accepted boolean not null default false,
  primary key (a, b),
  check (a <> b)
);

alter table public.profiles enable row level security;
alter table public.friendships enable row level security;

revoke all on public.profiles, public.friendships from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (skin, hat) on public.profiles to authenticated;
grant select, delete on public.friendships to authenticated;
grant insert (a, b) on public.friendships to authenticated;
grant update (accepted) on public.friendships to authenticated;

create policy "profile lesen" on public.profiles for select to authenticated using (true);
create policy "eigenes aussehen" on public.profiles for update to authenticated using (id = auth.uid());
create policy "eigene freunde" on public.friendships for select to authenticated using (auth.uid() in (a, b));
create policy "anfrage senden" on public.friendships for insert to authenticated with check (a = auth.uid() and not accepted);
create policy "anfrage annehmen" on public.friendships for update to authenticated using (b = auth.uid());
create policy "freund entfernen" on public.friendships for delete to authenticated using (auth.uid() in (a, b));

-- Profil automatisch beim Registrieren anlegen
create function public.new_profile() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username) values (new.id, new.raw_user_meta_data->>'username');
  return new;
end $$;
create trigger on_signup after insert on auth.users for each row execute function public.new_profile();

-- XP nur über diese Funktion, höchstens alle 20 Sekunden
create function public.add_xp(place int) returns int language plpgsql security definer set search_path = '' as $$
declare result int;
begin
  update public.profiles set
    xp = xp + case place when 1 then 100 when 2 then 70 when 3 then 50 when 4 then 35 else 15 end,
    last_xp = now()
  where id = auth.uid() and (last_xp is null or last_xp < now() - interval '20 seconds');
  select xp into result from public.profiles where id = auth.uid();
  return result;
end $$;
revoke execute on function public.add_xp(int) from public, anon;
grant execute on function public.add_xp(int) to authenticated;
