"use client";

import Login from "../../views/Login";
import { NextIntlClientProvider } from "next-intl";
import messages from "@/messages/en.json";

export default function RootLoginPage() {
  return (
    <NextIntlClientProvider locale="hinglish" messages={messages}>
      <Login />
    </NextIntlClientProvider>
  );
}

