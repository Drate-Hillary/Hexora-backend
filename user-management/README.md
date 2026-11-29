# User Management Service

The profile API is currently disabled. The service does not connect to
Supabase or another authentication or profile provider.

## Configuration and local development

Copy `.env.example` to `.env`, then:

```sh
npm install
npm run dev
```

The service defaults to port `3002`.

## Endpoints

- `GET /health` — service health.
- `GET /api/users/me` — returns `503 Service Unavailable` while the profile API is disabled.
- `PUT /api/users/me` — returns `503 Service Unavailable` while the profile API is disabled.

