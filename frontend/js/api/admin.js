import { ApiError } from "./client.js";

const ROLES = new Set(["Admin", "Manager", "Customer"]);
const USER_STATUSES = new Set(["Active", "Deactivated"]);
const PLAN_STATUSES = new Set(["Draft", "Published"]);
const SCHEDULE_STATUSES = new Set(["Scheduled", "Cancelled"]);
const PAGE_LIMIT = 100;

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasText(value) {
  return typeof value === "string" && value.trim() !== "";
}

function identifier(value) {
  if ((typeof value === "number" && Number.isSafeInteger(value) && value > 0)
      || (typeof value === "string" && /^[1-9]\d*$/.test(value))) {
    return String(value);
  }
  return null;
}

function integer(value, minimum = 0) {
  if (typeof value === "number" && Number.isSafeInteger(value) && value >= minimum) {
    return value;
  }
  if (typeof value === "string" && /^\d+$/.test(value)) {
    const parsed = Number(value);
    if (Number.isSafeInteger(parsed) && parsed >= minimum) {
      return parsed;
    }
  }
  return null;
}

function invalidResponse() {
  return new ApiError(
    "INVALID_RESPONSE",
    "The service returned unexpected Admin data. Please try again.",
  );
}

function requireToken(token) {
  if (!hasText(token)) {
    throw new ApiError("INVALID_REQUEST", "Sign in with an authorized Admin account.");
  }
}

function requireId(value, label) {
  const parsed = identifier(value);
  if (parsed === null) {
    throw new ApiError("INVALID_REQUEST", `${label} must be a positive identifier.`);
  }
  return parsed;
}

function validateUser(user) {
  if (
    !isRecord(user)
    || identifier(user.id) === null
    || !hasText(user.full_name)
    || !hasText(user.email)
    || !ROLES.has(user.role)
    || !USER_STATUSES.has(user.status)
    || !(user.phone === undefined || user.phone === null || typeof user.phone === "string")
    || !(user.country === undefined || user.country === null || typeof user.country === "string")
  ) {
    throw invalidResponse();
  }
  const result = {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    phone: user.phone ?? null,
    country: user.country ?? null,
    role: user.role,
    status: user.status,
  };
  for (const field of ["created_at", "updated_at"]) {
    if (Object.hasOwn(user, field)) {
      if (typeof user[field] !== "string") {
        throw invalidResponse();
      }
      result[field] = user[field];
    }
  }
  return Object.freeze(result);
}

function validatePage(data, itemValidator) {
  const page = integer(data?.pagination?.page, 1);
  const limit = integer(data?.pagination?.limit, 1);
  const total = integer(data?.pagination?.total, 0);
  if (!isRecord(data) || !Array.isArray(data.items)
      || !isRecord(data.pagination) || page === null || limit === null || total === null) {
    throw invalidResponse();
  }
  return {
    items: data.items.map(itemValidator),
    pagination: { page, limit, total },
  };
}

function validatePlan(plan) {
  if (
    !isRecord(plan)
    || identifier(plan.id) === null
    || !hasText(plan.title)
    || !PLAN_STATUSES.has(plan.status)
    || integer(plan.duration_days, 1) === null
    || !(
      (typeof plan.price === "number" && Number.isFinite(plan.price) && plan.price >= 0)
      || (typeof plan.price === "string" && /^(0|[1-9]\d*)(\.\d{1,2})?$/.test(plan.price))
    )
    || !hasText(plan.currency)
    || integer(plan.max_participants, 1) === null
  ) {
    throw invalidResponse();
  }
  return plan;
}

function validatePlace(place) {
  if (
    !isRecord(place)
    || identifier(place.id) === null
    || !hasText(place.name)
    || !hasText(place.country)
    || !hasText(place.city)
    || !hasText(place.category)
  ) {
    throw invalidResponse();
  }
  for (const field of ["short_description", "description", "image_url"]) {
    if (Object.hasOwn(place, field) && place[field] !== null && typeof place[field] !== "string") {
      throw invalidResponse();
    }
  }
  return place;
}

