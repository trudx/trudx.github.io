create schema if not exists mcp_private;
revoke all on schema mcp_private from public, anon, authenticated;
grant usage on schema mcp_private to supabase_auth_admin;

create table if not exists mcp_private.oauth_clients (
  client_id uuid primary key,
  resource text not null
);
revoke all on mcp_private.oauth_clients from public, anon, authenticated;
grant select on mcp_private.oauth_clients to supabase_auth_admin;

create or replace function mcp_private.access_token_hook(event jsonb)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  claims jsonb := event -> 'claims';
  mcp_resource text;
begin
  select resource into mcp_resource
    from mcp_private.oauth_clients
    where client_id = nullif(claims ->> 'client_id', '')::uuid;

  if mcp_resource is not null then
    claims := claims || jsonb_build_object(
      'aud', mcp_resource,
      'role', 'trudx_mcp_oauth',
      'mcp_permission', 'tasks:manage'
    );
  end if;

  return jsonb_set(event, '{claims}', claims);
end;
$$;

-- O papel do JWT é exclusivo do MCP. Ele não recebe grants na Data API.
revoke all on function mcp_private.access_token_hook(jsonb) from public, anon, authenticated;
grant execute on function mcp_private.access_token_hook(jsonb) to supabase_auth_admin;
