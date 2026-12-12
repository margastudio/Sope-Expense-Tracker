-- Sope Expense Tracker — Migración no destructiva v2
-- Compatible tanto con instalaciones previas de 001_init_transactions.sql como de supabase/schema.sql.
-- Ejecutar en Supabase -> SQL Editor -> New query -> Run
-- IMPORTANTE:
--   - No elimina tablas ni borra filas existentes.
--   - No asigna user_id arbitrariamente ni ejecuta el reclamo histórico automáticamente.
--   - Verifica el tipo real de id antes de asignar defaults.
--   - Elimina TODAS las políticas existentes en pg_policies antes de crear las políticas estrictas por user_id.

create extension if not exists "pgcrypto";

-- 0. Garantizar tablas base mínimas solo si aún no existen en el proyecto
create table if not exists public.accounts (
  id text primary key default gen_random_uuid()::text,
  user_id uuid references auth.users(id) on delete cascade,
  name text not null default 'Cuenta principal',
  type text not null default 'bank',
  currency text not null default 'CNY',
  balance numeric(14, 2) not null default 0,
  is_liquid boolean not null default true,
  institution text,
  created_at timestamptz not null default now()
);

create table if not exists public.transactions (
  id text primary key default gen_random_uuid()::text,
  user_id uuid references auth.users(id) on delete cascade,
  description text not null,
  amount numeric(14, 2) not null,
  currency text not null check (currency in ('CNY', 'USD', 'ARS')),
  category_group text not null default 'PERSONAL',
  category_name text not null default 'Sin categoría',
  date date not null default current_date,
  account_id text,
  target_account_id text,
  type text not null check (type in ('gasto', 'ingreso', 'transferencia', 'pago_deuda', 'aporte_objetivo')),
  status text not null default 'pagado' check (status in ('pendiente', 'pagado')),
  notes text,
  exchange_rate_to_cny numeric(14, 6) default 1,
  amount_cny numeric(14, 2),
  related_goal_id text,
  related_debt_id text,
  related_project_id text,
  source text default 'app',
  idempotency_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 1. Verificar tipo real de accounts.id y transactions.id antes de asignar default
do $$
declare
  v_tbl text;
  v_data_type text;
  v_udt_name text;
begin
  foreach v_tbl in array array['accounts', 'transactions']
  loop
    select c.data_type, c.udt_name
      into v_data_type, v_udt_name
    from information_schema.columns c
    where c.table_schema = 'public'
      and c.table_name = v_tbl
      and c.column_name = 'id';

    if v_data_type in ('text', 'character varying') then
      execute format('alter table public.%I alter column id set default gen_random_uuid()::text', v_tbl);
    elsif v_udt_name = 'uuid' then
      execute format('alter table public.%I alter column id set default gen_random_uuid()', v_tbl);
    end if;
    -- Si id es integer/bigint (serial/identity), se respeta su secuencia/identidad existente.
  end loop;
end
$$;

-- 2. Normalizar public.accounts y public.transactions de forma no destructiva
alter table public.accounts
  add column if not exists user_id uuid references auth.users(id) on delete cascade,
  add column if not exists institution text,
  add column if not exists created_at timestamptz not null default now();

create index if not exists accounts_user_id_idx on public.accounts (user_id);

alter table public.transactions
  add column if not exists user_id uuid references auth.users(id) on delete cascade,
  add column if not exists target_account_id text,
  add column if not exists related_goal_id text,
  add column if not exists related_debt_id text,
  add column if not exists related_project_id text,
  add column if not exists source text default 'app',
  add column if not exists idempotency_key text,
  add column if not exists updated_at timestamptz not null default now();

create index if not exists transactions_user_date_idx
  on public.transactions (user_id, date desc, created_at desc);

create index if not exists transactions_type_idx
  on public.transactions (type);

create index if not exists transactions_source_idx
  on public.transactions (source);

create unique index if not exists transactions_user_idempotency_uidx
  on public.transactions (user_id, idempotency_key)
  where idempotency_key is not null;

-- 3. Vista public.recent_expenses: aplicar security_invoker = true sin alterar estructura existente
do $$
begin
  if to_regclass('public.recent_expenses') is not null then
    execute 'alter view public.recent_expenses set (security_invoker = true)';
  else
    execute $view$
      create view public.recent_expenses
      with (security_invoker = true) as
      select id, description, amount, currency, category_name, date, source, created_at
      from public.transactions
      where type = 'gasto'
      order by date desc, created_at desc
    $view$;
  end if;
end
$$;

-- 4. Tablas internas de servidor para OAuth 2.1 + Registro Dinámico de Clientes (RFC 7591)
create table if not exists public.mcp_oauth_clients (
  client_id text primary key,
  client_secret_encrypted text,
  client_secret_expires_at bigint,
  client_id_issued_at bigint not null,
  redirect_uris jsonb not null,
  client_name text,
  token_endpoint_auth_method text not null default 'none',
  grant_types jsonb not null default '["authorization_code","refresh_token"]'::jsonb,
  response_types jsonb not null default '["code"]'::jsonb,
  scope text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.mcp_oauth_codes (
  code_hash text primary key,
  client_id text not null references public.mcp_oauth_clients(client_id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  redirect_uri text not null,
  code_challenge text not null,
  scopes jsonb not null default '[]'::jsonb,
  resource text,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists mcp_oauth_codes_expires_idx on public.mcp_oauth_codes (expires_at);

create table if not exists public.mcp_oauth_refresh_tokens (
  token_hash text primary key,
  client_id text not null references public.mcp_oauth_clients(client_id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  scopes jsonb not null default '[]'::jsonb,
  resource text,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists mcp_oauth_refresh_user_idx on public.mcp_oauth_refresh_tokens (user_id);

-- 5. Registro de propiedad para reclamo seguro de datos históricos (user_id IS NULL)
create table if not exists public.sope_legacy_claim_registry (
  id integer primary key default 1 check (id = 1),
  allowed_owner_email text not null,
  claimed_by uuid references auth.users(id),
  claimed_at timestamptz
);

-- 6. Limpieza exhaustiva de TODAS las políticas existentes en pg_policies y reconstrucción RLS estricta
do $$
declare
  pol record;
  tbl text;
  user_tables text[] := array[
    'transactions',
    'accounts',
    'debts',
    'goals',
    'savings_vaults',
    'planned_commitments',
    'freelance_projects'
  ];
  internal_tables text[] := array[
    'mcp_oauth_clients',
    'mcp_oauth_codes',
    'mcp_oauth_refresh_tokens',
    'sope_legacy_claim_registry'
  ];
begin
  -- Eliminar TODAS las políticas previas (sin depender de nombres conocidos) en tablas de usuario e internas
  for pol in
    select tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = any(user_tables || internal_tables)
  loop
    execute format('drop policy if exists %I on public.%I', pol.policyname, pol.tablename);
  end loop;

  -- Cerrar tablas internas al acceso cliente (anon/authenticated): solo service_role del backend
  foreach tbl in array internal_tables
  loop
    if to_regclass('public.' || tbl) is not null then
      execute format('alter table public.%I enable row level security', tbl);
    end if;
  end loop;

  -- Aplicar user_id, índice, RLS y políticas estrictas auth.uid() = user_id en cada tabla existente
  foreach tbl in array user_tables
  loop
    if to_regclass('public.' || tbl) is not null then
      execute format(
        'alter table public.%I add column if not exists user_id uuid references auth.users(id) on delete cascade',
        tbl
      );
      execute format(
        'create index if not exists %I on public.%I (user_id)',
        tbl || '_user_id_idx',
        tbl
      );
      execute format('alter table public.%I enable row level security', tbl);

      execute format(
        'create policy %I on public.%I for select to authenticated using (auth.uid() = user_id)',
        tbl || '_select_own',
        tbl
      );
      execute format(
        'create policy %I on public.%I for insert to authenticated with check (auth.uid() = user_id)',
        tbl || '_insert_own',
        tbl
      );
      execute format(
        'create policy %I on public.%I for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id)',
        tbl || '_update_own',
        tbl
      );
      execute format(
        'create policy %I on public.%I for delete to authenticated using (auth.uid() = user_id)',
        tbl || '_delete_own',
        tbl
      );
    end if;
  end loop;
end
$$;

-- 7. Previsualización de datos históricos (solo lectura, requiere sesión autenticada real de Supabase Auth)
create or replace function public.preview_legacy_sope_data()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_role text := coalesce(auth.role(), '');
  v_uid uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_reg public.sope_legacy_claim_registry%rowtype;
  v_tbl text;
  v_cnt integer := 0;
  v_breakdown jsonb := '{}'::jsonb;
  v_total integer := 0;
begin
  if v_role <> 'authenticated' or v_uid is null or v_email = '' then
    raise exception 'Requiere una sesión autenticada real de Supabase Auth (auth.uid() presente).';
  end if;

  if not exists (
    select 1 from auth.users u
    where u.id = v_uid
      and lower(coalesce(u.email, '')) = v_email
  ) then
    raise exception 'La identidad del token no coincide con un usuario válido en auth.users.';
  end if;

  select * into v_reg from public.sope_legacy_claim_registry where id = 1;
  if not found then
    raise exception 'No hay correo autorizado configurado en sope_legacy_claim_registry.';
  end if;

  if lower(v_reg.allowed_owner_email) <> v_email then
    raise exception 'Este usuario no coincide con el propietario autorizado.';
  end if;

  foreach v_tbl in array array[
    'accounts',
    'transactions',
    'savings_vaults',
    'planned_commitments',
    'debts',
    'goals',
    'freelance_projects'
  ]
  loop
    if to_regclass('public.' || v_tbl) is not null then
      execute format('select count(*)::integer from public.%I where user_id is null', v_tbl)
        into v_cnt;
      v_breakdown := v_breakdown || jsonb_build_object(v_tbl, v_cnt);
      v_total := v_total + v_cnt;
    end if;
  end loop;

  return jsonb_build_object(
    'ok', true,
    'already_claimed', (v_reg.claimed_at is not null),
    'total_unowned_rows', v_total,
    'tables', v_breakdown
  );
end;
$$;

revoke all on function public.preview_legacy_sope_data() from public;
grant execute on function public.preview_legacy_sope_data() to authenticated;

-- 8. Reclamo seguro de registros históricos (user_id IS NULL) SOLO desde sesión autenticada real de Supabase Auth
create or replace function public.claim_legacy_sope_data()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_role text := coalesce(auth.role(), '');
  v_uid uuid := auth.uid();
  v_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_reg public.sope_legacy_claim_registry%rowtype;
  v_accounts integer := 0;
  v_transactions integer := 0;
  v_tbl text;
  v_cnt integer := 0;
  v_optional jsonb := '{}'::jsonb;
begin
  if v_role <> 'authenticated' or v_uid is null or v_email = '' then
    raise exception 'Debes ejecutar claim_legacy_sope_data() desde una sesión autenticada real de Supabase Auth.';
  end if;

  if not exists (
    select 1 from auth.users u
    where u.id = v_uid
      and lower(coalesce(u.email, '')) = v_email
  ) then
    raise exception 'La identidad del token no coincide con un usuario válido en auth.users.';
  end if;

  select * into v_reg from public.sope_legacy_claim_registry where id = 1 for update;
  if not found then
    raise exception 'No hay correo autorizado configurado en sope_legacy_claim_registry.';
  end if;

  if v_reg.claimed_at is not null then
    return jsonb_build_object(
      'ok', true,
      'already_claimed', true,
      'accounts_claimed', 0,
      'transactions_claimed', 0,
      'optional_tables_claimed', '{}'::jsonb
    );
  end if;

  if lower(v_reg.allowed_owner_email) <> v_email then
    raise exception 'Este usuario no coincide con el propietario autorizado para reclamar los datos históricos.';
  end if;

  update public.accounts set user_id = v_uid where user_id is null;
  get diagnostics v_accounts = row_count;

  update public.transactions set user_id = v_uid where user_id is null;
  get diagnostics v_transactions = row_count;

  foreach v_tbl in array array[
    'savings_vaults',
    'planned_commitments',
    'debts',
    'goals',
    'freelance_projects'
  ]
  loop
    if to_regclass('public.' || v_tbl) is not null then
      execute format('update public.%I set user_id = $1 where user_id is null', v_tbl) using v_uid;
      get diagnostics v_cnt = row_count;
      v_optional := v_optional || jsonb_build_object(v_tbl, v_cnt);
    end if;
  end loop;

  update public.sope_legacy_claim_registry
  set claimed_by = v_uid, claimed_at = now()
  where id = 1;

  return jsonb_build_object(
    'ok', true,
    'already_claimed', false,
    'accounts_claimed', v_accounts,
    'transactions_claimed', v_transactions,
    'optional_tables_claimed', v_optional
  );
end;
$$;

revoke all on function public.claim_legacy_sope_data() from public;
grant execute on function public.claim_legacy_sope_data() to authenticated;
