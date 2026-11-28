import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js'
import cors from 'cors'
import express from 'express'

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
app.use(express.json({ limit: '1mb' }))

app.get('/health', (_request, response) => {
  response.json({ status: 'ok', service: 'user-management' })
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

app.get('/api/users/me', async (request, response) => {
  const { data, error } = await request.supabase
    .from('user_profiles')
    .select('id, email, name, avatar_url, created_at, updated_at')
    .eq('id', request.authUser.id)
    .maybeSingle()

  if (error) throw error
  if (!data) {
    response.status(404).json({ error: 'Profile not found' })
    return
  }

  response.json({ user: data })
})

app.put('/api/users/me', async (request, response) => {
  const body: unknown = request.body
  if (typeof body !== 'object' || body === null || Array.isArray(body)) {
    response.status(400).json({ error: 'Request body must be an object' })
    return
  }

  const values = body as Record<string, unknown>
  const name = values.name
  const avatarUrl = values.avatar_url
  if (
    typeof name !== 'string' ||
    name.trim().length === 0 ||
    name.trim().length > 100 ||
    (avatarUrl !== undefined &&
      avatarUrl !== null &&
      (typeof avatarUrl !== 'string' || avatarUrl.length > 2048))
  ) {
    response.status(400).json({
      error: 'name must be a non-empty string up to 100 characters and avatar_url must be a string or null',
    })
    return
  }

  const { data, error } = await request.supabase
    .from('user_profiles')
    .upsert(
      {
        id: request.authUser.id,
        email: request.authUser.email ?? null,
        name: name.trim(),
        avatar_url: avatarUrl ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' },
    )
    .select('id, email, name, avatar_url, created_at, updated_at')
    .single()

  if (error) throw error
  response.json({ user: data })
})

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

  console.error('User-management request failed', error)
  response.status(500).json({ error: 'Internal server error' })
})

app.use((_request, response) => {
  response.status(404).json({ error: 'Not found' })
})

export { app }
