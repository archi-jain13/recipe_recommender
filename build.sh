#!/usr/bin/env bash
set -o errexit

pip install --no-cache-dir -r requirements.txt

cd frontend
npm ci
npm run build
cd ..
