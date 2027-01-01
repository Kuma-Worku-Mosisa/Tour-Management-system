import { ApiError } from "./client.js";

const ACCOUNT_FIELDS = Object.freeze({
  tourist: [
    "full_name",
    "email",
    "password",
    "phone",
    "country",
  ],
  guide: [
    "full_name",
    "email",
    "password",
    "phone",
    "license_number",
    "languages",
    "experience_years",
    "specialization",
    "biography",
  ],
});

const ROLE_BY_ACCOUNT_TYPE = Object.freeze({
  tourist: "Customer",
  guide: "Manager",
});

const SUPPORTED_ROLES = new Set(["Admin", "Manager", "Customer"]);

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim() !== "";
}

function invalidResponse(status) {
  return new ApiError(
    "INVALID_RESPONSE",
    "The service returned an unexpected response. Please try again.",
    { status },
  );
}

function validateRegistrationUser(user, accountType, status) {
  if (
    !isRecord(user)
    || !["string", "number"].includes(typeof user.id)
    || !isNonEmptyString(user.full_name)
    || !isNonEmptyString(user.email)
    || user.role !== ROLE_BY_ACCOUNT_TYPE[accountType]
    || user.status !== "Active"
  ) {
    throw invalidResponse(status);
  }
  return Object.freeze({
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    role: user.role,
    status: user.status,
  });
}

function validateLoginData(data, status) {
  if (
    !isRecord(data)
    || !isNonEmptyString(data.token)
    || !isNonEmptyString(data.expires_at)
    || !isRecord(data.user)
    || !["string", "number"].includes(typeof data.user.id)
    || !isNonEmptyString(data.user.full_name)
    || !isNonEmptyString(data.user.email)
    || !SUPPORTED_ROLES.has(data.user.role)
    || data.user.status !== "Active"
  ) {
    throw invalidResponse(status);
  }

  return Object.freeze({
    token: data.token,
    expiresAt: data.expires_at,
    user: Object.freeze({
      id: data.user.id,
      full_name: data.user.full_name,
      role: data.user.role,
    }),
  });
}

function validateCurrentUser(data, status) {
  const user = data?.user;
  if (
    !isRecord(user)
    || !["string", "number"].includes(typeof user.id)
    || !isNonEmptyString(user.full_name)
    || !SUPPORTED_ROLES.has(user.role)
  ) {
    throw invalidResponse(status);
  }

  return Object.freeze({
    id: user.id,
    full_name: user.full_name,
    role: user.role,
  });
}

export function createAuthApi(apiClient) {
  if (!apiClient || typeof apiClient.request !== "function") {
    throw new TypeError("An API client with a request method is required.");
  }

  async function register(accountType, fields) {
    const allowedFields = ACCOUNT_FIELDS[accountType];
    if (!allowedFields || !isRecord(fields)) {
      throw new ApiError("INVALID_REQUEST", "Choose a supported registration type.");
    }

    for (const key of Object.keys(fields)) {
      if (!allowedFields.includes(key)) {
        throw new ApiError("INVALID_REQUEST", "Registration contains an unsupported field.");
      }
    }

    const body = { account_type: accountType };
    for (const field of allowedFields) {
      if (Object.hasOwn(fields, field)) {
        body[field] = fields[field];
      }
    }

    const response = await apiClient.request("/auth/register", {
      method: "POST",
      body,
    });
    const user = validateRegistrationUser(
      response.data?.user,
      accountType,
      201,
    );

    return Object.freeze({ user });
  }

  async function login(credentials) {
    if (!isRecord(credentials)) {
      throw new ApiError("INVALID_REQUEST", "Email and password are required.");
    }

    const response = await apiClient.request("/auth/login", {
      method: "POST",
      body: {
        email: credentials.email,
        password: credentials.password,
      },
    });

    return validateLoginData(response.data, 200);
  }

  async function getCurrentUser(token) {
    if (!isNonEmptyString(token)) {
      throw new ApiError("INVALID_REQUEST", "A session token is required.");
    }

    const response = await apiClient.request("/users/me", { token });
    return Object.freeze({
      user: validateCurrentUser(response.data, 200),
    });
  }

  async function logout(token) {
    if (!isNonEmptyString(token)) {
      throw new ApiError("INVALID_REQUEST", "A session token is required.");
    }

    await apiClient.request("/auth/logout", {
      method: "POST",
      token,
    });
  }

  return Object.freeze({ register, login, getCurrentUser, logout });
}
