# Sope Expense Tracker — Guía de Servidor MCP Remoto (Vercel + Supabase + OAuth 2.1 + ChatGPT)

## 1. Arquitectura general

- **Transporte MCP oficial**: `StreamableHTTPServerTransport` (`@modelcontextprotocol/sdk`) en modo stateless sobre `/mcp` (compatible con Vercel Serverless Functions).
- **Autenticación OAuth 2.1 completa**:
  - Descubrimiento RFC 9728: `GET /.well-known/oauth-protected-resource/mcp` (y alias `/.well-known/oauth-protected-resource`).
  - Descubrimiento RFC 8414: `GET /.well-known/oauth-authorization-server`.
  - Registro dinámico de clientes (RFC 7591): `POST /register` (y soporte seguro CIMD para `client_id` HTTPS).
  - Autorización con PKCE (`S256`) y consentimiento respaldado por **Supabase Auth**: `GET /authorize` + `POST /oauth/consent`.
  - Emisión, rotación de refresh tokens y revocación: `POST /token` y `POST /revoke`.
- **Aislamiento por usuario**:
  - Cada token emitido contiene `iss`, `aud` (`https://<tu-dominio>/mcp`), `exp`, `scope` (`mcp:read mcp:write`) y `sub` (UUID real de `auth.users` en Supabase).
  - Ninguna herramienta MCP acepta `user_id` del modelo: el `user_id` siempre se extrae del token OAuth verificado.
- **Herramientas MCP expuestas**:
  - `listarMovimientos`: consulta movimientos recientes del usuario autenticado (scope `mcp:read`).
  - `registrarGasto`: registra un gasto con validación de importe positivo, moneda (`CNY`, `USD`, `ARS`), cuenta del usuario, fecha e idempotencia (`mcp:write`).
  - `registrarIngreso`: registra un ingreso cobrado o pendiente con las mismas validaciones (`mcp:write`).

---

## 2. Diagnóstico previo y migración en Supabase (no destructiva)

1. Abre tu proyecto en Supabase -> **SQL Editor** -> **New query**.
2. **(Solo lectura, antes de migrar)** Ejecuta `supabase/diagnostics/002_pre_migration_checks.sql` para inspeccionar:
   - Tipos reales de `id` y `user_id` en `accounts`, `transactions` y tablas opcionales.
   - Todas las políticas actuales en `pg_policies`.
   - Definición, columnas y `reloptions` de `public.recent_expenses`.
   - Previsualización exacta de cuántas filas tienen `user_id IS NULL` en cada tabla.
3. Ejecuta el archivo `supabase/migrations/002_mcp_oauth_and_rls.sql`.
   - Verifica el tipo real de `accounts.id` y `transactions.id` antes de asignar defaults (`gen_random_uuid()::text` o `gen_random_uuid()`).
   - Agrega `user_id`, `target_account_id`, `related_goal_id`, `related_debt_id`, `related_project_id`, `source`, `idempotency_key` y `updated_at` sin borrar filas existentes y sin asignar ningún `user_id` arbitrario.
   - Aplica `ALTER VIEW public.recent_expenses SET (security_invoker = true)` conservando su definición y columnas existentes (o la crea si no existía).
   - Crea las tablas `mcp_oauth_clients`, `mcp_oauth_codes` y `mcp_oauth_refresh_tokens` con RLS cerrado al cliente.
   - Elimina **todas** las políticas previas listadas en `pg_policies` y crea políticas estrictas por usuario (`auth.uid() = user_id`) en `transactions`, `accounts` y tablas opcionales existentes (`debts`, `goals`, `savings_vaults`, `planned_commitments`, `freelance_projects`).
4. En **Authentication -> Providers -> Email**, verifica que el login con Email/Password esté habilitado.

---

## 3. Conservar y asociar movimientos históricos (`user_id IS NULL`)

La migración **no** asigna `user_id` ni ejecuta el reclamo automáticamente. En el **SQL Editor**, `auth.uid()` es `NULL`, por lo que `preview_legacy_sope_data()` y `claim_legacy_sope_data()` exigen una **sesión autenticada real de Supabase Auth** (`auth.role() = 'authenticated'`, `auth.uid()` presente y coincidente en `auth.users`).

1. Crea o inicia sesión con tu usuario propietario real en Supabase Auth (`margapardeilhan@gmail.com` o tu correo configurado).
2. En **SQL Editor** (como paso único de configuración), registra el correo autorizado en `public.sope_legacy_claim_registry`:
   ```sql
   insert into public.sope_legacy_claim_registry (id, allowed_owner_email)
   values (1, 'tu-correo@ejemplo.com')
   on conflict (id) do update
     set allowed_owner_email = excluded.allowed_owner_email
     where public.sope_legacy_claim_registry.claimed_at is null;
   ```
3. Desde una **sesión autenticada real de Supabase Auth** (por ejemplo usando tu JWT de usuario en `/rest/v1/rpc/...` con `apikey: <SUPABASE_ANON_KEY>` y `Authorization: Bearer <SUPABASE_USER_ACCESS_TOKEN>`, o `supabase.rpc(...)` en cliente autenticado):
   - Primero previsualiza cuántas filas serán afectadas sin modificar datos:
     ```bash
     curl -s -X POST "https://<TU-PROYECTO>.supabase.co/rest/v1/rpc/preview_legacy_sope_data" \
       -H "apikey: <SUPABASE_ANON_KEY>" \
       -H "Authorization: Bearer <SUPABASE_USER_ACCESS_TOKEN>" \
       -H "Content-Type: application/json" -d '{}'
     ```
   - Cuando confirmes los conteos, ejecuta el reclamo una única vez:
     ```bash
     curl -s -X POST "https://<TU-PROYECTO>.supabase.co/rest/v1/rpc/claim_legacy_sope_data" \
       -H "apikey: <SUPABASE_ANON_KEY>" \
       -H "Authorization: Bearer <SUPABASE_USER_ACCESS_TOKEN>" \
       -H "Content-Type: application/json" -d '{}'
     ```
   La función verifica `auth.role() = 'authenticated'`, `auth.uid()`, la existencia real en `auth.users` y que el correo coincida con `allowed_owner_email`; luego asigna `user_id = auth.uid()` a todas las filas históricas con `user_id IS NULL` y bloquea futuros reclamos.

