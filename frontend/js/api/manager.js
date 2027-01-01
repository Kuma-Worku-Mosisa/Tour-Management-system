import { ApiError } from "./client.js";

const PLAN_STATUSES = new Set(["Draft", "Published"]);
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
    "The service returned unexpected Manager data. Please try again.",
  );
}

function requireToken(token) {
  if (!hasText(token)) {
    throw new ApiError("INVALID_REQUEST", "Sign in with an authorized Manager account.");
  }
}

function requireIdentifier(value, label) {
  const parsed = identifier(value);
  if (parsed === null) {
    throw new ApiError("INVALID_REQUEST", `${label} must be a positive identifier.`);
  }
  return parsed;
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
  return place;
}

function validateSchedule(schedule) {
  if (
    !isRecord(schedule)
    || identifier(schedule.id) === null
    || !hasText(schedule.start_datetime)
    || !hasText(schedule.end_datetime)
    || !hasText(schedule.meeting_point)
    || !hasText(schedule.status)
    || integer(schedule.total_seats, 1) === null
    || identifier(schedule.guide_id) === null
  ) {
    throw invalidResponse();
  }
  for (const field of ["available_seats", "total_confirmed_participants", "remaining_seats"]) {
    if (Object.hasOwn(schedule, field) && integer(schedule[field], 0) === null) {
      throw invalidResponse();
    }
  }
  if (Object.hasOwn(schedule, "tour_plan_id") && identifier(schedule.tour_plan_id) === null) {
    throw invalidResponse();
  }
  return schedule;
}

function validatePage(data, itemValidator) {
  if (
    !isRecord(data)
    || !Array.isArray(data.items)
    || !isRecord(data.pagination)
    || integer(data.pagination.page, 1) === null
    || integer(data.pagination.limit, 1) === null
    || integer(data.pagination.total, 0) === null
  ) {
    throw invalidResponse();
  }
  return {
    items: data.items.map(itemValidator),
    pagination: {
      page: integer(data.pagination.page, 1),
      limit: integer(data.pagination.limit, 1),
      total: integer(data.pagination.total, 0),
    },
  };
}

function validatePlanDetail(plan) {
  validatePlan(plan);
  if (
    identifier(plan.owner_id) === null
    || !Array.isArray(plan.places)
    || !Array.isArray(plan.schedules)
  ) {
    throw invalidResponse();
  }
  plan.places.forEach((place) => {
    validatePlace(place);
    if (integer(place.visit_order, 1) === null) {
      throw invalidResponse();
    }
  });
  plan.schedules.forEach(validateSchedule);
  return plan;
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
    || integer(data.pagination.page, 1) === null
    || integer(data.pagination.limit, 1) === null
    || integer(data.pagination.total, 0) === null
  ) {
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
    pagination: {
      page: integer(data.pagination.page, 1),
      limit: integer(data.pagination.limit, 1),
      total: integer(data.pagination.total, 0),
    },
  };
}

