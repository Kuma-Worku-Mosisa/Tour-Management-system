const SESSION_KEY = "group9.auth.session.v1";
const place = {
  id: 101,
  name: "Coastal Reserve",
  country: "Exampleland",
  city: "Harbor City",
  category: "Nature",
  short_description: "A protected coastline.",
  description: "Returned place detail.",
  image_url: "./fixtures/harbor.svg",
};
const secondPlace = {
  id: 102,
  name: "Old Harbor",
  country: "Exampleland",
  city: "Harbor City",
  category: "Historic",
  short_description: "A waterfront district.",
  description: "Returned place detail.",
  image_url: "./fixtures/harbor.svg",
};
const tour = {
  id: 201,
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
    biography: "Professional profile returned for the plan owner.",
  },
};

const requestLog = [];
let retryableFailureUsed = false;
sessionStorage.setItem(SESSION_KEY, JSON.stringify({
  version: 1,
  token: "synthetic-browser-test-token",
  expiresAt: "opaque-test-expiry",
  user: { id: 9, full_name: "Test Customer", role: "Customer" },
}));

function envelope(status, message, data) {
  return {
    status,
    message,
    data,
    errors: [],
  };
}

function mockResponse(statusCode, body) {
  return {
    status: statusCode,
    ok: statusCode >= 200 && statusCode < 300,
    json: async () => body,
  };
}

globalThis.__sprint1RequestLog = requestLog;
globalThis.fetch = async (input, options = {}) => {
  const url = new URL(input);
  const method = options.method ?? "GET";
  requestLog.push({
    method,
    path: url.pathname.replace("/deployment/api/v1", ""),
    query: Object.fromEntries(url.searchParams.entries()),
    hasBearer: typeof options.headers?.Authorization === "string"
      && options.headers.Authorization.startsWith("Bearer "),
  });

  if (method !== "GET") {
    return mockResponse(405, envelope("error", "Unexpected method in read-only fixture.", []));
  }
  if (url.pathname.endsWith("/users/me")) {
    return mockResponse(200, envelope("success", "Current user.", {
      user: { id: 9, full_name: "Test Customer", role: "Customer" },
    }));
  }
  if (url.pathname.endsWith("/places/101")) {
    return mockResponse(200, envelope("success", "Place retrieved.", { place }));
  }
  if (url.pathname.endsWith("/places")) {
    const page = Number(url.searchParams.get("page") ?? 1);
    const keyword = url.searchParams.get("keyword") ?? "";
    if (keyword === "retry" && !retryableFailureUsed) {
      retryableFailureUsed = true;
      return mockResponse(500, envelope("error", "Mock service failure.", []));
    }
    return mockResponse(200, envelope("success", "Places retrieved.", {
      items: keyword === "none"
        ? []
        : page === 1
          ? [place]
          : [secondPlace],
      pagination: { page, limit: 12, total: 13 },
    }));
  }
  if (url.pathname.endsWith("/tour-plans/201/schedules")) {
    return mockResponse(200, envelope("success", "Schedules retrieved.", {
      schedules: [{
        id: 301,
        tour_plan_id: 201,
        guide_id: 7,
        guide_name: "Assigned Guide",
        start_datetime: "2027-06-05 09:00:00",
        end_datetime: "2027-06-06 17:00:00",
        meeting_point: "Harbor entrance",
        total_seats: 12,
        available_seats: 4,
        status: "Scheduled",
      }],
    }));
  }
  if (url.pathname.endsWith("/tour-plans/201")) {
    return mockResponse(200, envelope("success", "Tour retrieved.", { tour_plan: tour }));
  }
  if (url.pathname.endsWith("/tour-plans")) {
    return mockResponse(200, envelope("success", "Tour plans retrieved.", {
      items: [tour],
      pagination: { page: 1, limit: 12, total: 1 },
    }));
  }
  return mockResponse(404, envelope("error", "Mock route not found.", []));
};

await import("../js/app.js");