---

## 4. Variables de entorno en Vercel y local

Configura estas variables en **Vercel -> Project Settings -> Environment Variables** (y en `.env` local para pruebas):

| Variable | Requerida | Descripción |
| --- | --- | --- |
| `SUPABASE_URL` | Sí | Project URL de Supabase (`https://xxxx.supabase.co`) |
| `SUPABASE_ANON_KEY` | Sí | Clave `anon` / publishable de Supabase (valida login en `/oauth/consent` y JWTs en `/api/expenses`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Sí | Clave privada `service_role` / `sb_secret_...` (solo servidor, nunca con prefijo `VITE_`) |
| `OAUTH_JWT_SECRET` | Sí (prod) | Secreto aleatorio >= 32 caracteres (`openssl rand -hex 32`) para firmar tokens OAuth y cifrar secretos |
| `OAUTH_ISSUER_URL` | Recomendada | URL pública de producción sin barra final (ej. `https://sope-finance.vercel.app`) |
| `ALLOWED_CORS_ORIGINS` | Opcional | Orígenes adicionales separados por coma si usas un cliente web distinto a `chatgpt.com` |
| `MCP_EXCHANGE_RATE_USD_TO_CNY` | Opcional | Por defecto `7.24` |
| `MCP_EXCHANGE_RATE_CNY_TO_ARS` | Opcional | Por defecto `145` |

---

## 5. Desarrollo local y pruebas

1. Copia `.env.example` a `.env` y completa tus credenciales de prueba.
2. Inicia el servidor MCP/API local en el puerto `3001`:
   ```bash
   npm run dev:mcp
   ```
3. Ejecuta las pruebas automatizadas (OAuth 2.1 + PKCE + MCP + API REST + aislamiento + idempotencia + sync local):
   ```bash
   npx --yes tsx --test server/mcp.test.ts src/utils/finance.test.ts
   ```
4. Prueba los metadatos manualmente:
   ```bash
   curl -i http://localhost:3001/.well-known/oauth-protected-resource/mcp
   curl -i http://localhost:3001/.well-known/oauth-authorization-server
   curl -i -X POST http://localhost:3001/mcp
   ```
   El `POST /mcp` sin token debe responder `401 Unauthorized` con el header `WWW-Authenticate` apuntando a `/.well-known/oauth-protected-resource/mcp`.

---

## 6. Uso con ChatGPT Free (API REST segura) y sincronización de `localStorage`

Si utilizas **ChatGPT Free** (que no permite conectores MCP remotos personalizados), podés usar `GET/POST /api/expenses` desde un flujo externo (Atajos de Apple, Make, n8n o el propio frontend) enviando el `access_token` de sesión del usuario obtenido desde Supabase Auth:

- `Authorization: Bearer <SUPABASE_USER_ACCESS_TOKEN>` (o Bearer OAuth 2.1).
- `Idempotency-Key: <clave-unica>` (opcional en header o body `idempotency_key`) para evitar duplicados ante reintentos (`409` si reutilizás la misma clave con datos distintos).
- Tipos soportados en `POST /api/expenses`: `gasto`, `ingreso`, `transferencia`, `pago_deuda`, `aporte_objetivo`.

Para subir los datos actuales guardados en el navegador (`localStorage` clave `sope_finance_state_v1`) sin perder ni duplicar movimientos:
- Envía `{ accounts, transactions }` a `POST /api/sync/local` con el Bearer JWT del usuario.
- Cada cuenta se mapea al espacio del usuario (`acc-<userPrefix>-<id>`) y cada transacción usa `idempotency_key = "local-sync:<id>"`, garantizando que reintentar la sincronización devuelva `transactions_created: 0` sin duplicar filas.

---

## 7. Registro del conector MCP en ChatGPT (opcional / planes compatibles)

Una vez desplegada la app en Vercel (por ejemplo `https://tu-app.vercel.app`):

1. Verifica en el navegador que respondan:
   - `https://tu-app.vercel.app/.well-known/oauth-protected-resource/mcp`
   - `https://tu-app.vercel.app/.well-known/oauth-authorization-server`
2. En **ChatGPT**:
   - Ve a **Settings -> Connectors** (o **Apps & Connectors**).
   - Selecciona **Create / Add Connector**.
   - **MCP Server URL**: `https://tu-app.vercel.app/mcp`
   - **Authentication**: selecciona **OAuth**.
3. Haz clic en **Connect**, inicia sesión con tu usuario de Supabase Auth y autoriza el acceso.
4. Prueba en un chat nuevo:
   - *"Registra un gasto de 32 CNY por café en Alipay hoy"* -> `registrarGasto`.
   - *"Registra un ingreso de 1500 CNY por diseño web en Marga Studio"* -> `registrarIngreso`.
   - *"Muéstrame mis últimos 10 movimientos"* -> `listarMovimientos`.
