import assert from "node:assert/strict";
import test from "node:test";
import { createProfileApi } from "../js/api/profile.js";

const user = {
  id: 5,
  full_name: "Customer Example",
  email: "customer@example.test",
  phone: "555-0100",
  country: "Testland",
  role: "Customer",
  status: "Active",
};
const manager = {
  id: 8,
  full_name: "Manager Example",
  email: "manager@example.test",
  phone: "555-0101",
  country: null,
  role: "Manager",
  status: "Active",
  guide_profile: {
    license_number: "LIC-008",
    languages: "English",
    experience_years: "4",
    specialization: "Coastal walks",
    biography: "Professional guide biography",
  },
};

function createApiClient(responseData) {
  const calls = [];
  return {
    calls,
    request: async (route, options) => {
      calls.push({ route, options });
      return { data: responseData };
    },
  };
}

test("reads the current user through the shared authenticated profile route", async () => {
  const client = createApiClient({ user });
  const api = createProfileApi(client);

  assert.deepEqual(await api.getMyProfile("synthetic-token"), { user });
  assert.deepEqual(client.calls, [{
    route: "/users/me",
    options: { token: "synthetic-token" },
  }]);
});

test("updates only source-supported profile fields and never includes email", async () => {
  const client = createApiClient({ user: { ...user, full_name: "Updated Customer" } });
  const api = createProfileApi(client);

  const result = await api.updateMyProfile({
    full_name: "Updated Customer",
    current_password: "SyntheticCurrent1!",
    password: "SyntheticNew2!",
  }, "synthetic-token");

  assert.equal(result.user.full_name, "Updated Customer");
  assert.deepEqual(client.calls, [{
    route: "/users/me",
    options: {
      method: "PUT",
      token: "synthetic-token",
      body: {
        full_name: "Updated Customer",
        current_password: "SyntheticCurrent1!",
        password: "SyntheticNew2!",
      },
    },
  }]);
});

test("rejects email edits, invalid fields, incomplete password changes, and bad lengths before requests", async () => {
  const client = createApiClient({ user });
  const api = createProfileApi(client);

  await assert.rejects(api.updateMyProfile({ email: "other@example.test" }, "synthetic-token"), {
    code: "INVALID_REQUEST",
  });
  await assert.rejects(api.updateMyProfile({ current_password: "SyntheticCurrent1!" }, "synthetic-token"), {
    code: "INVALID_REQUEST",
  });
  await assert.rejects(api.updateMyProfile({ full_name: " " }, "synthetic-token"), {
    code: "INVALID_REQUEST",
  });
  await assert.rejects(api.updateMyProfile({ password: "short" }, "synthetic-token"), {
    code: "INVALID_REQUEST",
  });
  assert.equal(client.calls.length, 0);
});

test("rejects malformed profile response data instead of reporting success", async () => {
  const api = createProfileApi(createApiClient({ user: { ...user, role: "Unknown" } }));
  await assert.rejects(api.getMyProfile("synthetic-token"), { code: "INVALID_RESPONSE" });
});

test("reads the Manager guide profile through the verified current-user route", async () => {
  const client = createApiClient({ user: manager });
  const api = createProfileApi(client);

  const result = await api.getMyManagerProfile("synthetic-token");

  assert.equal(result.user.role, "Manager");
  assert.equal(result.user.guide_profile.experience_years, 4);
  assert.deepEqual(client.calls, [{
    route: "/users/me",
    options: { token: "synthetic-token" },
  }]);
});

test("updates only source-supported Manager profile fields and omits passwords and email", async () => {
  const client = createApiClient({
    user: {
      id: manager.id,
      full_name: "Updated Manager",
      email: manager.email,
      phone: manager.phone,
      country: manager.country,
      role: manager.role,
      status: manager.status,
    },
  });
  const api = createProfileApi(client);

  const result = await api.updateMyManagerProfile({
    full_name: "Updated Manager",
    license_number: "LIC-008",
    experience_years: 5,
  }, "synthetic-token");

  assert.equal(result.user.full_name, "Updated Manager");
  assert.deepEqual(client.calls[0], {
    route: "/users/me",
    options: {
      method: "PUT",
      token: "synthetic-token",
      body: {
        full_name: "Updated Manager",
        license_number: "LIC-008",
        experience_years: 5,
      },
    },
  });
});

test("rejects unsupported Manager profile edits and malformed guide profile data", async () => {
  const client = createApiClient({ user: manager });
  const api = createProfileApi(client);

  await assert.rejects(api.updateMyManagerProfile({
    email: "other@example.test",
  }, "synthetic-token"), { code: "INVALID_REQUEST" });
  await assert.rejects(api.updateMyManagerProfile({
    password: "SyntheticNew2!",
  }, "synthetic-token"), { code: "INVALID_REQUEST" });
  await assert.rejects(api.updateMyManagerProfile({
    experience_years: 101,
  }, "synthetic-token"), { code: "INVALID_REQUEST" });
  assert.equal(client.calls.length, 0);

  const malformed = createProfileApi(createApiClient({
    user: { ...manager, guide_profile: { ...manager.guide_profile, experience_years: "over 100" } },
  }));
  await assert.rejects(malformed.getMyManagerProfile("synthetic-token"), {
    code: "INVALID_RESPONSE",
  });
});
