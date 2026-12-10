-- Ensure usernames resolve to exactly one account for username/password sign-in.
-- Review and resolve any existing duplicate usernames before applying this index.
create unique index if not exists profiles_username_lower_unique_idx
on public.profiles (lower(username))
where username is not null and username <> '';
