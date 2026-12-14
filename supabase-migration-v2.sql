-- ============================================
-- Migração v2 (gráficos/alertas/datas de pagamento)
-- Execute no Supabase SQL Editor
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
