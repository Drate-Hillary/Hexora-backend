# Hexora Application Stack

The backend contains independently buildable and deployable Node.js/TypeScript
services. The API gateway publishes events through Kafka; knowledge documents
are stored in Supabase and accessed with Supabase Auth tokens. The user profile
API is disabled and does not connect to Supabase.

## Run with Docker Compose

Requires Docker Compose. Run this command from `hexora-backend`:

```sh
docker compose up --build
```

Open `http://localhost:8080`. Nginx builds and serves the frontend and routes
API calls to the relevant backend service. Kafka is available on host port
`9094` for local tools and on `kafka:9092` to services inside the Compose
network. The knowledge-base API is unavailable until its service is enabled.
The knowledge-base service is disabled by default; to enable it after
configuring Supabase, set `SUPABASE_URL` and `SUPABASE_ANON_KEY` in
`hexora-backend/.env`, apply `supabase/schema.sql` to your Supabase project, and
run `docker compose --profile supabase up --build`.

## Run locally

Requires Node.js 20.6 or newer and npm. In separate terminals:

```sh
cd health-service
npm install
npm run dev
```

```sh
cd api-gateway
npm install
npm run dev
```

For `knowledge-base`, copy its `.env.example` to `.env`, fill in the Supabase
project URL and anon key, then run `npm install` and `npm run dev`. The
`user-management` service needs no Supabase configuration.

## Services

- `nginx` builds the Vite app from `hexora-frontend`, serves its static files,
  using `Dockerfile.nginx` and `nginx.conf`. It routes `/api/users/` and
  `/api/knowledge/` to their services and other `/api/` requests to the gateway.
- `api-gateway` owns its `GET /health` and `GET /api/health` endpoints and
  validated event publishing at `POST /api/events`.
- `health-service` owns its `GET /health` endpoint and consumes events from
  Kafka's `hexora.events` topic. It can run independently of the API gateway.
- `user-management` keeps `/health` available; profile reads and updates at
  `/api/users/me` return `503 Service Unavailable` while the API is disabled.
- `knowledge-base` (optional `supabase` profile) owns owner-scoped text
  document CRUD at `/api/knowledge/documents`. It verifies Supabase Auth tokens
  and relies on database RLS.
- `kafka-init` creates the configured event topic before either backend
  service starts, using the `kafka.init` script.
- `kafka` is a single-node KRaft broker with persistent local data, configured
  for development. It uses plaintext listeners and should be secured and
  clustered appropriately before production use.

Kafka topic data and consumer offsets are stored in the Docker volume
`hexora_kafka-data`, so they survive container restarts and the regular
`docker compose down` command. Avoid `docker compose down -v` unless you
intend to delete that data.

Each service has its own package manifest, TypeScript config, environment
example, and Dockerfile. The knowledge-base service uses only the project's
anon key; do not provide a service-role key. Run `supabase/schema.sql` in the
Supabase SQL editor to create the tables and owner-only RLS policies. See each
service README for local configuration and endpoint details.
