'use strict';

// Load .env only in development — Render provides env vars via dashboard in production
if (process.env.NODE_ENV !== 'production') {
  require('dotenv').config();
}

const express  = require('express');
const cors     = require('cors');
const helmet   = require('helmet');
const path     = require('path');
const fs       = require('fs');
const rateLimit = require('express-rate-limit');

const licensesRouter  = require('./routes/licenses');
const downloadsRouter = require('./routes/downloads');
const contactRouter   = require('./routes/contact');
const adminRouter     = require('./routes/admin');

const app  = express();
const PORT = process.env.PORT || 3000;

// ── Log env on startup so we can verify on Render ──
console.log('=== UgoCall Backend Starting ===');
console.log('NODE_ENV     :', process.env.NODE_ENV || 'development');
console.log('SUPABASE_URL :', process.env.SUPABASE_URL ? process.env.SUPABASE_URL.substring(0,40)+'...' : 'NOT SET ❌');
console.log('SUPABASE_KEY :', process.env.SUPABASE_KEY ? 'SET ✅ (' + process.env.SUPABASE_KEY.length + ' chars)' : 'NOT SET ❌');
console.log('================================');

// ── Security ──
app.use(helmet({ contentSecurityPolicy: false }));

// ── CORS — allow website + admin panel ──
app.use(cors({
  origin: '*', // allow all origins (admin panel + website + Android app)
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-admin-token']
}));
app.options('*', cors()); // handle preflight requests

// ── Body parsing ──
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true }));

// ── Rate limiting ──
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  message: { error: 'Too many requests, please try again later.' }
});
const licenseLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 30,
  message: { error: 'Too many license attempts, please try again later.' }
});
app.use('/api/', apiLimiter);
app.use('/api/licenses/validate', licenseLimiter);

// ── Admin panel — serve HTML directly ──
app.get('/admin', (req, res) => {
  const adminPath = path.join(__dirname, 'public', 'admin.html');
  if (fs.existsSync(adminPath)) {
    res.sendFile(adminPath);
  } else {
    res.status(404).send('Admin panel not found');
  }
});
app.use('/admin', express.static(path.join(__dirname, 'public')));

// ── Health check ──
app.get('/api/health', async (req, res) => {
  let dbStatus = 'unknown';
  try {
    const db = require('./db/database');
    const { data, error } = await db.from('licenses').select('count').limit(1);
    dbStatus = error ? 'error: ' + error.message : 'connected ✅';
  } catch(e) {
    dbStatus = 'error: ' + e.message;
  }
  res.json({
    status: 'ok',
    app: 'UgoCall Backend',
    version: '1.0.0',
    supabase_url: process.env.SUPABASE_URL ? 'set ✅' : 'missing ❌',
    supabase_key: process.env.SUPABASE_KEY ? 'set ✅' : 'missing ❌',
    db: dbStatus
  });
});

// ── API Routes ──
app.use('/api/licenses',  licensesRouter);
app.use('/api/downloads', downloadsRouter);
app.use('/api/contact',   contactRouter);
app.use('/api/admin',     adminRouter);

// ── 404 ──
app.use((req, res) => {
  res.status(404).json({ error: 'Not found', path: req.path });
});

// ── Error handler ──
app.use((err, req, res, next) => {
  console.error('[Server Error]', err.message);
  res.status(500).json({ error: 'Internal server error' });
});

// ── Start ──
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Admin panel: http://localhost:${PORT}/admin`);
});

module.exports = app;
