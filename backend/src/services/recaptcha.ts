export interface RecaptchaVerificationResult {
  allowed: boolean;
  score?: number;
  reason?: string;
}

/**
 * Verifies a Google reCAPTCHA v3 token server-side via Google SiteVerify.
 */
export async function verifyRecaptchaToken(
  token: string | undefined,
  remoteIp?: string
): Promise<RecaptchaVerificationResult> {
  const secret = process.env.RECAPTCHA_SECRET_KEY?.trim();
  if (!secret) {
    return { allowed: true };
  }

  if (!token || token.trim().length < 10) {
    // Enforce strictly in production; allow local dev/automated tests without browser script
    if (process.env.NODE_ENV === "production") {
      return {
        allowed: false,
        reason: "Security verification failed. Please refresh and try again.",
      };
    }
    return { allowed: true };
  }

  try {
    const params = new URLSearchParams({
      secret,
      response: token.trim(),
    });
    if (remoteIp) params.set("remoteip", remoteIp);

    const res = await fetch(
      "https://www.google.com/recaptcha/api/siteverify",
      {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: params.toString(),
      }
    );

    if (!res.ok) {
      return { allowed: true };
    }

    const data = (await res.json()) as {
      success?: boolean;
      score?: number;
      "error-codes"?: string[];
    };

    if (!data.success) {
      return {
        allowed: false,
        reason: "Bot security check did not pass. Please try again.",
      };
    }

    if (typeof data.score === "number" && data.score < 0.3) {
      return {
        allowed: false,
        score: data.score,
        reason:
          "Unusual automated activity detected. Please retry in a moment.",
      };
    }

    return { allowed: true, score: data.score };
  } catch {
    // Do not hard-block legitimate customers if Google's verify endpoint has a transient outage
    return { allowed: true };
  }
}
