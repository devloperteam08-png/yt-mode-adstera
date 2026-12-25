const path = require("path");
const express = require("express");
const sqlite3 = require("sqlite3").verbose();

const app = express();
const PORT = process.env.PORT || 3000;
const DB_PATH = path.join(__dirname, "local.db");

const db = new sqlite3.Database(DB_PATH, (err) => {
  if (err) console.error("SQLite open error:", err.message);
  else console.log("Connected to local.db");
});

app.use(express.json({ limit: "25mb" }));
app.use(express.urlencoded({ extended: true, limit: "25mb" }));
app.use(express.static(__dirname));

// Ensure tables exist
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS videos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    duration TEXT DEFAULT '',
    publishTime TEXT DEFAULT '',
    views INTEGER DEFAULT 0,
    likes INTEGER DEFAULT 0,
    thumbnail TEXT DEFAULT '',
    url TEXT DEFAULT '',
    customLink TEXT DEFAULT '',
    watchUrl TEXT DEFAULT '',
    categories TEXT DEFAULT '["General"]',
    category TEXT DEFAULT 'General',
    createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`);
});

function parseVideoRow(r) {
  let cats = ["General"];
  try {
    const parsed = JSON.parse(r.categories || "[]");
    if (Array.isArray(parsed) && parsed.length) cats = parsed;
  } catch {}
  return {
    id: r.id,
    title: r.title,
    duration: r.duration || "",
    publishTime: r.publishTime || "",
    views: Number(r.views) || 0,
    likes: Number(r.likes) || 0,
    thumbnail: r.thumbnail || "",
    url: r.url || "",
    customLink: r.customLink || "",
    watchUrl: r.watchUrl || "",
    categories: cats,
    category: r.category || cats[0] || "General",
    createdAt: r.createdAt
  };
}

// Get site settings (categories, ads, smartlinks, rotatingAd)
app.get("/api/settings", (req, res) => {
  db.get("SELECT value FROM settings WHERE key = ?", ["site"], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!row) return res.json({});
    try {
      res.json(JSON.parse(row.value));
    } catch {
      res.json({});
    }
  });
});

// Update / merge site settings
app.post("/api/settings", (req, res) => {
  db.get("SELECT value FROM settings WHERE key = ?", ["site"], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    let current = {};
    if (row) {
      try { current = JSON.parse(row.value); } catch {}
    }
    const merged = { ...current, ...(req.body || {}) };
    db.run(
      "INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)",
      ["site", JSON.stringify(merged)],
      (err2) => {
        if (err2) return res.status(500).json({ error: err2.message });
        res.json({ ok: true, settings: merged });
      }
    );
  });
});

// List all videos
app.get("/api/videos", (req, res) => {
  db.all("SELECT * FROM videos ORDER BY datetime(createdAt) DESC, id DESC", [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json((rows || []).map(parseVideoRow));
  });
});

// Add one video
app.post("/api/videos", (req, res) => {
  const v = req.body || {};
  if (!v.title || !String(v.title).trim()) {
    return res.status(400).json({ error: "Title is required" });
  }
  const cats = Array.isArray(v.categories) && v.categories.length ? v.categories : [v.category || "General"];
  const finalUrl = v.customLink || v.url || v.thumbnail || "#";
  db.run(
    `INSERT INTO videos (title, duration, publishTime, views, likes, thumbnail, url, customLink, watchUrl, categories, category)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      String(v.title).trim(),
      String(v.duration || ""),
      String(v.publishTime || ""),
      Number(v.views) || 0,
      Number(v.likes) || 0,
      String(v.thumbnail || ""),
      String(v.url || finalUrl),
      String(v.customLink || ""),
      String(v.watchUrl || finalUrl),
      JSON.stringify(cats),
      String(cats[0] || "General")
    ],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ ok: true, id: this.lastID });
    }
  );
});

// Bulk import videos
app.post("/api/videos/bulk", (req, res) => {
  const list = Array.isArray(req.body) ? req.body : [];
  if (!list.length) return res.json({ ok: true, count: 0 });
  db.serialize(() => {
    const stmt = db.prepare(
      `INSERT INTO videos (title, duration, publishTime, views, likes, thumbnail, url, customLink, watchUrl, categories, category)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    let count = 0;
    for (const v of list) {
      const cats = Array.isArray(v.categories) && v.categories.length ? v.categories : [v.category || "General"];
      const mainUrl = v.url || "";
      const customLink = v.customLink || "";
      stmt.run([
        String(v.title || "Untitled"),
        String(v.duration || ""),
        String(v.publishTime || ""),
        Number(v.views) || 0,
        Number(v.likes) || 0,
        String(v.thumbnail || ""),
        String(mainUrl),
        String(customLink),
        String(customLink || mainUrl),
        JSON.stringify(cats),
        String(cats[0] || "General")
      ]);
      count++;
    }
    stmt.finalize((err) => {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ ok: true, count });
    });
  });
});

// Update video
app.put("/api/videos/:id", (req, res) => {
  const id = Number(req.params.id);
  const v = req.body || {};
  db.run(
    `UPDATE videos
     SET title = COALESCE(?, title),
         duration = COALESCE(?, duration),
         publishTime = COALESCE(?, publishTime),
         views = COALESCE(?, views),
         likes = COALESCE(?, likes),
         customLink = COALESCE(?, customLink)
     WHERE id = ?`,
    [
      v.title !== undefined ? String(v.title) : null,
      v.duration !== undefined ? String(v.duration) : null,
      v.publishTime !== undefined ? String(v.publishTime) : null,
      v.views !== undefined ? Number(v.views) : null,
      v.likes !== undefined ? Number(v.likes) : null,
      v.customLink !== undefined ? String(v.customLink) : null,
      id
    ],
    function (err) {
      if (err) return res.status(500).json({ error: err.message });
      res.json({ ok: true, changes: this.changes });
    }
  );
});

// Increment views
app.post("/api/videos/:id/view", (req, res) => {
  const id = Number(req.params.id);
  db.run("UPDATE videos SET views = views + 1 WHERE id = ?", [id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ ok: true });
  });
});

// Increment likes
app.post("/api/videos/:id/like", (req, res) => {
  const id = Number(req.params.id);
  db.run("UPDATE videos SET likes = likes + 1 WHERE id = ?", [id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ ok: true });
  });
});

// Delete video
app.delete("/api/videos/:id", (req, res) => {
  const id = Number(req.params.id);
  db.run("DELETE FROM videos WHERE id = ?", [id], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ ok: true, changes: this.changes });
  });
});

app.get("/", (req, res) => res.sendFile(path.join(__dirname, "index.html")));
app.get("/admin", (req, res) => res.sendFile(path.join(__dirname, "admin.html")));

app.listen(PORT, () => {
  console.log(`StreamTube (local.db Edition) running at http://localhost:${PORT}`);
  console.log(`Admin Panel: http://localhost:${PORT}/admin.html`);
});
