-- Rode no Supabase: SQL Editor > New query > Run

create table if not exists public.agendamentos (
  id uuid primary key default gen_random_uuid(),
  nome text not null check (char_length(nome) between 2 and 80),
  telefone text not null check (telefone ~ '^[0-9]{10,11}$'),
  email text check (email is null or char_length(email) <= 120),
  servico text not null check (servico in ('corte', 'barba', 'combo', 'sobrancelha')),
  data date not null,
  hora text not null check (hora ~ '^[0-2][0-9]:[0-5][0-9]$'),
  observacao text check (observacao is null or char_length(observacao) <= 300),
  consentimento boolean not null default true, -- aceite da política/termos no envio
  criado_em timestamptz not null default now(),
  unique (data, hora) -- impede dois agendamentos no mesmo horário
);

-- Segurança: RLS ligado e NENHUMA policy = anon/authenticated não leem nem escrevem.
-- Só o servidor, usando a service_role key (que ignora RLS), acessa a tabela.
alter table public.agendamentos enable row level security;
revoke all on public.agendamentos from anon, authenticated;
