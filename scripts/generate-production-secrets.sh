#!/bin/bash

# Generate Secure Production Environment Variables for AWS App Runner
# Run this script to generate secure secrets for your deployment

set -e

# Color codes
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

echo -e "${BLUE}=========================================="
echo "Production Environment Secret Generator"
echo "==========================================${NC}"
echo ""

# Function to generate random string
generate_random() {
    local length=$1
    if command -v openssl &> /dev/null; then
        openssl rand -hex $((length / 2)) | tr -d '\n'
    elif command -v python3 &> /dev/null; then
        python3 -c "import secrets; print(secrets.token_hex($((length / 2))))"
    elif command -v python &> /dev/null; then
        python -c "import secrets; print(secrets.token_hex($((length / 2))))"
    else
        # Fallback: use /dev/urandom
        tr -dc 'a-f0-9' < /dev/urandom | head -c $length
    fi
}

# Function to generate random string (base64)
generate_random_base64() {
    local length=$1
    if command -v openssl &> /dev/null; then
        openssl rand -base64 $length | tr -d '\n' | head -c $1
    elif command -v python3 &> /dev/null; then
        python3 -c "import secrets, base64; print(base64.b64encode(secrets.token_bytes($((length / 4 * 3)))).decode())" | tr -d '\n' | head -c $1
    else
        tr -dc 'A-Za-z0-9+/=' < /dev/urandom | head -c $length
    fi
}

echo -e "${GREEN}Generating secure production secrets...${NC}"
echo ""

