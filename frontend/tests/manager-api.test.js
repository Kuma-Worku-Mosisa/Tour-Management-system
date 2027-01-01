import assert from "node:assert/strict";
import test from "node:test";
import { ApiError } from "../js/api/client.js";
import { createManagerApi } from "../js/api/manager.js";

const plan = {
  id: 21,
  owner_id: 8,
  title: "Coastal walk",
  description: null,
  itinerary_summary: "A guided coastal walk",
  duration_days: 1,
  price: "125.00",
  currency: "USD",
  max_participants: 12,
  inclusions: ["Guide"],
  status: "Draft",
  places: [{
    id: 4,
    name: "Harbor",
    city: "Bay City",
    country: "Testland",
    category: "Coast",
    visit_order: 1,
  }],
  schedules: [],
};

const schedule = {
  id: 31,
  tour_plan_id: 21,
  guide_id: 8,
  start_datetime: "2030-06-01 09:00:00",
  end_datetime: "2030-06-01 13:00:00",
  meeting_point: "Harbor entrance",
  total_seats: 12,
  available_seats: 12,
  status: "Scheduled",
};

function createApiClient(responseForRoute = () => ({})) {
  const calls = [];
  return {
    calls,
    request: async (route, options) => {
      calls.push({ route, options });
      return { data: responseForRoute(route, options) };
    },
  };
}

test("lists the authenticated Manager's plans using supported pagination and status filters", async () => {
  const client = createApiClient(() => ({
    items: [plan],
    pagination: { page: 2, limit: 20, total: 25 },
  }));
  const api = createManagerApi(client);

  const result = await api.listPlans({ page: 2, limit: 20, status: "Draft" }, "synthetic-token");

  assert.equal(result.items[0].title, "Coastal walk");
  assert.deepEqual(client.calls, [{
    route: "/tour-plans",
    options: {
      token: "synthetic-token",
      query: { page: 2, limit: 20, status: "Draft" },
    },
  }]);
});

test("uses source-supported plan detail and ordered place response fields", async () => {
  const client = createApiClient(() => ({ tour_plan: plan }));
  const api = createManagerApi(client);

  const result = await api.getPlan(21, "synthetic-token");

  assert.equal(result.tourPlan.owner_id, 8);
  assert.equal(result.tourPlan.places[0].visit_order, 1);
  assert.deepEqual(client.calls[0], {
    route: "/tour-plans/21",
    options: { token: "synthetic-token" },
  });
});

test("creates and updates plans without adding unsupported or Admin-only fields", async () => {
  const client = createApiClient(() => ({ tour_plan: plan }));
  const api = createManagerApi(client);
  const body = {
    title: "Coastal walk",
    duration_days: 1,
    price: "125.00",
    currency: "USD",
    max_participants: 12,
    status: "Draft",
    places: [{ id: 4, visit_order: 1 }],
  };

  await api.createPlan(body, "synthetic-token");
  await api.updatePlan(21, body, "synthetic-token");

  assert.equal(client.calls[0].route, "/tour-plans");
  assert.equal(client.calls[0].options.method, "POST");
  assert.deepEqual(client.calls[0].options.body, body);
  assert.equal(client.calls[1].route, "/tour-plans/21");
  assert.equal(client.calls[1].options.method, "PUT");
  assert.equal(Object.hasOwn(client.calls[1].options.body, "guide_id"), false);
});

test("loads owned and assigned schedule endpoints and sends participant pagination", async () => {
  const client = createApiClient((route) => {
    if (route === "/tour-plans/21/schedules") {
      return { schedules: [schedule] };
    }
    if (route === "/guides/me/schedules") {
      return { schedules: [{ ...schedule, tour_plan_title: "Coastal walk" }] };
    }
    if (route === "/schedules/31/participants") {
      return {
        schedule: {
          id: 31,
          status: "Scheduled",
          total_seats: 12,
          total_confirmed_participants: 3,
          remaining_seats: 9,
        },
        participants: [{
          booking_reference: "G9-REF-001",
          participant_names: ["Participant One"],
          contact_phone: "555-0100",
          participant_count: 1,
          status: "Confirmed",
        }],
        pagination: { page: 2, limit: 20, total: 25 },
      };
    }
    return {};
  });
  const api = createManagerApi(client);

  assert.equal((await api.listPlanSchedules(21, "synthetic-token"))[0].id, 31);
  assert.equal((await api.listMyAssignedSchedules("synthetic-token"))[0].tour_plan_title, "Coastal walk");
  const result = await api.listParticipants(31, { page: 2, limit: 20 }, "synthetic-token");

  assert.equal(result.schedule.remaining_seats, 9);
  assert.equal(result.participants[0].booking_reference, "G9-REF-001");
  assert.deepEqual(client.calls[2], {
    route: "/schedules/31/participants",
    options: {
      token: "synthetic-token",
      query: { page: 2, limit: 20 },
    },
  });
});

test("creates and updates schedules without exposing guide assignment or cancellation", async () => {
  const client = createApiClient(() => ({ schedule }));
  const api = createManagerApi(client);
  const body = {
    start_datetime: "2030-06-01 09:00:00",
    end_datetime: "2030-06-01 13:00:00",
    meeting_point: "Harbor entrance",
    total_seats: 12,
  };

  await api.createSchedule(21, body, "synthetic-token");
  await api.updateSchedule(31, body, "synthetic-token");

  assert.equal(client.calls[0].route, "/tour-plans/21/schedules");
  assert.equal(client.calls[0].options.method, "POST");
  assert.equal(client.calls[1].route, "/schedules/31");
  assert.equal(client.calls[1].options.method, "PUT");
  assert.equal(Object.hasOwn(client.calls[0].options.body, "guide_id"), false);
  assert.equal(client.calls.some(({ route, options }) => (
    route.endsWith("/guide") || options.method === "DELETE"
  )), false);
});

test("rejects malformed or out-of-range request data before sending it", async () => {
  const client = createApiClient();
  const api = createManagerApi(client);

  await assert.rejects(api.listPlans({ page: 1, limit: 101 }, "synthetic-token"), {
    code: "INVALID_REQUEST",
  });
  await assert.rejects(api.createPlan({
    title: "No places",
    duration_days: 1,
    price: "25.00",
    currency: "USD",
    max_participants: 4,
    status: "Draft",
    places: [],
  }, "synthetic-token"), { code: "INVALID_REQUEST" });
  await assert.rejects(api.updateSchedule(31, {
    start_datetime: "2030-06-01 09:00:00",
  }, "synthetic-token"), { code: "INVALID_REQUEST" });
  assert.equal(client.calls.length, 0);
});

test("preserves backend permission errors instead of hiding them", async () => {
  const forbidden = new ApiError("FORBIDDEN", "Your account is not permitted to perform this action.", {
    status: 403,
  });
  const api = createManagerApi({
    request: async () => {
      throw forbidden;
    },
  });

  await assert.rejects(api.getPlan(21, "synthetic-token"), (error) => error === forbidden);
});
