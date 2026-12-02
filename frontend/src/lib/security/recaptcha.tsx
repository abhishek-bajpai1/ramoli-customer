"use client";

import { useEffect, useRef } from "react";

const DEFAULT_V2_SITE_KEY = "6LdO1T0uAAAAAB_lI-yramF_3KqIX-4tDuNdz_pX";

export function getRecaptchaSiteKey(): string {
  return process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY || DEFAULT_V2_SITE_KEY;
}

declare global {
  interface Window {
    grecaptcha?: {
      ready: (cb: () => void) => void;
      render: (
        container: HTMLElement,
        params: {
          sitekey: string;
          theme?: "light" | "dark";
          size?: "normal" | "compact";
          callback: (token: string) => void;
          "expired-callback": () => void;
          "error-callback": () => void;
        }
      ) => number;
      reset: (widgetId?: number) => void;
    };
  }
}

let scriptPromise: Promise<void> | null = null;

function loadRecaptchaV2Script(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.grecaptcha?.render) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src*="google.com/recaptcha/api.js"]'
    );
    if (existing) {
      const check = () => {
        if (window.grecaptcha?.render) resolve();
        else setTimeout(check, 100);
      };
      check();
      return;
    }

    const script = document.createElement("script");
    script.src = "https://www.google.com/recaptcha/api.js?render=explicit";
    script.async = true;
    script.defer = true;
    script.onload = () => {
      const check = () => {
        if (window.grecaptcha?.render) resolve();
        else setTimeout(check, 100);
      };
      check();
    };
    script.onerror = () => resolve();
    document.head.appendChild(script);
  });

  return scriptPromise;
}

export function RecaptchaV2Widget({
  onTokenChange,
  resetSignal,
}: {
  onTokenChange: (token: string | null) => void;
  resetSignal?: number;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<number | null>(null);
  const callbackRef = useRef(onTokenChange);
  callbackRef.current = onTokenChange;

  useEffect(() => {
    let cancelled = false;

    void loadRecaptchaV2Script().then(() => {
      if (
        cancelled ||
        !containerRef.current ||
        !window.grecaptcha?.render ||
        widgetIdRef.current !== null
      ) {
        return;
      }

      window.grecaptcha.ready(() => {
        if (
          cancelled ||
          !containerRef.current ||
          !window.grecaptcha?.render ||
          widgetIdRef.current !== null
        ) {
          return;
        }
        try {
          widgetIdRef.current = window.grecaptcha.render(containerRef.current, {
            sitekey: getRecaptchaSiteKey(),
            theme: "light",
            size: "normal",
            callback: (token) => callbackRef.current(token),
            "expired-callback": () => callbackRef.current(null),
            "error-callback": () => callbackRef.current(null),
          });
        } catch {
          // already rendered
        }
      });
    });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (
      resetSignal &&
      widgetIdRef.current !== null &&
      window.grecaptcha?.reset
    ) {
      window.grecaptcha.reset(widgetIdRef.current);
      callbackRef.current(null);
    }
  }, [resetSignal]);

  return (
    <div className="flex justify-center overflow-x-auto py-1">
      <div ref={containerRef} />
    </div>
  );
}
