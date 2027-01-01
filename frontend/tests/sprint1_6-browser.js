import { ApiError } from "../js/api/client.js";
import { createBookingsApi } from "../js/api/bookings.js";
import { createDiscoveryApi } from "../js/api/discovery.js";
import { createProfileApi } from "../js/api/profile.js";
import { mountBookingDetailPage, mountBookingsPage } from "../js/pages/bookings.js";
import {
  mountTourDetailPage,
  mountToursPage,
  renderCustomerHome,
} from "../js/pages/discovery.js";
import { mountProfilePage } from "../js/pages/profile.js";

const root = document.querySelector("#route-content");
const token = "synthetic-browser-token";
const session = { user: { id: 5, full_name: "Customer Example", role: "Customer" } };
const tour = {
  id: 12,
  title: "Coastal Highlights",
  description: "Explore the shoreline.",
  itinerary_summary: "Harbor and reserve.",
  duration_days: 2,
  price: "145.00",
  currency: "USD",
  status: "Published",
  max_participants: 12,
  places: [],
  guide: null,
};
let schedule = {
  id: 19,
  tour_plan_id: 12,
  guide_id: 6,
  guide_name: "Assigned Guide",
  start_datetime: "2030-06-05 09:00:00",
  end_datetime: "2030-06-06 17:00:00",
  meeting_point: "Harbor entrance",
  total_seats: 5,
  available_seats: 3,
  status: "Scheduled",
};
let booking = {
  id: 21,
  booking_reference: "BK-TEST-21",
  schedule_id: 19,
  participant_count: 2,
  participant_names: ["Guest One", "Guest Two"],
  contact_phone: "555-0100",
  total_price: "290.00",
  currency: "USD",
  status: "Confirmed",
  start_datetime: schedule.start_datetime,
  end_datetime: schedule.end_datetime,
  meeting_point: schedule.meeting_point,
  schedule_status: "Scheduled",
  tour_plan_title: tour.title,
};
let createdBookings = [];
let profile = {
  id: 5,
  full_name: "Customer Example",
  email: "customer@example.test",
  phone: "555-0100",
  country: "Testland",
  role: "Customer",
  status: "Active",
};
let failBooking = false;
let failCancellation = false;
let calls = [];

