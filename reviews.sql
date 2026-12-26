-- Run once in the Supabase SQL editor. Authentication is by email OTP.
begin;
create schema if not exists pantry_private;
revoke all on schema pantry_private from public, anon, authenticated;
create table pantry_private.reviews (
 recipe integer not null check (recipe in (2, 3, 4, 5, 6, 8, 10, 11)),
 author uuid not null references auth.users on delete cascade,
 stars integer not null check (stars between 1 and 5),
 nickname text not null check (char_length(trim(nickname)) between 1 and 40 and position('@' in nickname)=0),
 comment text not null check (char_length(comment)<=1500),
 updated timestamptz not null default now(),
 primary key (recipe,author)
);
alter table pantry_private.reviews enable row level security;
create function public.pantry_reviews()
returns table(recipe integer,stars integer,nickname text,comment text,updated timestamptz,mine boolean)
language sql stable security definer set search_path='' as $$
 select recipe,stars,nickname,comment,updated,coalesce(author=auth.uid(),false)
 from pantry_private.reviews order by updated desc
$$;
create function public.save_review(dish integer,score integer,alias_name text,body text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from auth.users where id=auth.uid() and email_confirmed_at is not null and email is not null)
 then raise exception 'Verify your email first'; end if;
 insert into pantry_private.reviews values(dish,auth.uid(),score,trim(alias_name),trim(body),now())
 on conflict(recipe,author) do update set stars=excluded.stars,nickname=excluded.nickname,comment=excluded.comment,updated=now();
end $$;
create function public.remove_review(dish integer)
returns void language sql security definer set search_path='' as $$
 delete from pantry_private.reviews where recipe=dish and author=auth.uid()
$$;
revoke all on function public.pantry_reviews(), public.save_review(integer,integer,text,text), public.remove_review(integer) from public,anon,authenticated;
grant execute on function public.pantry_reviews() to anon,authenticated;
grant execute on function public.save_review(integer,integer,text,text), public.remove_review(integer) to authenticated;
commit;
