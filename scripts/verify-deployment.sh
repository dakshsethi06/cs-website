#!/bin/bash

# Pre-deployment verification script for AWS App Runner
# This checks that your environment is properly configured

set -e

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

FAILED=0
PASSED=0

check_pass() {
    echo -e "${GREEN}✓${NC} $1"
    ((PASSED++))
}

check_fail() {
    echo -e "${RED}✗${NC} $1"
    ((FAILED++))
}

check_warn() {
    echo -e "${YELLOW}⚠${NC} $1"
}

echo -e "${BLUE}=========================================="
echo "AWS App Runner Pre-Deployment Check"
echo "==========================================${NC}"
echo ""

# Check 1: AWS CLI
echo "${BLUE}1. Checking AWS CLI...${NC}"
if command -v aws &> /dev/null; then
    check_pass "AWS CLI installed"
    AWS_VERSION=$(aws --version 2>&1)
    echo "   Version: $AWS_VERSION"
else
    check_fail "AWS CLI not found - install from https://aws.amazon.com/cli/"
fi
echo ""

# Check 2: Environment variables
echo "${BLUE}2. Checking environment variables...${NC}"

required_vars=("POSTGRES_PRISMA_URL" "DIRECT_URL" "AUTH_SECRET" "ENCRYPTION_KEY")
for var in "${required_vars[@]}"; do
    if [ -z "${!var}" ]; then
        check_fail "$var is not set"
    else
        # Show masked value
        val="${!var}"
        masked="${val:0:10}...${val: -10}"
        check_pass "$var is set ($masked)"
    fi
done
echo ""

# Check 3: Environment variable validation
echo "${BLUE}3. Validating environment values...${NC}"

