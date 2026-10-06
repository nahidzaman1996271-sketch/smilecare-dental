# SmileCare Dental: admin, doctor and patient portals
Node.js + Express + SQLite. Run locally: `npm install && npm start`, then open http://localhost:3000

Environment variables:
- ADMIN_EMAIL, ADMIN_PASSWORD: the first admin (you), created on first start
- JWT_SECRET: a long random string
- DB_PATH: for example /data/dental.db
- PORT

Deploy with the Dockerfile on Render, Railway or Fly.io, or on any VPS with Node 22. Mount a persistent disk and point DB_PATH at it, otherwise the database is lost on redeploy. Serve over HTTPS and back up the .db file regularly.
