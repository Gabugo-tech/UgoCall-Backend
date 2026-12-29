'use strict';

const express = require('express');
const router  = express.Router();
const { v4: uuidv4 } = require('uuid');
const db      = require('../db/database');

router.post('/', (req, res) => {
  try {
    const { name, email, subject, message } = req.body;
    if (!name || !email || !message) return res.status(400).json({ error: 'name, email and message are required' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Invalid email' });

    db.get('contacts').push({
      id: uuidv4(), name: name.trim(), email: email.toLowerCase().trim(),
      subject: subject || 'General Question', message: message.trim(),
      status: 'open', created_at: new Date().toISOString()
    }).write();

    console.log(`[Contact] ${email}: ${subject}`);
    res.json({ success: true, message: "Message received. We'll respond within a few hours." });
  } catch (err) {
    res.status(500).json({ error: 'Failed to save message' });
  }
});

router.get('/list', (req, res) => {
  res.json({ contacts: db.get('contacts').value().slice().reverse() });
});

module.exports = router;
