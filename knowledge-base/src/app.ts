import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import cors from 'cors'
import express from 'express'

const DOCUMENT_KINDS = ['pdf', 'doc', 'sheet', 'note', 'link'] as const
type DocumentKind = (typeof DOCUMENT_KINDS)[number]

declare global {
  namespace Express {
    interface Request {
      authUser: User
      supabase: SupabaseClient
    }
  }
}

const supabaseUrl = process.env.SUPABASE_URL
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error('SUPABASE_URL and SUPABASE_ANON_KEY are required')
}

const authClient = createClient(supabaseUrl, supabaseAnonKey)
const app = express()

app.use(
  cors({
    origin: process.env.FRONTEND_ORIGIN ?? 'http://localhost:5173',
  }),
)
app.use(express.json({ limit: '2mb' }))

app.get('/health', (_request, response) => {
  response.json({ status: 'ok', service: 'knowledge-base' })
})

app.use(async (request, response, next) => {
  const authorization = request.get('authorization')
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1]

  if (!token) {
    response.status(401).json({ error: 'A Supabase access token is required' })
    return
  }

  const { data, error } = await authClient.auth.getUser(token)
  if (error) {
    if (error.status === 401 || error.status === 403) {
      response.status(401).json({ error: 'Invalid or expired access token' })
      return
    }

    next(error)
    return
  }

  if (!data.user) {
    response.status(401).json({ error: 'Invalid or expired access token' })
    return
  }

  request.authUser = data.user
  request.supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
  })
  next()
})

app.get('/api/knowledge/documents', async (request, response) => {
  const search = request.query.search
  const limitValue = request.query.limit ?? '50'
  const offsetValue = request.query.offset ?? '0'
  const limit = typeof limitValue === 'string' ? Number(limitValue) : NaN
  const offset = typeof offsetValue === 'string' ? Number(offsetValue) : NaN

  if (
    (search !== undefined &&
      (typeof search !== 'string' || search.length > 200)) ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > 100 ||
    !Number.isInteger(offset) ||
    offset < 0 ||
    offset > 1_000_000
  ) {
    response.status(400).json({
      error: 'search must be up to 200 characters, limit must be 1-100, and offset must be a non-negative integer',
    })
    return
  }

  let query = request.supabase
    .from('knowledge_documents')
    .select('*')
    .order('updated_at', { ascending: false })
    .range(offset, offset + limit - 1)

  if (typeof search === 'string' && search.trim()) {
    query = query.ilike('title', `%${search.trim()}%`)
  }

  const { data, error } = await query
  if (error) throw error
  response.json({ documents: data, limit, offset })
})

app.post('/api/knowledge/documents', async (request, response) => {
  const body: unknown = request.body
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    response.status(400).json({ error: 'Request body must be an object' })
    return
  }

  const values = body as Record<string, unknown>
  const input = parseDocumentInput(values, false)
  if (!input) {
    response.status(400).json({
      error: 'title and content are required; kind, collection, tags, and pinned must be valid if provided',
    })
    return
  }

  const { data, error } = await request.supabase
    .from('knowledge_documents')
    .insert({ ...input, owner_id: request.authUser.id })
    .select('*')
    .single()

  if (error) throw error
  response.status(201).json({ document: data })
})

app.get('/api/knowledge/documents/:id', async (request, response) => {
  const { data, error } = await request.supabase
    .from('knowledge_documents')
    .select('*')
    .eq('id', request.params.id)
    .maybeSingle()

  if (error) throw error
  if (!data) {
    response.status(404).json({ error: 'Document not found' })
    return
  }

  response.json({ document: data })
})

app.patch('/api/knowledge/documents/:id', async (request, response) => {
  const body: unknown = request.body
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    response.status(400).json({ error: 'Request body must be an object' })
    return
  }

  const values = body as Record<string, unknown>
  const input = parseDocumentInput(values, true)
  if (!input || Object.keys(input).length === 0) {
    response.status(400).json({
      error: 'Provide at least one valid document field to update',
    })
    return
  }

  const { data, error } = await request.supabase
    .from('knowledge_documents')
    .update({ ...input, updated_at: new Date().toISOString() })
    .eq('id', request.params.id)
    .select('*')
    .maybeSingle()

  if (error) throw error
  if (!data) {
    response.status(404).json({ error: 'Document not found' })
    return
  }

  response.json({ document: data })
})

app.delete('/api/knowledge/documents/:id', async (request, response) => {
  const { data, error } = await request.supabase
    .from('knowledge_documents')
    .delete()
    .eq('id', request.params.id)
    .select('id')
    .maybeSingle()

  if (error) throw error
  if (!data) {
    response.status(404).json({ error: 'Document not found' })
    return
  }

  response.status(204).end()
})

function parseDocumentInput(
  values: Record<string, unknown>,
  partial: boolean,
): Record<string, unknown> | null {
  const input: Record<string, unknown> = {}
  const allowedFields = ['title', 'content', 'kind', 'collection', 'tags', 'pinned']
  if (Object.keys(values).some((key) => !allowedFields.includes(key))) return null

  if (!partial || 'title' in values) {
    if (
      typeof values.title !== 'string' ||
      values.title.trim().length === 0 ||
      values.title.trim().length > 200
    ) return null
    input.title = values.title.trim()
  }

  if (!partial || 'content' in values) {
    if (typeof values.content !== 'string' || values.content.trim().length === 0) {
      return null
    }
    input.content = values.content.trim()
  }

  if ('kind' in values) {
    if (
      typeof values.kind !== 'string' ||
      !DOCUMENT_KINDS.includes(values.kind as DocumentKind)
    ) return null
    input.kind = values.kind
  }

  if ('collection' in values) {
    if (
      typeof values.collection !== 'string' ||
      values.collection.trim().length === 0 ||
      values.collection.trim().length > 100
    ) return null
    input.collection = values.collection.trim()
  }

  if ('tags' in values) {
    if (
      !Array.isArray(values.tags) ||
      values.tags.length > 20 ||
      values.tags.some(
        (tag) => typeof tag !== 'string' || tag.trim().length === 0 || tag.length > 50,
      )
    ) return null
    input.tags = values.tags.map((tag: string) => tag.trim())
  }

  if ('pinned' in values) {
    if (typeof values.pinned !== 'boolean') return null
    input.pinned = values.pinned
  }

  return input
}

app.use((error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
  if (
    typeof error === 'object' &&
    error !== null &&
    'status' in error &&
    (error.status === 400 || error.status === 413)
  ) {
    response.status(error.status).json({
      error: error.status === 413 ? 'Request body too large' : 'Invalid JSON body',
    })
    return
  }

  console.error('Knowledge-base request failed', error)
  response.status(500).json({ error: 'Internal server error' })
})

app.use((_request, response) => {
  response.status(404).json({ error: 'Not found' })
})

export { app }
