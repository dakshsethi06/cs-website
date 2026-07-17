# AWS App Runner Deployment Guide

This document is the consolidated guide for deploying the Annsetu application to AWS App Runner using Docker and AWS ECR.

---

## 🏗️ 1. Architecture Overview

```mermaid
flowchart LR
    Client[Client Browser] -->|HTTPS| AR[AWS App Runner]
    AR -->|Next.js App Container| DB[(Supabase PostgreSQL)]
    AR -->|OTP SMS| TwoFactor[2factor.in API]
    AR -->|Transactional Email| SMTP[Hostinger SMTP]
```

- **Runtime Environment**: AWS App Runner pulls a pre-built Next.js Docker container from AWS ECR.
- **Database**: PostgreSQL managed via Supabase (pooling via `DATABASE_URL` on port 6543, migrations via `DIRECT_URL` on port 5432).
- **OTP**: SMS-based OTP delivered via 2factor.in (`TWOFACTOR_API_KEY`).
- **Email**: SMTP via Hostinger (`smtp.hostinger.com:465`).
- **TLS/SSL**: App Runner automatically provisions managed certificates and handles SSL termination.

---

## 📋 2. AWS Infrastructure Summary

| Resource | Value |
| :--- | :--- |
| **AWS Account** | `449014187959` |
| **Region** | `ap-south-1` (Mumbai) |
| **ECR Repository** | `annsetu-repo` |
| **ECR URI** | `449014187959.dkr.ecr.ap-south-1.amazonaws.com/annsetu-repo` |
| **App Runner Service** | `Annsetu_Test` |
| **Service ARN** | `arn:aws:apprunner:ap-south-1:449014187959:service/Annsetu_Test/02d1498c041849b78b2e76ddc998e535` |
| **App Runner URL** | `https://4wjjpbpg2p.ap-south-1.awsapprunner.com` |
| **Custom Domain** | `https://coldstorage.annsetu.in` |
| **Instance Config** | 1 vCPU / 2 GB Memory |

---

## 📦 3. Docker & App Runner Configuration

The application uses a **multi-stage Dockerfile** at the repo root.

### Dockerfile Summary
1. **Stage 1 (builder)**: Uses `node:22-bookworm-slim`. Installs build tools (`python3`, `make`, `g++`), runs `npm install`, generates Prisma client, and executes `npm run build` with placeholder build-time env vars.
2. **Stage 2 (runtime)**: Uses `node:22-bookworm-slim`. Copies pruned `node_modules`, `.next`, `public`, and Prisma client from builder. Sets `NODE_ENV=production` and starts with `npm run start`.

### App Runner config (`apprunner.yaml`)
```yaml
version: 1.0
runtime: nodejs22

build:
  commands:
    build:
      - npm ci
      - npx prisma generate
      - npm run build

run:
  command: npm run start
  network:
    port: 3000
    env: PORT
  env:
    - name: NODE_ENV
      value: production
```
> **Note**: The `apprunner.yaml` is for source-based deployments. The active deployment uses the **Docker/ECR** method below.

---

## 🚀 4. Step-by-Step Deployment Workflow (Docker → ECR → App Runner)

### Step A. Authenticate Docker with ECR
```powershell
aws ecr get-login-password --region ap-south-1 | docker login --username AWS --password-stdin 449014187959.dkr.ecr.ap-south-1.amazonaws.com
```

### Step B. Build the Docker Image
```powershell
docker build --platform linux/amd64 -t annsetu-app:latest .
```
> The `--platform linux/amd64` flag is required when building on Windows/ARM to ensure compatibility with App Runner.

### Step C. Tag the Image for ECR
```powershell
docker tag annsetu-app:latest 449014187959.dkr.ecr.ap-south-1.amazonaws.com/annsetu-repo:latest
```

### Step D. Push Image to ECR
```powershell
docker push 449014187959.dkr.ecr.ap-south-1.amazonaws.com/annsetu-repo:latest
```

### Step E. Trigger App Runner Deployment
```powershell
aws apprunner start-deployment --service-arn "arn:aws:apprunner:ap-south-1:449014187959:service/Annsetu_Test/02d1498c041849b78b2e76ddc998e535"
```

### Step F. Monitor Deployment Status
```powershell
aws apprunner describe-service `
  --service-arn "arn:aws:apprunner:ap-south-1:449014187959:service/Annsetu_Test/02d1498c041849b78b2e76ddc998e535" `
  --query "{status:Service.Status,url:Service.ServiceUrl}" `
  --output table
```
Wait for `status` to change from `OPERATION_IN_PROGRESS` → `RUNNING` (typically 3–5 minutes).

---

## ⚙️ 5. Required Environment Variables

Configure these in the App Runner Console under **Configuration → Environment variables**:

| Variable | Description | Required? |
| :--- | :--- | :--- |
| `DATABASE_URL` | Supabase pooler URL (port `6543`, `?pgbouncer=true&connection_limit=1`) | **Yes** |
| `DIRECT_URL` | Supabase direct URL (port `5432`) for migrations | **Yes** |
| `AUTH_SECRET` | NextAuth secret (generate: `openssl rand -base64 32`) | **Yes** |
| `AUTH_TRUST_HOST` | Set to `true` for proxy header processing | **Yes** |
| `AUTH_URL` | Full production URL (e.g., `https://coldstorage.annsetu.in`) | **Yes** |
| `NEXTAUTH_URL` | Same as `AUTH_URL` | **Yes** |
| `ENCRYPTION_KEY` | 64-char hex (32 bytes) for AES-256-GCM PII encryption | **Yes (Prod)** |
| `SMS_PROVIDER` | `2factor` for production | **Yes** |
| `TWOFACTOR_API_KEY` | API key from [2factor.in](https://2factor.in) portal | If SMS=2factor |
| `TWOFACTOR_TEMPLATE_NAME` | Registered DLT template name (default: `OTP1`) | If SMS=2factor |
| `MAIL_PROVIDER` | `smtp` for production | **Yes** |
| `SMTP_HOST` | `smtp.hostinger.com` | If MAIL=smtp |
| `SMTP_PORT` | `465` | If MAIL=smtp |
| `SMTP_SECURE` | `true` | If MAIL=smtp |
| `SMTP_USER` | SMTP login email | If MAIL=smtp |
| `SMTP_PASS` | SMTP password | If MAIL=smtp |
| `MAIL_FROM_EMAIL` | Sender email address | If MAIL=smtp |
| `CRON_SECRET` | Secret token for cron job endpoints | **Yes** |
| `NODE_ENV` | `production` | **Yes** |

---

## 🔎 6. Post-Deployment Verification

### Health Check
```powershell
Invoke-WebRequest -Uri "https://4wjjpbpg2p.ap-south-1.awsapprunner.com/api/health" -UseBasicParsing | Select-Object StatusCode
```
Expected: `StatusCode: 200`

### API Validation
```bash
BASE_URL="https://4wjjpbpg2p.ap-south-1.awsapprunner.com" npm run validate:api
```

---

## 🔁 7. Auto-Deployment

Auto-deployments from ECR are currently **disabled** (`AutoDeploymentsEnabled: false`).  
To enable continuous deployment on every `docker push`, run:
```powershell
aws apprunner update-service `
  --service-arn "arn:aws:apprunner:ap-south-1:449014187959:service/Annsetu_Test/02d1498c041849b78b2e76ddc998e535" `
  --source-configuration '{"AutoDeploymentsEnabled": true}'
```
