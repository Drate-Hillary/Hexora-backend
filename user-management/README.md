# User Management Service

Manages the authenticated caller's user profile. Authentication is provided by
Supabase Auth; the service verifies the caller's access token and forwards it
to Supabase so database row-level security remains in effect. It does not
create accounts or issue tokens.

## Configuration and local development

Copy `.env.example` to `.env`, set `SUPABASE_URL` and `SUPABASE_ANON_KEY`, then:

```sh
npm install
npm run dev
```

Apply `../supabase/schema.sql` to the Supabase project before using the profile
endpoint. The service defaults to port `3002`.

## Endpoints

- `GET /health` — service health.
- `GET /api/users/me` — read the authenticated user's profile.
- `PUT /api/users/me` — create or update the authenticated user's profile.

Send `Authorization: Bearer <supabase-access-token>` to profile endpoints.
The `PUT` body accepts `name` (required) and `avatar_url` (optional or null).
