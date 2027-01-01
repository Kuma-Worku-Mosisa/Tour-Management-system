import assert from "node:assert/strict";
import test from "node:test";
import { ApiError, createApiClient, normalizeApiBaseUrl } from "../js/api/client.js";
import { createSessionStore } from "../js/auth/session.js";

const baseUrl = "https://tour.example.test/deployment/api/v1";

function response(status, payload) {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => payload,
  };
}

function envelope(status = "success", data = {}) {
  return { status, message: "Request completed.", data, errors: [] };
}

test("requires an absolute configured API path ending in /api/v1", () => {
  assert.equal(
    normalizeApiBaseUrl("https://tour.example.test/proxy/api/v1/"),
    "https://tour.example.test/proxy/api/v1",
  );
  assert.throws(() => normalizeApiBaseUrl(""), { code: "API_CONFIGURATION" });
  assert.throws(() => normalizeApiBaseUrl("https://tour.example.test"), {
    code: "API_CONFIGURATION",
  });
  assert.throws(() => normalizeApiBaseUrl("https://user:secret@tour.example.test/api/v1"), {
    code: "API_CONFIGURATION",
  });
});

test("joins routes under the configured deployment prefix and sends JSON and bearer auth", async () => {
  let captured;
  const client = createApiClient({
    baseUrl,
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return response(201, envelope("success", { booking: { reference: "B-123" } }));
    },
  });

  const result = await client.request("/bookings", {
    method: "POST",
    query: { page: 2, limit: 10 },
    body: { schedule_id: 7 },
    token: "secret-token",
  });

  assert.equal(
    captured.url,
    "https://tour.example.test/deployment/api/v1/bookings?page=2&limit=10",
  );
  assert.equal(captured.options.headers.Authorization, "Bearer secret-token");
  assert.equal(captured.options.headers["Content-Type"], "application/json");
  assert.equal(captured.options.body, '{"schedule_id":7}');
  assert.equal(result.data.booking.reference, "B-123");
});

test("sends multipart form data without overriding its boundary content type", async () => {
  let captured;
  const client = createApiClient({
    baseUrl,
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return response(201, envelope("success", { image_url: "/uploads/place.png" }));
    },
  });
  const body = new FormData();
  body.append("image", new Blob(["synthetic image"], { type: "image/png" }), "place.png");

  await client.request("/places/images", {
    method: "POST",
    token: "synthetic-token",
    body,
  });

  assert.equal(captured.url, `${baseUrl}/places/images`);
  assert.equal(captured.options.headers.Authorization, "Bearer synthetic-token");
  assert.equal(Object.hasOwn(captured.options.headers, "Content-Type"), false);
  assert.equal(captured.options.body, body);
});

test("accepts a successful HTTP 200 response", async () => {
  const client = createApiClient({
    baseUrl,
    fetchImpl: async () => response(200, envelope("success", { places: [] })),
  });

  const result = await client.request("/places");

  assert.equal(result.status, "success");
  assert.deepEqual(result.data.places, []);
});

test("accepts HTTP 204 only for requests explicitly allowing no content", async () => {
  const client = createApiClient({
    baseUrl,
    fetchImpl: async () => response(204, null),
  });

  assert.equal(await client.request("/bookings/21/cancel", {
    method: "PUT",
    body: {},
    acceptNoContent: true,
  }), null);
  await assert.rejects(
    client.request("/bookings/21/cancel", { method: "PUT", body: {} }),
    { code: "INVALID_RESPONSE", status: 204 },
  );
});

test("does not allow credentials or absolute routes in URL parameters", async () => {
  let requestCount = 0;
  const client = createApiClient({
    baseUrl,
    fetchImpl: async () => {
      requestCount += 1;
      return response(200, envelope());
    },
  });

  await assert.rejects(
    client.request("/auth/login", { query: { access_token: "secret" } }),
    { code: "INVALID_REQUEST" },
  );
  await assert.rejects(
    client.request("/auth/login", { query: { token: "secret" } }),
    { code: "INVALID_REQUEST" },
  );
  await assert.rejects(
    client.request("https://provider.example/bookings"),
    { code: "INVALID_REQUEST" },
  );
  await assert.rejects(
    client.request("/../../outside"),
    { code: "INVALID_REQUEST" },
  );
  assert.equal(requestCount, 0);
});

test("maps authorization, validation, method and conflict responses to explicit errors", async () => {
  for (const [status, code] of [
    [400, "VALIDATION_ERROR"],
    [422, "VALIDATION_ERROR"],
    [403, "FORBIDDEN"],
    [404, "NOT_FOUND"],
    [405, "METHOD_NOT_ALLOWED"],
    [409, "CONFLICT"],
    [500, "SERVER_ERROR"],
  ]) {
    const client = createApiClient({
      baseUrl,
      fetchImpl: async () => response(status, {
        ...envelope("error"),
        message: `Server message ${status}`,
        errors: [{ field: "booking", message: "Rejected." }],
      }),
    });

    await assert.rejects(client.request("/bookings"), (error) => {
      assert.ok(error instanceof ApiError);
      assert.equal(error.status, status);
      assert.equal(error.code, code);
      assert.equal(error.message, `Server message ${status}`);
      assert.equal(error.errors.length, 1);
      return true;
    });
  }
});