function validatePlaceFields(fields, partial = false) {
  if (!isRecord(fields)) {
    throw new ApiError("INVALID_REQUEST", "Place information is required.");
  }
  const allowed = new Set([
    "name",
    "country",
    "city",
    "category",
    "short_description",
    "description",
    "image_url",
  ]);
  for (const key of Object.keys(fields)) {
    if (!allowed.has(key)) {
      throw new ApiError("INVALID_REQUEST", "Place contains an unsupported field.");
    }
  }
  if (Object.keys(fields).length === 0) {
    throw new ApiError("INVALID_REQUEST", "Provide at least one place change.");
  }
  const required = ["name", "country", "city", "category"];
  const maxima = {
    name: 150,
    country: 100,
    city: 100,
    category: 100,
    short_description: 500,
    description: 10000,
    image_url: 1000,
  };
  if (!partial && required.some((key) => !hasText(fields[key]))) {
    throw new ApiError("INVALID_REQUEST", "Name, country, city, and category are required.");
  }
  const body = {};
  for (const [key, value] of Object.entries(fields)) {
    if (required.includes(key) && !hasText(value)) {
      throw new ApiError("INVALID_REQUEST", `${key.replace(/_/g, " ")} is required.`);
    }
    if (value !== null && typeof value !== "string") {
      throw new ApiError("INVALID_REQUEST", `${key.replace(/_/g, " ")} must be text.`);
    }
    if (typeof value === "string" && value.trim().length > maxima[key]) {
      throw new ApiError("INVALID_REQUEST", `${key.replace(/_/g, " ")} must not exceed ${maxima[key]} characters.`);
    }
    body[key] = typeof value === "string" ? value.trim() || (required.includes(key) ? "" : null) : value;
  }
  return body;
}

function validateScheduleBody(fields, updating = false) {
  if (!isRecord(fields)) {
    throw new ApiError("INVALID_REQUEST", "Schedule information is required.");
  }
  const allowed = new Set([
    "start_datetime",
    "end_datetime",
    "meeting_point",
    "total_seats",
    ...(!updating ? ["guide_id"] : []),
  ]);
  for (const key of Object.keys(fields)) {
    if (!allowed.has(key)) {
      throw new ApiError("INVALID_REQUEST", "Schedule contains an unsupported field.");
    }
  }
  if (Object.hasOwn(fields, "start_datetime") !== Object.hasOwn(fields, "end_datetime")) {
    throw new ApiError("INVALID_REQUEST", "Start and end date/time must be provided together.");
  }
  if (!updating && (!hasText(fields.start_datetime) || !hasText(fields.end_datetime)
      || !hasText(fields.meeting_point))) {
    throw new ApiError("INVALID_REQUEST", "Start, end, and meeting point are required.");
  }
  if (!updating && identifier(fields.guide_id) === null) {
    throw new ApiError("INVALID_REQUEST", "Select an active Manager as the schedule guide.");
  }
  if (Object.hasOwn(fields, "meeting_point")
      && (!hasText(fields.meeting_point) || fields.meeting_point.trim().length > 255)) {
    throw new ApiError("INVALID_REQUEST", "Meeting point must contain between 1 and 255 characters.");
  }
  if (Object.hasOwn(fields, "total_seats") && integer(fields.total_seats, 1) === null) {
    throw new ApiError("INVALID_REQUEST", "Total seats must be a positive whole number.");
  }
  if (Object.hasOwn(fields, "guide_id") && identifier(fields.guide_id) === null) {
    throw new ApiError("INVALID_REQUEST", "Select an active Manager as the guide.");
  }
  if (updating && Object.keys(fields).length === 0) {
    throw new ApiError("INVALID_REQUEST", "Provide at least one schedule change.");
  }
  return { ...fields };
}

function validateSchedule(schedule) {
  if (
    !isRecord(schedule)
    || identifier(schedule.id) === null
    || identifier(schedule.tour_plan_id) === null
    || identifier(schedule.guide_id) === null
    || !hasText(schedule.start_datetime)
    || !hasText(schedule.end_datetime)
    || !hasText(schedule.meeting_point)
    || !SCHEDULE_STATUSES.has(schedule.status)
    || integer(schedule.total_seats, 1) === null
    || integer(schedule.available_seats, 0) === null
  ) {
    throw invalidResponse();
  }
  return schedule;
}

