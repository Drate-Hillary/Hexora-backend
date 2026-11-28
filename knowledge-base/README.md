# Knowledge Base Service

Provides owner-scoped CRUD for text-based knowledge documents. Supabase Auth
access tokens are verified by the service and forwarded to Supabase so row-level
security is applied to every database request.

## Configuration and local development

Copy `.env.example` to `.env`, set `SUPABASE_URL` and `SUPABASE_ANON_KEY`, then:

```sh
npm install
npm run dev
```

Apply `../supabase/schema.sql` to the Supabase project before using document
endpoints. The service defaults to port `3003`.

## Endpoints

- `GET /health` — service health.
- `GET /api/knowledge/documents?search=<title>&limit=50&offset=0` — list/search
  documents for the authenticated user.
- `POST /api/knowledge/documents` — create a document with `title` and
  `content`; optional fields are `kind`, `collection`, `tags`, and `pinned`.
- `GET /api/knowledge/documents/:id` — read a document.
- `PATCH /api/knowledge/documents/:id` — update document fields.
- `DELETE /api/knowledge/documents/:id` — delete a document.

Send `Authorization: Bearer <supabase-access-token>` to every document
endpoint. Supported kinds are `pdf`, `doc`, `sheet`, `note`, and `link`;
document file upload and indexing are not included.
