#!/bin/sh
# Builds apps for the browser: sh build.sh demo fuzz table
mkdir -p dist
for app in "$@"; do blood build $app --release --cdylib --target wasm32-unknown-unknown -o dist/$app.wasm || exit 1; done
