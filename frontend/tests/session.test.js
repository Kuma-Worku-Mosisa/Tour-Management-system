import assert from "node:assert/strict";
import test from "node:test";
import {
  createSessionStore,
  SESSION_STORAGE_KEY,
} from "../js/auth/session.js";

const customerSession = {
  token: "sensitive-access-token",
  expiresAt: "2026-12-19T13:00:00Z",
  user: {
    id: 12,
    full_name: "Tourist Example",
    email: "private@example.test",
    role: "Customer",
    password: "must-not-be-retained",
  },
};

function createMemoryStorage(initialValue = null) {
  const entries = new Map();
  if (initialValue !== null) {
    entries.set(SESSION_STORAGE_KEY, initialValue);
  }
  return {
    entries,
    getItem(key) {
      return entries.has(key) ? entries.get(key) : null;
    },
    setItem(key, value) {
      entries.set(key, String(value));
    },
    removeItem(key) {
      entries.delete(key);
    },
  };
}

test("keeps a validated session in memory and exposes only required user fields", () => {
  const store = createSessionStore();
  assert.equal(store.getSession(), null);

  const session = store.setSession(customerSession);
  assert.equal(session.token, customerSession.token);
  assert.equal(session.expiresAt, customerSession.expiresAt);
  assert.deepEqual(session.user, {
    id: 12,
    full_name: "Tourist Example",
    role: "Customer",
  });
  assert.equal("password" in session.user, false);
  assert.equal("email" in session.user, false);
});

test("returns snapshots so callers cannot mutate the stored session object", () => {
  const store = createSessionStore();
  store.setSession(customerSession);
  const snapshot = store.getSession();
  snapshot.user.full_name = "Changed locally";

  assert.equal(store.getSession().user.full_name, "Tourist Example");
});

test("rejects missing credentials, malformed users, and unsupported roles", () => {
  const store = createSessionStore();
  assert.throws(() => store.setSession(), TypeError);
  assert.throws(() => store.setSession({ ...customerSession, token: "" }), TypeError);
  assert.throws(
    () => store.setSession({ ...customerSession, user: { ...customerSession.user, role: "Owner" } }),
    TypeError,
  );
});

test("notifies subscribers on set and clear and supports unsubscribe", () => {
  const store = createSessionStore();
  const states = [];
  const unsubscribe = store.subscribe((session) => states.push(session));

  store.setSession(customerSession);
  assert.equal(store.clearSession(), true);
  unsubscribe();
  store.setSession(customerSession);

  assert.equal(states.length, 2);
  assert.equal(states[0].user.role, "Customer");
  assert.equal(states[1], null);
});

test("persists only the versioned minimal session record and reads it as unverified data", () => {
  const storage = createMemoryStorage();
  const store = createSessionStore({ storage });
  store.setSession(customerSession);

  const stored = JSON.parse(storage.getItem(SESSION_STORAGE_KEY));
  assert.deepEqual(stored, {
    version: 1,
    token: customerSession.token,
    expiresAt: customerSession.expiresAt,
    user: {
      id: 12,
      full_name: "Tourist Example",
      role: "Customer",
    },
  });
  assert.equal(store.getPersistenceStatus(), "available");

  const restoredStore = createSessionStore({ storage });
  assert.deepEqual(restoredStore.readStoredSession(), {
    token: customerSession.token,
    expiresAt: customerSession.expiresAt,
    user: {
      id: 12,
      full_name: "Tourist Example",
      role: "Customer",
    },
  });
  assert.equal(restoredStore.getSession(), null);
});

test("clears malformed and unsupported stored session records without activating them", () => {
  for (const value of [
    "{not-json",
    JSON.stringify({ version: 2, token: "old-token" }),
    JSON.stringify({
      version: 1,
      token: "saved-token",
      expiresAt: "not-an-expiry-type",
      user: { id: 1, full_name: "Invalid", role: "Owner" },
    }),
  ]) {
    const storage = createMemoryStorage(value);
    const store = createSessionStore({ storage });
    assert.equal(store.readStoredSession(), null);
    assert.equal(storage.getItem(SESSION_STORAGE_KEY), null);
    assert.equal(store.getSession(), null);
  }
});

test("clears stored sessions with null or empty expiry metadata", () => {
  for (const expiresAt of [null, ""]) {
    const storage = createMemoryStorage(JSON.stringify({
      version: 1,
      token: "saved-token",
      expiresAt,
      user: { id: 1, full_name: "Customer", role: "Customer" },
    }));
    const store = createSessionStore({ storage });

    assert.equal(store.readStoredSession(), null);
    assert.equal(storage.getItem(SESSION_STORAGE_KEY), null);
    assert.equal(store.getSession(), null);
  }
});

test("a stale unauthorized token cannot remove a newer stored session", () => {
  const storage = createMemoryStorage();
  const firstStore = createSessionStore({ storage });
  firstStore.setSession(customerSession);

  const nextSession = {
    ...customerSession,
    token: "new-access-token",
    user: { ...customerSession.user, id: 13, full_name: "New Customer" },
  };
  const secondStore = createSessionStore({ storage });
  secondStore.setSession(nextSession);

  assert.equal(firstStore.clearSessionIfToken(customerSession.token), true);
  assert.equal(JSON.parse(storage.getItem(SESSION_STORAGE_KEY)).token, "new-access-token");
  assert.equal(firstStore.getSession(), null);
});

test("clears the active session and its matching stored record for its own 401", () => {
  const storage = createMemoryStorage();
  const store = createSessionStore({ storage });
  store.setSession(customerSession);

  assert.equal(store.clearSessionIfToken(customerSession.token), true);
  assert.equal(store.getSession(), null);
  assert.equal(storage.getItem(SESSION_STORAGE_KEY), null);
});

test("reports session storage failures while preserving the in-memory session", () => {
  const storage = {
    getItem() {
      throw new Error("storage read failed");
    },
    setItem() {
      throw new Error("storage write failed");
    },
    removeItem() {
      throw new Error("storage removal failed");
    },
  };
  const store = createSessionStore({ storage });

  assert.equal(store.readStoredSession(), null);
  const result = store.setSession(customerSession);
  assert.equal(result.token, customerSession.token);
  assert.equal(store.getSession().token, customerSession.token);
  assert.equal(store.getPersistenceStatus(), "unavailable");
  store.clearSession();
  assert.equal(store.getSession(), null);
  assert.equal(store.getPersistenceStatus(), "unavailable");
});
