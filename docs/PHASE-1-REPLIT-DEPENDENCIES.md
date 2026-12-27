# Replit Dependency Map

This document records source locations that must be decoupled before deployment outside Replit.

- `artifacts/mobile/package.json`: dev script injects Replit host and IDs.
- `artifacts/mobile/lib/api.ts`: API URL derives from EXPO_PUBLIC_DOMAIN; browser fallback is relative /api.
- `artifacts/mobile/lib/ws.ts`: WebSocket URL derives from EXPO_PUBLIC_DOMAIN; browser fallback uses current origin.
- `artifacts/mobile/app.json`: Expo Router plugin origin is https://replit.com/.
- `artifacts/mobile/scripts/build.js`: deployment build requires Replit domain variables or EXPO_PUBLIC_DOMAIN.
- `artifacts/api-server/src/app.ts`: CORS allowlist includes Replit domains and Replit env vars.
- `artifacts/api-server/src/lib/email.ts`: reset/verification links derive from REPLIT_DEV_DOMAIN; email delivery is currently a development log stub.
- `pnpm-workspace.yaml`: Replit-specific packages remain in the shared catalog; determine whether any are used before removal.

No runtime files changed in this inventory commit.
