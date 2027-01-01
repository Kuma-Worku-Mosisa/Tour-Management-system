import assert from "node:assert/strict";
import test from "node:test";
import { createDiscoveryApi } from "../js/api/discovery.js";

const place = {
  id: 8,
  name: "Coastal Reserve",
  country: "Exampleland",
  city: "Harbor City",
  category: "Nature",
  short_description: "A protected coastline.",
};

const tour = {
  id: 12,
  title: "Coastal Highlights",
  description: "Explore the shoreline.",
  itinerary_summary: "Harbor and reserve.",
  duration_days: 2,
  price: "145.00",
  currency: "USD",
  status: "Published",
  owner_id: 3,
  max_participants: 12,
  places: [{ ...place, visit_order: 1 }],
  guide: {
    full_name: "Plan Owner",
    languages: "English",
    experience_years: 5,
    specialization: "Nature",
    biography: "Professional guide profile.",
  },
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

test("requests places using only supported filters and the existing bearer client", async () => {
  const client = createApiClient({
    items: [place],
    pagination: { page: 2, limit: 12, total: 25 },
  });
  const api = createDiscoveryApi(client);

  const result = await api.getPlaces({
    country: "Exampleland",
    city: "Harbor City",
    category: "Nature",
    keyword: "coast",
    page: 2,
    limit: 12,
    status: "Published",
  }, "customer-token");

  assert.deepEqual(client.calls, [{
    route: "/places",
    options: {
      token: "customer-token",
      query: {
        country: "Exampleland",
        city: "Harbor City",
        category: "Nature",
        keyword: "coast",
        page: 2,
        limit: 12,
      },
    },
  }]);
  assert.deepEqual(result, {
    items: [place],
    pagination: { page: 2, limit: 12, total: 25 },
  });
});

test("requests Customer tour filters without inventing a status parameter", async () => {
  const client = createApiClient({
    items: [tour],
    pagination: { page: 1, limit: 12, total: 1 },
  });
  const api = createDiscoveryApi(client);

  await api.getTours({
    keyword: "coast",
    country: "Exampleland",
    city: "Harbor City",
    min_price: "10",
    max_price: "200",
    duration: "2",
    departure_from: "2027-01-01",
    departure_to: "2027-12-31",
    status: "Draft",
  }, "customer-token");

  assert.deepEqual(client.calls[0], {
    route: "/tour-plans",
    options: {
      token: "customer-token",
      query: {
        keyword: "coast",
        country: "Exampleland",
        city: "Harbor City",
        min_price: "10",
        max_price: "200",
        duration: "2",
        departure_from: "2027-01-01",
        departure_to: "2027-12-31",
      },
    },
  });
});

test("refuses to render a non-Published tour in a Customer result", async () => {
  const draftClient = createApiClient({
    items: [{ ...tour, status: "Draft" }],
    pagination: { page: 1, limit: 12, total: 1 },
  });
  const api = createDiscoveryApi(draftClient);

  await assert.rejects(api.getTours({}, "customer-token"), {
    code: "INVALID_RESPONSE",
  });
});

test("uses the source-verified detail and schedule routes", async () => {
  const client = {
    calls: [],
    request: async function request(route, options) {
      this.calls.push({ route, options });
      if (route === "/places/8") {
        return { data: { place } };
      }
      if (route === "/tour-plans/12") {
        return { data: { tour_plan: tour } };
      }
      return {
        data: {
          schedules: [{
            id: 19,
            tour_plan_id: 12,
            guide_id: 6,
            guide_name: "Assigned Guide",
            start_datetime: "2027-06-05 09:00:00",
            end_datetime: "2027-06-06 17:00:00",
            meeting_point: "Harbor entrance",
            total_seats: 12,
            available_seats: 4,
            status: "Scheduled",
          }],
        },
      };
    },
  };
  const api = createDiscoveryApi(client);

  assert.deepEqual(await api.getPlace(8, "customer-token"), { place });
  assert.deepEqual((await api.getTour(12, "customer-token")).tour, tour);
  const schedules = await api.getTourSchedules(12, "customer-token");
  assert.equal(schedules.schedules[0].guide_name, "Assigned Guide");
  assert.deepEqual(client.calls.map(({ route, options }) => [route, options.token]), [
    ["/places/8", "customer-token"],
    ["/tour-plans/12", "customer-token"],
    ["/tour-plans/12/schedules", "customer-token"],
  ]);
});

test("rejects malformed collections, invalid identifiers, and missing Customer tokens", async () => {
  const malformedClient = createApiClient({ items: [{}], pagination: { page: 1, limit: 12, total: 1 } });
  const malformedApi = createDiscoveryApi(malformedClient);
  await assert.rejects(malformedApi.getPlaces({}, "customer-token"), {
    code: "INVALID_RESPONSE",
  });
  await assert.rejects(malformedApi.getPlace("../8", "customer-token"), {
    code: "INVALID_REQUEST",
  });

  const client = createApiClient({ items: [], pagination: { page: 1, limit: 12, total: 0 } });
  const api = createDiscoveryApi(client);
  await assert.rejects(api.getTours({}, ""), { code: "INVALID_REQUEST" });
  assert.equal(client.calls.length, 0);
});

test("refuses schedules that are not available Scheduled records", async () => {
  const client = createApiClient({
    schedules: [{
      id: 19,
      tour_plan_id: 12,
      guide_id: 6,
      guide_name: "Assigned Guide",
      start_datetime: "2027-06-05 09:00:00",
      end_datetime: "2027-06-06 17:00:00",
      meeting_point: "Harbor entrance",
      total_seats: 12,
      available_seats: 4,
      status: "Cancelled",
    }],
  });
  const api = createDiscoveryApi(client);

  await assert.rejects(api.getTourSchedules(12, "customer-token"), {
    code: "INVALID_RESPONSE",
  });
});
