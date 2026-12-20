import express from 'express'
import cors from 'cors'
import { createClient } from '@supabase/supabase-js'

const { SUPABASE_URL, SUPABASE_SERVICE_KEY, ALLOWED_ORIGIN, VIDEO_28_ID, PORT = 3000 } = process.env
const UNLOCK = '2027-04-28'
const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY)
const app = express()
app.use(cors({ origin: ALLOWED_ORIGIN }))
app.use(express.json())

const hoy = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Santiago' })
const dias = (a, b) => Math.ceil((Date.parse(b) - Date.parse(a)) / 86400000)

async function auth(req, res, next) {
  const token = (req.headers.authorization || '').replace('Bearer ', '')
  const { data } = await sb.auth.getUser(token)
  if (!data?.user) return res.status(401).json({ error: 'no autorizado' })
  const { data: p } = await sb.from('profiles').select('role').eq('id', data.user.id).single()
  if (!p) return res.status(403).json({ error: 'sin acceso' })
  req.role = p.role
  next()
}
const abierto = (req) => req.role === 'admin' || hoy() >= UNLOCK

app.get('/ping', (_, res) => res.send('ok'))

app.get('/status', auth, async (req, res) => {
  const { count } = await sb.from('letters').select('*', { count: 'exact', head: true })
  res.json({ admin: req.role === 'admin', unlocked: abierto(req), daysLeft: Math.max(0, dias(hoy(), UNLOCK)), count })
})

app.get('/letters', auth, async (req, res) => {
  if (!abierto(req)) return res.status(403).json({ error: 'todavía no' })
  const { data } = await sb.from('letters').select('day, body').order('day')
  res.json({ letters: data, video: hoy() >= UNLOCK ? VIDEO_28_ID : null })
})

app.put('/letters/:day', auth, async (req, res) => {
  if (req.role !== 'admin') return res.status(403).json({ error: 'solo admin' })
  if (!/^\d{4}-\d{2}-\d{2}$/.test(req.params.day) || !req.body.body) return res.status(400).json({ error: 'datos inválidos' })
  const { error } = await sb.from('letters').upsert({ day: req.params.day, body: req.body.body, updated_at: new Date() })
  res.status(error ? 500 : 200).json({ ok: !error })
})

app.listen(PORT, () => console.log('API lista en', PORT))
