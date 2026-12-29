'use strict';

const { createClient } = require('@supabase/supabase-js');

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_KEY;

console.log('[DB] SUPABASE_URL:', url ? url.substring(0, 30) + '...' : 'NOT SET');
console.log('[DB] SUPABASE_KEY:', key ? 'SET (' + key.length + ' chars)' : 'NOT SET');

if (!url || !key) {
  console.error('[DB] ERROR: Supabase credentials missing! Check environment variables.');
}

const supabase = createClient(url, key);

module.exports = supabase;
