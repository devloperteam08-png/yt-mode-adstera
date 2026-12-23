StreamTube (Self-Hosted local.db Edition)
=========================================

Files inside this ZIP:
1. local.db          -> Your SQLite database file
2. server.js         -> Node.js + Express backend server controlling local.db
3. package.json      -> Dependencies (express, sqlite3)
4. public/index.html -> Public landing page
5. public/admin.html -> Private admin panel (default password: admin)

How to Run:
1. Extract the ZIP file.
2. Open terminal inside the folder and run:
      npm install
      npm start
3. Open in browser:
      Landing Page: http://localhost:3000
      Admin Panel:  http://localhost:3000/admin.html
