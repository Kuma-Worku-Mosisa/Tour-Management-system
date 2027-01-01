import assert from "node:assert/strict";
import test from "node:test";
import { createAuthApi } from "../js/api/auth.js";
import { ApiError, createApiClient } from "../js/api/client.js";
import { createSessionStore } from "../js/auth/session.js";

const baseUrl = "https://group9.example.test/deployment/api/v1";

function envelope(status, data = {}, message = "Request completed.", errors = []) {
  return { status, message, data, errors };
}

function makeAuthApi({ status = 200, payload, fetchImpl } = {}) {
  const client = createApiClient({
    baseUrl,
    fetchImpl: fetchImpl ?? (async () => ({
      status,
      ok: status >= 200 && status < 300,
      json: async () => payload,
    })),
  });
  return createAuthApi(client);
}

test("tourist registration sends only its canonical fields and never creates a session", async () => {
  let captured;
  const store = createSessionStore();
  const authApi = makeAuthApi({
    status: 201,
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return {
        status: 201,
        ok: true,
        json: async () => envelope("success", {
          user: {
            id: 12,
            full_name: "Tourist Example",
            email: "tourist@example.test",
            phone: "+251912345678",
            country: "Sri Lanka",
            role: "Customer",
            status: "Active",
          },
          token: "must-not-be-used",
        }),
      };
    },
  });

  const result = await authApi.register("tourist", {
    full_name: "Tourist Example",
    email: "tourist@example.test",
    password: "Tourist123",
    phone: "+251912345678",
    country: "Sri Lanka",
  });

  assert.equal(captured.url, `${baseUrl}/auth/register`);
  assert.equal(captured.options.method, "POST");
  assert.deepEqual(JSON.parse(captured.options.body), {
    account_type: "tourist",
    full_name: "Tourist Example",
    email: "tourist@example.test",
    password: "Tourist123",
    phone: "+251912345678",
    country: "Sri Lanka",
  });
  assert.deepEqual(result.user, {
    id: 12,
    full_name: "Tourist Example",
    email: "tourist@example.test",
    role: "Customer",
    status: "Active",
  });
  assert.equal("token" in result, false);
  assert.equal(store.getSession(), null);
});

test("Manager registration sends guide fields and omits tourist-only country", async () => {
  let capturedBody;
  const authApi = makeAuthApi({
    status: 201,
    fetchImpl: async (_url, options) => {
      capturedBody = JSON.parse(options.body);
      return {
        status: 201,
        ok: true,
        json: async () => envelope("success", {
          user: {
            id: 20,
            full_name: "Guide Example",
            email: "guide@example.test",
            phone: "+251912345678",
            country: null,
            role: "Manager",
            status: "Active",
          },
        }),
      };
    },
  });

  await authApi.register("guide", {
    full_name: "Guide Example",
    email: "guide@example.test",
    password: "Guide1234",
    phone: "+251912345678",
    license_number: "LIC-10",
    languages: "English",
    experience_years: 4,
    specialization: "Nature",
    biography: "A guide biography.",
  });

  assert.deepEqual(capturedBody, {
    account_type: "guide",
    full_name: "Guide Example",
    email: "guide@example.test",
    password: "Guide1234",
    phone: "+251912345678",
    license_number: "LIC-10",
    languages: "English",
    experience_years: 4,
    specialization: "Nature",
    biography: "A guide biography.",
  });
  assert.equal("country" in capturedBody, false);
});

test("registration rejects unsupported account fields before making a request", async () => {
  let requestCount = 0;
  const authApi = makeAuthApi({
    fetchImpl: async () => {
      requestCount += 1;
      throw new Error("Fetch must not be called.");
    },
  });

  await assert.rejects(
    authApi.register("guide", { country: "Sri Lanka" }),
    { code: "INVALID_REQUEST" },
  );
  await assert.rejects(
    authApi.register("admin", {}),
    { code: "INVALID_REQUEST" },
  );
  assert.equal(requestCount, 0);
});

test("registration rejects a success response with a mismatched user role", async () => {
  const authApi = makeAuthApi({
    status: 201,
    payload: envelope("success", {
      user: {
        id: 12,
        full_name: "Wrong Role",
        email: "person@example.test",
        role: "Admin",
        status: "Active",
      },
    }),
  });

  await assert.rejects(
    authApi.register("tourist", {
      full_name: "Person",
      email: "person@example.test",
      password: "Person123",
      phone: "+251912345678",
      country: "Sri Lanka",
    }),
    { code: "INVALID_RESPONSE" },
  );
});

