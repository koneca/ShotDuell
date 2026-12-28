#!/bin/sh
# Optionaler lokaler Einstiegspunkt; der Container startet Node direkt.
set -eu
cd /app/apps/backend
exec node --experimental-strip-types src/server.ts
