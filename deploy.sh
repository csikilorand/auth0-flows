#!/bin/bash

echo "🚀 Starting deployment..."

# Build and start only homepage + nginx (flow containers are on-demand)
docker compose down
docker compose build
docker compose up -d

# Pre-build flow containers so they start instantly when requested
echo "📦 Pre-building flow containers..."
docker compose --profile flows build

docker image prune -f

echo "✅ Deployment done!"
docker compose ps
