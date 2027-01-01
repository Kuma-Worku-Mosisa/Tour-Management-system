import { ApiError } from "./client.js";

const SUPPORTED_ROLES = new Set(["Admin", "Manager", "Customer"]);
const PROFILE_FIELDS = new Set([
  "full_name",
  "phone",
  "country",
  "current_password",
  "password",
]);
const MANAGER_PROFILE_FIELDS = new Set([
  "full_name",
  "phone",
  "country",
  "license_number",
  "languages",
  "experience_years",
  "specialization",
  "biography",
]);

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasText(value) {
  return typeof value === "string" && value.trim() !== "";
}

function invalidResponse() {
  return new ApiError(
    "INVALID_RESPONSE",
    "The service returned unexpected profile data. Please try again.",
  );
}

function requireToken(token) {
  if (!hasText(token)) {
    throw new ApiError("INVALID_REQUEST", "Sign in to view your profile.");
  }
}

function validateProfileUser(user) {
  if (
    !isRecord(user)
    || !["string", "number"].includes(typeof user.id)
    || !hasText(user.full_name)
    || !hasText(user.email)
    || !SUPPORTED_ROLES.has(user.role)
    || !["Active", "Deactivated"].includes(user.status)
    || !(user.phone === null || typeof user.phone === "string")
    || !(user.country === null || typeof user.country === "string")
  ) {
    throw invalidResponse();
  }

  return Object.freeze({
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    phone: user.phone,
    country: user.country,
    role: user.role,
    status: user.status,
  });
}

function validateManagerProfileUser(user) {
  const profile = validateProfileUser(user);
  if (profile.role !== "Manager") {
    throw invalidResponse();
  }
  if (user.guide_profile === null) {
    return { ...profile, guide_profile: null };
  }
  const guide = user.guide_profile;
  const experience = typeof guide?.experience_years === "string"
    && /^\d+$/.test(guide.experience_years)
    ? Number(guide.experience_years)
    : guide?.experience_years;
  if (
    !isRecord(guide)
    || !hasText(guide.license_number)
    || !hasText(guide.languages)
    || !Number.isInteger(experience)
    || experience < 0
    || experience > 100
    || !hasText(guide.specialization)
    || !hasText(guide.biography)
  ) {
    throw invalidResponse();
  }
  return {
    ...profile,
    guide_profile: {
      license_number: guide.license_number,
      languages: guide.languages,
      experience_years: experience,
      specialization: guide.specialization,
      biography: guide.biography,
    },
  };
}

function validateManagerUpdate(fields) {
  if (!isRecord(fields)) {
    throw new ApiError("INVALID_REQUEST", "Manager profile changes are required.");
  }
  for (const field of Object.keys(fields)) {
    if (!MANAGER_PROFILE_FIELDS.has(field)) {
      throw new ApiError("INVALID_REQUEST", "Manager profile update contains an unsupported field.");
    }
  }
  if (Object.keys(fields).length === 0) {
    throw new ApiError("INVALID_REQUEST", "Make at least one profile change.");
  }
  const body = { ...fields };
  for (const [field, maximum] of [
    ["full_name", 150],
    ["phone", 50],
    ["country", 100],
    ["license_number", 100],
    ["languages", 255],
    ["specialization", 255],
    ["biography", 5000],
  ]) {
    if (Object.hasOwn(body, field)
        && (typeof body[field] !== "string" || body[field].trim().length < 1 || body[field].trim().length > maximum)) {
      throw new ApiError("INVALID_REQUEST", `${field.replace(/_/g, " ")} must contain between 1 and ${maximum} characters.`);
    }
  }
  if (Object.hasOwn(body, "experience_years")) {
    const experience = typeof body.experience_years === "string" && /^\d+$/.test(body.experience_years)
      ? Number(body.experience_years)
      : body.experience_years;
    if (!Number.isInteger(experience) || experience < 0 || experience > 100) {
      throw new ApiError("INVALID_REQUEST", "Experience years must be a whole number from 0 to 100.");
    }
    body.experience_years = experience;
  }
  return body;
}

function validateUpdate(fields) {
  if (!isRecord(fields)) {
    throw new ApiError("INVALID_REQUEST", "Profile changes are required.");
  }
  for (const field of Object.keys(fields)) {
    if (!PROFILE_FIELDS.has(field)) {
      throw new ApiError("INVALID_REQUEST", "Profile update contains an unsupported field.");
    }
  }
  if (Object.keys(fields).length === 0) {
    throw new ApiError("INVALID_REQUEST", "Make at least one profile change.");
  }

  const body = { ...fields };
  if (Object.hasOwn(body, "full_name")
      && (typeof body.full_name !== "string" || body.full_name.trim().length < 1 || body.full_name.trim().length > 150)) {
    throw new ApiError("INVALID_REQUEST", "Name must contain between 1 and 150 characters.");
  }
  if (Object.hasOwn(body, "phone")
      && (typeof body.phone !== "string" || body.phone.trim().length < 1 || body.phone.trim().length > 50)) {
    throw new ApiError("INVALID_REQUEST", "Phone must contain between 1 and 50 characters.");
  }
  if (Object.hasOwn(body, "country")
      && (typeof body.country !== "string" || body.country.trim().length < 1 || body.country.trim().length > 100)) {
    throw new ApiError("INVALID_REQUEST", "Country must contain between 1 and 100 characters.");
  }

  const hasCurrentPassword = Object.hasOwn(body, "current_password");
  const hasNewPassword = Object.hasOwn(body, "password");
  if (hasCurrentPassword !== hasNewPassword) {
    throw new ApiError("INVALID_REQUEST", "Current and new passwords are both required to change your password.");
  }
  if (hasNewPassword) {
    if (typeof body.current_password !== "string" || body.current_password === "") {
      throw new ApiError("INVALID_REQUEST", "Enter your current password.");
    }
    if (
      typeof body.password !== "string"
      || body.password.length < 8
      || !/[A-Za-z]/.test(body.password)
      || !/\d/.test(body.password)
    ) {
      throw new ApiError("INVALID_REQUEST", "New password must contain at least eight characters, a letter, and a digit.");
    }
  }

  return body;
}

export function createProfileApi(apiClient) {
  if (!apiClient || typeof apiClient.request !== "function") {
    throw new TypeError("An API client with a request method is required.");
  }

  async function getMyProfile(token) {
    requireToken(token);
    const response = await apiClient.request("/users/me", { token });
    return { user: validateProfileUser(response.data?.user) };
  }

  async function updateMyProfile(fields, token) {
    requireToken(token);
    const body = validateUpdate(fields);
    const response = await apiClient.request("/users/me", {
      method: "PUT",
      token,
      body,
    });
    return { user: validateProfileUser(response.data?.user) };
  }

  async function getMyManagerProfile(token) {
    requireToken(token);
    const response = await apiClient.request("/users/me", { token });
    return { user: validateManagerProfileUser(response.data?.user) };
  }

  async function updateMyManagerProfile(fields, token) {
    requireToken(token);
    const body = validateManagerUpdate(fields);
    const response = await apiClient.request("/users/me", {
      method: "PUT",
      token,
      body,
    });
    const user = validateProfileUser(response.data?.user);
    if (user.role !== "Manager") {
      throw invalidResponse();
    }
    return { user };
  }

  return Object.freeze({
    getMyProfile,
    updateMyProfile,
    getMyManagerProfile,
    updateMyManagerProfile,
  });
}
