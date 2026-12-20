-- Executar no SQL Editor antes de publicar a atualização do aplicativo.
alter table public.ai_conversas
  add column if not exists fixada boolean not null default false;

create index if not exists ai_conversas_user_fixada_updated_idx
  on public.ai_conversas (user_id, fixada desc, updated_at desc, id desc);
