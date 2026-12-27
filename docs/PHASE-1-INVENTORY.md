# Nexora — Phase 1 Technical Inventory
Date: 2026-12-27
Repository: hafizabrahem75-cpu/Nexora
Baseline: main
Working branch: audit/phase-1-baseline

## Product direction
Arabic-first social, communication, productivity, marketplace/discovery and AI platform. Preserve existing features and design direction. GitHub is the source of truth; Replit is to be removed from runtime/build dependencies. Initial hosting preference: free tier, with transparent limits and migration path. AI architecture: hybrid providers; Groq key (gsk...) is server-side only, with provider abstraction.

## Existing implementation confirmed by source inspection
- Monorepo managed with pnpm; TypeScript workspace packages.
- Mobile: Expo SDK 54, React Native 0.81, Expo Router.
- API: Express 5, PostgreSQL + Drizzle ORM, WebSocket server.
- Auth: registration/login/logout, bcryptjs password hashing (12 rounds), 30-day sessions, profile update, password change/reset, email verification endpoints.
- API middleware: requireAuth database session lookup, suspended-account check; global and auth rate limits; CORS allowlist.
- Social: users/search, friends, follows, profiles, community feed, following feed, posts, likes, comments, saved posts, reports, image uploads, notifications.
- Productivity: tasks, goals, notes.
- WebSocket events: messages, notifications, likes/comments and post updates/deletes. Current manager is in-memory.
- AI: mobile local/mock functionality exists (including video mock analysis); source inspection did not find a real Groq integration.

## Confirmed technical issues / risks
1. Replit coupling:
   - artifacts/mobile/package.json dev script sets REPLIT_EXPO_DEV_DOMAIN, REPLIT_DEV_DOMAIN, REPL_ID.
   - artifacts/mobile/lib/api.ts uses EXPO_PUBLIC_DOMAIN and falls back to relative /api.
   - artifacts/mobile/lib/ws.ts uses EXPO_PUBLIC_DOMAIN and falls back to browser host or localhost.
   - artifacts/mobile/app.json Expo Router origin is https://replit.com/.
   - artifacts/mobile/scripts/build.js requires REPLIT_INTERNAL_APP_DOMAIN, REPLIT_DEV_DOMAIN or EXPO_PUBLIC_DOMAIN.
   - artifacts/api-server/src/app.ts allows Replit-specific origins and reads Replit env vars.
   - artifacts/api-server/src/lib/email.ts builds reset/verification links from REPLIT_DEV_DOMAIN and logs links rather than sending mail.
2. Expo dependency mismatch:
   - Expo SDK is ~54.0.27, but expo-secure-store is ^56.0.4 and expo-contacts, expo-crypto, expo-local-authentication, expo-notifications are ^56.x. Verify against SDK 54 compatibility and lockfile before changing.
3. Session token:
   - sessions.token stores bearer token in plaintext; mobile stores it in AsyncStorage. Server-side token hashing and secure device storage need a coordinated migration, not a quick isolated edit.
4. WebSocket authentication:
   - token is sent in URL query string (mobile client and server); URLs can be logged by proxies/hosting. Design safer authenticated upgrade mechanism compatible with React Native.
5. WebSocket scale:
   - wsManager stores connections in process memory; multi-instance hosting needs shared pub/sub or managed realtime service.
6. Email:
   - email.ts is a development stub; password reset and verification emails are not actually delivered.
7. Deployment:
   - API requires PORT and a database connection; no verified production host, DB, media object storage, or production build pipeline confirmed yet.
8. CI/build:
   - no .github/workflows/ci.yml found at inspected path; EAS configuration file not found at artifacts/mobile/eas.json.

## Required next work (no production secrets in repository)
A. Complete inventory of all routes, screens, schema tables, media paths, env vars, tests and build scripts.
B. Establish reproducible GitHub-based checks (typecheck/build) and CI.
C. Resolve Expo SDK package compatibility using Expo's SDK 54 expected versions; do not upgrade SDK as part of this compatibility repair without a separate decision.
D. Design Replit-independent config: API base URL, WebSocket URL, app scheme/deep links, CORS origins, email links, and build config.
E. Compare free hosting options against persistent PostgreSQL, file storage, WebSocket support, sleep/quotas, region/latency and exportability. Do not promise permanent free hosting.
F. Security remediation plan: session token hashing + secure migration, WebSocket auth, object ownership/authorization tests, rate limits, input validation, upload validation, secrets management, backups and logging.
G. Add server-side AI provider abstraction (Groq first, additional providers later); keep API keys only in server environment; quotas, timeouts, cost controls and safe error handling.
H. Build/test release APK only after deployment and end-to-end tests pass.

## Safety rules
- Do not commit secrets, .env files, real API keys, passwords or tokens.
- Do not modify main directly; work in feature branches and review diffs.
- Database schema changes require migration and rollback plan.
- Do not claim a feature or deployment is complete without test evidence.
- Preserve all existing user-facing functionality and Nexora product vision.
