# Deployment and operations

## Local
```bash
cp backend/.env.example backend/.env      # fill MONGO_URI, JWT_SECRET, FRONTEND_URL, and SMTP settings
cd backend && npm install && npm run dev
cd ../frontend && cp .env.example .env && npm install && npm run dev
```
Use **Node 22 LTS** (not a 27 alpha). Backend default port 5000 - keep `VITE_API_PROXY_TARGET` identical.

## Docker (staging / demo)
```bash
# root .env:  JWT_SECRET=<random>  ADMIN_EMAILS=you@example.com  SMTP_HOST/USER/PASS/FROM  APP_ORIGIN/FRONTEND_URL
docker compose up --build        # app on http://localhost:8080
curl http://localhost:8080/api/ready
```
Commit `backend/package-lock.json` (run `npm install` once) so builds are reproducible.

## Environment variables
See `backend/.env.example`. Required in production: `NODE_ENV=production`, `MONGO_URI`, a random `JWT_SECRET` (32+ chars), `APP_ORIGIN`, `FRONTEND_URL`, and working SMTP settings. Email is required for account verification and password recovery. Set the frontend and API origins to the public HTTPS origin. Put the Compose stack behind an HTTPS reverse proxy; port 8080 is plain HTTP for local/staging access.

Certificate image uploads use Cloudinary. Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in the backend environment (or root Compose `.env`) to enable them. Uploads accept JPEG, PNG, and WebP images up to 2 MB; without these settings the certificate link still works, while image upload returns a setup message.

## Health
`/api/health` liveness (always 200, reports DB state) - `/api/ready` readiness (503 until MongoDB answers a ping). Docker `HEALTHCHECK` uses `/api/ready`.

## Logs
One JSON line per request: `requestId, method, path, status, ms, userId`; errors log `requestId` + message. The same id is returned to the client (`X-Request-Id`, and in error bodies) so a user-reported "ref: 1a2b3c4d" can be found.

## Backup and restore (required by the guide before the final demo)
```bash
mongodump --uri "$MONGO_URI" --gzip --archive=dpow-$(date +%F).gz       # daily (Atlas: enable scheduled backups)
mongorestore --uri "$RESTORE_URI" --gzip --archive=dpow-YYYY-MM-DD.gz --drop   # restore into a SCRATCH database first
```
Rehearsal checklist (**not yet performed - do it and attach evidence**): restore into a scratch DB; log in; open a verified portfolio; compare document counts.

## Release and rollback
1. CI green (tests, eval, lint, build, secret scan). 2. Tag the release. 3. Deploy the new image. 4. Check `/api/ready`.
Rollback: redeploy the previous image tag. Schema changes in this release are additive; allow time for MongoDB to build the verification and shared rate-limit indexes before directing traffic.

## Secrets hygiene
Never commit `.env`. If a secret was ever shared (zip, chat, screenshot) **rotate it**: MongoDB user password, `JWT_SECRET` (this signs everyone out), SMTP app password, GitHub/AI/Cloudinary keys.
