'use strict';

// Load env in development only
if (process.env.NODE_ENV !== 'production') {
  try { require('dotenv').config(); } catch(e) {}
}

const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_KEY;

console.log('[Supabase] URL:', SUPABASE_URL ? SUPABASE_URL.substring(0, 35) + '...' : 'NOT SET ❌');
console.log('[Supabase] KEY:', SUPABASE_KEY ? 'SET ✅ (' + SUPABASE_KEY.length + ' chars)' : 'NOT SET ❌');

if (!SUPABASE_URL || !SUPABASE_KEY) {
  console.error('[Supabase] FATAL: Missing credentials. All database operations will fail.');
  console.error('[Supabase] Set SUPABASE_URL and SUPABASE_KEY in Render Environment Variables.');
}

const supabase = createClient(
  SUPABASE_URL || 'https://placeholder.supabase.co',
  SUPABASE_KEY || 'placeholder'
);

module.exports = supabase;
