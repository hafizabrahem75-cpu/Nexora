# Expo SDK 54 Compatibility Repair Plan

## Baseline observed
- Expo SDK declared: ~54.0.27 in artifacts/mobile/package.json.
- React Native declared: 0.81.5.
- pnpm-lock.yaml resolves Expo 54.0.35.
- The mobile manifest declares several Expo native modules in 56.x, which do not match SDK 54.

## Mismatches confirmed
| Package | Declared in mobile manifest | SDK 54 target to verify with Expo CLI |
|---|---:|---:|
| expo-contacts | ^56.0.7 | ~15.0.11 |
| expo-crypto | ^56.0.4 | ~15.0.9 |
| expo-local-authentication | ^56.0.4 | ~17.0.9 |
| expo-notifications | ^56.0.15 | ~0.32.17 |
| expo-secure-store | ^56.0.4 | ~15.0.8 |

The target values were checked against Expo's official SDK 54 bundledNativeModules.json on the sdk-54 branch: https://github.com/expo/expo/blob/sdk-54/packages/expo/bundledNativeModules.json. The official SDK 54 values are contacts ~15.0.11, crypto ~15.0.9, local-authentication ~17.0.9, notifications ~0.32.17, and secure-store ~15.0.8. This supersedes the earlier approximate warning value for local-authentication (~17.0.8).

## Required safe execution
1. Work only on branch audit/phase-1-baseline or a child feature branch; never modify main directly.
2. In a local checkout or CI environment with pnpm available, run pnpm install --frozen-lockfile to confirm baseline lockfile consistency.
3. Run Expo CLI install check from artifacts/mobile.
4. Align the five package declarations to the versions reported by Expo SDK 54.
5. Regenerate pnpm-lock.yaml using the repository's pinned pnpm version; do not hand-edit lockfile resolution/importer data.
6. Run pnpm install --frozen-lockfile, mobile typecheck, root typecheck, and Expo Doctor / install check.
7. Review diff to ensure only intended package declarations and lockfile entries changed.
8. Verify Android native build and web bundle before merging.

## Important
GitHub's file-edit API cannot run pnpm or regenerate the lockfile. Therefore this document records the verified SDK 54 targets; package manifests and lockfile have intentionally not been changed yet. A manifest-only edit would leave the lockfile inconsistent and could break reproducible installs.