# Generate AUTH_SECRET (base64 for compatibility)
echo "${BLUE}1. Generating AUTH_SECRET (NextAuth)${NC}"
AUTH_SECRET=$(generate_random_base64 64)
AUTH_SECRET_LENGTH=${#AUTH_SECRET}
echo -e "   ${GREEN}✓${NC} Generated: ${AUTH_SECRET:0:20}...${AUTH_SECRET: -10}"
echo "   Length: $AUTH_SECRET_LENGTH (min required: 32)"
if [ $AUTH_SECRET_LENGTH -lt 32 ]; then
    echo -e "   ${YELLOW}⚠ Warning: Generated secret is shorter than recommended${NC}"
fi
echo ""

# Generate ENCRYPTION_KEY (64-char hex for 32-byte key)
echo "${BLUE}2. Generating ENCRYPTION_KEY (PII Encryption)${NC}"
ENCRYPTION_KEY=$(generate_random 64)
ENCRYPTION_KEY_LENGTH=${#ENCRYPTION_KEY}
echo -e "   ${GREEN}✓${NC} Generated: ${ENCRYPTION_KEY:0:20}...${ENCRYPTION_KEY: -10}"
echo "   Length: $ENCRYPTION_KEY_LENGTH (required: 64 hex chars)"
if [ $ENCRYPTION_KEY_LENGTH -ne 64 ]; then
    # Retry if wrong length
    echo -e "   ${YELLOW}⚠ Length mismatch, regenerating...${NC}"
    ENCRYPTION_KEY=$(generate_random 64)
    ENCRYPTION_KEY_LENGTH=${#ENCRYPTION_KEY}
    echo -e "   ${GREEN}✓${NC} Generated: ${ENCRYPTION_KEY:0:20}...${ENCRYPTION_KEY: -10}"
fi
echo ""

# Generate optional JWT Secret (if needed)
echo "${BLUE}3. Generating JWT_SECRET (Optional - for additional auth)${NC}"
JWT_SECRET=$(generate_random_base64 48)
echo -e "   ${GREEN}✓${NC} Generated: ${JWT_SECRET:0:20}...${JWT_SECRET: -10}"
echo ""

# Generate optional API Key
echo "${BLUE}4. Generating API_KEY_SALT (Optional - for API protection)${NC}"
API_KEY_SALT=$(generate_random_base64 32)
echo -e "   ${GREEN}✓${NC} Generated: ${API_KEY_SALT:0:20}...${API_KEY_SALT: -10}"
echo ""

echo -e "${BLUE}=========================================="
echo "Generated Secrets"
echo "==========================================${NC}"
echo ""

# Create the environment variable content
ENV_CONTENT="# Production Environment Variables for AWS App Runner
# DO NOT COMMIT THIS FILE TO GIT
# Generated on: $(date)

# === REQUIRED PRODUCTION SECRETS ===
AUTH_SECRET=\"$AUTH_SECRET\"
ENCRYPTION_KEY=\"$ENCRYPTION_KEY\"

# === OPTIONAL SECRETS ===
JWT_SECRET=\"$JWT_SECRET\"
API_KEY_SALT=\"$API_KEY_SALT\"

# === REQUIRED DATABASE URLS ===
# Get these from Supabase (you must fill these in manually)
POSTGRES_PRISMA_URL=\"postgresql://postgres.[YOUR-PROJECT]:[PASSWORD]@aws-1-ap-south-1.pooler.supabase.com:6543/postgres?pgbouncer=true&connection_limit=1\"
DIRECT_URL=\"postgresql://postgres:[PASSWORD]@db.[YOUR-PROJECT].supabase.co:5432/postgres\"
DATABASE_URL=\"\${POSTGRES_PRISMA_URL}\"

# === REQUIRED APP CONFIGURATION ===
NODE_ENV=\"production\"
NEXT_PUBLIC_API_BASE_URL=\"/api\"
AUTH_TRUST_HOST=\"true\"

# === SMS & EMAIL CONFIGURATION ===
SMS_PROVIDER=\"console\"  # Change to 'twilio' when ready
SMS_DEFAULT_COUNTRY_CODE=\"+91\"
MAIL_PROVIDER=\"console\"  # Change to 'smtp' when ready
OTP_EXPIRY_MINUTES=\"10\"

# === OPTIONAL: TWILIO SMS ===
# Only needed if SMS_PROVIDER=\"twilio\"
TWILIO_ACCOUNT_SID=\"\"
TWILIO_AUTH_TOKEN=\"\"
TWILIO_VERIFY_SERVICE_SID=\"\"

# === OPTIONAL: SMTP EMAIL ===
# Only needed if MAIL_PROVIDER=\"smtp\"
SMTP_HOST=\"\"
SMTP_PORT=\"587\"
SMTP_SECURE=\"false\"
SMTP_REQUIRE_TLS=\"true\"
SMTP_REJECT_UNAUTHORIZED=\"true\"
SMTP_USER=\"\"
SMTP_PASS=\"\"
MAIL_FROM_EMAIL=\"noreply@annsetu.app\"
MAIL_FROM_NAME=\"Annsetu\"
"

# Save to file
echo "$ENV_CONTENT" > .env.production.local

echo -e "${GREEN}✓ Environment file created: .env.production.local${NC}"
echo ""

# Display secrets for copying
echo -e "${YELLOW}COPY THESE VALUES:${NC}"
echo ""
echo -e "${BLUE}AUTH_SECRET:${NC}"
echo "$AUTH_SECRET"
echo ""
echo -e "${BLUE}ENCRYPTION_KEY:${NC}"
echo "$ENCRYPTION_KEY"
echo ""
echo -e "${BLUE}JWT_SECRET (optional):${NC}"
echo "$JWT_SECRET"
echo ""
echo -e "${BLUE}API_KEY_SALT (optional):${NC}"
echo "$API_KEY_SALT"
echo ""

echo -e "${YELLOW}MANUAL STEPS:${NC}"
echo ""
echo "1. Get Database URLs from Supabase:"
echo "   - Go to: https://supabase.com/dashboard/project/YOUR_PROJECT"
echo "   - Settings → Database → Connection Pooler"
echo "   - Copy pooler connection string (Prisma)"
echo "   - Go to: Settings → Database → Connection String"
echo "   - Copy direct connection string"
echo ""
echo "2. Update these in .env.production.local:"
echo "   - POSTGRES_PRISMA_URL=[Supabase pooler URL]"
echo "   - DIRECT_URL=[Supabase direct URL]"
echo ""
echo "3. When deploying to App Runner:"
echo "   - Copy the values from .env.production.local"
echo "   - Paste them in AWS App Runner environment variables"
echo ""
echo "4. Never commit .env.production.local:"
echo "   - It's in .gitignore"
echo "   - Keep it secure locally"
echo ""

echo -e "${GREEN}✓ Done!${NC}"
echo ""

# Verification instructions
echo -e "${BLUE}=========================================="
echo "Verification"
echo "==========================================${NC}"
echo ""
echo "To verify the generated values are valid:"
echo ""
echo "1. Check AUTH_SECRET length:"
echo "   echo -n '$AUTH_SECRET' | wc -c"
echo "   (Should be at least 32)"
echo ""
echo "2. Check ENCRYPTION_KEY length:"
echo "   echo -n '$ENCRYPTION_KEY' | wc -c"
echo "   (Should be exactly 64)"
echo ""
echo "3. Verify ENCRYPTION_KEY is valid hex:"
echo "   echo '$ENCRYPTION_KEY' | grep -E '^[0-9a-f]{64}$' && echo 'Valid hex' || echo 'Invalid hex'"
echo ""

# Security warnings
echo -e "${YELLOW}=========================================="
echo "⚠️  SECURITY WARNINGS"
echo "==========================================${NC}"
echo ""
echo "1. ${RED}DO NOT${NC} share these secrets with anyone"
echo "2. ${RED}DO NOT${NC} commit .env.production.local to git"
echo "3. ${RED}DO NOT${NC} include these values in deployment scripts"
echo "4. ${RED}DO NOT${NC} paste these values in Slack or email"
echo "5. Use AWS Secrets Manager for managing these in production"
echo "6. Rotate these secrets regularly (every 90 days recommended)"
echo ""

# Show next steps
echo -e "${GREEN}Next Steps:${NC}"
echo ""
echo "1. Run: bash scripts/verify-deployment.sh"
echo "2. Run: bash scripts/deploy-apprunner-setup.sh"
echo "3. Follow instructions in DEPLOYMENT_AWS_APPRUNNER.md"
echo ""
