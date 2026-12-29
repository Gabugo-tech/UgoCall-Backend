'use strict';

const express = require('express');
const router  = express.Router();
const db      = require('../db/database');

function auth(req, res, next) {
  const token = req.headers['x-admin-token'] || req.query.token;
  if (token !== (process.env.ADMIN_PASSWORD || 'changeme123')) return res.status(401).json({ error: 'Unauthorized' });
  next();
}

router.get('/stats', auth, (req, res) => {
  const orders    = db.get('orders').filter({ status: 'paid' }).value();
  const licenses  = db.get('licenses').filter({ status: 'active' }).value();
  const downloads = db.get('downloads').value();
  const contacts  = db.get('contacts').filter({ status: 'open' }).value();
  const revenue   = orders.reduce((s, o) => s + o.amount, 0);
  res.json({ totalOrders: orders.length, totalLicenses: licenses.length, totalDownloads: downloads.length, totalContacts: contacts.length, revenue: revenue.toFixed(2) });
});

router.get('/orders',   auth, (req, res) => res.json({ orders:   db.get('orders').value().slice().reverse() }));
router.get('/licenses', auth, (req, res) => res.json({ licenses: db.get('licenses').value().slice().reverse() }));
router.get('/contacts', auth, (req, res) => res.json({ contacts: db.get('contacts').value().slice().reverse() }));

router.post('/licenses/revoke', auth, (req, res) => {
  const { key } = req.body;
  if (!key) return res.status(400).json({ error: 'key required' });
  db.get('licenses').find({ key }).assign({ status: 'revoked' }).write();
  res.json({ success: true, message: `License ${key} revoked` });
});

router.post('/licenses/reset-devices', auth, (req, res) => {
  const { key } = req.body;
  if (!key) return res.status(400).json({ error: 'key required' });
  db.get('licenses').find({ key }).assign({ device_ids: [], activations: 0 }).write();
  res.json({ success: true, message: `Devices reset for ${key}` });
});

router.post('/contacts/resolve', auth, (req, res) => {
  const { id } = req.body;
  if (!id) return res.status(400).json({ error: 'id required' });
  db.get('contacts').find({ id }).assign({ status: 'resolved' }).write();
  res.json({ success: true });
});

module.exports = router;
