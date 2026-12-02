"use client";

const DEFAULT_SITE_KEY = "6LdO1T0uAAAAAB_ll-yramF_3KqlX-4tDuNdz_pX";

export function getRecaptchaSiteKey(): string {
  return process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || DEFAULT_SITE_KEY;
}

declare global {
  interface Window {
    grecaptcha?: {
      ready: (cb: () => void) => void;
      execute: (
        siteKey: string,
        options: { action: string }
      ) => Promise<string>;
    };
  }
}

let scriptPromise: Promise<void> | null = null;

export function loadRecaptchaScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.grecaptcha) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  const siteKey = getRecaptchaSiteKey();
  scriptPromise = new Promise((resolve) => {
    const script = document.createElement("script");
    script.src = `https://www.google.com/recaptcha/api.js?render=${encodeURIComponent(siteKey)}`;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => resolve();
    document.head.appendChild(script);
  });

  return scriptPromise;
}

export async function executeRecaptcha(action: string): Promise<string | null> {
  if (typeof window === "undefined") return null;
  await loadRecaptchaScript();
  const siteKey = getRecaptchaSiteKey();
  if (!window.grecaptcha) return null;

  return new Promise((resolve) => {
    try {
      window.grecaptcha!.ready(() => {
        window.grecaptcha!
          .execute(siteKey, { action })
          .then((token) => resolve(token))
          .catch(() => resolve(null));
      });
    } catch {
      resolve(null);
    }
  });
}