test("passes the failed request token to the unauthorized callback on HTTP 401", async () => {
  const unauthorizedTokens = [];
  const client = createApiClient({
    baseUrl,
    onUnauthorized: (token) => unauthorizedTokens.push(token),
    fetchImpl: async () => response(401, envelope("error")),
  });

  await assert.rejects(
    client.request("/bookings", { token: "expired-token" }),
    { code: "UNAUTHENTICATED", status: 401 },
  );
  await assert.rejects(
    client.request("/auth/login", { method: "POST", body: { email: "a@example.test", password: "wrong" } }),
    { code: "UNAUTHENTICATED", status: 401 },
  );
  assert.deepEqual(unauthorizedTokens, ["expired-token", undefined]);
});

test("a protected-request 401 clears only the session using that request token", async () => {
  const store = createSessionStore();
  store.setSession({
    token: "expired-token",
    expiresAt: "2026-12-19 14:00:00",
    user: { id: 8, full_name: "Customer", role: "Customer" },
  });
  const client = createApiClient({
    baseUrl,
    onUnauthorized: (token) => store.clearSessionIfToken(token),
    fetchImpl: async () => response(401, envelope("error")),
  });

  await assert.rejects(
    client.request("/users/me", { token: "expired-token" }),
    { code: "UNAUTHENTICATED" },
  );
  assert.equal(store.getSession(), null);
});

test("does not call the unauthorized callback for a 403 response", async () => {
  const store = createSessionStore();
  store.setSession({
    token: "still-valid-token",
    expiresAt: "2026-12-19 14:00:00",
    user: { id: 6, full_name: "Customer", role: "Customer" },
  });
  let unauthorizedCount = 0;
  const client = createApiClient({
    baseUrl,
    onUnauthorized: () => {
      unauthorizedCount += 1;
    },
    fetchImpl: async () => response(403, envelope("error")),
  });

  await assert.rejects(
    client.request("/admin/users", { token: "valid-token" }),
    { code: "FORBIDDEN", status: 403 },
  );
  assert.equal(unauthorizedCount, 0);
  assert.equal(store.getSession().token, "still-valid-token");
});

test("a public login 401 does not clear an unrelated active session", async () => {
  const store = createSessionStore();
  store.setSession({
    token: "active-session-token",
    expiresAt: "2026-12-19 14:00:00",
    user: { id: 5, full_name: "Signed In", role: "Customer" },
  });
  const client = createApiClient({
    baseUrl,
    onUnauthorized: (requestToken) => {
      if (typeof requestToken === "string") {
        store.clearSessionIfToken(requestToken);
      }
    },
    fetchImpl: async () => response(401, envelope("error")),
  });

  await assert.rejects(
    client.request("/auth/login", {
      method: "POST",
      body: { email: "person@example.test", password: "wrong" },
    }),
    { code: "UNAUTHENTICATED" },
  );
  assert.equal(store.getSession().token, "active-session-token");
});

test("redacts request and response credentials while preserving useful server feedback", async () => {
  const token = "actual-bearer-secret";
  const client = createApiClient({
    baseUrl,
    fetchImpl: async () => response(400, {
      ...envelope("error"),
      message: `Booking rejected. Authorization: Bearer ${token}; password=hunter2; client_secret=client-secret; token=other-secret; Basic dXNlcjpwYXNz; https://admin:url-secret@example.test/`,
      errors: [{
        field: "authorization",
        message: `Invalid Bearer ${token}`,
        details: { refresh_token: "refresh-secret" },
      }],
    }),
  });

  await assert.rejects(client.request("/bookings", { token }), (error) => {
    assert.ok(error instanceof ApiError);
    assert.match(error.message, /Booking rejected/);
    assert.match(error.message, /password=\[redacted\]/);
    assert.match(error.message, /token=\[redacted\]/);
    assert.doesNotMatch(error.message, /actual-bearer-secret|hunter2|client-secret|other-secret|dXNlcjpwYXNz|url-secret/);

    const details = JSON.stringify(error.errors);
    assert.match(details, /Invalid Bearer \[redacted\]/);
    assert.doesNotMatch(details, /actual-bearer-secret|refresh-secret/);
    return true;
  });
});

test("rejects invalid envelopes and reports fetch network errors", async () => {
  const invalidClient = createApiClient({
    baseUrl,
    fetchImpl: async () => response(200, { status: "success", message: "Missing fields" }),
  });
  await assert.rejects(invalidClient.request("/places"), { code: "INVALID_RESPONSE" });

  const networkClient = createApiClient({
    baseUrl,
    fetchImpl: async () => {
      throw new TypeError("Failed to fetch");
    },
  });
  await assert.rejects(networkClient.request("/places"), { code: "NETWORK_ERROR" });
});
