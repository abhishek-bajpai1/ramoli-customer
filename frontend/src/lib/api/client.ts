export interface ApiResponse<T> {
  ok: boolean;
  correlationId: string;
  data?: T;
  error?: {
    code: string;
    message: string;
    fieldErrors?: Record<string, string>;
  };
}

export class ApiClientError extends Error {
  code: string;
  status: number;
  correlationId?: string;
  fieldErrors?: Record<string, string>;

  constructor(
    message: string,
    code: string,
    status: number,
    correlationId?: string,
    fieldErrors?: Record<string, string>
  ) {
    super(message);
    this.name = "ApiClientError";
    this.code = code;
    this.status = status;
    this.correlationId = correlationId;
    this.fieldErrors = fieldErrors;
  }
}

export async function apiFetch<T>(
  url: string,
  init?: RequestInit
): Promise<T> {
  const headers = new Headers(init?.headers);
  if (!(init?.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers,
      credentials: "include",
    });
  } catch {
    throw new ApiClientError(
      "Unable to reach Ramoli Finance servers. Please check your internet connection and try again.",
      "NETWORK_ERROR",
      0
    );
  }

  let payload: ApiResponse<T> | null = null;
  try {
    payload = (await response.json()) as ApiResponse<T>;
  } catch {
    throw new ApiClientError(
      "We received an unexpected response. Please try again.",
      "INVALID_RESPONSE",
      response.status
    );
  }

  if (!response.ok || !payload.ok) {
    throw new ApiClientError(
      payload.error?.message ?? "Something went wrong. Please try again.",
      payload.error?.code ?? "REQUEST_FAILED",
      response.status,
      payload.correlationId,
      payload.error?.fieldErrors
    );
  }

  return payload.data as T;
}