function validateParticipantResult(data) {
  if (
    !isRecord(data)
    || !isRecord(data.schedule)
    || identifier(data.schedule.id) === null
    || !hasText(data.schedule.status)
    || integer(data.schedule.total_seats, 1) === null
    || integer(data.schedule.total_confirmed_participants, 0) === null
    || integer(data.schedule.remaining_seats, 0) === null
    || !Array.isArray(data.participants)
    || !isRecord(data.pagination)
  ) {
    throw invalidResponse();
  }
  const page = integer(data.pagination.page, 1);
  const limit = integer(data.pagination.limit, 1);
  const total = integer(data.pagination.total, 0);
  if (page === null || limit === null || total === null) {
    throw invalidResponse();
  }
  for (const participant of data.participants) {
    if (
      !isRecord(participant)
      || !hasText(participant.booking_reference)
      || !Array.isArray(participant.participant_names)
      || participant.participant_names.some((name) => !hasText(name))
      || !(participant.contact_phone === null || typeof participant.contact_phone === "string")
      || integer(participant.participant_count, 1) === null
      || !hasText(participant.status)
    ) {
      throw invalidResponse();
    }
  }
  return {
    schedule: data.schedule,
    participants: data.participants,
    pagination: { page, limit, total },
  };
}

export function createAdminApi(apiClient, { planApi, discoveryApi }) {
  if (!apiClient || typeof apiClient.request !== "function") {
    throw new TypeError("An API client with a request method is required.");
  }
  for (const [api, methods] of [
    [planApi, ["listPlans", "getPlan", "createPlan", "updatePlan", "deletePlan"]],
    [discoveryApi, ["getPlaces", "getPlace"]],
  ]) {
    if (!api || methods.some((method) => typeof api[method] !== "function")) {
      throw new TypeError("Admin API dependencies must provide the existing plan, discovery, and participant operations.");
    }
  }

  async function listUsers({ search = "", role = "" } = {}, token) {
    requireToken(token);
    if (typeof search !== "string" || (role !== "" && !ROLES.has(role))) {
      throw new ApiError("INVALID_REQUEST", "User search or role filter is invalid.");
    }
    const response = await apiClient.request("/users", {
      token,
      query: {
        ...(search.trim() ? { search: search.trim() } : {}),
        ...(role ? { role } : {}),
      },
    });
    if (!Array.isArray(response.data?.users)) {
      throw invalidResponse();
    }
    return response.data.users.map(validateUser);
  }

  async function updateUser(id, fields, token) {
    requireToken(token);
    const userId = requireId(id, "User ID");
    if (!isRecord(fields)) {
      throw new ApiError("INVALID_REQUEST", "User changes are required.");
    }
    const body = {};
    for (const [key, value] of Object.entries(fields)) {
      if (key === "role" && ROLES.has(value)) {
        body.role = value;
      } else if (key === "status" && USER_STATUSES.has(value)) {
        body.status = value;
      } else {
        throw new ApiError("INVALID_REQUEST", "Only the supported user role and account status can be changed.");
      }
    }
    if (Object.keys(body).length === 0) {
      throw new ApiError("INVALID_REQUEST", "Choose a role or account status change.");
    }
    const response = await apiClient.request(`/users/${userId}`, {
      method: "PUT",
      token,
      body,
    });
    return { user: validateUser(response.data?.user) };
  }

  async function listPlans(filters = {}, token) {
    requireToken(token);
    const page = integer(filters.page ?? 1, 1);
    const limit = integer(filters.limit ?? 20, 1);
    if (page === null || limit === null || limit > PAGE_LIMIT) {
      throw new ApiError("INVALID_REQUEST", "Page and limit must be within the supported range.");
    }
    const allowed = [
      "keyword",
      "country",
      "city",
      "min_price",
      "max_price",
      "duration",
      "departure_from",
      "departure_to",
      "status",
    ];
    const query = { page, limit };
    for (const key of allowed) {
      const value = filters[key];
      if (value === undefined || value === null || String(value).trim() === "") {
        continue;
      }
      if (key === "status" && !PLAN_STATUSES.has(value)) {
        throw new ApiError("INVALID_REQUEST", "Plan status must be Draft or Published.");
      }
      query[key] = String(value).trim();
    }
    const response = await apiClient.request("/tour-plans", { token, query });
    return validatePage(response.data, validatePlan);
  }

  async function listPlaces(filters = {}, token) {
    requireToken(token);
    return discoveryApi.getPlaces(filters, token);
  }

  async function getPlace(id, token) {
    requireToken(token);
    return discoveryApi.getPlace(id, token);
  }

  async function uploadPlaceImage(file, token) {
    requireToken(token);
    if (!(typeof File !== "undefined" && file instanceof File)) {
      throw new ApiError("INVALID_REQUEST", "Choose an image file to upload.");
    }
    const body = new FormData();
    body.append("image", file);
    const response = await apiClient.request("/places/images", {
      method: "POST",
      token,
      body,
    });
    if (!hasText(response.data?.image_url)) {
      throw invalidResponse();
    }
    return { image_url: response.data.image_url };
  }

  async function createPlace(fields, token) {
    requireToken(token);
    const body = validatePlaceFields(fields);
    const response = await apiClient.request("/places", {
      method: "POST",
      token,
      body,
    });
    return { place: validatePlace(response.data?.place) };
  }

  async function updatePlace(id, fields, token) {
    requireToken(token);
    const placeId = requireId(id, "Place ID");
    const body = validatePlaceFields(fields, true);
    const response = await apiClient.request(`/places/${placeId}`, {
      method: "PUT",
      token,
      body,
    });
    return { place: validatePlace(response.data?.place) };
  }

  async function deletePlace(id, token) {
    requireToken(token);
    const placeId = requireId(id, "Place ID");
    await apiClient.request(`/places/${placeId}`, { method: "DELETE", token });
  }

  async function createSchedule(planId, fields, token) {
    requireToken(token);
    const id = requireId(planId, "Tour plan ID");
    const body = validateScheduleBody(fields);
    const response = await apiClient.request(`/tour-plans/${id}/schedules`, {
      method: "POST",
      token,
      body,
    });
    return { schedule: validateSchedule(response.data?.schedule) };
  }

  async function updateSchedule(id, fields, token) {
    requireToken(token);
    const scheduleId = requireId(id, "Schedule ID");
    const body = validateScheduleBody(fields, true);
    const response = await apiClient.request(`/schedules/${scheduleId}`, {
      method: "PUT",
      token,
      body,
    });
    return { schedule: validateSchedule(response.data?.schedule) };
  }

  async function assignGuide(scheduleId, guideId, token) {
    requireToken(token);
    const id = requireId(scheduleId, "Schedule ID");
    const guide = requireId(guideId, "Guide ID");
    const numericGuideId = Number(guide);
    if (!Number.isSafeInteger(numericGuideId)) {
      throw new ApiError("INVALID_REQUEST", "Guide ID must be a positive safe identifier.");
    }
    const response = await apiClient.request(`/schedules/${id}/guide`, {
      method: "PUT",
      token,
      body: { guide_id: numericGuideId },
    });
    return { schedule: validateSchedule(response.data?.schedule) };
  }

  async function getParticipants(scheduleId, { page = 1, limit = 20 } = {}, token) {
    requireToken(token);
    const id = requireId(scheduleId, "Schedule ID");
    if (integer(page, 1) === null || integer(limit, 1) === null || limit > PAGE_LIMIT) {
      throw new ApiError("INVALID_REQUEST", "Page and limit must be within the supported range.");
    }
    const response = await apiClient.request(`/schedules/${id}/participants`, {
      token,
      query: { page, limit },
    });
    return validateParticipantResult(response.data);
  }

  return Object.freeze({
    listUsers,
    updateUser,
    listPlaces,
    getPlace,
    uploadPlaceImage,
    createPlace,
    updatePlace,
    deletePlace,
    listPlans,
    getPlan: (id, token) => planApi.getPlan(id, token),
    createPlan: (fields, token) => planApi.createPlan(fields, token),
    updatePlan: (id, fields, token) => planApi.updatePlan(id, fields, token),
    deletePlan: (id, token) => planApi.deletePlan(id, token),
    listPlanSchedules: (id, token) => planApi.listPlanSchedules(id, token),
    getParticipants,
    createSchedule,
    updateSchedule,
    assignGuide,
  });
}