function validatePlanBody(fields, partial = false) {
  if (!isRecord(fields)) {
    throw new ApiError("INVALID_REQUEST", "Tour plan information is required.");
  }
  const allowed = new Set([
    "title",
    "description",
    "itinerary_summary",
    "duration_days",
    "price",
    "currency",
    "max_participants",
    "inclusions",
    "status",
    "places",
  ]);
  for (const key of Object.keys(fields)) {
    if (!allowed.has(key)) {
      throw new ApiError("INVALID_REQUEST", "Tour plan contains an unsupported field.");
    }
  }
  if (Object.hasOwn(fields, "title")
      && (typeof fields.title !== "string" || fields.title.trim().length < 1 || fields.title.trim().length > 200)) {
    throw new ApiError("INVALID_REQUEST", "Title must contain between 1 and 200 characters.");
  }
  for (const key of ["description", "itinerary_summary"]) {
    if (Object.hasOwn(fields, key)
        && fields[key] !== null
        && (typeof fields[key] !== "string" || fields[key].trim().length > 10000)) {
      throw new ApiError("INVALID_REQUEST", `${key === "description" ? "Description" : "Itinerary summary"} must be at most 10000 characters.`);
    }
  }
  if (Object.hasOwn(fields, "duration_days") && integer(fields.duration_days, 1) === null) {
    throw new ApiError("INVALID_REQUEST", "Duration must be a positive whole number of days.");
  }
  if (Object.hasOwn(fields, "price")
      && !(
        (typeof fields.price === "number" && Number.isFinite(fields.price) && fields.price >= 0)
        || (typeof fields.price === "string" && /^(0|[1-9]\d*)(\.\d{1,2})?$/.test(fields.price))
      )) {
    throw new ApiError("INVALID_REQUEST", "Price must be a non-negative amount with up to two decimal places.");
  }
  if (Object.hasOwn(fields, "currency")
      && (typeof fields.currency !== "string" || fields.currency.trim().length !== 3)) {
    throw new ApiError("INVALID_REQUEST", "Currency must contain exactly three characters.");
  }
  if (Object.hasOwn(fields, "max_participants") && integer(fields.max_participants, 1) === null) {
    throw new ApiError("INVALID_REQUEST", "Maximum participants must be a positive whole number.");
  }
  if (Object.hasOwn(fields, "status") && !PLAN_STATUSES.has(fields.status)) {
    throw new ApiError("INVALID_REQUEST", "Status must be Draft or Published.");
  }
  if (Object.hasOwn(fields, "inclusions")
      && fields.inclusions !== null
      && (!Array.isArray(fields.inclusions) || fields.inclusions.some((item) => typeof item !== "string"))) {
    throw new ApiError("INVALID_REQUEST", "Inclusions must be a list of text values or empty.");
  }
  if (Object.hasOwn(fields, "places")) {
    if (!Array.isArray(fields.places)) {
      throw new ApiError("INVALID_REQUEST", "Ordered places must be provided as a list.");
    }
    const placeIds = fields.places.map((place) => {
      if (!isRecord(place) || identifier(place.id) === null) {
        throw new ApiError("INVALID_REQUEST", "Each ordered place must have a valid place identifier.");
      }
      return String(place.id);
    });
    if (
      placeIds.length === 0
      || new Set(placeIds).size !== placeIds.length
    ) {
      throw new ApiError("INVALID_REQUEST", "Select one or more unique ordered places.");
    }
  }
  if (!partial) {
    for (const field of ["title", "duration_days", "price", "currency", "max_participants", "status", "places"]) {
      if (!Object.hasOwn(fields, field)) {
        throw new ApiError("INVALID_REQUEST", "Complete all required tour plan fields and select at least one place.");
      }
    }
  }
  if (Object.keys(fields).length === 0) {
    throw new ApiError("INVALID_REQUEST", "Provide at least one tour plan change.");
  }
  return { ...fields };
}

function validateScheduleBody(fields, updating = false) {
  if (!isRecord(fields)) {
    throw new ApiError("INVALID_REQUEST", "Schedule information is required.");
  }
  const allowed = new Set(["start_datetime", "end_datetime", "meeting_point", "total_seats"]);
  for (const key of Object.keys(fields)) {
    if (!allowed.has(key)) {
      throw new ApiError("INVALID_REQUEST", "Schedule contains an unsupported field.");
    }
  }
  if (Object.hasOwn(fields, "start_datetime") !== Object.hasOwn(fields, "end_datetime")) {
    throw new ApiError("INVALID_REQUEST", "Start and end date/time must be provided together.");
  }
  for (const field of ["start_datetime", "end_datetime"]) {
    if (Object.hasOwn(fields, field) && !hasText(fields[field])) {
      throw new ApiError("INVALID_REQUEST", "Start and end date/time are required.");
    }
  }
  if (Object.hasOwn(fields, "meeting_point")
      && (typeof fields.meeting_point !== "string" || fields.meeting_point.trim().length < 1 || fields.meeting_point.trim().length > 255)) {
    throw new ApiError("INVALID_REQUEST", "Meeting point must contain between 1 and 255 characters.");
  }
  if (Object.hasOwn(fields, "total_seats") && integer(fields.total_seats, 1) === null) {
    throw new ApiError("INVALID_REQUEST", "Total seats must be a positive whole number.");
  }
  if (!updating && (!hasText(fields.start_datetime) || !hasText(fields.end_datetime) || !hasText(fields.meeting_point))) {
    throw new ApiError("INVALID_REQUEST", "Start, end, and meeting point are required.");
  }
  if (updating && Object.keys(fields).length === 0) {
    throw new ApiError("INVALID_REQUEST", "Provide at least one schedule change.");
  }
  return { ...fields };
}

