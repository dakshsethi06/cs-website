#!/bin/bash

# AWS App Runner Deployment Setup Script for Annsetu
# This script helps prepare environment variables for secure deployment

set -e

echo "=========================================="
echo "AWS App Runner Deployment Setup"
echo "=========================================="
echo ""

# Color codes
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Check prerequisites
echo "${BLUE}Checking prerequisites...${NC}"

if ! command -v aws &> /dev/null; then
    echo "${RED}❌ AWS CLI not found. Please install it first.${NC}"
    echo "   https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html"
    exit 1
fi

if ! command -v jq &> /dev/null; then
    echo "${YELLOW}⚠️  jq not found (optional). Install for better JSON handling.${NC}"
fi

echo "${GREEN}✓ Prerequisites check passed${NC}"
echo ""

# Prompt for required environment variables
echo "${BLUE}Enter your production environment variables:${NC}"
echo ""

read -p "Enter AWS Region (e.g., ap-south-1): " AWS_REGION
read -p "Enter App Runner Service Name (e.g., annsetu-app): " SERVICE_NAME

echo ""
echo "${YELLOW}Database Configuration:${NC}"
read -p "Enter POSTGRES_PRISMA_URL (Supabase pooler): " POSTGRES_PRISMA_URL
read -p "Enter DIRECT_URL (Supabase direct connection): " DIRECT_URL

echo ""
echo "${YELLOW}Authentication & Security:${NC}"
read -p "Enter AUTH_SECRET (min 32 characters): " AUTH_SECRET
read -sp "Enter ENCRYPTION_KEY (64-char hex string): " ENCRYPTION_KEY
echo ""

echo ""
echo "${YELLOW}Optional - Twilio SMS Configuration:${NC}"
read -p "Enter TWILIO_ACCOUNT_SID (leave blank to skip): " TWILIO_ACCOUNT_SID
read -p "Enter TWILIO_AUTH_TOKEN (leave blank to skip): " TWILIO_AUTH_TOKEN
read -p "Enter TWILIO_VERIFY_SERVICE_SID (leave blank to skip): " TWILIO_VERIFY_SERVICE_SID

echo ""
echo "${YELLOW}Optional - SMTP Configuration:${NC}"
read -p "Enter MAIL_PROVIDER (console/smtp, default: console): " MAIL_PROVIDER
MAIL_PROVIDER=${MAIL_PROVIDER:-console}

echo ""
echo "=========================================="
echo "Summary"
echo "=========================================="
echo "AWS Region: ${AWS_REGION}"
echo "Service Name: ${SERVICE_NAME}"
echo "Database: ${POSTGRES_PRISMA_URL:0:50}..."
echo "Auth Secret Length: ${#AUTH_SECRET}"
echo "Encryption Key Length: ${#ENCRYPTION_KEY}"
echo ""

read -p "Does this look correct? (y/n): " CONFIRM
if [[ ! $CONFIRM =~ ^[Yy]$ ]]; then
    echo "Cancelled."
    exit 1
fi

echo ""
echo "${BLUE}Creating App Runner service configuration...${NC}"

# Create environment variables JSON
cat > /tmp/apprunner-env.json <<EOF
{
  "NODE_ENV": "production",
  "POSTGRES_PRISMA_URL": "${POSTGRES_PRISMA_URL}",
  "DIRECT_URL": "${DIRECT_URL}",
  "DATABASE_URL": "${POSTGRES_PRISMA_URL}",
  "AUTH_SECRET": "${AUTH_SECRET}",
  "ENCRYPTION_KEY": "${ENCRYPTION_KEY}",
  "NEXT_PUBLIC_API_BASE_URL": "/api",
  "AUTH_TRUST_HOST": "true",
  "SMS_PROVIDER": "console",
  "MAIL_PROVIDER": "${MAIL_PROVIDER}",
  "OTP_EXPIRY_MINUTES": "10"
}
EOF

if [ -n "$TWILIO_ACCOUNT_SID" ]; then
    jq --arg sid "$TWILIO_ACCOUNT_SID" --arg token "$TWILIO_AUTH_TOKEN" --arg svc "$TWILIO_VERIFY_SERVICE_SID" \
        '. + {"TWILIO_ACCOUNT_SID": $sid, "TWILIO_AUTH_TOKEN": $token, "TWILIO_VERIFY_SERVICE_SID": $svc}' \
        /tmp/apprunner-env.json > /tmp/apprunner-env-tmp.json && mv /tmp/apprunner-env-tmp.json /tmp/apprunner-env.json
fi

echo "${GREEN}✓ Environment configuration created${NC}"
echo ""

# Display next steps
echo "${BLUE}=========================================="
echo "Next Steps:"
echo "==========================================${NC}"
echo ""
echo "1. ${YELLOW}Deploy via AWS Console:${NC}"
echo "   - Go to AWS App Runner → Create service"
echo "   - Select: Source code repository"
echo "   - Connect GitHub repo"
echo "   - Build settings: Use apprunner.yaml"
echo "   - Add environment variables (see below)"
echo ""
echo "2. ${YELLOW}Or deploy via AWS CLI:${NC}"
echo "   aws apprunner create-service \\"
echo "     --service-name ${SERVICE_NAME} \\"
echo "     --source-configuration codeRepository={repositoryUrl=YOUR_REPO_URL,sourceCodeVersion={type=BRANCH,value=main},configurationSource=REPOSITORY} \\"
echo "     --instance-configuration cpu=1,memory=2048 \\"
echo "     --region ${AWS_REGION}"
echo ""
echo "3. ${YELLOW}Set these environment variables in App Runner service:${NC}"
cat /tmp/apprunner-env.json | head -20
echo ""
echo "   (Full config saved to /tmp/apprunner-env.json)"
echo ""
echo "4. ${YELLOW}After deployment, test:${NC}"
echo "   - Health check: GET /api/health"
echo "   - Verification: POST /api/verification/request"
echo ""
echo "5. ${YELLOW}Monitor logs:${NC}"
echo "   aws apprunner describe-service \\"
echo "     --service-arn <service-arn> \\"
echo "     --region ${AWS_REGION}"
echo ""

echo "${GREEN}✓ Setup complete!${NC}"
