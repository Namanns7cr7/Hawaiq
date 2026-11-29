# ==============================================================================
# HawaIQ — Independent Google Cloud Run Deployment Script (PowerShell)
# Usage: $env:GOOGLE_CLOUD_PROJECT="hawaiq-prod"; .\deploy\cloudrun-deploy.ps1
# ==============================================================================
$ErrorActionPreference = "Stop"

$ProjectId = if ($env:GOOGLE_CLOUD_PROJECT) { $env:GOOGLE_CLOUD_PROJECT } else { "agentic-rag-497618" }
$Region = if ($env:GOOGLE_CLOUD_LOCATION) { $env:GOOGLE_CLOUD_LOCATION } else { "us-central1" }
$ServiceName = if ($env:HAWAIQ_SERVICE_NAME) { $env:HAWAIQ_SERVICE_NAME } else { "hawaiq-web" }

if ($ProjectId -match "carbonexo") {
    Write-Error "CRITICAL: Refusing to deploy HawaIQ into a Carbonexo GCP project ($ProjectId)."
    exit 1
}

Write-Host "Building and deploying HawaIQ ($ServiceName) to isolated project $ProjectId ($Region)..."
gcloud builds submit --project $ProjectId --tag "gcr.io/$ProjectId/$ServiceName:latest" .
gcloud run deploy $ServiceName `
  --project $ProjectId `
  --region $Region `
  --image "gcr.io/$ProjectId/$ServiceName:latest" `
  --platform managed `
  --allow-unauthenticated `
  --port 8080 `
  --memory 1Gi `
  --cpu 1 `
  --max-instances 5 `
  --set-env-vars="GOOGLE_CLOUD_PROJECT=$ProjectId,GOOGLE_CLOUD_LOCATION=$Region,VERTEX_AI_MODEL=gemini-2.0-flash,AQI_CACHE_TTL_SECONDS=300,AI_RATE_LIMIT_PER_MINUTE=60"
