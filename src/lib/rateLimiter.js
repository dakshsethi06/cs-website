/**
 * Rate Limiting for API Routes
 * 
 * Uses a simple in-memory rate limiter suitable for single-instance deployments.
 * For multi-instance deployments, use Redis-based rate limiting.
 * 
 * Usage in API route:
 * ```js
 * import { rateLimit, RATE_LIMITS } from "@/lib/rateLimiter";
 * 
 * export async function POST(request) {
 *   const rateLimitResult = await rateLimit(request, RATE_LIMITS.LOGIN);
 *   if (rateLimitResult) return rateLimitResult;
 *   // ... rest of handler
 * }
 * ```
 */

import { NextResponse } from "next/server";

// In-memory store for rate limiting
// ⚠️ KNOWN LIMITATION: Resets on server restart and doesn't work across
// multiple instances. For production multi-instance, use Redis with
// rate-limiter-flexible (planned for Phase 7).
const rateLimitStore = new Map();

// Cleanup old entries every 5 minutes
const CLEANUP_INTERVAL = 5 * 60 * 1000;
let lastCleanup = Date.now();

function cleanup() {
  const now = Date.now();
  if (now - lastCleanup < CLEANUP_INTERVAL) return;
  
  lastCleanup = now;
  for (const [key, data] of rateLimitStore.entries()) {
    if (data.resetTime < now) {
      rateLimitStore.delete(key);
    }
  }
}

/**
 * Rate limit configurations
 */
export const RATE_LIMITS = {
  // Login: 5 attempts per minute per IP (strict for security)
  LOGIN: {
    name: "login",
    limit: 5,
    windowMs: 60 * 1000, // 1 minute
  },
  // API reads: 60 requests per minute per user
  API_READ: {
    name: "api_read",
    limit: 60,
    windowMs: 60 * 1000,
  },
  // API writes: 20 requests per minute per user
  API_WRITE: {
    name: "api_write",
    limit: 20,
    windowMs: 60 * 1000,
  },
  // Public endpoints: 10 requests per minute per IP
  PUBLIC: {
    name: "public",
    limit: 10,
    windowMs: 60 * 1000,
  },
  // OTP request: 3 OTP sends per 5 minutes per IP
  // Prevents SMS bombing — tighter than the generic PUBLIC limit
  OTP_REQUEST: {
    name: "otp_request",
    limit: 3,
    windowMs: 5 * 60 * 1000, // 5 minutes
  },
  // OTP confirm: 5 confirm attempts per 5 minutes per IP
  // Slightly looser than request — allows for mistyped codes without locking out
  OTP_CONFIRM: {
    name: "otp_confirm",
    limit: 5,
    windowMs: 5 * 60 * 1000, // 5 minutes
  },
  // Password reset OTP: 2 requests per 15 minutes per IP (strictest — prevent SMS bombing)
  PASSWORD_RESET: {
    name: "password_reset",
    limit: 2,
    windowMs: 15 * 60 * 1000, // 15 minutes
  },
};

/**
 * Get client identifier for rate limiting.
 *
 * Security: X-Forwarded-For / X-Real-Ip are only trusted when
 * TRUSTED_PROXY_IPS is configured (comma-separated list of proxy IPs).
 * Without a trusted proxy, header values are attacker-controlled and
 * could be used to bypass rate limits.
 *
 * Falls back to a per-request fingerprint so every unidentified caller
 * gets its own bucket (never a shared "unknown" bucket).
 */
// Safely read a header from either a Headers instance or a plain object
// (next-auth authorize callback passes plain-object headers).
function getHeader(headers, name) {
  if (typeof headers?.get === "function") {
    return headers.get(name);
  }
  if (headers && typeof headers === "object") {
    return headers[name] ?? headers[name.toLowerCase()] ?? null;
  }
  return null;
}

function getClientId(request) {
  const trustedProxies = (process.env.TRUSTED_PROXY_IPS || "").split(",").map(s => s.trim()).filter(Boolean);
  const hasTrustedProxy = trustedProxies.length > 0;

  if (hasTrustedProxy) {
    // Only trust forwarded headers when deployed behind a known proxy
    const forwardedFor = getHeader(request.headers, "x-forwarded-for");
    if (forwardedFor) {
      return forwardedFor.split(",")[0].trim();
    }

    const realIp = getHeader(request.headers, "x-real-ip");
    if (realIp) {
      return realIp;
    }
  }

  // In Next.js edge/server, request.ip may be available
  if (request.ip) {
    return request.ip;
  }

  // Fallback: use User-Agent + Accept-Language as a rough fingerprint.
  // Not perfect, but avoids a single shared bucket for all unknown clients.
  const ua = getHeader(request.headers, "user-agent") || "";
  const lang = getHeader(request.headers, "accept-language") || "";
  return `fingerprint:${ua}:${lang}`;
}

/**
 * Check rate limit and return error response if exceeded
 * 
 * @param {Request} request - The incoming request
 * @param {object} config - Rate limit configuration from RATE_LIMITS
 * @param {string} [userId] - Optional user ID for user-based rate limiting
 * @returns {NextResponse|null} - Error response if rate limited, null if allowed
 */
export async function rateLimit(request, config, userId = null) {
  cleanup();
  
  const clientId = userId || getClientId(request);
  const key = `${config.name}:${clientId}`;
  const now = Date.now();
  
  let data = rateLimitStore.get(key);
  
  if (!data || data.resetTime < now) {
    // New window
    data = {
      count: 1,
      resetTime: now + config.windowMs,
    };
    rateLimitStore.set(key, data);
    return null;
  }
  
  data.count++;
  
  if (data.count > config.limit) {
    const retryAfter = Math.ceil((data.resetTime - now) / 1000);
    
    return NextResponse.json(
      {
        error: "Too many requests",
        message: `Rate limit exceeded. Try again in ${retryAfter} seconds.`,
        retryAfter,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(retryAfter),
          "X-RateLimit-Limit": String(config.limit),
          "X-RateLimit-Remaining": "0",
          "X-RateLimit-Reset": String(Math.ceil(data.resetTime / 1000)),
        },
      }
    );
  }
  
  return null;
}

/**
 * Check if request is rate limited (for conditional checks)
 * 
 * @param {Request} request - The incoming request
 * @param {object} config - Rate limit configuration from RATE_LIMITS
 * @param {string} [userId] - Optional user ID for user-based rate limiting
 * @returns {boolean} - True if rate limited, false if allowed
 */
export function isRateLimited(request, config, userId = null) {
  cleanup();
  
  const clientId = userId || getClientId(request);
  const key = `${config.name}:${clientId}`;
  const now = Date.now();
  
  const data = rateLimitStore.get(key);
  
  if (!data || data.resetTime < now) {
    return false;
  }
  
  return data.count >= config.limit;
}

/**
 * Get remaining rate limit quota
 * 
 * @param {Request} request - The incoming request
 * @param {object} config - Rate limit configuration from RATE_LIMITS
 * @param {string} [userId] - Optional user ID for user-based rate limiting
 * @returns {number} - Remaining requests allowed
 */
export function getRateLimitRemaining(request, config, userId = null) {
  const clientId = userId || getClientId(request);
  const key = `${config.name}:${clientId}`;
  const now = Date.now();
  
  const data = rateLimitStore.get(key);
  
  if (!data || data.resetTime < now) {
    return config.limit;
  }
  
  return Math.max(0, config.limit - data.count);
}
