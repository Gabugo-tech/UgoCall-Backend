'use strict';

const express = require('express');
const router  = express.Router();
const db      = require('../db/database');

function auth(req, res, next) {
  const token = req.headers['x-admin-token'] || req.query.token;
  if (token !== (process.env.ADMIN_PASSWORD || 'changeme123')) return res.status(401).json({ error: 'Unauthorized' });
  next();
}

router.get('/stats', auth, async (req, res) => {
  const [orders, licenses, downloads, contacts] = await Promise.all([
    db.from('orders').select('amount').eq('status', 'paid'),
    db.from('licenses').select('id').eq('status', 'active'),
    db.from('downloads').select('id'),
    db.from('contacts').select('id').eq('status', 'open')
  ]);
  const revenue = (orders.data || []).reduce((s, o) => s + Number(o.amount), 0);
  res.json({
    totalOrders: (orders.data || []).length,
    totalLicenses: (licenses.data || []).length,
    totalDownloads: (downloads.data || []).length,
    totalContacts: (contacts.data || []).length,
    revenue: revenue.toFixed(2)
  });
});

router.get('/orders', auth, async (req, res) => {
  const { data } = await db.from('orders').select('*').order('created_at', { ascending: false });
  res.json({ orders: data || [] });
});

router.get('/licenses', auth, async (req, res) => {
  const { data } = await db.from('licenses').select('*').order('created_at', { ascending: false });
  res.json({ licenses: data || [] });
});

router.get('/contacts', auth, async (req, res) => {
  const { data } = await db.from('contacts').select('*').order('created_at', { ascending: false });
  res.json({ contacts: data || [] });
});

router.post('/licenses/revoke', auth, async (req, res) => {
  const { key } = req.body;
  if (!key) return res.status(400).json({ error: 'key required' });
  await db.from('licenses').update({ status: 'revoked' }).eq('key', key);
  res.json({ success: true, message: `License ${key} revoked` });
});

router.post('/licenses/reset-devices', auth, async (req, res) => {
  const { key } = req.body;
  if (!key) return res.status(400).json({ error: 'key required' });
  await db.from('licenses').update({ device_ids: [], activations: 0 }).eq('key', key);
  res.json({ success: true, message: `Devices reset for ${key}` });
});

router.post('/contacts/resolve', auth, async (req, res) => {
  const { id } = req.body;
  if (!id) return res.status(400).json({ error: 'id required' });
  await db.from('contacts').update({ status: 'resolved' }).eq('id', id);
  res.json({ success: true });
});

module.exports = router;