export function createManagerApi(apiClient) {
  if (!apiClient || typeof apiClient.request !== "function") {
    throw new TypeError("An API client with a request method is required.");
  }

  async function listPlans({ page = 1, limit = 20, status } = {}, token) {
    requireToken(token);
    if (integer(page, 1) === null || integer(limit, 1) === null || limit > PAGE_LIMIT) {
      throw new ApiError("INVALID_REQUEST", "Page and limit must be within the supported range.");
    }
    if (status !== undefined && status !== "" && !PLAN_STATUSES.has(status)) {
      throw new ApiError("INVALID_REQUEST", "Plan status filter must be Draft or Published.");
    }
    const response = await apiClient.request("/tour-plans", {
      token,
      query: { page, limit, ...(status ? { status } : {}) },
    });
    return validatePage(response.data, validatePlan);
  }

  async function getPlan(id, token) {
    requireToken(token);
    const planId = requireIdentifier(id, "Tour plan ID");
    const response = await apiClient.request(`/tour-plans/${planId}`, { token });
    return { tourPlan: validatePlanDetail(response.data?.tour_plan) };
  }

  async function createPlan(fields, token) {
    requireToken(token);
    const body = validatePlanBody(fields);
    const response = await apiClient.request("/tour-plans", {
      method: "POST",
      token,
      body,
    });
    return { tourPlan: validatePlanDetail(response.data?.tour_plan) };
  }

  async function updatePlan(id, fields, token) {
    requireToken(token);
    const planId = requireIdentifier(id, "Tour plan ID");
    const body = validatePlanBody(fields, true);
    const response = await apiClient.request(`/tour-plans/${planId}`, {
      method: "PUT",
      token,
      body,
    });
    return { tourPlan: validatePlanDetail(response.data?.tour_plan) };
  }

  async function deletePlan(id, token) {
    requireToken(token);
    const planId = requireIdentifier(id, "Tour plan ID");
    await apiClient.request(`/tour-plans/${planId}`, { method: "DELETE", token });
  }

  async function listPlanSchedules(planId, token) {
    requireToken(token);
    const id = requireIdentifier(planId, "Tour plan ID");
    const response = await apiClient.request(`/tour-plans/${id}/schedules`, { token });
    if (!Array.isArray(response.data?.schedules)) {
      throw invalidResponse();
    }
    return response.data.schedules.map(validateSchedule);
  }

  async function createSchedule(planId, fields, token) {
    requireToken(token);
    const id = requireIdentifier(planId, "Tour plan ID");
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
    const scheduleId = requireIdentifier(id, "Schedule ID");
    const body = validateScheduleBody(fields, true);
    const response = await apiClient.request(`/schedules/${scheduleId}`, {
      method: "PUT",
      token,
      body,
    });
    return { schedule: validateSchedule(response.data?.schedule) };
  }

  async function listMyAssignedSchedules(token) {
    requireToken(token);
    const response = await apiClient.request("/guides/me/schedules", { token });
    if (!Array.isArray(response.data?.schedules)) {
      throw invalidResponse();
    }
    return response.data.schedules.map((schedule) => {
      validateSchedule(schedule);
      if (identifier(schedule.tour_plan_id) === null || !hasText(schedule.tour_plan_title)) {
        throw invalidResponse();
      }
      return schedule;
    });
  }

  async function listParticipants(scheduleId, { page = 1, limit = 20 } = {}, token) {
    requireToken(token);
    const id = requireIdentifier(scheduleId, "Schedule ID");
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
    listPlans,
    getPlan,
    createPlan,
    updatePlan,
    deletePlan,
    listPlanSchedules,
    createSchedule,
    updateSchedule,
    listMyAssignedSchedules,
    listParticipants,
  });
}
