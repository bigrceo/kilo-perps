#!/bin/sh
# usage: scripts/set-perps.sh 0xKILOPERPS — writes the contract address into brand.js and wrangler vars, then deploys
set -e; cd "$(dirname "$0")/.."
sed -i '' "s|perps:'[^']*'|perps:'$1'|" public/brand.js
sed -i '' "s|\"PERPS\": \"[^\"]*\"|\"PERPS\": \"$1\"|" wrangler.jsonc
npx wrangler deploy
