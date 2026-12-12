-- Sope Expense Tracker — Consultas de diagnóstico (SOLO LECTURA)
-- Ejecutar en Supabase -> SQL Editor ANTES de aplicar 002_mcp_oauth_and_rls.sql.
-- No realiza escrituras ni crea objetos permanentes.

-- =====================================================================
-- 1. Tipos reales de columnas id y user_id (accounts, transactions y tablas opcionales)
-- =====================================================================
select
  c.table_name,
  c.column_name,
  c.data_type,
  c.udt_name,
  c.is_nullable,
  c.column_default
from information_schema.columns c
where c.table_schema = 'public'
  and c.table_name in (
    'accounts',
    'transactions',
    'debts',
    'goals',
    'savings_vaults',
    'planned_commitments',
    'freelance_projects'
  )
  and c.column_name in ('id', 'user_id', 'account_id', 'target_account_id', 'source', 'idempotency_key')
order by c.table_name, c.ordinal_position;

-- =====================================================================
-- 2. Estado de RLS y TODAS las políticas actuales en pg_policies
-- =====================================================================
select
  t.tablename,
  cls.relrowsecurity as rls_enabled,
  cls.relforcerowsecurity as rls_forced
from pg_tables t
join pg_class cls
  on cls.relname = t.tablename
join pg_namespace ns
  on ns.oid = cls.relnamespace and ns.nspname = t.schemaname
where t.schemaname = 'public'
  and t.tablename in (
    'transactions',
    'accounts',
    'debts',
    'goals',
    'savings_vaults',
    'planned_commitments',
    'freelance_projects'
  )
order by t.tablename;

select
  tablename,
  policyname,
  permissive,
  roles,
  cmd,
  qual,
  with_check,
  case
    when qual = 'true' or with_check = 'true' then 'CRITICO: politica permisiva abierta'
    when coalesce(qual, '') not ilike '%auth.uid()%' then 'REVISAR: no filtra por auth.uid()'
    else 'OK'
  end as audit_status
from pg_policies
where schemaname = 'public'
  and tablename in (
    'transactions',
    'accounts',
    'debts',
    'goals',
    'savings_vaults',
    'planned_commitments',
    'freelance_projects'
  )
order by tablename, policyname;

-- =====================================================================
-- 3. Definición actual, columnas y opciones (security_invoker) de recent_expenses
-- =====================================================================
select
  v.schemaname,
  v.viewname,
  c.reloptions as view_options,
  v.definition
from pg_views v
join pg_class c
  on c.relname = v.viewname
join pg_namespace ns
  on ns.oid = c.relnamespace and ns.nspname = v.schemaname
where v.schemaname = 'public'
  and v.viewname = 'recent_expenses';

select
  ordinal_position,
  column_name,
  data_type,
  udt_name
from information_schema.columns
where table_schema = 'public'
  and table_name = 'recent_expenses'
order by ordinal_position;

-- =====================================================================
-- 4. Previsualización de registros históricos sin user_id (user_id IS NULL o columna ausente)
--    Usa una función temporal de sesión (pg_temp) que desaparece al cerrar la conexión.
-- =====================================================================
create or replace function pg_temp.sope_precheck_legacy_rows()
returns table (
  table_name text,
  table_exists boolean,
  has_user_id_column boolean,
  total_rows bigint,
  rows_without_user_id bigint,
  rows_with_user_id bigint
)
language plpgsql
as $$
declare
  v_tbl text;
  v_exists boolean;
  v_has_uid boolean;
  v_total bigint;
  v_null_uid bigint;
begin
  foreach v_tbl in array array[
    'accounts',
    'transactions',
    'debts',
    'goals',
    'savings_vaults',
    'planned_commitments',
    'freelance_projects'
  ]
  loop
    v_exists := (to_regclass('public.' || v_tbl) is not null);
    v_has_uid := false;
    v_total := 0;
    v_null_uid := 0;

    if v_exists then
      select exists (
        select 1
        from information_schema.columns c
        where c.table_schema = 'public'
          and c.table_name = v_tbl
          and c.column_name = 'user_id'
      ) into v_has_uid;

      execute format('select count(*) from public.%I', v_tbl) into v_total;

      if v_has_uid then
        execute format('select count(*) from public.%I where user_id is null', v_tbl) into v_null_uid;
      else
        -- Si aún no existe user_id (ej. 001_init_transactions.sql), todas las filas quedarán con user_id IS NULL tras la migración.
        v_null_uid := v_total;
      end if;
    end if;

    table_name := v_tbl;
    table_exists := v_exists;
    has_user_id_column := v_has_uid;
    total_rows := v_total;
    rows_without_user_id := v_null_uid;
    rows_with_user_id := greatest(v_total - v_null_uid, 0);
    return next;
  end loop;
end;
$$;

select * from pg_temp.sope_precheck_legacy_rows();
