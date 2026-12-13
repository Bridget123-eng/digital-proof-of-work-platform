# Digital Proof of Work Platform (DPOW)

Verified student achievement: students submit evidence, verifiers review it with a written reason, and recruiters browse a public portfolio that contains only human-verified work. MERN stack (React + Vite, Express 5, MongoDB/Mongoose).

## Quick start
```bash
# Node 22 LTS required
cp backend/.env.example backend/.env     # set MONGO_URI, a random 32+ char JWT_SECRET, and SMTP settings
cd backend && npm install && npm run dev  # http://localhost:5000

cd frontend && cp .env.example .env && npm install && npm run dev   # http://localhost:5173
```
Signup requires an email verification link, so configure SMTP and `FRONTEND_URL`. The first administrator may use an address in `ADMIN_EMAILS`; the mailbox must be verified before the one-time bootstrap promotion. Remove `ADMIN_EMAILS` after the admin account is established.

Students can submit either a project with a GitHub repository or a certificate with its credential URL. Certificate images are optional and upload to Cloudinary; configure the three `CLOUDINARY_*` backend variables to enable image uploads.

All public signups create student accounts. Students can apply for recruiter access from their dashboard by providing company and role details plus company identity and employment/affiliation documents (PDF, JPEG, PNG; max 4 MB each). These files are held in a private MongoDB GridFS bucket and delivered only through authenticated owner/admin routes. An administrator must approve the application before recruiter access is granted.
Demo data (non-production only): sign in as admin -> "Seed demo data" (accounts use a published password; never use on a real system).

## Checks
```bash
cd backend && npm test       # 65 tests
cd backend && npm run eval   # 60-case evaluation of scoring + AI output validation
cd frontend && npm run lint && npm run build
```

## Roles
Student - Verifier (`reviewer` internally) - Recruiter - Administrator (`admin`). Public signups always create student accounts. Recruiter access requires an administrator-approved application; verifiers/admins are created by an administrator.

## Documentation (`docs/`)
`requirements-map.md` (what is done / partial / not done) - `ARCHITECTURE.md` - `API.md` - `SECURITY_AND_RISKS.md` - `AI_FEATURE_NOTE.md` - `TEST_PLAN.md` - `DEPLOYMENT.md` - `USER_MANUAL.md` - `DEMO_AND_VIVA.md`

## Security note
Never commit `.env`. Rotate any secret that was ever shared outside your machine.
