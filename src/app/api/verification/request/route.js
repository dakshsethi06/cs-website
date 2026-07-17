import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/apiError";
import { RATE_LIMITS, rateLimit } from "@/lib/rateLimiter";
import { requestOtpVerification } from "@/lib/verification";

const requestSchema = z.object({
  identifier: z.string().trim().optional(),
  phone: z.string().trim().min(10).max(15).optional(),
  purpose: z.enum([
    "LOGIN",
    "REGISTRATION",
    "PASSWORD_RESET",
    "FARMER_MOBILE_VERIFICATION",
    "NIKASI_APPROVAL",
    "SAUDA_APPROVAL",
    "BARDANA_APPROVAL",
  ]),
  payload: z.record(z.string(), z.any()).optional(),
  // coldStorageId and requesterUserId removed from public schema — derived from session
}).superRefine((value, ctx) => {
  if (value.purpose === "LOGIN") {
    if (!value.identifier) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["identifier"],
        message: "Email or mobile number is required.",
      });
    }
    return;
  }

  if (value.purpose === "PASSWORD_RESET") {
    if (!value.phone) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["phone"],
        message: "Phone number is required for password reset.",
      });
    }
    return;
  }

  if (!value.phone) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["phone"],
      message: "Phone is required.",
    });
  }
});

export async function POST(request) {
  try {
    const body = await request.json();
    const data = requestSchema.parse(body);

    // Use strictest rate limit for password reset, OTP-specific limit for all others
    const rateLimitConfig = data.purpose === "PASSWORD_RESET"
      ? RATE_LIMITS.PASSWORD_RESET
      : RATE_LIMITS.OTP_REQUEST;
    const rateLimited = await rateLimit(request, rateLimitConfig);
    if (rateLimited) {
      return rateLimited;
    }

    // Derive coldStorageId and requesterUserId from session if authenticated
    let coldStorageId = null;
    let requesterUserId = null;
    const authSecret = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET;
    if (authSecret) {
      const [{ getServerSession }, { authOptions }] = await Promise.all([
        import("next-auth/next"),
        import("@/lib/auth-config"),
      ]);

      const session = await getServerSession(authOptions);
      if (session?.user) {
        coldStorageId = session.user.coldStorageId || null;
        requesterUserId = session.user.id || null;
      }
    }

    const result = await requestOtpVerification({
      ...data,
      coldStorageId,
      requesterUserId,
    });
    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}

