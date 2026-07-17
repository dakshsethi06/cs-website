import { NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError } from "@/lib/apiError";
import { RATE_LIMITS, rateLimit } from "@/lib/rateLimiter";
import { confirmOtpVerification } from "@/lib/verification";

const confirmSchema = z.object({
  verificationId: z.string().min(1),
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
  code: z.string().trim().length(6),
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
    const rateLimited = await rateLimit(request, RATE_LIMITS.OTP_CONFIRM);
    if (rateLimited) {
      return rateLimited;
    }

    const body = await request.json();
    const data = confirmSchema.parse(body);
    const result = await confirmOtpVerification(data);
    if (!result.success) {
      return NextResponse.json(result, { status: 400 });
    }
    return NextResponse.json(result);
  } catch (error) {
    return handleApiError(error);
  }
}
