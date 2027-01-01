import assert from "node:assert/strict";
import test from "node:test";
import { ApiError } from "../js/api/client.js";
import { createAdminApi } from "../js/api/admin.js";

const user = {
  id: 7,
  full_name: "Admin Test",
  email: "admin@example.test",
  phone: null,
  country: null,
  role: "Admin",
  status: "Active",
  created_at: "2030-01-01 10:00:00",
  updated_at: "2030-01-02 10:00:00",
};
const place = {
  id: 4,
  name: "Harbor",
  country: "Testland",
  city: "Bay City",
  category: "Coast",
  short_description: "Harbor view",
  description: null,
  image_url: null,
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
const planApi = {
  async listPlans() {},
  async getPlan() {},
  async createPlan() {},
  async updatePlan() {},
  async deletePlan() {},
};
const discoveryApi = {
  async getPlaces() {},
  async getPlace() {},
};
function createClient(responseForRoute = () => ({})) {
  const calls = [];
  return {
    calls,
    request: async (route, options) => {
      calls.push({ route, options });
      return { data: responseForRoute(route, options) };
    },
  };
}

function createApi(client, dependencies = {}) {
  return createAdminApi(client, {
    planApi,
    discoveryApi,
    ...dependencies,
  });
}

test("lists users using the supported search and role filters and returns safe fields only", async () => {
  const client = createClient(() => ({
    users: [{ ...user, password_hash: "must-not-be-returned", token: "must-not-be-returned" }],
  }));
  const api = createApi(client);

  const result = await api.listUsers({ search: " Admin ", role: "Admin" }, "synthetic-token");

  assert.deepEqual(client.calls, [{
    route: "/users",
    options: {
      token: "synthetic-token",
      query: { search: "Admin", role: "Admin" },
    },
  }]);
  assert.deepEqual(result[0], {
    id: 7,
    full_name: "Admin Test",
    email: "admin@example.test",
    phone: null,
    country: null,
    role: "Admin",
    status: "Active",
    created_at: "2030-01-01 10:00:00",
    updated_at: "2030-01-02 10:00:00",
  });
  assert.equal(Object.hasOwn(result[0], "password_hash"), false);
  assert.equal(Object.hasOwn(result[0], "token"), false);
});

test("accepts users with omitted optional contact and created-date fields", async () => {
  const optionalUser = { ...user };
  delete optionalUser.phone;
  delete optionalUser.country;
  delete optionalUser.created_at;
  const api = createApi(createClient(() => ({ users: [optionalUser] })));

  const [result] = await api.listUsers({}, "synthetic-token");

  assert.equal(result.phone, null);
  assert.equal(result.country, null);
  assert.equal(Object.hasOwn(result, "created_at"), false);
});

test("updates users with only supported role and account-status fields", async () => {
  const client = createClient(() => ({ user: { ...user, role: "Manager", status: "Deactivated" } }));
  const api = createApi(client);

  const result = await api.updateUser(7, { role: "Manager", status: "Deactivated" }, "synthetic-token");

  assert.equal(result.user.role, "Manager");
  assert.deepEqual(client.calls[0], {
    route: "/users/7",
    options: {
      method: "PUT",
      token: "synthetic-token",
      body: { role: "Manager", status: "Deactivated" },
    },
  });
});

test("creates, updates, and deletes places using only supported routes and fields", async () => {
  const client = createClient(() => ({ place }));
  const api = createApi(client);
  const body = {
    name: "Harbor",
    country: "Testland",
    city: "Bay City",
    category: "Coast",
    short_description: "Harbor view",
    description: null,
    image_url: null,
  };

  assert.equal((await api.createPlace(body, "synthetic-token")).place.id, 4);
  assert.equal((await api.updatePlace(4, { name: "Old Harbor" }, "synthetic-token")).place.id, 4);
  await api.deletePlace(4, "synthetic-token");

  assert.deepEqual(client.calls.map(({ route, options }) => [route, options.method]), [
    ["/places", "POST"],
    ["/places/4", "PUT"],
    ["/places/4", "DELETE"],
  ]);
  assert.deepEqual(client.calls[0].options.body, body);
  assert.deepEqual(client.calls[1].options.body, { name: "Old Harbor" });
});

test("uploads place images through the dedicated multipart endpoint", async () => {
  const client = createClient(() => ({ image_url: "/backend/public/uploads/places/place.png" }));
  const api = createApi(client);
  const file = new File(["synthetic image"], "place.png", { type: "image/png" });

  const result = await api.uploadPlaceImage(file, "synthetic-token");

  assert.equal(result.image_url, "/backend/public/uploads/places/place.png");
  assert.equal(client.calls[0].route, "/places/images");
  assert.equal(client.calls[0].options.method, "POST");
  assert.equal(client.calls[0].options.token, "synthetic-token");
  assert.equal(client.calls[0].options.body.get("image"), file);
});

test("lists Admin tour plans with only backend-supported filters and pagination", async () => {
  const plan = {
    id: 21,
    title: "Coastal walk",
    status: "Draft",
    duration_days: 1,
    price: "125.00",
    currency: "USD",
    max_participants: 12,
  };
  const client = createClient(() => ({
    items: [plan],
    pagination: { page: 2, limit: 20, total: 25 },
  }));
  const api = createApi(client);

  const result = await api.listPlans({
    page: 2,
    limit: 20,
    keyword: "coast",
    status: "Draft",
    country: "Testland",
  }, "synthetic-token");

  assert.equal(result.items[0].id, 21);
  assert.deepEqual(client.calls[0], {
    route: "/tour-plans",
    options: {
      token: "synthetic-token",
      query: {
        page: 2,
        limit: 20,
        keyword: "coast",
        country: "Testland",
        status: "Draft",
      },
    },
  });
});

test("creates and updates schedules and reassigns guides through separate supported requests", async () => {
  const client = createClient(() => ({ schedule }));
  const api = createApi(client);
  const createBody = {
    start_datetime: schedule.start_datetime,
    end_datetime: schedule.end_datetime,
    meeting_point: schedule.meeting_point,
    total_seats: 12,
    guide_id: 8,
  };
  const updateBody = {
    start_datetime: schedule.start_datetime,
    end_datetime: schedule.end_datetime,
    meeting_point: "Updated entrance",
    total_seats: 10,
  };

  assert.equal((await api.createSchedule(21, createBody, "synthetic-token")).schedule.id, 31);
  assert.equal((await api.updateSchedule(31, updateBody, "synthetic-token")).schedule.id, 31);
  assert.equal((await api.assignGuide(31, 8, "synthetic-token")).schedule.guide_id, 8);

  assert.deepEqual(client.calls.map(({ route, options }) => [route, options.method]), [
    ["/tour-plans/21/schedules", "POST"],
    ["/schedules/31", "PUT"],
    ["/schedules/31/guide", "PUT"],
  ]);
  assert.equal(client.calls[0].options.body.guide_id, 8);
  assert.equal(Object.hasOwn(client.calls[1].options.body, "guide_id"), false);
  assert.deepEqual(client.calls[2].options.body, { guide_id: 8 });
});

test("retrieves Admin-accessible participants using supported pagination", async () => {
  const client = createClient(() => ({
    schedule: {
      id: 31,
      status: "Scheduled",
      total_seats: 12,
      total_confirmed_participants: 3,
      remaining_seats: 9,
    },
    participants: [{
      booking_reference: "MOCK-REF-31",
      participant_names: ["Synthetic Participant"],
      contact_phone: null,
      participant_count: 1,
      status: "Confirmed",
    }],
    pagination: { page: 2, limit: 20, total: 25 },
  }));
  const api = createApi(client);

  const result = await api.getParticipants(31, { page: 2, limit: 20 }, "synthetic-token");

  assert.equal(result.participants[0].booking_reference, "MOCK-REF-31");
  assert.deepEqual(client.calls[0], {
    route: "/schedules/31/participants",
    options: { token: "synthetic-token", query: { page: 2, limit: 20 } },
  });
});

test("rejects unsupported Admin data before requests are sent", async () => {
  const client = createClient();
  const api = createApi(client);

  await assert.rejects(api.listUsers({ role: "Root" }, "synthetic-token"), {
    code: "INVALID_REQUEST",
  });
  await assert.rejects(api.updateUser(7, { email: "new@example.test" }, "synthetic-token"), {
    code: "INVALID_REQUEST",
  });
  await assert.rejects(api.createPlace({
    name: "Harbor",
    country: "Testland",
    city: "Bay City",
    category: "Coast",
    owner_id: 7,
  }, "synthetic-token"), { code: "INVALID_REQUEST" });
  await assert.rejects(api.updateSchedule(31, { guide_id: 8 }, "synthetic-token"), {
    code: "INVALID_REQUEST",
  });
  await assert.rejects(api.createSchedule(21, {
    start_datetime: schedule.start_datetime,
    end_datetime: schedule.end_datetime,
    meeting_point: schedule.meeting_point,
  }, "synthetic-token"), { code: "INVALID_REQUEST" });
  await assert.rejects(api.assignGuide(31, "9007199254740993", "synthetic-token"), {
    code: "INVALID_REQUEST",
  });
  assert.equal(client.calls.length, 0);
});

test("preserves backend permission and conflict errors", async () => {
  const forbidden = new ApiError("FORBIDDEN", "Forbidden.", { status: 403 });
  const conflict = new ApiError("CONFLICT", "The operation conflicts with related records.", { status: 409 });
  for (const error of [forbidden, conflict]) {
    const api = createApi({
      request: async () => {
        throw error;
      },
    });
    await assert.rejects(api.listUsers({}, "synthetic-token"), (actual) => actual === error);
  }
});
