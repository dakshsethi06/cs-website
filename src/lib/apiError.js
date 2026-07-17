/**
 * Error Sanitization Helper
 * 
 * Prevents leaking internal implementation details to clients.
 * All API routes should use these helpers in catch blocks.
 * 
 * Usage:
 * ```js
 * import { safeError, handleApiError } from "@/lib/apiError";
 * 
 * try {
 *   // ... your code
 * } catch (error) {
 *   return handleApiError(error);
 * }
 * ```
 */

import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";

// Error messages safe to expose to clients
const SAFE_MESSAGES = {
  INTERNAL: "An internal error occurred",
  DATABASE: "Unable to process request",
  VALIDATION: "Invalid request data",
  NOT_FOUND: "Resource not found",
  CONFLICT: "Resource already exists",
  UNAUTHORIZED: "Unauthorized",
  FORBIDDEN: "Access denied",
  RATE_LIMITED: "Too many requests",
};

/**
 * Log error with context for debugging
 * In production, this would integrate with your logging service
 */
function logError(error, context = {}) {
  const timestamp = new Date().toISOString();
  const errorInfo = {
    timestamp,
    message: error.message,
    stack: error.stack,
    name: error.name,
    ...context,
  };
  
  // In production, send to logging service (e.g., Sentry, LogRocket)
  console.error("[API Error]", JSON.stringify(errorInfo, null, 2));
}

/**
 * Get a safe error message that doesn't expose internal details
 * 
 * @param {Error} error - The caught error
 * @returns {string} - Safe message to return to client
 */
export function safeError(error) {
  logError(error);
  return SAFE_MESSAGES.INTERNAL;
}

/**
 * Handle Prisma-specific errors with appropriate status codes
 * 
 * @param {Error} error - The Prisma error
 * @returns {{ message: string, status: number }} - Safe message and HTTP status
 */
function handlePrismaError(error) {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    switch (error.code) {
      case "P2002":
        // Unique constraint violation
        return { message: SAFE_MESSAGES.CONFLICT, status: 409 };
      case "P2025":
        // Record not found
        return { message: SAFE_MESSAGES.NOT_FOUND, status: 404 };
      case "P2003":
        // Foreign key constraint violation
        return { message: "Related resource not found", status: 400 };
      case "P2014":
        // Required relation violation
        return { message: "Required data missing", status: 400 };
      default:
        return { message: SAFE_MESSAGES.DATABASE, status: 500 };
    }
  }
  
  if (error instanceof Prisma.PrismaClientValidationError) {
    return { message: SAFE_MESSAGES.VALIDATION, status: 400 };
  }
  
  if (error instanceof Prisma.PrismaClientInitializationError) {
    logError(error, { severity: "critical", type: "database_connection" });
    return {
      message: "Database connection unavailable. Please try again later.",
      status: 503,
    };
  }
  
  return { message: SAFE_MESSAGES.DATABASE, status: 500 };
}

/**
 * Handle API errors and return appropriate NextResponse
 * 
 * @param {Error} error - The caught error
 * @param {object} context - Additional context for logging
 * @returns {NextResponse} - Safe error response
 */
export function handleApiError(error, context = {}) {
  logError(error, context);
  
  // Handle Zod validation errors (if using Zod)
  if (error.name === "ZodError") {
    const firstIssue = error.issues?.[0];
    const fieldPath = firstIssue?.path?.join(".") || "";
    const detail = fieldPath
      ? `${fieldPath}: ${firstIssue.message}`
      : firstIssue?.message || SAFE_MESSAGES.VALIDATION;
    return NextResponse.json(
      { error: detail, details: error.issues },
      { status: 400 }
    );
  }
  
  // Handle Prisma errors
  if (
    error instanceof Prisma.PrismaClientKnownRequestError ||
    error instanceof Prisma.PrismaClientValidationError ||
    error instanceof Prisma.PrismaClientInitializationError ||
    error instanceof Prisma.PrismaClientRustPanicError ||
    error instanceof Prisma.PrismaClientUnknownRequestError
  ) {
    const { message, status } = handlePrismaError(error);
    return NextResponse.json({ error: message }, { status });
  }
  
  // Handle custom application errors
  if (error.name === "NotFoundError") {
    return NextResponse.json({ error: SAFE_MESSAGES.NOT_FOUND }, { status: 404 });
  }
  
  if (error.name === "UnauthorizedError") {
    return NextResponse.json({ error: SAFE_MESSAGES.UNAUTHORIZED }, { status: 401 });
  }
  
  if (error.name === "ForbiddenError") {
    return NextResponse.json({ error: SAFE_MESSAGES.FORBIDDEN }, { status: 403 });
  }

  if (error.name === "ValidationError") {
    return NextResponse.json(
      { error: error.message || SAFE_MESSAGES.VALIDATION },
      { status: 400 }
    );
  }
  
  // Default: internal server error
  return NextResponse.json(
    { error: SAFE_MESSAGES.INTERNAL },
    { status: 500 }
  );
}

/**
 * Create a custom error with a specific type
 * 
 * @param {string} type - Error type (NotFound, Unauthorized, Forbidden)
 * @param {string} message - Internal message for logging
 * @returns {Error} - Custom error object
 */
export function createError(type, message) {
  const error = new Error(message);
  error.name = `${type}Error`;
  return error;
}

/**
 * Shorthand error creators
 */
export const NotFoundError = (message = "Resource not found") =>
  createError("NotFound", message);

export const UnauthorizedError = (message = "Authentication required") =>
  createError("Unauthorized", message);

export const ForbiddenError = (message = "Access denied") =>
  createError("Forbidden", message);

export const ValidationError = (message = "Invalid data") =>
  createError("Validation", message);
