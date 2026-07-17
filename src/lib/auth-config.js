import CredentialsProvider from "next-auth/providers/credentials";
import prisma from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { consumeVerifiedOtp } from "@/lib/verification";
import { normalizeEmailAddress } from "@/lib/mail";
import { normalizePhoneNumber } from "@/lib/sms";
import { rateLimit, RATE_LIMITS } from "@/lib/rateLimiter";

// Validate AUTH_SECRET at startup - fail fast if not configured
if (!process.env.AUTH_SECRET && !process.env.NEXTAUTH_SECRET) {
  throw new Error(
    "AUTH_SECRET environment variable is required. Generate one with: openssl rand -base64 32"
  );
}

export const authOptions = {
  providers: [
    CredentialsProvider({
      name: "credentials",
      credentials: {
        identifier: { label: "Email or Phone", type: "text" },
        password: { label: "Password", type: "password" },
        verificationToken: { label: "Verification Token", type: "text" },
      },
      async authorize(credentials, req) {
        if (!credentials?.identifier) {
          console.log("[AUTH] No identifier provided");
          return null;
        }

        // Rate limit login attempts per IP
        if (req) {
          const loginRateLimit = await rateLimit(req, RATE_LIMITS.LOGIN);
          if (loginRateLimit) {
            console.log("[AUTH] Rate limit exceeded");
            return null;
          }
        }

        const rawIdentifier = credentials.identifier.trim();
        const isEmailLogin = rawIdentifier.includes("@");
        const identifier = isEmailLogin
          ? normalizeEmailAddress(rawIdentifier)
          : normalizePhoneNumber(rawIdentifier);
        const password = credentials.password;
        const verificationToken = String(credentials.verificationToken || "").trim();

        if (!identifier) {
          console.log("[AUTH] Invalid identifier format");
          return null;
        }

        console.log("[AUTH] Attempting login:", { identifier: identifier.substring(0, 5) + "***", isEmailLogin, hasVerificationToken: !!verificationToken });

        try {
            const user = await prisma.user.findFirst({
              where: isEmailLogin
                ? {
                    email: identifier,
                    active: true,
                  }
                : {
                    phone: identifier,
                    active: true,
                  },
              // Include coldStorageId for multi-tenancy
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
                role: true,
                passwordHash: true,
                coldStorageId: true,
                sessionVersion: true,
              },
            });

            if (!user) {
                console.log("[AUTH] User not found");
                return null;
            }

            console.log("[AUTH] User found:", { id: user.id, role: user.role });

            if (verificationToken) {
              const verificationResult = await consumeVerifiedOtp({
                identifier,
                purpose: "LOGIN",
                verificationToken,
              });

              if (!verificationResult.success) {
                console.log("[AUTH] OTP verification failed:", verificationResult.error);
                return null;
              }
              console.log("[AUTH] OTP verified successfully");
            } else {
              if (!password) {
                console.log("[AUTH] No password provided for non-OTP login");
                return null;
              }

              // Guard: OTP-only accounts have no passwordHash — reject password login
              if (!user.passwordHash) {
                console.log("[AUTH] Password login attempted on OTP-only account:", user.id);
                return null;
              }

              const isValid = await bcrypt.compare(password, user.passwordHash);

              if (!isValid) {
                  console.log("[AUTH] Invalid password");
                  return null;
              }
            }

            // Update lastLogin asynchronously
            prisma.user.update({
              where: { id: user.id },
              data: { lastLogin: new Date() },
            }).catch(() => {});

            console.log("[AUTH] Returning user session data:", { id: user.id, name: user.name, role: user.role });

            return {
              id: user.id,
              name: user.name,
              email: user.email,
              role: user.role,
              coldStorageId: user.coldStorageId, // Include for multi-tenancy
              sessionVersion: user.sessionVersion, // For session invalidation on password reset
            };
        } catch (error) {
            console.error("[AUTH] Unexpected error:", error.message, error);
            return null;
        }
      },
    }),
  ],
  session: { strategy: "jwt" },
  pages: {
    signIn: "/login",
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        console.log("[JWT] User logged in:", { id: user.id, role: user.role });
        token.id = user.id;
        token.role = user.role;
        token.coldStorageId = user.coldStorageId;
        token.sessionVersion = user.sessionVersion ?? 0;
        token.lastDbCheck = Date.now();
      }

      // Periodically re-validate user from DB (every 5 minutes)
      const DB_CHECK_INTERVAL_MS = 5 * 60 * 1000;
      const now = Date.now();
      if (token.id && (!token.lastDbCheck || now - token.lastDbCheck > DB_CHECK_INTERVAL_MS)) {
        try {
          const freshUser = await prisma.user.findUnique({
            where: { id: token.id },
            select: { role: true, coldStorageId: true, active: true, sessionVersion: true },
          });

          if (!freshUser || !freshUser.active) {
            console.log("[JWT] User deactivated/deleted:", token.id);
            // User deactivated or deleted — invalidate session
            return { ...token, id: null, role: null, coldStorageId: null, invalidated: true };
          }

          // Invalidate session if sessionVersion changed (e.g. after password reset)
          if (freshUser.sessionVersion !== (token.sessionVersion ?? 0)) {
            console.log("[JWT] Session version mismatch (password reset detected):", token.id);
            return { ...token, id: null, role: null, coldStorageId: null, invalidated: true };
          }

          token.role = freshUser.role;
          token.coldStorageId = freshUser.coldStorageId;
          token.lastDbCheck = now;
        } catch (error) {
          console.error("[JWT] DB check error:", error.message);
          // DB error — keep existing token, retry next time
        }
      }

      return token;
    },
    async session({ session, token }) {
      if (token?.invalidated) {
        console.log("[SESSION] Token invalidated for user:", token.id);
        // Force re-login by clearing session user
        session.user = null;
        return session;
      }

      if (token && session.user) {
        console.log("[SESSION] Setting session user:", { id: token.id, role: token.role });
        session.user.id = token.id;
        session.user.role = token.role;
        session.user.coldStorageId = token.coldStorageId;
      }
      return session;
    },
  },
  secret: process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET,
};
