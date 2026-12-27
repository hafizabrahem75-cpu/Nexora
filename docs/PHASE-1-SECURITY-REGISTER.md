# Nexora Security Register — Initial Findings

| Priority | Finding | Evidence | Planned treatment |
|---|---|---|---|
| High | Session bearer tokens stored plaintext in DB | lib/db/src/schema/sessions.ts; auth.ts; requireAuth.ts | Store token hashes; design migration that invalidates or safely transitions existing sessions |
| High | WebSocket token in query string | mobile/lib/ws.ts; api-server/src/index.ts | Replace with short-lived one-time WS ticket or secure upgrade authentication |
| High | No production deployment/secrets configuration verified | env and build scripts | Define server-only secret management, DB TLS, backups and deployment checks |
| Medium | Expo SDK 54 with Expo 56 packages | artifacts/mobile/package.json | Align packages to SDK 54 compatible versions and validate lockfile |
| Medium | WebSocket manager is in-memory | api-server/src/lib/wsManager.ts | Add shared pub/sub or managed realtime when multiple instances are used |
| Medium | Email sending is a stub | api-server/src/lib/email.ts | Select provider only when required; keep provider secrets server-side |
| Medium | Replit-specific CORS and URLs | app.ts and mobile config | Replace with explicit production/development origins |
| Medium | Ownership/authorization coverage not yet exhaustively tested | social route handlers | Add negative tests proving one user cannot edit/delete another user's data |

This is an initial source review, not a penetration test or guarantee of security. Findings must be verified with tests before closure.
