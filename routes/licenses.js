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

// ─────────────────────────────────────────────────────────────
// POST /api/licenses/purchase
// Generates and returns a license key immediately.
// Payment verification is handled externally (manual or payment gateway).
// For now: key is issued to anyone who submits the form.
// ─────────────────────────────────────────────────────────────
router.post('/purchase', async (req, res) => {
  try {
    const { email, first_name, last_name, plan, payment } = req.body;

    // Validate required fields
    if (!email || !first_name || !plan) {
      return res.status(400).json({ error: 'email, first_name and plan are required' });
    }
    if (!PLANS[plan]) {
      return res.status(400).json({ error: `Invalid plan "${plan}". Use "standard" or "pro"` });
    }

    const cfg     = PLANS[plan];
    const orderId = `ORD-${uuidv4().substring(0,8).toUpperCase()}`;
    const key     = generateKey();
    const expiresAt = new Date(Date.now() + cfg.days * 86400000).toISOString();

    // Save order — status = 'paid' immediately (no payment gateway yet)
    const { error: orderErr } = await db.from('orders').insert({
      order_id:   orderId,
      email:      email.toLowerCase().trim(),
      first_name: first_name.trim(),
      last_name:  (last_name || '').trim(),
      plan,
      amount:     cfg.amount,
      payment:    payment || 'pending',
      status:     'paid'    // set to paid so license is active immediately
    });

    if (orderErr) {
      console.error('[purchase] Order insert error:', orderErr.message);
      // Don't block key generation even if order save fails
    }

    // Save license
    const { error: licErr } = await db.from('licenses').insert({
      key,
      order_id:   orderId,
      email:      email.toLowerCase().trim(),
      plan,
      status:     'active',
      activations: 0,
      max_devices: 2,
      device_ids:  [],
      expires_at:  expiresAt
    });

    if (licErr) {
      console.error('[purchase] License insert error:', licErr.message);
      return res.status(500).json({ error: 'Failed to generate license key. Please contact support.' });
    }

    console.log(`[License Generated] ${key} | ${plan} | ${email} | expires: ${expiresAt}`);

    res.json({
      success:    true,
      order_id:   orderId,
      key,
      plan,
      label:      cfg.label,
      expires_at: expiresAt,
      message:    `Your UgoCall ${cfg.label} key: ${key}. Enter it in the app to activate.`
    });

  } catch (err) {
    console.error('[purchase] Unexpected error:', err.message);
    res.status(500).json({ error: 'Something went wrong. Please try again.' });
  }
});

// ─────────────────────────────────────────────────────────────
// POST /api/licenses/validate
// Called by the Android app to verify a key before unlocking features.
// ─────────────────────────────────────────────────────────────
router.post('/validate', async (req, res) => {
  try {
    const { key, device_id } = req.body;
    if (!key) return res.status(400).json({ valid: false, message: 'Key is required' });

    const cleanKey = key.trim().toUpperCase();

    const { data: license, error } = await db
      .from('licenses')
      .select('*')
      .eq('key', cleanKey)
      .single();

    if (error) {
      console.error('[validate] Supabase query error:', error.message, '| code:', error.code);
      // PGRST116 = no rows found — that's "not found", not a server error
      if (error.code === 'PGRST116') {
        return res.json({ valid: false, message: 'License key not found' });
      }
      return res.status(500).json({ valid: false, message: 'Server error during validation' });
    }

    if (!license) {
      return res.json({ valid: false, message: 'License key not found' });
    }

    if (license.status === 'revoked') {
      return res.json({ valid: false, message: 'This license has been revoked' });
    }

    if (license.status === 'expired') {
      return res.json({ valid: false, message: 'This license has expired' });
    }

    // Check expiry date
    if (license.expires_at && new Date(license.expires_at) < new Date()) {
      await db.from('licenses').update({ status: 'expired' }).eq('key', cleanKey);
      return res.json({ valid: false, message: 'License has expired' });
    }

    // Register device if provided
    if (device_id) {
      const devices = Array.isArray(license.device_ids) ? license.device_ids : [];
      if (!devices.includes(device_id)) {
        const maxDevices = license.max_devices || 2;
        if (devices.length >= maxDevices) {
          return res.json({
            valid: false,
            message: `Device limit reached (max ${maxDevices}). Contact support to reset.`
          });
        }
        await db.from('licenses').update({
          device_ids:  [...devices, device_id],
          activations: (license.activations || 0) + 1
        }).eq('key', cleanKey);
      }
    }

    // Update last validated timestamp
    await db.from('licenses')
      .update({ last_validated: new Date().toISOString() })
      .eq('key', cleanKey);

    console.log(`[validate] ✅ Key valid: ${cleanKey} | plan: ${license.plan}`);

    res.json({
      valid:      true,
      plan:       license.plan,
      expires_at: license.expires_at,
      message:    'License is valid'
    });

  } catch (err) {
    console.error('[validate] Unexpected error:', err.message);
    res.status(500).json({ valid: false, message: 'Server error' });
  }
});

// ─────────────────────────────────────────────────────────────
// GET /api/licenses/check?email=x
// ─────────────────────────────────────────────────────────────
router.get('/check', async (req, res) => {
  const { email } = req.query;
  if (!email) return res.status(400).json({ error: 'email is required' });
  const { data, error } = await db
    .from('licenses')
    .select('key, plan, status, expires_at, created_at')
    .eq('email', email.toLowerCase().trim())
    .order('created_at', { ascending: false });
  if (error) return res.status(500).json({ error: 'Failed to fetch licenses' });
  res.json({ licenses: data || [] });
});

module.exports = router;
