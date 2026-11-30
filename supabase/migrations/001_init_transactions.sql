-- Bloom Finance / mymoneybloom
-- Run this in Supabase → SQL Editor → New query → Run

create extension if not exists "pgcrypto";

-- Transactions (gastos, ingresos, transferencias, etc.)
create table if not exists public.transactions (
  id text primary key default gen_random_uuid()::text,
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
  source text default 'app', -- 'app' | 'chatgpt' | 'api'
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists transactions_date_idx on public.transactions (date desc);
create index if not exists transactions_type_idx on public.transactions (type);
create index if not exists transactions_source_idx on public.transactions (source);

-- Accounts (minimal for linking expenses)
create table if not exists public.accounts (
  id text primary key default gen_random_uuid()::text,
  name text not null,
  type text not null default 'bank',
  currency text not null default 'CNY',
  balance numeric(14, 2) not null default 0,
  is_liquid boolean not null default true,
  institution text,
  created_at timestamptz not null default now()
);

-- Default account so ChatGPT can post without account_id
insert into public.accounts (id, name, type, currency, balance, is_liquid, institution)
values ('acc-default', 'Cuenta principal', 'bank', 'CNY', 0, true, 'Default')
on conflict (id) do nothing;

-- RLS: enable but allow service role full access; anon can read/write for single-user personal app
alter table public.transactions enable row level security;
alter table public.accounts enable row level security;

-- Personal finance app (single user): allow all operations with publishable key
-- Tighten later if you add auth
drop policy if exists "Allow all transactions" on public.transactions;
create policy "Allow all transactions" on public.transactions
  for all using (true) with check (true);

drop policy if exists "Allow all accounts" on public.accounts;
create policy "Allow all accounts" on public.accounts
  for all using (true) with check (true);

-- Helpful view for recent expenses
create or replace view public.recent_expenses as
select id, description, amount, currency, category_name, date, source, created_at
from public.transactions
where type = 'gasto'
order by date desc, created_at desc;
