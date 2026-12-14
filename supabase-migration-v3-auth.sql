-- ============================================
-- Migração v3 (Login / Multiusuário)
-- Execute no Supabase SQL Editor
-- ============================================

-- 1) Adiciona dono (user_id) aos fornecedores
alter table public.suppliers add column if not exists user_id uuid references auth.users(id);
alter table public.suppliers alter column user_id set default auth.uid();
create index if not exists idx_suppliers_user_id on public.suppliers(user_id);

-- IMPORTANTE (dados antigos):
-- Se você já tinha dados cadastrados antes do login, eles ficarão sem user_id e não aparecerão.
-- Depois de criar sua conta, pegue seu user_id em Authentication > Users e rode:
-- update public.suppliers set user_id = 'SEU_USER_ID_AQUI' where user_id is null;

-- 2) Remove políticas abertas (anon) e cria políticas por usuário (authenticated)
drop policy if exists "suppliers_all_anon" on public.suppliers;
create policy "suppliers_select_own" on public.suppliers for select to authenticated using (user_id = auth.uid());
create policy "suppliers_insert_own" on public.suppliers for insert to authenticated with check (user_id = auth.uid());
create policy "suppliers_update_own" on public.suppliers for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "suppliers_delete_own" on public.suppliers for delete to authenticated using (user_id = auth.uid());

drop policy if exists "payments_all_anon" on public.payments;
create policy "payments_select_own" on public.payments for select to authenticated
using (exists (select 1 from public.suppliers s where s.id = supplier_id and s.user_id = auth.uid()));
create policy "payments_insert_own" on public.payments for insert to authenticated
with check (exists (select 1 from public.suppliers s where s.id = supplier_id and s.user_id = auth.uid()));
create policy "payments_update_own" on public.payments for update to authenticated
using (exists (select 1 from public.suppliers s where s.id = supplier_id and s.user_id = auth.uid()))
with check (exists (select 1 from public.suppliers s where s.id = supplier_id and s.user_id = auth.uid()));
create policy "payments_delete_own" on public.payments for delete to authenticated
using (exists (select 1 from public.suppliers s where s.id = supplier_id and s.user_id = auth.uid()));

drop policy if exists "supplier_due_dates_all_anon" on public.supplier_due_dates;
create policy "due_dates_select_own" on public.supplier_due_dates for select to authenticated
using (exists (select 1 from public.suppliers s where s.id = supplier_id and s.user_id = auth.uid()));
create policy "due_dates_insert_own" on public.supplier_due_dates for insert to authenticated
with check (exists (select 1 from public.suppliers s where s.id = supplier_id and s.user_id = auth.uid()));
create policy "due_dates_update_own" on public.supplier_due_dates for update to authenticated
using (exists (select 1 from public.suppliers s where s.id = supplier_id and s.user_id = auth.uid()))
with check (exists (select 1 from public.suppliers s where s.id = supplier_id and s.user_id = auth.uid()));
create policy "due_dates_delete_own" on public.supplier_due_dates for delete to authenticated
using (exists (select 1 from public.suppliers s where s.id = supplier_id and s.user_id = auth.uid()));

-- 3) Storage: somente usuários autenticados (bucket receipts)
drop policy if exists "receipts_read_anon" on storage.objects;
drop policy if exists "receipts_insert_anon" on storage.objects;
drop policy if exists "receipts_delete_anon" on storage.objects;

drop policy if exists "receipts_read_auth" on storage.objects;
create policy "receipts_read_auth" on storage.objects for select to authenticated
using (bucket_id = 'receipts');

drop policy if exists "receipts_insert_auth" on storage.objects;
create policy "receipts_insert_auth" on storage.objects for insert to authenticated
with check (bucket_id = 'receipts');

drop policy if exists "receipts_delete_auth" on storage.objects;
create policy "receipts_delete_auth" on storage.objects for delete to authenticated
using (bucket_id = 'receipts');
