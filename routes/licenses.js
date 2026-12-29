'use strict';

const express = require('express');
const router  = express.Router();
const { v4: uuidv4 } = require('uuid');
const crypto  = require('crypto');
const db      = require('../db/database');

const PLANS = {
  standard: { amount: 2000, days: 30, label: 'Standard Monthly' },
  pro:      { amount: 10000, days: 30, label: 'Pro Monthly'      }
};

function generateKey() {
  const s = () => crypto.randomBytes(2).toString('hex').toUpperCase();
  return `UGOC-${s()}-${s()}-${s()}`;
}

// POST /api/licenses/purchase
router.post('/purchase', async (req, res) => {
  try {
    const { email, first_name, last_name, plan, payment } = req.body;
    if (!email || !first_name || !plan) return res.status(400).json({ error: 'email, first_name and plan are required' });
    if (!PLANS[plan]) return res.status(400).json({ error: 'Invalid plan' });

    const cfg = PLANS[plan];
    const orderId = `ORD-${uuidv4().substring(0,8).toUpperCase()}`;
    const key = generateKey();
    const expiresAt = cfg.days ? new Date(Date.now() + cfg.days * 86400000).toISOString() : null;

    const { error: orderErr } = await db.from('orders').insert({
      order_id: orderId, email: email.toLowerCase(),
      first_name, last_name: last_name || '', plan,
      amount: cfg.amount, payment: payment || 'card',
      status: 'paid'
    });
    if (orderErr) throw orderErr;

    const { error: licErr } = await db.from('licenses').insert({
      key, order_id: orderId, email: email.toLowerCase(),
      plan, status: 'active', expires_at: expiresAt,
      device_ids: []
    });
    if (licErr) throw licErr;

    console.log(`[License] ${key} | ${plan} | ${email}`);
    res.json({ success: true, order_id: orderId, key, plan, expires_at: expiresAt });

  } catch (err) {
    console.error('[purchase error]', err.message);
    res.status(500).json({ error: 'Failed to create order' });
  }
});

// POST /api/licenses/validate — called by Android app
router.post('/validate', async (req, res) => {
  try {
    const { key, device_id } = req.body;
    if (!key) return res.status(400).json({ valid: false, message: 'Key is required' });

    const { data: license, error } = await db.from('licenses')
      .select('*').eq('key', key.trim().toUpperCase()).single();

    if (error) {
      console.error('[validate] Supabase error:', error.message, error.code);
      return res.json({ valid: false, message: 'License key not found' });
    }
    if (!license) return res.json({ valid: false, message: 'License key not found' });
    if (license.status === 'revoked') return res.json({ valid: false, message: 'License has been revoked' });
    if (license.status === 'expired') return res.json({ valid: false, message: 'License has expired' });

    if (license.expires_at && new Date(license.expires_at) < new Date()) {
      await db.from('licenses').update({ status: 'expired' }).eq('key', key);
      return res.json({ valid: false, message: 'License has expired' });
    }

    if (device_id) {
      const devices = license.device_ids || [];
      if (!devices.includes(device_id)) {
        if (devices.length >= license.max_devices) {
          return res.json({ valid: false, message: `Device limit reached (max ${license.max_devices})` });
        }
        await db.from('licenses').update({
          device_ids: [...devices, device_id],
          activations: (license.activations || 0) + 1
        }).eq('key', key);
      }
    }

    await db.from('licenses').update({ last_validated: new Date().toISOString() }).eq('key', key);
    res.json({ valid: true, plan: license.plan, expires_at: license.expires_at, message: 'License is valid' });

  } catch (err) {
    console.error('[validate error]', err.message);
    res.status(500).json({ valid: false, message: 'Server error' });
  }
});

// GET /api/licenses/check?email=x
router.get('/check', async (req, res) => {
  const { email } = req.query;
  if (!email) return res.status(400).json({ error: 'email required' });
  const { data } = await db.from('licenses')
    .select('key, plan, status, expires_at, created_at')
    .eq('email', email.toLowerCase());
  res.json({ licenses: data || [] });
});

module.exports = router;
