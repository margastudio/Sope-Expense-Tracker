-- Sope Personal Financial Operating System — Supabase PostgreSQL Schema
-- Ejecuta este script en el SQL Editor de tu proyecto Supabase para crear las tablas base.

create table if not exists public.accounts (
  id text primary key,
  user_id uuid references auth.users(id) on delete cascade,
  name text not null,
  type text not null check (type in ('digital_wallet', 'bank', 'cash', 'savings')),
  currency text not null check (currency in ('CNY', 'USD', 'ARS')),
  balance numeric(14, 2) not null default 0,
  is_liquid boolean not null default true,
  institution text,
  created_at timestamptz not null default now()
);

create table if not exists public.savings_vaults (
  id text primary key,
  user_id uuid references auth.users(id) on delete cascade,
  name text not null,
  category text not null check (category in ('emergencia', 'objetivo', 'inversion', 'largo_plazo', 'general')),
  currency text not null check (currency in ('CNY', 'USD', 'ARS')),
  balance numeric(14, 2) not null default 0,
  target_amount numeric(14, 2),
  annual_yield_rate numeric(6, 2) default 0,
  location text not null,
  notes text,
  updated_at date not null default current_date
);

create table if not exists public.transactions (
  id text primary key,
  user_id uuid references auth.users(id) on delete cascade,
  description text not null,
  amount numeric(14, 2) not null,
  currency text not null check (currency in ('CNY', 'USD', 'ARS')),
  category_group text not null,
  category_name text not null,
  date date not null,
  account_id text not null,
  target_account_id text,
  type text not null check (type in ('gasto', 'ingreso', 'transferencia', 'pago_deuda', 'aporte_objetivo')),
  status text not null check (status in ('pendiente', 'pagado')),
  notes text,
  exchange_rate_to_cny numeric(14, 6) not null default 1,
  amount_cny numeric(14, 2) not null,
  related_goal_id text,
  related_debt_id text,
  related_project_id text,
  created_at timestamptz not null default now()
);

create table if not exists public.planned_commitments (
  id text primary key,
  user_id uuid references auth.users(id) on delete cascade,
  concept text not null,
  amount_cny numeric(14, 2) not null,
  status text not null check (status in ('Pendiente de pago', 'Previsto', 'Pagado')),
  category_group text not null,
  due_date date,
  can_postpone boolean default false
);

create table if not exists public.debts (
  id text primary key,
  user_id uuid references auth.users(id) on delete cascade,
  creditor text not null,
  total_amount numeric(14, 2) not null,
  currency text not null check (currency in ('CNY', 'USD', 'ARS')),
  due_date date not null,
  installments_total integer not null default 1,
  installments_paid integer not null default 0,
  installment_amount numeric(14, 2) not null,
  pending_balance numeric(14, 2) not null,
  status text not null check (status in ('pendiente', 'al_dia', 'pagado')),
  notes text
);

create table if not exists public.goals (
  id text primary key,
  user_id uuid references auth.users(id) on delete cascade,
  name text not null,
  target_amount numeric(14, 2) not null,
  accumulated_amount numeric(14, 2) not null default 0,
  currency text not null check (currency in ('CNY', 'USD', 'ARS')),
  estimated_date date,
  priority text not null check (priority in ('alta', 'media', 'baja')),
  notes text
);

create table if not exists public.freelance_projects (
  id text primary key,
  user_id uuid references auth.users(id) on delete cascade,
  client text not null,
  service text not null,
  agreed_amount numeric(14, 2) not null,
  currency text not null check (currency in ('CNY', 'USD', 'ARS')),
  delivery_date date,
  payment_date date,
  status text not null check (status in ('potencial', 'confirmado', 'en_proceso', 'entregado', 'cobrado')),
  associated_expenses numeric(14, 2) default 0,
  notes text
);
