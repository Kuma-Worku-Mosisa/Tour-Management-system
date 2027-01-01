import assert from "node:assert/strict";
import test from "node:test";
import { createBookingsApi } from "../js/api/bookings.js";

const booking = {
  id: 21,
  booking_reference: "BK-TEST-21",
  schedule_id: 14,
  participant_count: 2,
  participant_names: ["Guest One", "Guest Two"],
  contact_phone: "555-0100",
  total_price: "290.00",
  currency: "USD",
  status: "Confirmed",
  start_datetime: "2027-06-05 09:00:00",
  end_datetime: "2027-06-06 17:00:00",
  meeting_point: "Harbor entrance",
  schedule_status: "Scheduled",
  tour_plan_title: "Coastal Highlights",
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

test("creates a booking with only the source-verified fields and Customer bearer option", async () => {
  const client = createApiClient({ booking });
  const api = createBookingsApi(client);

  assert.deepEqual(await api.createBooking({
    schedule_id: 14,
    participant_count: 2,
    participant_names: [" Guest One ", "Guest Two"],
    contact_phone: " 555-0100 ",
    customer_id: 999,
  }, "synthetic-customer-token"), { booking });

  assert.deepEqual(client.calls, [{
    route: "/bookings",
    options: {
      method: "POST",
      token: "synthetic-customer-token",
      body: {
        schedule_id: 14,
        participant_count: 2,
        participant_names: ["Guest One", "Guest Two"],
        contact_phone: "555-0100",
      },
    },
  }]);
});

test("lists and retrieves only through the owner-scoped booking routes", async () => {
  const client = {
    calls: [],
    request: async function request(route, options) {
      this.calls.push({ route, options });
      return route === "/bookings"
        ? { data: { items: [booking], pagination: { page: 2, limit: 20, total: 25 } } }
        : { data: { booking } };
    },
  };
  const api = createBookingsApi(client);

  assert.deepEqual(await api.listBookings({ page: 2, limit: 20 }, "synthetic-token"), {
    items: [booking],
    pagination: { page: 2, limit: 20, total: 25 },
  });
  assert.deepEqual(await api.getBooking("21", "synthetic-token"), { booking });
  assert.deepEqual(client.calls, [
    { route: "/bookings", options: { token: "synthetic-token", query: { page: 2, limit: 20 } } },
    { route: "/bookings/21", options: { token: "synthetic-token" } },
  ]);
});

test("cancels a booking through the documented Customer cancellation route", async () => {
  const cancelledBooking = { ...booking, status: "Cancelled" };
  const client = {
    calls: [],
    request: async function request(route, options) {
      this.calls.push({ route, options });
      return { data: { booking: cancelledBooking } };
    },
  };
  const api = createBookingsApi(client);

  assert.deepEqual(await api.cancelBooking("21", "synthetic-token"), {
    booking: cancelledBooking,
  });
  assert.deepEqual(client.calls, [{
    route: "/bookings/21/cancel",
    options: {
      method: "PUT",
      token: "synthetic-token",
      body: {},
      acceptNoContent: true,
    },
  }]);

  const noContentApi = createBookingsApi({
    request: async () => null,
  });
  assert.deepEqual(await noContentApi.cancelBooking(21, "synthetic-token"), {
    booking: null,
  });
});

test("rejects malformed or incomplete booking requests before calling the API", async () => {
  const client = createApiClient({ booking });
  const api = createBookingsApi(client);

  await assert.rejects(api.createBooking({
    schedule_id: 14,
    participant_count: 2,
    participant_names: ["Only one"],
    contact_phone: "555-0100",
  }, "synthetic-token"), { code: "INVALID_REQUEST" });
  await assert.rejects(api.createBooking({
    schedule_id: 14,
    participant_count: 1,
    participant_names: ["Guest"],
    contact_phone: "555-0100",
  }, ""), { code: "INVALID_REQUEST" });
  await assert.rejects(api.getBooking("../21", "synthetic-token"), { code: "INVALID_REQUEST" });
  await assert.rejects(api.cancelBooking(0, "synthetic-token"), { code: "INVALID_REQUEST" });
  await assert.rejects(api.listBookings({ page: 1, limit: 101 }, "synthetic-token"), {
    code: "INVALID_REQUEST",
  });
  assert.equal(client.calls.length, 0);
});

test("rejects an unexpected booking envelope and invalid booking status", async () => {
  const missingBookingApi = createBookingsApi(createApiClient({}));
  await assert.rejects(
    missingBookingApi.createBooking({
      schedule_id: 14,
      participant_count: 2,
      participant_names: ["Guest One", "Guest Two"],
      contact_phone: "555-0100",
    }, "synthetic-token"),
    { code: "INVALID_RESPONSE" },
  );

  const invalidStatusApi = createBookingsApi(createApiClient({
    items: [{ ...booking, status: "Pending" }],
    pagination: { page: 1, limit: 20, total: 1 },
  }));
  await assert.rejects(invalidStatusApi.listBookings({}, "synthetic-token"), {
    code: "INVALID_RESPONSE",
  });
});
