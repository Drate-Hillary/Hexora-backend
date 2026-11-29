import cors from 'cors'
import express from 'express'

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

const profileApiDisabled = (_request: express.Request, response: express.Response) => {
  response.status(503).json({ error: 'User profile API is disabled' })
}

app.get('/api/users/me', profileApiDisabled)
app.put('/api/users/me', profileApiDisabled)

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
