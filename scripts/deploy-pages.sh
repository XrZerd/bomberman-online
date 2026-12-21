#!/usr/bin/env sh
# Publica o build do cliente no ramo gh-pages (GitHub Pages).
# Só o modo "Hospedar sala" (P2P) funciona lá: não há servidor Node no Pages.
set -e
npm run build
REMOTE=$(git remote get-url origin)
cd dist
touch .nojekyll
rm -rf .git
git init -q -b gh-pages
git add -A
git commit -q -m "deploy: $(cd .. && git rev-parse --short HEAD)"
git push -q -f "$REMOTE" gh-pages
rm -rf .git
