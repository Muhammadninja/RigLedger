#!/usr/bin/env bash
set -euo pipefail
npm ci
npx playwright install --with-deps chromium
npm test
npm run typecheck
npm run lint
npm run build
npm run test:e2e
# RLS tests require PostgreSQL binaries and must be run separately:
# npm run test:security
