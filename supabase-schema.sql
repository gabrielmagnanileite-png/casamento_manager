-- ============================================
-- Controle de Gastos do Casamento - Schema
-- Execute este SQL no Supabase (SQL Editor)
-- ============================================

-- Extensão para UUID (normalmente já existe no Supabase)
create extension if not exists "pgcrypto";

-- Tabela de fornecedores
create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  category text not null default '',
  total numeric(12,2) not null default 0 check (total >= 0),
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- Tabela de pagamentos
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  date date not null default current_date,
  amount numeric(12,2) not null default 0 check (amount > 0),
  note text not null default '',
  receipt_path text,
  receipt_name text,
  receipt_type text,
  created_at timestamptz not null default now()
);

-- Índice para consultas por fornecedor
create index if not exists idx_payments_supplier_id on public.payments(supplier_id);

-- Permissões para a role anon (necessário para a chave publishable/anon no frontend)
grant usage on schema public to anon;
grant select, insert, update, delete on public.suppliers to anon;
grant select, insert, update, delete on public.payments to anon;

-- Habilitar RLS
alter table public.suppliers enable row level security;
alter table public.payments enable row level security;

-- Políticas simples (acesso com a chave anon do projeto).
-- IMPORTANTE: isso permite acesso a quem tiver a URL/chave do projeto.
-- Para um app pessoal de casal, mantenha a URL privada.
-- Se quiser mais segurança depois, adicione autenticação (Supabase Auth) e ajuste as políticas.

drop policy if exists "suppliers_all_anon" on public.suppliers;
create policy "suppliers_all_anon"
on public.suppliers
for all
to anon
using (true)
with check (true);

drop policy if exists "payments_all_anon" on public.payments;
create policy "payments_all_anon"
on public.payments
for all
to anon
using (true)
with check (true);

-- ============================================
-- STORAGE (comprovantes)
-- Crie o bucket manualmente no painel do Supabase:
--   Storage > New bucket
--   Nome: receipts
--   Public bucket: DESLIGADO (recomendado)
--
-- Depois execute as políticas abaixo para permitir upload/leitura/remoção via anon.
-- (Ajuste se você usar autenticação.)
-- ============================================

-- Políticas de storage para o bucket 'receipts'
drop policy if exists "receipts_read_anon" on storage.objects;
create policy "receipts_read_anon"
on storage.objects
for select
to anon
using (bucket_id = 'receipts');

drop policy if exists "receipts_insert_anon" on storage.objects;
create policy "receipts_insert_anon"
on storage.objects
for insert
to anon
with check (bucket_id = 'receipts');

drop policy if exists "receipts_delete_anon" on storage.objects;
create policy "receipts_delete_anon"
on storage.objects
for delete
to anon
using (bucket_id = 'receipts');

-- ============================================
-- Datas de pagamento (vencimentos / lembretes)
-- ============================================
create table if not exists public.supplier_due_dates (
  id uuid primary key default gen_random_uuid(),
  supplier_id uuid not null references public.suppliers(id) on delete cascade,
  due_date date not null,
  label text not null default '',
  amount numeric(12,2),
  created_at timestamptz not null default now()
);

create index if not exists idx_supplier_due_dates_supplier_id on public.supplier_due_dates(supplier_id);
create index if not exists idx_supplier_due_dates_due_date on public.supplier_due_dates(due_date);

grant select, insert, update, delete on public.supplier_due_dates to anon;

alter table public.supplier_due_dates enable row level security;

drop policy if exists "supplier_due_dates_all_anon" on public.supplier_due_dates;
create policy "supplier_due_dates_all_anon"
on public.supplier_due_dates
for all
to anon
using (true)
with check (true);
