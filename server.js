'use strict';

// Only load .env file in development — on Render, env vars come from dashboard
if (process.env.NODE_ENV !== 'production') {
  require('dotenv').config();
}
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
const rateLimit = require('express-rate-limit');

const licensesRouter = require('./routes/licenses');
const downloadsRouter = require('./routes/downloads');
const contactRouter = require('./routes/contact');
const adminRouter = require('./routes/admin');

const app = express();
const PORT = process.env.PORT || 3000;

// ── Security middleware ──
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors({
  origin: process.env.NODE_ENV === 'production'
    ? ['https://ugocall.vercel.app']
    : '*',
  methods: ['GET', 'POST'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));

// ── Body parsing ──
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true }));

// ── Rate limiting ──
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 min
  max: 100,
  message: { error: 'Too many requests, please try again later.' }
});
const licenseLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 20,
  message: { error: 'Too many license attempts, please try again later.' }
});

app.use('/api/', apiLimiter);
app.use('/api/licenses/validate', licenseLimiter);

// ── Static files (admin panel) ──
app.use('/admin', express.static(path.join(__dirname, 'public')));

// ── API Routes ──
app.use('/api/licenses', licensesRouter);
app.use('/api/downloads', downloadsRouter);
app.use('/api/contact', contactRouter);
app.use('/api/admin', adminRouter);

// ── Health check ──
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', app: 'UgoCall Backend', version: '1.0.0' });
});

// ── 404 handler ──
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

// ── Error handler ──
app.use((err, req, res, next) => {
  console.error('[Error]', err.message);
  res.status(500).json({ error: 'Internal server error' });
});

// ── Start ──
app.listen(PORT, () => {
  console.log(`UgoCall backend running on http://localhost:${PORT}`);
  console.log(`Admin panel: http://localhost:${PORT}/admin`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
});

module.exports = app;
