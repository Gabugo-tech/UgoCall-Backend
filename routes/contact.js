'use strict';

const express = require('express');
const router  = express.Router();
const db      = require('../db/database');

router.post('/', async (req, res) => {
  try {
    const { name, email, subject, message } = req.body;
    if (!name || !email || !message) return res.status(400).json({ error: 'name, email and message are required' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Invalid email' });

    const { error } = await db.from('contacts').insert({
      name: name.trim(), email: email.toLowerCase().trim(),
      subject: subject || 'General Question', message: message.trim(), status: 'open'
    });
    if (error) throw error;

    res.json({ success: true, message: "Message received. We'll respond within a few hours." });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save message' });
  }
});

router.get('/list', async (req, res) => {
  const { data } = await db.from('contacts').select('*').order('created_at', { ascending: false });
  res.json({ contacts: data || [] });
});

module.exports = router;