const client = {
  async request(route, options = {}) {
    const method = options.method ?? "GET";
    calls.push({
      route,
      method,
      bodyKeys: options.body ? Object.keys(options.body) : [],
      tokenPresent: typeof options.token === "string" && options.token !== "",
      tokenInRoute: route.includes(token),
    });

    if (route === "/users/me" && method === "PUT") {
      const { password, current_password: currentPassword, ...changes } = options.body;
      void password;
      void currentPassword;
      profile = { ...profile, ...changes };
      return { data: { user: profile } };
    }
    if (route === "/users/me") {
      return { data: { user: profile } };
    }
    if (route === "/tour-plans" && method === "GET") {
      return { data: { items: [tour], pagination: { page: 1, limit: 12, total: 1 } } };
    }
    if (route === "/tour-plans/12" && method === "GET") {
      return { data: { tour_plan: tour } };
    }
    if (route === "/tour-plans/12/schedules" && method === "GET") {
      return { data: { schedules: [schedule] } };
    }
    if (route === "/bookings" && method === "POST") {
      if (failBooking) {
        throw new ApiError("CONFLICT", "The selected schedule no longer has enough seats.", { status: 409 });
      }
      const id = 22 + createdBookings.length;
      const newBooking = {
        ...booking,
        id,
        booking_reference: `BK-TEST-${id}`,
        participant_count: options.body.participant_count,
        participant_names: options.body.participant_names,
        contact_phone: options.body.contact_phone,
        total_price: (Number(tour.price) * options.body.participant_count).toFixed(2),
        status: "Confirmed",
      };
      createdBookings = [newBooking, ...createdBookings];
      schedule = {
        ...schedule,
        available_seats: schedule.available_seats - newBooking.participant_count,
      };
      return { data: { booking: newBooking } };
    }
    const cancelRoute = route.match(/^\/bookings\/([1-9]\d*)\/cancel$/);
    if (cancelRoute !== null && method === "PUT") {
      if (failCancellation) {
        throw new ApiError(
          "CONFLICT",
          "A previous cancelled booking already exists for this schedule.",
          { status: 409 },
        );
      }
      const targetId = Number(cancelRoute[1]);
      const target = targetId === booking.id
        ? booking
        : createdBookings.find((item) => item.id === targetId);
      if (target === undefined || target.status !== "Confirmed") {
        throw new ApiError("CONFLICT", "Only Confirmed bookings can be cancelled.", { status: 409 });
      }
      const cancelledBooking = { ...target, status: "Cancelled" };
      if (targetId === booking.id) {
        booking = cancelledBooking;
      } else {
        createdBookings = createdBookings.map(
          (item) => item.id === targetId ? cancelledBooking : item,
        );
      }
      schedule = {
        ...schedule,
        available_seats: schedule.available_seats + target.participant_count,
      };
      return { data: { booking: cancelledBooking } };
    }
    if (route === "/bookings" && method === "GET") {
      const items = [...createdBookings, booking];
      return { data: { items, pagination: { page: 1, limit: 20, total: items.length } } };
    }
    const bookingRoute = route.match(/^\/bookings\/([1-9]\d*)$/);
    if (bookingRoute !== null && method === "GET") {
      const requestedId = Number(bookingRoute[1]);
      const requestedBooking = requestedId === booking.id
        ? booking
        : createdBookings.find((item) => item.id === requestedId);
      if (requestedBooking === undefined) {
        throw new ApiError("NOT_FOUND", "Booking not found.", { status: 404 });
      }
      return { data: { booking: requestedBooking } };
    }
    throw new Error("Unexpected mocked route.");
  },
};

const discoveryApi = createDiscoveryApi(client);
const bookingsApi = createBookingsApi(client);
const profileApi = createProfileApi(client);

function navigateTo(route, values = {}) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== null && String(value) !== "") {
      query.set(key, String(value));
    }
  }
  const suffix = query.size > 0 ? `?${query}` : "";
  globalThis.location.hash = `#${route}${suffix}`;
}

function queryValues(query) {
  return Object.fromEntries(query.entries());
}

function renderRoute() {
  const routeText = globalThis.location.hash.replace(/^#/, "");
  const queryIndex = routeText.indexOf("?");
  const path = queryIndex < 0 ? routeText : routeText.slice(0, queryIndex);
  const query = new URLSearchParams(queryIndex < 0 ? "" : routeText.slice(queryIndex + 1));

  if (path === "" || path === "home") {
    renderCustomerHome(root, session, navigateTo);
  } else if (path === "tours") {
    mountToursPage(root, {
      discoveryApi,
      token,
      filters: queryValues(query),
      navigate: (filters) => navigateTo("tours", filters),
    });
  } else if (path === "tour/12") {
    mountTourDetailPage(root, { discoveryApi, bookingApi: bookingsApi, token, id: "12" });
  } else if (path === "bookings") {
    mountBookingsPage(root, {
      bookingsApi,
      token,
      pageNumber: query.get("page") ?? 1,
      navigate: (page) => navigateTo("bookings", { page }),
    });
  } else if (path.startsWith("booking/")) {
    mountBookingDetailPage(root, {
      bookingsApi,
      discoveryApi,
      token,
      id: path.slice("booking/".length),
      navigateToBooking: (id) => navigateTo(`booking/${id}`),
    });
  } else if (path === "profile") {
    mountProfilePage(root, { profileApi, token });
  }
}

globalThis.addEventListener("hashchange", renderRoute);
renderRoute();

globalThis.sprint16Harness = Object.freeze({
  setBookingFailure(value) {
    failBooking = value === true;
  },
  setCancellationFailure(value) {
    failCancellation = value === true;
  },
  calls() {
    return calls.map((call) => ({ ...call }));
  },
  resetCalls() {
    calls = [];
  },
});
