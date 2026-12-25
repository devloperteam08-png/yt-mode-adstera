StreamTube (Self-Hosted local.db Edition - All Files in Root)
============================================================

All files are in ONE folder (NO public/ folder, NO Firebase):
1. index.html   -> Public landing page
2. admin.html   -> Private admin panel (default password: admin)
3. local.db     -> SQLite database file
4. server.js    -> Node.js + Express backend server controlling local.db
5. package.json -> Dependencies (express, sqlite3)

How to Run:
1. Extract the ZIP file.
2. Open terminal in this folder and run:
   npm install
   npm start
3. Open in browser:
   Site:  http://localhost:3000
   Admin: http://localhost:3000/admin.html
