'use strict';

const express = require('express');
const router  = express.Router();
const { v4: uuidv4 } = require('uuid');
const crypto  = require('crypto');
const db      = require('../db/database');

const PLANS = {
  weekly:   { amount: 4.50,  days: 7    },
  monthly:  { amount: 12.90, days: 30   },
  lifetime: { amount: 39.99, days: null }
};

function generateKey() {
  const s = () => crypto.randomBytes(2).toString('hex').toUpperCase();
  return `UGOC-${s()}-${s()}-${s()}`;
}

function nowISO() { return new Date().toISOString(); }

// POST /api/licenses/purchase
router.post('/purchase', (req, res) => {
  try {
    const { email, first_name, last_name, plan, payment } = req.body;
    if (!email || !first_name || !plan) return res.status(400).json({ error: 'email, first_name and plan are required' });
    if (!PLANS[plan]) return res.status(400).json({ error: 'Invalid plan' });

    const cfg = PLANS[plan];
    const orderId = `ORD-${uuidv4().substring(0,8).toUpperCase()}`;
    const key = generateKey();
    const expiresAt = cfg.days ? new Date(Date.now() + cfg.days * 86400000).toISOString() : null;
    const now = nowISO();

    db.get('orders').push({
      id: uuidv4(), order_id: orderId, email: email.toLowerCase(),
      first_name, last_name: last_name || '', plan,
      amount: cfg.amount, payment: payment || 'card',
      status: 'paid', created_at: now, paid_at: now
    }).write();

    db.get('licenses').push({
      id: uuidv4(), key, order_id: orderId, email: email.toLowerCase(),
      plan, status: 'active', activations: 0, max_devices: 2,
      device_ids: [], created_at: now, expires_at: expiresAt, last_validated: null
    }).write();

    console.log(`[License] ${key} | ${plan} | ${email}`);
    res.json({ success: true, order_id: orderId, key, plan, expires_at: expiresAt });

  } catch (err) {
    console.error(err.message);
    res.status(500).json({ error: 'Failed to create order' });
  }
});

// POST /api/licenses/validate  — called by Android app
router.post('/validate', (req, res) => {
  try {
    const { key, device_id } = req.body;
    if (!key) return res.status(400).json({ valid: false, message: 'Key is required' });

    const license = db.get('licenses').find({ key: key.trim().toUpperCase() }).value();
    if (!license) return res.json({ valid: false, message: 'License key not found' });
    if (license.status === 'revoked')  return res.json({ valid: false, message: 'License has been revoked' });
    if (license.status === 'expired')  return res.json({ valid: false, message: 'License has expired' });

    if (license.expires_at && new Date(license.expires_at) < new Date()) {
      db.get('licenses').find({ key: license.key }).assign({ status: 'expired' }).write();
      return res.json({ valid: false, message: 'License has expired' });
    }

    if (device_id) {
      const devices = license.device_ids || [];
      if (!devices.includes(device_id)) {
        if (devices.length >= license.max_devices) {
          return res.json({ valid: false, message: `Device limit reached (max ${license.max_devices})` });
        }
        db.get('licenses').find({ key: license.key })
          .assign({ device_ids: [...devices, device_id], activations: license.activations + 1 }).write();
      }
    }

    db.get('licenses').find({ key: license.key }).assign({ last_validated: new Date().toISOString() }).write();
    res.json({ valid: true, plan: license.plan, expires_at: license.expires_at, message: 'License is valid' });

  } catch (err) {
    console.error(err.message);
    res.status(500).json({ valid: false, message: 'Server error' });
  }
});

// GET /api/licenses/check?email=x
router.get('/check', (req, res) => {
  const { email } = req.query;
  if (!email) return res.status(400).json({ error: 'email required' });
  const licenses = db.get('licenses').filter({ email: email.toLowerCase() })
    .map(l => ({ key: l.key, plan: l.plan, status: l.status, expires_at: l.expires_at, created_at: l.created_at }))
    .value();
  res.json({ licenses });
});

module.exports = router;
