-- JAMBwise Blog on the public web: Google and visitors can read posts without signing in.
-- Each post has a switch "Show on the public website". New and existing published posts start as public; the admin can turn it off per post.
-- Run once in the Supabase SQL Editor, AFTER migrate-blog.sql, migrate-blog-v2.sql and migrate-blog-home.sql. Safe to run again.

alter table public.blog_posts add column if not exists public_web boolean not null default true;

-- admin: show or hide one post on the public website
create or replace function public.admin_set_blog_public(p_id bigint, p_public boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  update public.blog_posts set public_web = coalesce(p_public, false), updated_at = now() where id = p_id;
  if not found then raise exception 'That post no longer exists.'; end if;
  perform public.admin_log('blog.public', (case when p_public then 'public #' else 'members only #' end) || p_id);
end $$;
revoke execute on function public.admin_set_blog_public(bigint, boolean) from public, anon;
grant execute on function public.admin_set_blog_public(bigint, boolean) to authenticated;

-- admin lists now say whether a post is public
drop function if exists public.admin_blog_posts();
create function public.admin_blog_posts() returns table (id bigint, title text, summary text, category text, published boolean, has_cover boolean, created_at timestamptz, updated_at timestamptz, published_at timestamptz, likes bigint, public_web boolean)
language plpgsql security definer stable set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query select b.id, b.title, b.summary, b.category, b.published, b.cover is not null, b.created_at, b.updated_at, b.published_at,
                      (select count(*) from public.blog_likes l where l.post_id = b.id), b.public_web
    from public.blog_posts b order by b.created_at desc limit 1000;
end $$;
revoke execute on function public.admin_blog_posts() from public, anon;
grant execute on function public.admin_blog_posts() to authenticated;

drop function if exists public.admin_blog_post(bigint);
create function public.admin_blog_post(p_id bigint) returns table (id bigint, title text, summary text, cover text, body text, category text, published boolean, published_at timestamptz, updated_at timestamptz, public_web boolean)
language plpgsql security definer stable set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  return query select b.id, b.title, b.summary, b.cover, b.body, b.category, b.published, b.published_at, b.updated_at, b.public_web from public.blog_posts b where b.id = p_id;
end $$;
revoke execute on function public.admin_blog_post(bigint) from public, anon;
grant execute on function public.admin_blog_post(bigint) to authenticated;

-- PUBLIC (no sign-in): published posts that are marked public. Only these four functions are open to visitors.
drop function if exists public.public_blog_list(int, int, text);
create function public.public_blog_list(p_limit int default 9, p_offset int default 0, p_category text default null)
returns table (id bigint, title text, summary text, cover text, category text, published_at timestamptz, updated_at timestamptz, total bigint)
language sql security definer stable set search_path = public as $$
  select b.id, b.title, b.summary, b.cover, b.category, b.published_at, b.updated_at, count(*) over ()
    from public.blog_posts b
   where b.published and b.public_web
     and (nullif(btrim(coalesce(p_category, '')), '') is null or b.category = btrim(p_category))
   order by b.published_at desc, b.id desc
   limit least(greatest(coalesce(p_limit, 9), 1), 30) offset greatest(coalesce(p_offset, 0), 0);
$$;
revoke execute on function public.public_blog_list(int, int, text) from public;
grant execute on function public.public_blog_list(int, int, text) to anon, authenticated;

drop function if exists public.public_blog_post(bigint);
create function public.public_blog_post(p_id bigint)
returns table (id bigint, title text, summary text, cover text, body text, category text, published_at timestamptz, updated_at timestamptz)
language sql security definer stable set search_path = public as $$
  select b.id, b.title, b.summary, b.cover, b.body, b.category, b.published_at, b.updated_at
    from public.blog_posts b where b.id = p_id and b.published and b.public_web;
$$;
revoke execute on function public.public_blog_post(bigint) from public;
grant execute on function public.public_blog_post(bigint) to anon, authenticated;

-- for the sitemap: every public post's id, title and dates (no body, no pictures)
drop function if exists public.public_blog_sitemap();
create function public.public_blog_sitemap() returns table (id bigint, title text, published_at timestamptz, updated_at timestamptz)
language sql security definer stable set search_path = public as $$
  select b.id, b.title, b.published_at, b.updated_at from public.blog_posts b where b.published and b.public_web order by b.published_at desc, b.id desc limit 5000;
$$;
revoke execute on function public.public_blog_sitemap() from public;
grant execute on function public.public_blog_sitemap() to anon, authenticated;

-- the cover picture of one public post, so the website can serve it as a normal image address (WhatsApp and Facebook need that for the share preview)
drop function if exists public.public_blog_cover(bigint);
create function public.public_blog_cover(p_id bigint) returns text
language sql security definer stable set search_path = public as $$
  select b.cover from public.blog_posts b where b.id = p_id and b.published and b.public_web;
$$;
revoke execute on function public.public_blog_cover(bigint) from public;
grant execute on function public.public_blog_cover(bigint) to anon, authenticated;

-- the home page cards now say which posts are public, so a visitor's click opens the public page
drop function if exists public.public_blog_latest();
create function public.public_blog_latest() returns table (id bigint, title text, summary text, cover text, category text, published_at timestamptz, public_web boolean)
language sql security definer stable set search_path = public as $$
  select b.id, b.title, b.summary, b.cover, b.category, b.published_at, b.public_web
    from public.blog_posts b where b.published order by b.published_at desc, b.id desc limit 3;
$$;
revoke execute on function public.public_blog_latest() from public;
grant execute on function public.public_blog_latest() to anon, authenticated;

notify pgrst, 'reload schema';
