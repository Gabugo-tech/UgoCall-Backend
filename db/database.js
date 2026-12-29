'use strict';

const low   = require('lowdb');
const FileSync = require('lowdb/adapters/FileSync');
const path  = require('path');
const fs    = require('fs');

const dataDir = path.join(__dirname, '..', 'data');
fs.mkdirSync(dataDir, { recursive: true });

const adapter = new FileSync(path.join(dataDir, 'ugocall.json'));
const db = low(adapter);

// Default structure
db.defaults({
  orders:    [],
  licenses:  [],
  downloads: [],
  contacts:  []
}).write();

module.exports = db;
