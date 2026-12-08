#!/bin/sh
# usage: scripts/set-ca.sh 0xTOKEN — writes the token CA into brand.js and deploys
set -e; cd "$(dirname "$0")/.."
sed -i '' "s|ca:'[^']*'|ca:'$1'|" public/brand.js
npx wrangler deploy
