import { ApiError } from "./client.js";

const PLACE_FILTERS = Object.freeze([
  "country",
  "city",
  "category",
  "keyword",
]);
const TOUR_FILTERS = Object.freeze([
  "keyword",
  "country",
  "city",
  "min_price",
  "max_price",
  "duration",
  "departure_from",
  "departure_to",
]);

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasIdentifier(value) {
  return (typeof value === "number" && Number.isInteger(value) && value > 0)
    || (typeof value === "string" && /^[1-9]\d*$/.test(value));
}

function hasText(value) {
  return typeof value === "string" && value.trim() !== "";
}

function isNonNegativePrice(value) {
  return (typeof value === "number" && Number.isFinite(value) && value >= 0)
    || (typeof value === "string" && /^(0|[1-9]\d*)(\.\d{1,2})?$/.test(value));
}

function parseInteger(value, minimum) {
  if (typeof value === "number" && Number.isInteger(value) && value >= minimum) {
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
    "The service returned unexpected discovery data. Please try again.",
  );
}

function requireToken(token) {
  if (typeof token !== "string" || token.trim() === "") {
    throw new ApiError("INVALID_REQUEST", "Sign in with a Customer account to browse.");
  }
}

function buildQuery(filters, allowedFilters) {
  const query = {};
  for (const field of allowedFilters) {
    const value = filters[field];
    if (value !== undefined && value !== null && String(value).trim() !== "") {
      query[field] = String(value).trim();
    }
  }
  if (filters.page !== undefined) {
    query.page = filters.page;
  }
  if (filters.limit !== undefined) {
    query.limit = filters.limit;
  }
  return query;
}

function validatePlace(place) {
  if (
    !isRecord(place)
    || !hasIdentifier(place.id)
    || !hasText(place.name)
    || !hasText(place.country)
    || !hasText(place.city)
    || !hasText(place.category)
  ) {
    throw invalidResponse();
  }
  for (const field of ["short_description", "description", "image_url"]) {
    if (
      Object.hasOwn(place, field)
      && place[field] !== null
      && typeof place[field] !== "string"
    ) {
      throw invalidResponse();
    }
  }
  return place;
}

function validateTour(tour) {
  if (
    !isRecord(tour)
    || !hasIdentifier(tour.id)
    || !hasText(tour.title)
    || !Number.isInteger(Number(tour.duration_days))
    || Number(tour.duration_days) < 1
    || !isNonNegativePrice(tour.price)
    || !hasText(tour.currency)
    || parseInteger(tour.max_participants, 1) === null
    || !["Draft", "Published"].includes(tour.status)
  ) {
    throw invalidResponse();
  }
  return tour;
}

function validatePublishedTour(tour) {
  const validatedTour = validateTour(tour);
  if (validatedTour.status !== "Published") {
    throw invalidResponse();
  }
  return validatedTour;
}

function validatePage(data, itemValidator) {
  const page = parseInteger(data?.pagination?.page, 1);
  const limit = parseInteger(data?.pagination?.limit, 1);
  const total = parseInteger(data?.pagination?.total, 0);
  if (
    !isRecord(data)
    || !Array.isArray(data.items)
    || !isRecord(data.pagination)
    || page === null
    || limit === null
    || total === null
  ) {
    throw invalidResponse();
  }
  return {
    items: data.items.map(itemValidator),
    pagination: { page, limit, total },
  };
}

function validateTourDetail(tour) {
  const validatedTour = validateTour(tour);
  if (!Array.isArray(validatedTour.places)) {
    throw invalidResponse();
  }
  for (const place of validatedTour.places) {
    validatePlace(place);
  }
  if (
    validatedTour.guide !== null
    && validatedTour.guide !== undefined
    && !isRecord(validatedTour.guide)
  ) {
    throw invalidResponse();
  }
  return validatedTour;
}

function validateSchedule(schedule) {
  if (
    !isRecord(schedule)
    || !hasIdentifier(schedule.id)
    || !hasText(schedule.start_datetime)
    || !hasText(schedule.end_datetime)
    || !hasText(schedule.meeting_point)
    || schedule.status !== "Scheduled"
    || !hasIdentifier(schedule.guide_id)
    || !hasText(schedule.guide_name)
    || parseInteger(schedule.total_seats, 1) === null
    || parseInteger(schedule.available_seats, 0) === null
    || parseInteger(schedule.available_seats, 0) > parseInteger(schedule.total_seats, 1)
  ) {
    throw invalidResponse();
  }
  return schedule;
}

function validateIdentifier(id, label) {
  if (!hasIdentifier(id)) {
    throw new ApiError("INVALID_REQUEST", `${label} must be a positive identifier.`);
  }
  return String(id);
}

export function createDiscoveryApi(apiClient) {
  if (!apiClient || typeof apiClient.request !== "function") {
    throw new TypeError("An API client with a request method is required.");
  }

  async function getPlaces(filters = {}, token) {
    requireToken(token);
    const response = await apiClient.request("/places", {
      token,
      query: buildQuery(filters, PLACE_FILTERS),
    });
    return validatePage(response.data, validatePlace);
  }

  async function getPlace(id, token) {
    requireToken(token);
    const placeId = validateIdentifier(id, "Place ID");
    const response = await apiClient.request(`/places/${placeId}`, { token });
    return { place: validatePlace(response.data?.place) };
  }

  async function getTours(filters = {}, token) {
    requireToken(token);
    const response = await apiClient.request("/tour-plans", {
      token,
      query: buildQuery(filters, TOUR_FILTERS),
    });
    return validatePage(response.data, validatePublishedTour);
  }

  async function getTour(id, token) {
    requireToken(token);
    const tourId = validateIdentifier(id, "Tour plan ID");
    const response = await apiClient.request(`/tour-plans/${tourId}`, { token });
    const tour = validateTourDetail(response.data?.tour_plan);
    if (tour.status !== "Published") {
      throw invalidResponse();
    }
    return { tour };
  }

  async function getTourSchedules(id, token) {
    requireToken(token);
    const tourId = validateIdentifier(id, "Tour plan ID");
    const response = await apiClient.request(`/tour-plans/${tourId}/schedules`, { token });
    if (!Array.isArray(response.data?.schedules)) {
      throw invalidResponse();
    }
    return { schedules: response.data.schedules.map(validateSchedule) };
  }

  return Object.freeze({
    getPlaces,
    getPlace,
    getTours,
    getTour,
    getTourSchedules,
  });
}
