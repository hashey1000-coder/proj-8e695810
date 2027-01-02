#!/usr/bin/env bash
# Publishes a built folder to Cloudflare: bash cloudflare/publish.sh <folder>
# BUILD_ONLY=1 prepares the files without publishing. Edit _headers here, not .htaccess.
set -euo pipefail
src="$(cd "$1" && pwd)"
cd "$(dirname "$0")"
# A failed data download must never replace the live site with a near-empty one.
n=$(find "$src" -name index.html | wc -l)
[ -s "$src/index.html" ] && [ "$n" -ge 150 ] || { echo "only $n pages in $1, not publishing" >&2; exit 1; }
rm -rf site
cp -R "$src" site
rm -f site/.htaccess site/_redirects
cp _headers site/_headers
[ "${BUILD_ONLY:-}" = 1 ] || npx --yes cf@1.4.0 deploy ./site
