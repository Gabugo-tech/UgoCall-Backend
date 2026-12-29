'use strict';

const express = require('express');
const router  = express.Router();
const path    = require('path');
const fs      = require('fs');
const { v4: uuidv4 } = require('uuid');
const db      = require('../db/database');

const APK = {
  standard: { filename: 'UgoCall-v1.0-standard.apk', version: '1.0.0', label: 'UgoCall Standard' },
  pro:      { filename: 'UgoCall-v1.0-pro.apk',      version: '1.0.0', label: 'UgoCall Pro'      }
};

router.get('/info', (req, res) => {
  res.json({ editions: { standard: { ...APK.standard, free: true }, pro: { ...APK.pro, free: false, price_from: '$4.50/week' } } });
});

router.get('/admin/stats', (req, res) => {
  const all = db.get('downloads').value();
  const stats = ['standard','pro'].map(e => ({ edition: e, count: all.filter(d => d.edition === e).length }));
  res.json({ stats, recent: all.slice(-20).reverse() });
});

router.get('/:edition', (req, res) => {
  const { edition } = req.params;
  if (!APK[edition]) return res.status(404).json({ error: 'Unknown edition' });

  const ip = req.headers['x-forwarded-for'] || req.socket.remoteAddress;
  db.get('downloads').push({ id: uuidv4(), edition, ip, user_agent: req.headers['user-agent'] || '', created_at: new Date().toISOString() }).write();

  const apkPath = path.join(__dirname, '..', 'apks', APK[edition].filename);
  if (fs.existsSync(apkPath)) {
    res.setHeader('Content-Disposition', `attachment; filename="${APK[edition].filename}"`);
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.sendFile(apkPath);
  } else {
    res.json({ success: true, message: 'APK coming soon. Place your APK in backend/apks/', edition, ...APK[edition] });
  }
});

module.exports = router;
