const ALLOWED_ROLES = new Set(["Admin", "Manager", "Customer"]);
export const SESSION_STORAGE_KEY = "group9.auth.session.v1";
const SESSION_VERSION = 1;

function createSession({ token, expiresAt, user } = {}) {
  if (typeof token !== "string" || token.trim() === "") {
    throw new TypeError("A non-empty access token is required.");
  }
  if (user === null || typeof user !== "object" || Array.isArray(user)) {
    throw new TypeError("An authenticated user object is required.");
  }
  if (!["string", "number"].includes(typeof user.id)) {
    throw new TypeError("The authenticated user must have a valid ID.");
  }
  if (typeof user.full_name !== "string" || user.full_name.trim() === "") {
    throw new TypeError("The authenticated user must have a full name.");
  }
  if (!ALLOWED_ROLES.has(user.role)) {
    throw new TypeError("The authenticated user must have one supported role.");
  }
  if (typeof expiresAt !== "string" || expiresAt.trim() === "") {
    throw new TypeError("Session expiry must be a non-empty string.");
  }

  return Object.freeze({
    token,
    expiresAt,
    user: Object.freeze({
      id: user.id,
      full_name: user.full_name,
      role: user.role,
    }),
  });
}

function copySession(session) {
  if (session === null) {
    return null;
  }
  return {
    token: session.token,
    expiresAt: session.expiresAt,
    user: { ...session.user },
  };
}

export function createSessionStore(options = {}) {
  let session = null;
  let persistenceStatus = "unknown";
  const listeners = new Set();
  const storageOverride = Object.hasOwn(options, "storage")
    ? options.storage
    : undefined;

  function getStorage() {
    try {
      const storage = storageOverride === undefined
        ? globalThis.sessionStorage
        : storageOverride;
      if (
        storage === null
        || typeof storage?.getItem !== "function"
        || typeof storage?.setItem !== "function"
        || typeof storage?.removeItem !== "function"
      ) {
        persistenceStatus = "unavailable";
        return null;
      }
      return storage;
    } catch {
      persistenceStatus = "unavailable";
      return null;
    }
  }

  function snapshot() {
    return copySession(session);
  }

  function notify() {
    const current = snapshot();
    for (const listener of listeners) {
      listener(current);
    }
  }

  function removeStoredSession(expectedToken) {
    const storage = getStorage();
    if (storage === null) {
      return false;
    }

    try {
      if (expectedToken !== undefined) {
        const storedValue = storage.getItem(SESSION_STORAGE_KEY);
        if (storedValue !== null) {
          const storedRecord = JSON.parse(storedValue);
          if (storedRecord?.token !== expectedToken) {
            persistenceStatus = "available";
            return false;
          }
        }
      }
      storage.removeItem(SESSION_STORAGE_KEY);
      persistenceStatus = "available";
      return true;
    } catch {
      persistenceStatus = "unavailable";
      return false;
    }
  }

  function saveSession(value) {
    const storage = getStorage();
    if (storage === null) {
      return false;
    }

    try {
      storage.setItem(SESSION_STORAGE_KEY, JSON.stringify({
        version: SESSION_VERSION,
        token: value.token,
        expiresAt: value.expiresAt,
        user: value.user,
      }));
      persistenceStatus = "available";
      return true;
    } catch {
      persistenceStatus = "unavailable";
      return false;
    }
  }

  function setSession(input) {
    session = createSession(input);
    saveSession(session);
    notify();
    return snapshot();
  }

  function clearSession() {
    const hadSession = session !== null;
    session = null;
    removeStoredSession();
    if (hadSession) {
      notify();
    }
    return hadSession;
  }

  function clearSessionIfToken(token) {
    if (typeof token !== "string" || session === null || session.token !== token) {
      return false;
    }

    session = null;
    removeStoredSession(token);
    notify();
    return true;
  }

  function readStoredSession() {
    const storage = getStorage();
    if (storage === null) {
      return null;
    }

    let storedValue;
    try {
      storedValue = storage.getItem(SESSION_STORAGE_KEY);
      persistenceStatus = "available";
    } catch {
      persistenceStatus = "unavailable";
      return null;
    }

    if (storedValue === null) {
      return null;
    }

    try {
      const record = JSON.parse(storedValue);
      if (
        record?.version !== SESSION_VERSION
        || !Object.hasOwn(record, "expiresAt")
      ) {
        throw new TypeError("Stored session has an unsupported format.");
      }
      return copySession(createSession({
        token: record.token,
        expiresAt: record.expiresAt,
        user: record.user,
      }));
    } catch {
      removeStoredSession();
      return null;
    }
  }

  function subscribe(listener) {
    if (typeof listener !== "function") {
      throw new TypeError("Session listener must be a function.");
    }
    listeners.add(listener);
    return () => listeners.delete(listener);
  }

  return Object.freeze({
    getSession: snapshot,
    getPersistenceStatus: () => persistenceStatus,
    setSession,
    clearSession,
    clearSessionIfToken,
    clearStoredSession: removeStoredSession,
    readStoredSession,
    subscribe,
  });
}
