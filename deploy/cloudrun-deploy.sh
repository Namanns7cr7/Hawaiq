#!/usr/bin/env bash
# ==============================================================================
# HawaIQ — Independent Google Cloud Run Deployment Script
# Usage: GOOGLE_CLOUD_PROJECT=hawaiq-prod ./deploy/cloudrun-deploy.sh
# ==============================================================================
set -euo pipefail

PROJECT_ID="${GOOGLE_CLOUD_PROJECT:-agentic-rag-497618}"
REGION="${GOOGLE_CLOUD_LOCATION:-us-central1}"
SERVICE_NAME="${HAWAIQ_SERVICE_NAME:-hawaiq-web}"

if [[ "$PROJECT_ID" == *"carbonexo"* ]]; then
  echo "ERROR: Refusing to deploy HawaIQ into a Carbonexo Google Cloud project ($PROJECT_ID)." >&2
  exit 1
fi

echo "Deploying HawaIQ ($SERVICE_NAME) to isolated project $PROJECT_ID in $REGION..."

gcloud builds submit --project "$PROJECT_ID" --tag "gcr.io/$PROJECT_ID/$SERVICE_NAME:latest" .

gcloud run deploy "$SERVICE_NAME" \
  --project "$PROJECT_ID" \
  --region "$REGION" \
  --image "gcr.io/$PROJECT_ID/$SERVICE_NAME:latest" \
  --platform managed \
  --allow-unauthenticated \
  --port 8080 \
  --memory 1Gi \
  --cpu 1 \
  --max-instances 5 \
  --set-env-vars="GOOGLE_CLOUD_PROJECT=$PROJECT_ID,GOOGLE_CLOUD_LOCATION=$REGION,VERTEX_AI_MODEL=gemini-2.0-flash,AQI_CACHE_TTL_SECONDS=300,AI_RATE_LIMIT_PER_MINUTE=60"

echo "HawaIQ deployment complete."
