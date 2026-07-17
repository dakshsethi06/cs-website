"use client";

import RegisterColdStorage from "../../views/RegisterColdStorage";
import { NextIntlClientProvider } from "next-intl";
import messages from "@/messages/en.json";

export default function RootRegisterPage() {
  return (
    <NextIntlClientProvider locale="hinglish" messages={messages}>
      <RegisterColdStorage />
    </NextIntlClientProvider>
  );
}