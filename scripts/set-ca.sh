#!/bin/sh
# usage: scripts/set-ca.sh 0xTOKEN — writes the token CA into brand.js, deploys to Cloudflare and to kiloperps.xyz (GitHub Pages)
set -e; cd "$(dirname "$0")/.."
sed -i '' "s|ca:'[^']*'|ca:'$1'|" public/brand.js
npx wrangler deploy
git add -A && git commit -qm "Token CA $1" && git push -q
git push origin "$(git subtree split --prefix public HEAD | tail -1)":refs/heads/gh-pages --force
