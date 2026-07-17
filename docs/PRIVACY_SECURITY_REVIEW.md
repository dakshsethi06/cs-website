# Privacy, Security Review & Pre-Production Vulnerabilities Checklist

This document is the consolidated source for the Annsetu privacy compliance reviews, data protection controls, and the security vulnerability audit checklist that must be addressed prior to production deployment.

---

## 🔒 1. Current Privacy & Security Controls

Annsetu implements several baseline controls to protect Personal Identifiable Information (PII) such as Aadhaar, PAN, and Bank Details:

1. **PII Masking**: UI endpoints mask sensitive attributes by default (e.g., Aadhaar becomes `XXXX XXXX 1234`). Full plaintext values are accessible only by users with the `ADMIN` role. Masking is applied server-side before returning JSON payloads.
2. **AES-256-GCM Encryption**: Encryption utilities in `src/lib/encryption.js` encrypt PII columns before persisting them to PostgreSQL.
3. **Access Audit Logs**: Every read/write access to PII is captured asynchronously using `logPiiAccess()` inside `src/lib/piiAudit.js`.
4. **Endpoint Protection**: API handlers use `withAuth()` and Edge proxies (`src/proxy.js`) to restrict unauthenticated access and enforce role assignments (`COMPANY_ADMIN`, `ADMIN`, `MANAGER`, `ACCOUNTANT`, `OPERATOR`, `STAFF`).

---

## 🚨 2. Pre-Production Vulnerability Checklist

Below is the list of security vulnerabilities, architecture limitations, and misconfigurations identified during the codebase audit that **must** be remediated before deploying the application to a production environment.

### 🔴 Severity: SEVERE
#### 1. Hardcoded OTP Bypass (Master Key Vulnerability)
- **File**: [verification.js](file:///c:/Users/Lenovo/Annsetu/AnnSetu-master/AnnSetu-master/src/lib/verification.js#L186-L208)
- **Vulnerability**: The OTP generation function `requestOtpVerification()` has hardcoded `const code = "000000"` and disables SMS/Email delivery.
- **Risk**: Any caller can bypass OTP verification checks (for login, Sauda sales approvals, dispatches) simply by submitting `000000`. This completely breaks the authentication/approval state machine.
- **Remediation**: Restore dynamic code generation (`generateOtpCode()`) and configure conditional logic to send real OTP via 2factor.in only in production (`process.env.NODE_ENV === "production"`) and allow console output only in development.

---

### 🟡 Severity: HIGH
#### 2. Local File System PII Access Logging
- **File**: [piiAudit.js](file:///c:/Users/Lenovo/Annsetu/AnnSetu-master/AnnSetu-master/src/lib/piiAudit.js#L4)
- **Vulnerability**: Audit logs tracking PII reads/writes are written directly to a local text file `logs/pii-access.log` using asynchronous filesystem appends.
- **Risk**: 
  - **Data Loss**: In ephemeral serverless runtimes (like AWS App Runner, ECS, or Vercel), local disk volumes are destroyed when containers recycle, deleting audit logs and violating compliance requirements.
  - **Denial of Service (DoS)**: Writing logs to disk can fill up storage, causing container crashes.
- **Remediation**: Reconfigure the logger to stream audit events to standard output/error (`console.log`/`console.error`), allowing log routers (like AWS CloudWatch) to collect them securely, or record them to a dedicated PostgreSQL database audit table.

---

### 🔵 Severity: MEDIUM
#### 3. In-Memory Rate Limiting
- **File**: [rateLimiter.js](file:///c:/Users/Lenovo/Annsetu/AnnSetu-master/AnnSetu-master/src/lib/rateLimiter.js#L25)
- **Vulnerability**: Rate limiting metrics are stored in a local in-memory JavaScript `Map()`.
- **Risk**: 
  - Rate limiting resets whenever the server restarts.
  - Rate limiting is bypassed in multi-instance load-balanced deployments since requests hit different containers with separate memory scopes.
- **Remediation**: Integrate a shared cache store (like Redis) using libraries such as `rate-limiter-flexible` for multi-instance production environments.

#### 4. Plaintext Database Credentials
- **File**: [.env](file:///c:/Users/Lenovo/Annsetu/AnnSetu-master/AnnSetu-master/.env)
- **Vulnerability**: Database password and other keys (like SMTP and SMS credentials) are stored as plaintext environment variables.
- **Risk**: Exposed environment files can lead to database credentials leakage.
- **Remediation**: Use AWS Secrets Manager, SSM Parameter Store, or equivalent secret management systems to inject credentials dynamically.

#### 5. Encryption Key Loss / Lack of Key Rotation
- **File**: [encryption.js](file:///c:/Users/Lenovo/Annsetu/AnnSetu-master/AnnSetu-master/src/lib/encryption.js)
- **Vulnerability**: PII encryption relies on a static `ENCRYPTION_KEY` in environment variables with no rotation strategy.
- **Risk**: Losing the key makes all historical database records unreadable. If the key is compromised, there is no built-in script to decrypt and re-encrypt data with a fresh key.
- **Remediation**: Implement a key versioning/rotation script and store master keys securely in AWS KMS.

---

### 🟢 Severity: LOW
#### 6. NextAuth Cookie Security Attributes
- **File**: [auth-config.js](file:///c:/Users/Lenovo/Annsetu/AnnSetu-master/AnnSetu-master/src/lib/auth-config.js)
- **Vulnerability**: Secure cookie flags are not explicitly locked down.
- **Risk**: Session cookies might be transmitted over insecure connections in mixed HTTP/HTTPS setups.
- **Remediation**: Explicitly configure `useSecureCookies: true` in production configs in NextAuth options.