test("login sends only email and password and returns session-safe data", async () => {
  let captured;
  const authApi = makeAuthApi({
    status: 200,
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return {
        status: 200,
        ok: true,
        json: async () => envelope("success", {
          token: "opaque-token",
          expires_at: "2026-12-19 14:00:00",
          user: {
            id: 3,
            full_name: "Tourist Example",
            email: "tourist@example.test",
            phone: "+251912345678",
            country: "Sri Lanka",
            role: "Customer",
            status: "Active",
            password: "must-not-be-retained",
          },
        }),
      };
    },
  });

  const result = await authApi.login({
    email: "tourist@example.test",
    password: "Tourist123",
    role: "Admin",
    access_token: "do-not-send",
  });

  assert.equal(captured.url, `${baseUrl}/auth/login`);
  assert.deepEqual(JSON.parse(captured.options.body), {
    email: "tourist@example.test",
    password: "Tourist123",
  });
  assert.deepEqual(result, {
    token: "opaque-token",
    expiresAt: "2026-12-19 14:00:00",
    user: { id: 3, full_name: "Tourist Example", role: "Customer" },
  });
});

test("login rejects inactive or unsupported users and incomplete success data", async () => {
  for (const user of [
    { id: 1, full_name: "Inactive", email: "inactive@example.test", role: "Customer", status: "Deactivated" },
    { id: 1, full_name: "Unsupported", email: "bad@example.test", role: "Owner", status: "Active" },
    { id: 1, full_name: "Missing email", role: "Manager", status: "Active" },
  ]) {
    const authApi = makeAuthApi({
      status: 200,
      payload: envelope("success", {
        token: "opaque-token",
        expires_at: "2026-12-19 14:00:00",
        user,
      }),
    });
    await assert.rejects(
      authApi.login({ email: "person@example.test", password: "Person123" }),
      { code: "INVALID_RESPONSE" },
    );
  }
});

test("server validation and duplicate-email messages are preserved by the central client", async () => {
  for (const [status, message] of [
    [400, "Password must contain a letter and a digit."],
    [409, "Email is already registered."],
  ]) {
    const authApi = makeAuthApi({
      status,
      payload: envelope("error", {}, message, [{ field: "body", message }]),
    });

    await assert.rejects(
      authApi.register("tourist", {}),
      (error) => {
        assert.ok(error instanceof ApiError);
        assert.equal(error.status, status);
        assert.equal(error.message, message);
        return true;
      },
    );
  }
});

test("login uses generic 401 feedback and maps network and invalid-envelope failures", async () => {
  const unauthorizedApi = makeAuthApi({
    status: 401,
    payload: envelope("error", {}, "Invalid email or password."),
  });
  await assert.rejects(
    unauthorizedApi.login({ email: "person@example.test", password: "Person123" }),
    { code: "UNAUTHENTICATED", status: 401, message: "Invalid email or password." },
  );

  const networkApi = makeAuthApi({
    fetchImpl: async () => {
      throw new TypeError("Failed to fetch");
    },
  });
  await assert.rejects(
    networkApi.login({ email: "person@example.test", password: "Person123" }),
    { code: "NETWORK_ERROR" },
  );

  const invalidEnvelopeApi = makeAuthApi({
    status: 200,
    payload: { status: "success", message: "Incomplete." },
  });
  await assert.rejects(
    invalidEnvelopeApi.login({ email: "person@example.test", password: "Person123" }),
    { code: "INVALID_RESPONSE" },
  );
});

test("restores only a validated current user using the existing bearer-authenticated route", async () => {
  let captured;
  const authApi = makeAuthApi({
    status: 200,
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return {
        status: 200,
        ok: true,
        json: async () => envelope("success", {
          user: {
            id: 8,
            full_name: "Current Customer",
            email: "private@example.test",
            role: "Customer",
            status: "Active",
            guide_profile: { license_number: "not-needed" },
          },
        }),
      };
    },
  });

  const result = await authApi.getCurrentUser("saved-token");
  assert.equal(captured.url, `${baseUrl}/users/me`);
  assert.equal(captured.options.method, "GET");
  assert.equal(captured.options.headers.Authorization, "Bearer saved-token");
  assert.equal("body" in captured.options, false);
  assert.deepEqual(result, {
    user: { id: 8, full_name: "Current Customer", role: "Customer" },
  });
});

test("rejects malformed current-user data and does not send an empty token", async () => {
  const invalidApi = makeAuthApi({
    status: 200,
    payload: envelope("success", {
      user: { id: 8, full_name: "Unsupported", role: "Owner" },
    }),
  });
  await assert.rejects(invalidApi.getCurrentUser("saved-token"), {
    code: "INVALID_RESPONSE",
  });

  let requestCount = 0;
  const noRequestApi = makeAuthApi({
    fetchImpl: async () => {
      requestCount += 1;
      throw new Error("Fetch must not be called.");
    },
  });
  await assert.rejects(noRequestApi.getCurrentUser(" "), {
    code: "INVALID_REQUEST",
  });
  assert.equal(requestCount, 0);
});

test("logout sends one body-free POST with the captured bearer token", async () => {
  let captured;
  const authApi = makeAuthApi({
    status: 200,
    fetchImpl: async (url, options) => {
      captured = { url, options };
      return {
        status: 200,
        ok: true,
        json: async () => envelope("success", []),
      };
    },
  });

  await authApi.logout("logout-token");
  assert.equal(captured.url, `${baseUrl}/auth/logout`);
  assert.equal(captured.options.method, "POST");
  assert.equal(captured.options.headers.Authorization, "Bearer logout-token");
  assert.equal("body" in captured.options, false);
});
