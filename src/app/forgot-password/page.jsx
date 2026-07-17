"use client";

import ForgotPassword from "@/views/ForgotPassword";
import { NextIntlClientProvider } from "next-intl";
import messages from "@/messages/en.json";

export default function RootForgotPasswordPage() {
  return (
    <NextIntlClientProvider locale="hinglish" messages={messages}>
      <ForgotPassword />
    </NextIntlClientProvider>
  );
}

