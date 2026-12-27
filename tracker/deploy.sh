#!/bin/sh
set -eu
cd "$(dirname "$0")"
stage=$(mktemp -d)
trap 'rm -rf "$stage"' EXIT
cp -R api public vercel.json package.json package-lock.json "$stage/"
cp ../data/sidequests.json "$stage/seed.json"
cp ../index.html "$stage/public/preview.html"
mkdir -p "$stage/public/assets/js" "$stage/public/assets/css"
cp ../assets/js/app.js "$stage/public/assets/js/"
cp ../assets/css/style.css "$stage/public/assets/css/"
cd "$stage"
vercel link --yes --scope rwongsings-projects --project rwongsing-sidequests
vercel deploy --prod --yes
