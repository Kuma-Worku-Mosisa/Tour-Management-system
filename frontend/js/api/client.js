const API_PREFIX = /(?:^|\/)api\/v1\/?$/;
const SENSITIVE_QUERY_KEY = /^(?:(?:access|auth|refresh|api)_?token|token|password)$/i;
const SENSITIVE_ERROR_KEY = /^(?:authorization|password|passwd|passphrase|secret|access[_-]?token|refresh[_-]?token|api[_-]?key|client[_-]?secret|private[_-]?key|secret[_-]?key|token)$/i;
const STATUS_CODES = new Map([
  [400, "VALIDATION_ERROR"],
  [401, "UNAUTHENTICATED"],
  [403, "FORBIDDEN"],
  [404, "NOT_FOUND"],
  [405, "METHOD_NOT_ALLOWED"],
  [409, "CONFLICT"],
  [422, "VALIDATION_ERROR"],
  [500, "SERVER_ERROR"],
]);
const REDACTED_VALUE = "[redacted]";

function sanitizeSensitiveText(value, token) {
  let sanitized = token ? value.split(token).join(REDACTED_VALUE) : value;
  sanitized = sanitized
    .replace(
      /\b(authorization)\s*[:=]\s*(?:Bearer\s+)?(?:\[[^\]]+\]|"[^"]*"|'[^']*'|[^\s,;&]+)/gi,
      `$1: ${REDACTED_VALUE}`,
    )
    .replace(/\b(https?:\/\/)[^/\s@]*@/gi, `$1${REDACTED_VALUE}@`)
    .replace(/\b(Bearer|Basic)\s+[^\s,;'"<>]+/gi, `$1 ${REDACTED_VALUE}`)
    .replace(
      /\b(password|passwd|passphrase|secret|access[_-]?token|refresh[_-]?token|api[_-]?key|client[_-]?secret|private[_-]?key|secret[_-]?key|token)\b(\s*[:=]\s*)(?:"[^"]*"|'[^']*'|[^\s,;&]+)/gi,
      `$1$2${REDACTED_VALUE}`,
    );
  return sanitized;
}

function sanitizeErrorDetails(value, token) {
  if (typeof value === "string") {
    return sanitizeSensitiveText(value, token);
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeErrorDetails(item, token));
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        SENSITIVE_ERROR_KEY.test(key)
          ? REDACTED_VALUE
          : sanitizeErrorDetails(item, token),
      ]),
    );
  }
  return value;
}

export class ApiError extends Error {
  constructor(code, message, { status = null, errors = [] } = {}) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.errors = errors;
  }
}

export function normalizeApiBaseUrl(value) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new ApiError(
      "API_CONFIGURATION",
      "API_BASE_URL is not configured. Set it to the deployed API origin and path ending in /api/v1.",
    );
  }

  let url;
  try {
    url = new URL(value.trim());
  } catch {
    throw new ApiError(
      "API_CONFIGURATION",
      "API_BASE_URL must be an absolute HTTP or HTTPS URL ending in /api/v1.",
    );
  }

  if (
    !["http:", "https:"].includes(url.protocol)
    || url.username !== ""
    || url.password !== ""
    || url.search !== ""
    || url.hash !== ""
    || !API_PREFIX.test(url.pathname)
  ) {
    throw new ApiError(
      "API_CONFIGURATION",
      "API_BASE_URL must use HTTP or HTTPS, contain no credentials or query, and end in /api/v1.",
    );
  }

  return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
}

export function readApiBaseUrl() {
  if (typeof document === "undefined") {
    throw new ApiError(
      "API_CONFIGURATION",
      "API_BASE_URL is unavailable outside a configured browser page.",
    );
  }

  const configuredValue = document
    .querySelector('meta[name="api-base-url"]')
    ?.getAttribute("content");

  return normalizeApiBaseUrl(configuredValue);
}

function appendQuery(url, query) {
  if (query === undefined) {
    return url;
  }
  if (query === null || typeof query !== "object" || Array.isArray(query)) {
    throw new ApiError("INVALID_REQUEST", "Query parameters must be provided as an object.");
  }

  const search = new URLSearchParams();
  for (const [key, rawValue] of Object.entries(query)) {
    if (SENSITIVE_QUERY_KEY.test(key)) {
      throw new ApiError("INVALID_REQUEST", "Sensitive values must not be sent in URL parameters.");
    }
    if (rawValue === undefined || rawValue === null) {
      continue;
    }
    const values = Array.isArray(rawValue) ? rawValue : [rawValue];
    for (const value of values) {
      if (!["string", "number", "boolean"].includes(typeof value)) {
        throw new ApiError("INVALID_REQUEST", `Query parameter "${key}" must be a scalar value.`);
      }
      search.append(key, String(value));
    }
  }

  const suffix = search.toString();
  return suffix === "" ? url : `${url}?${suffix}`;
}