if [ -n "$AUTH_SECRET" ] && [ ${#AUTH_SECRET} -lt 32 ]; then
    check_fail "AUTH_SECRET must be at least 32 characters (current: ${#AUTH_SECRET})"
elif [ -n "$AUTH_SECRET" ]; then
    check_pass "AUTH_SECRET length valid (${#AUTH_SECRET} chars)"
fi

if [ -n "$ENCRYPTION_KEY" ] && [ ${#ENCRYPTION_KEY} -ne 64 ]; then
    check_fail "ENCRYPTION_KEY must be exactly 64 characters (current: ${#ENCRYPTION_KEY})"
elif [ -n "$ENCRYPTION_KEY" ]; then
    check_pass "ENCRYPTION_KEY length valid (64 chars)"
fi

if [[ "$POSTGRES_PRISMA_URL" == *"localhost"* ]]; then
    check_fail "POSTGRES_PRISMA_URL contains 'localhost' - must use production URL"
elif [[ "$POSTGRES_PRISMA_URL" == postgresql* ]]; then
    check_pass "POSTGRES_PRISMA_URL has correct format"
fi

if [[ "$DIRECT_URL" == *"localhost"* ]]; then
    check_fail "DIRECT_URL contains 'localhost' - must use production URL"
elif [[ "$DIRECT_URL" == postgresql* ]]; then
    check_pass "DIRECT_URL has correct format"
fi
echo ""

# Check 4: Node.js and npm
echo "${BLUE}4. Checking Node.js and npm...${NC}"
if command -v node &> /dev/null; then
    NODE_VERSION=$(node --version)
    check_pass "Node.js installed ($NODE_VERSION)"
else
    check_fail "Node.js not found"
fi

if command -v npm &> /dev/null; then
    NPM_VERSION=$(npm --version)
    check_pass "npm installed ($NPM_VERSION)"
else
    check_fail "npm not found"
fi
echo ""

# Check 5: Project structure
echo "${BLUE}5. Checking project structure...${NC}"
if [ -f "package.json" ]; then
    check_pass "package.json exists"
else
    check_fail "package.json not found"
fi

if [ -f "apprunner.yaml" ]; then
    check_pass "apprunner.yaml exists"
else
    check_fail "apprunner.yaml not found"
fi

if [ -f "next.config.mjs" ]; then
    check_pass "next.config.mjs exists"
else
    check_fail "next.config.mjs not found"
fi

if [ -d "prisma" ]; then
    check_pass "prisma/ directory exists"
else
    check_fail "prisma/ directory not found"
fi
echo ""

# Check 6: Build test
echo "${BLUE}6. Testing local build...${NC}"
if npm run build &> /tmp/build-test.log; then
    check_pass "npm run build succeeds locally"
else
    check_fail "npm run build failed - see logs below"
    tail -20 /tmp/build-test.log | sed 's/^/   /'
fi
echo ""

# Check 7: Prisma schema validation
echo "${BLUE}7. Validating Prisma schema...${NC}"
if npx prisma validate &> /tmp/prisma-validate.log; then
    check_pass "Prisma schema is valid"
else
    check_fail "Prisma schema validation failed"
    tail -10 /tmp/prisma-validate.log | sed 's/^/   /'
fi
echo ""

# Check 8: Database connectivity test
echo "${BLUE}8. Testing database connectivity...${NC}"
if [ -n "$POSTGRES_PRISMA_URL" ]; then
    echo "   Attempting to connect to Supabase pooler..."
    if timeout 5 psql "$POSTGRES_PRISMA_URL" -c "SELECT 1;" &> /tmp/db-test.log; then
        check_pass "Database connection successful"
    else
        check_warn "Could not connect to database (psql required for this test)"
        echo "   Install psql: brew install postgresql (macOS) or apt-get install postgresql-client (Linux)"
    fi
else
    check_fail "POSTGRES_PRISMA_URL not set, skipping database test"
fi
echo ""

# Check 9: AWS credentials
echo "${BLUE}9. Checking AWS credentials...${NC}"
if aws sts get-caller-identity &> /tmp/aws-check.log; then
    ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
    check_pass "AWS credentials valid (Account: $ACCOUNT_ID)"
else
    check_fail "AWS credentials not configured"
    echo "   Run: aws configure"
fi
echo ""

# Check 10: App Runner permissions
echo "${BLUE}10. Checking App Runner permissions...${NC}"
if aws apprunner list-services --region ap-south-1 &> /tmp/apprunner-check.log; then
    check_pass "App Runner permissions available"
else
    check_fail "No permission to use App Runner"
    echo "   Ensure your AWS user has AppRunner permissions"
fi
echo ""

# Check 11: Docker (optional but recommended)
echo "${BLUE}11. Checking Docker (optional)...${NC}"
if command -v docker &> /dev/null; then
    check_pass "Docker installed (optional but useful for local testing)"
else
    check_warn "Docker not installed (optional)"
fi
echo ""

# Check 12: GitHub connection (if deploying from GitHub)
echo "${BLUE}12. Checking GitHub repository...${NC}"
if git remote -v | grep -q "github.com"; then
    GITHUB_URL=$(git remote get-url origin)
    check_pass "GitHub repository configured: $GITHUB_URL"
else
    check_warn "GitHub repository not configured (required for App Runner)"
fi
echo ""

# Summary
echo -e "${BLUE}=========================================="
echo "Verification Summary"
echo "==========================================${NC}"
echo -e "Passed: ${GREEN}$PASSED${NC}"
echo -e "Failed: ${RED}$FAILED${NC}"
echo ""

if [ $FAILED -eq 0 ]; then
    echo -e "${GREEN}✓ All checks passed! Ready to deploy.${NC}"
    echo ""
    echo "Next steps:"
    echo "1. Review DEPLOYMENT_AWS_APPRUNNER.md"
    echo "2. Run: bash scripts/deploy-apprunner-setup.sh"
    echo "3. Deploy using AWS Console or CLI"
    exit 0
else
    echo -e "${RED}✗ Fix the issues above before deploying.${NC}"
    exit 1
fi
