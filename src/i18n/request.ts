import { getRequestConfig } from 'next-intl/server';
import { hasLocale } from 'next-intl';
import { routing } from './routing';

// Hinglish keeps the original app language (English labels like "Amad", "Sauda", "Nikasi").
// It does NOT have its own translation file — it reuses 'en'.
const MESSAGE_LOCALE_MAP: Record<string, string> = {
  hinglish: 'en',
};

export default getRequestConfig(async ({ requestLocale }) => {
  // next-intl v4: requestLocale is a Promise — await it to get the active locale
  const requested = await requestLocale;

  // Validate the locale and fall back to the default if it's not supported
  const locale = hasLocale(routing.locales, requested)
    ? requested
    : routing.defaultLocale;

  // Resolve which message file to load (hinglish → en, others → themselves)
  const messageLocale = MESSAGE_LOCALE_MAP[locale] ?? locale;

  return {
    locale,
    messages: (await import(`../messages/${messageLocale}.json`)).default,
  };
});
