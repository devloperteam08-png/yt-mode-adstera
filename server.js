const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin';
const DB_PATH = path.join(__dirname, 'local.db');

const validTokens = new Set();

app.use(express.json({ limit: '5mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const db = new sqlite3.Database(DB_PATH, (err) => {
  if (err) console.error('Failed to open local.db:', err.message);
  else console.log('Connected to local.db');
});

db.run(`
  CREATE TABLE IF NOT EXISTS site_config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    data TEXT NOT NULL,
    updated_at TEXT DEFAULT (datetime('now'))
  )
`);

app.get('/api/config', (req, res) => {
  db.get('SELECT data, updated_at FROM site_config WHERE id = 1', (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!row) return res.status(404).json({ error: 'Config not found' });
    try {
      res.json({ data: JSON.parse(row.data), updated_at: row.updated_at });
    } catch (e) {
      res.status(500).json({ error: 'Invalid JSON in local.db' });
    }
  });
});

app.post('/api/login', (req, res) => {
  const { password } = req.body || {};
  if (password === ADMIN_PASSWORD) {
    const token = crypto.randomBytes(24).toString('hex');
    validTokens.add(token);
    return res.json({ token });
  }
  return res.status(401).json({ error: 'ভুল পাসওয়ার্ড!' });
});

app.post('/api/logout', (req, res) => {
  const auth = req.headers.authorization || '';
  const token = auth.replace('Bearer ', '').trim();
  validTokens.delete(token);
  res.json({ ok: true });
});

function requireAdmin(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.replace('Bearer ', '').trim();
  if (!token || !validTokens.has(token)) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
}

app.post('/api/config', requireAdmin, (req, res) => {
  const payload = req.body;
  if (!payload || typeof payload !== 'object') {
    return res.status(400).json({ error: 'Invalid config data' });
  }
  const serialized = JSON.stringify(payload);
  db.run(
    `INSERT INTO site_config (id, data, updated_at)
     VALUES (1, ?, datetime('now'))
     ON CONFLICT(id) DO UPDATE SET data = excluded.data, updated_at = datetime('now')`,
    [serialized],
    (err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ ok: true, message: 'Saved to local.db' });
    }
  );
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
  console.log(`Admin Panel at   http://localhost:${PORT}/admin.html`);
});
