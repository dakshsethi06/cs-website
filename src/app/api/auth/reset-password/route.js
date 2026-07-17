import { NextResponse } from "next/server";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { handleApiError } from "@/lib/apiError";
import { RATE_LIMITS, rateLimit } from "@/lib/rateLimiter";
import { consumeVerifiedOtp } from "@/lib/verification";
import { normalizePhoneNumber } from "@/lib/sms";
import prisma from "@/lib/prisma";

const resetPasswordSchema = z.object({
  phone: z
    .string()
    .trim()
    .min(10, "Phone number must be at least 10 digits.")
    .max(15, "Phone number must be at most 15 digits."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .regex(/[a-zA-Z]/, "Password must contain at least one letter.")
    .regex(/[0-9]/, "Password must contain at least one number."),
  verificationToken: z
    .string()
    .trim()
    .min(1, "Verification token is required."),
});

export async function POST(request) {
  try {
    const rateLimited = await rateLimit(request, RATE_LIMITS.LOGIN);
    if (rateLimited) {
      return rateLimited;
    }

    const body = await request.json();
    const data = resetPasswordSchema.parse(body);

    const normalizedPhone = normalizePhoneNumber(data.phone);
    if (!normalizedPhone) {
      return NextResponse.json(
        { error: "Invalid phone number." },
        { status: 400 }
      );
    }

    // Consume the verified OTP token
    const verification = await consumeVerifiedOtp({
      phone: normalizedPhone,
      purpose: "PASSWORD_RESET",
      verificationToken: data.verificationToken,
    });

    if (!verification.success) {
      return NextResponse.json(
        { error: verification.error || "Verification failed. Please re-verify your phone number." },
        { status: 400 }
      );
    }

    // Find the user by phone number
    const user = await prisma.user.findFirst({
      where: { phone: normalizedPhone, active: true },
      select: { id: true },
    });

    if (!user) {
      return NextResponse.json(
        { error: "No active account found with this phone number." },
        { status: 404 }
      );
    }

    // Hash the new password and update user, incrementing sessionVersion
    const passwordHash = await bcrypt.hash(data.password, 10);
    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        sessionVersion: { increment: 1 },
      },
    });

    console.log(`[PASSWORD_RESET] Password reset successful for user: ${user.id}`);

    return NextResponse.json(
      { message: "Password reset successfully. Please sign in with your new password." },
      { status: 200 }
    );
  } catch (error) {
    return handleApiError(error);
  }
}