function buildUrl(baseUrl, route, query) {
  if (
    typeof route !== "string"
    || route.trim() === ""
    || route.startsWith("//")
    || route.includes("?")
    || route.includes("#")
    || /^[a-z][a-z\d+.-]*:/i.test(route)
  ) {
    throw new ApiError("INVALID_REQUEST", "API route must be a relative path without a query or fragment.");
  }

  const routePath = route.replace(/^\/+/, "");
  const segments = routePath.split("/");
  if (segments.some((segment) => segment === "." || segment === "..")) {
    throw new ApiError("INVALID_REQUEST", "API route must not navigate outside the configured API path.");
  }

  const url = `${baseUrl}/${routePath}`;
  const parsedUrl = new URL(url);
  const base = new URL(baseUrl);
  if (
    parsedUrl.origin !== base.origin
    || !parsedUrl.pathname.startsWith(`${base.pathname}/`)
  ) {
    throw new ApiError("INVALID_REQUEST", "API route must remain within the configured API path.");
  }

  return appendQuery(url, query);
}

function isEnvelope(value) {
  return value !== null
    && typeof value === "object"
    && !Array.isArray(value)
    && (value.status === "success" || value.status === "error")
    && typeof value.message === "string"
    && Object.hasOwn(value, "data")
    && Array.isArray(value.errors);
}

function fallbackMessage(status) {
  switch (status) {
    case 400:
    case 422:
      return "The request contains invalid information.";
    case 401:
      return "Please sign in to continue.";
    case 403:
      return "Your account is not permitted to perform this action.";
    case 404:
      return "The requested information could not be found.";
    case 405:
      return "This operation is not supported.";
    case 409:
      return "The request conflicts with the current booking or service state.";
    case 500:
      return "The service could not complete the request. Please try again later.";
    default:
      return "The service returned an unexpected response.";
  }
}

export function createApiClient({
  baseUrl = readApiBaseUrl,
  fetchImpl = globalThis.fetch,
  onUnauthorized = () => {},
} = {}) {
  if (typeof fetchImpl !== "function") {
    throw new TypeError("A Fetch API implementation is required.");
  }
  if (typeof onUnauthorized !== "function") {
    throw new TypeError("onUnauthorized must be a function.");
  }

  const getBaseUrl = typeof baseUrl === "function"
    ? () => normalizeApiBaseUrl(baseUrl())
    : () => normalizeApiBaseUrl(baseUrl);

  async function request(route, {
    method = "GET",
    query,
    body,
    token,
    signal,
    acceptNoContent = false,
  } = {}) {
    const normalizedMethod = String(method).toUpperCase();
    if (["GET", "HEAD"].includes(normalizedMethod) && body !== undefined) {
      throw new ApiError("INVALID_REQUEST", `${normalizedMethod} requests must not include a body.`);
    }
    if (token !== undefined && (typeof token !== "string" || token.trim() === "")) {
      throw new ApiError("INVALID_REQUEST", "Bearer token must be a non-empty string.");
    }

    const url = buildUrl(getBaseUrl(), route, query);
    const headers = { Accept: "application/json" };
    const options = { method: normalizedMethod, headers, signal };
    if (token !== undefined) {
      headers.Authorization = `Bearer ${token}`;
    }
    if (body !== undefined) {
      if (typeof FormData !== "undefined" && body instanceof FormData) {
        options.body = body;
      } else {
        headers["Content-Type"] = "application/json";
        try {
          options.body = JSON.stringify(body);
        } catch {
          throw new ApiError("INVALID_REQUEST", "Request body could not be encoded as JSON.");
        }
      }
    }

    let response;
    try {
      response = await fetchImpl(url, options);
    } catch (error) {
      if (error?.name === "AbortError") {
        throw error;
      }
      if (error instanceof TypeError) {
        throw new ApiError(
          "NETWORK_ERROR",
          "The Group 9 service could not be reached. Check the connection and try again.",
        );
      }
      throw error;
    }

    if (response.status === 401) {
      onUnauthorized(token);
    }

    if (response.status === 204 && response.ok && acceptNoContent) {
      return null;
    }

    let envelope;
    try {
      envelope = await response.json();
    } catch {
      throw new ApiError(
        "INVALID_RESPONSE",
        "The service returned a response that was not valid JSON.",
        { status: response.status },
      );
    }

    if (!isEnvelope(envelope)) {
      throw new ApiError(
        "INVALID_RESPONSE",
        "The service response did not match the required JSON envelope.",
        { status: response.status },
      );
    }

    if (!response.ok || envelope.status !== "success") {
      const code = STATUS_CODES.get(response.status) ?? "API_ERROR";
      const message = sanitizeSensitiveText(
        envelope.message.trim() || fallbackMessage(response.status),
        token,
      );
      throw new ApiError(code, message, {
        status: response.status,
        errors: sanitizeErrorDetails(envelope.errors, token),
      });
    }

    if (![200, 201].includes(response.status)) {
      throw new ApiError(
        "UNEXPECTED_STATUS",
        fallbackMessage(response.status),
        { status: response.status, errors: envelope.errors },
      );
    }

    return envelope;
  }

  return Object.freeze({ getBaseUrl, request });
}
