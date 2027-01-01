import { ApiError } from "./client.js";

const BOOKING_STATUSES = new Set(["Confirmed", "Cancelled"]);
const SCHEDULE_STATUSES = new Set(["Scheduled", "Cancelled"]);

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function hasText(value) {
  return typeof value === "string" && value.trim() !== "";
}

function positiveInteger(value) {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) {
    return value;
  }
  if (typeof value === "string" && /^[1-9]\d*$/.test(value)) {
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) ? parsed : null;
  }
  return null;
}

function nonNegativeAmount(value) {
  return (typeof value === "number" && Number.isFinite(value) && value >= 0)
    || (typeof value === "string" && /^(0|[1-9]\d*)(\.\d{1,2})?$/.test(value));
}

function invalidResponse() {
  return new ApiError(
    "INVALID_RESPONSE",
    "The service returned unexpected booking data. Please try again.",
  );
}

function requireToken(token) {
  if (!hasText(token)) {
    throw new ApiError("INVALID_REQUEST", "Sign in with a Customer account to continue.");
  }
}

function validateBooking(value) {
  if (
    !isRecord(value)
    || positiveInteger(value.id) === null
    || positiveInteger(value.schedule_id) === null
    || positiveInteger(value.participant_count) === null
    || !hasText(value.booking_reference)
    || !Array.isArray(value.participant_names)
    || value.participant_names.length !== Number(value.participant_count)
    || !value.participant_names.every(hasText)
    || !hasText(value.contact_phone)
    || !nonNegativeAmount(value.total_price)
    || !hasText(value.currency)
    || !BOOKING_STATUSES.has(value.status)
    || !hasText(value.start_datetime)
    || !hasText(value.end_datetime)
    || !hasText(value.meeting_point)
    || !SCHEDULE_STATUSES.has(value.schedule_status)
    || !hasText(value.tour_plan_title)
  ) {
    throw invalidResponse();
  }
  return value;
}

function validatePage(data) {
  const page = positiveInteger(data?.pagination?.page);
  const limit = positiveInteger(data?.pagination?.limit);
  const total = data?.pagination?.total;
  if (
    !isRecord(data)
    || !Array.isArray(data.items)
    || !isRecord(data.pagination)
    || page === null
    || limit === null
    || !(typeof total === "number" && Number.isSafeInteger(total) && total >= 0)
  ) {
    throw invalidResponse();
  }
  return {
    items: data.items.map(validateBooking),
    pagination: { page, limit, total },
  };
}

function validateIdentifier(id) {
  const bookingId = positiveInteger(id);
  if (bookingId === null) {
    throw new ApiError("INVALID_REQUEST", "Booking ID must be a positive identifier.");
  }
  return bookingId;
}

function validateCreateInput(input) {
  if (!isRecord(input)) {
    throw new ApiError("INVALID_REQUEST", "Booking details are required.");
  }
  const scheduleId = positiveInteger(input.schedule_id);
  const participantCount = positiveInteger(input.participant_count);
  if (scheduleId === null || participantCount === null) {
    throw new ApiError("INVALID_REQUEST", "Choose a schedule and enter a positive participant count.");
  }
  if (
    !Array.isArray(input.participant_names)
    || input.participant_names.length !== participantCount
    || !input.participant_names.every((name) => hasText(name))
  ) {
    throw new ApiError("INVALID_REQUEST", "Enter one name for each participant.");
  }
  if (!hasText(input.contact_phone) || input.contact_phone.trim().length > 50) {
    throw new ApiError("INVALID_REQUEST", "Contact phone must contain between 1 and 50 characters.");
  }

  return {
    schedule_id: scheduleId,
    participant_count: participantCount,
    participant_names: input.participant_names.map((name) => name.trim()),
    contact_phone: input.contact_phone.trim(),
  };
}

export function createBookingsApi(apiClient) {
  if (!apiClient || typeof apiClient.request !== "function") {
    throw new TypeError("An API client with a request method is required.");
  }

  async function createBooking(input, token) {
    requireToken(token);
    const body = validateCreateInput(input);
    const response = await apiClient.request("/bookings", {
      method: "POST",
      token,
      body,
    });
    return { booking: validateBooking(response.data?.booking) };
  }

  async function listBookings({ page = 1, limit = 20 } = {}, token) {
    requireToken(token);
    const pageNumber = positiveInteger(page);
    const pageLimit = positiveInteger(limit);
    if (pageNumber === null || pageLimit === null || pageLimit > 100) {
      throw new ApiError("INVALID_REQUEST", "Booking page and limit must be positive; limit cannot exceed 100.");
    }
    const response = await apiClient.request("/bookings", {
      token,
      query: { page: pageNumber, limit: pageLimit },
    });
    return validatePage(response.data);
  }

  async function getBooking(id, token) {
    requireToken(token);
    const bookingId = validateIdentifier(id);
    const response = await apiClient.request(`/bookings/${bookingId}`, { token });
    return { booking: validateBooking(response.data?.booking) };
  }

  async function cancelBooking(id, token) {
    requireToken(token);
    const bookingId = validateIdentifier(id);
    const response = await apiClient.request(`/bookings/${bookingId}/cancel`, {
      method: "PUT",
      token,
      body: {},
      acceptNoContent: true,
    });
    if (response === null) {
      return { booking: null };
    }

    const booking = validateBooking(response.data?.booking);
    if (booking.id !== bookingId || booking.status !== "Cancelled") {
      throw invalidResponse();
    }
    return { booking };
  }

  return Object.freeze({ cancelBooking, createBooking, listBookings, getBooking });
}
