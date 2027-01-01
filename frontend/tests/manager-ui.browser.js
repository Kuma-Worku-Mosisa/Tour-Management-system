import { ApiError } from "../js/api/client.js";
import {
  mountManagerOverview,
  mountManagerParticipants,
  mountManagerPlanDetail,
  mountManagerPlanForm,
  mountManagerPlans,
  mountManagerProfile,
} from "../js/pages/manager.js";

const user = { id: 8, full_name: "Mock Manager", role: "Manager" };
const places = [
  { id: 4, name: "Lake Tana", country: "Ethiopia", city: "Bahir Dar", category: "Coast", image_url: "./fixtures/harbor.svg" },
  { id: 5, name: "Rock-Hewn Churches", country: "Ethiopia", city: "Lalibela", category: "Culture", image_url: "./fixtures/harbor.svg" },
];
const schedule = {
  id: 31,
  tour_plan_id: 21,
  guide_id: 8,
  start_datetime: "2035-06-01 09:00:00",
  end_datetime: "2035-06-01 13:00:00",
  meeting_point: "Harbor entrance",
  total_seats: 12,
  available_seats: 9,
  status: "Scheduled",
};
const plan = {
  id: 21,
  owner_id: 8,
  title: "Coastal walk",
  description: "Mock description",
  itinerary_summary: "Harbor route",
  duration_days: 1,
  price: "125.00",
  currency: "USD",
  max_participants: 12,
  inclusions: ["Guide"],
  status: "Published",
  places: [{ ...places[0], visit_order: 1 }],
  schedules: [schedule],
};
const profile = {
  ...user,
  email: "manager@example.test",
  phone: "555-0101",
  country: null,
  status: "Active",
  guide_profile: {
    license_number: "LIC-008",
    languages: "English",
    experience_years: 4,
    specialization: "Coastal walks",
    biography: "Mock professional profile",
  },
};

const state = {
  emptyPlans: false,
  participantError: false,
  emptyParticipants: false,
  planCreates: 0,
  lastPlanBody: null,
};

const managerApi = {
  async listPlans({ page = 1, limit = 20 } = {}) {
    const items = state.emptyPlans ? [] : [plan];
    return { items, pagination: { page, limit, total: items.length } };
  },
  async getPlan(id) {
    return {
      tourPlan: String(id) === "999"
        ? { ...plan, id: 999, owner_id: 77 }
        : plan,
    };
  },
  async createPlan(body) {
    state.planCreates += 1;
    state.lastPlanBody = body;
    return { tourPlan: plan };
  },
  async updatePlan() {
    return { tourPlan: plan };
  },
  async deletePlan() {},
  async listPlanSchedules() {
    return [schedule];
  },
  async createSchedule() {
    return { schedule };
  },
  async updateSchedule() {
    return { schedule };
  },
  async listMyAssignedSchedules() {
    return [{ ...schedule, tour_plan_title: plan.title }];
  },
  async listParticipants() {
    if (state.participantError) {
      throw new ApiError("FORBIDDEN", "Your account is not permitted to perform this action.", {
        status: 403,
      });
    }
    return {
      schedule: {
        id: schedule.id,
        status: schedule.status,
        total_seats: schedule.total_seats,
        total_confirmed_participants: 3,
        remaining_seats: 9,
      },
      participants: state.emptyParticipants ? [] : [{
        booking_reference: "MOCK-REF-31",
        participant_names: ["Mock Participant"],
        contact_phone: "555-0102",
        participant_count: 1,
        status: "Confirmed",
      }],
      pagination: { page: 1, limit: 20, total: state.emptyParticipants ? 0 : 1 },
    };
  },
};

const discoveryApi = {
  async getPlaces({ page = 1, limit = 20 } = {}) {
    return { items: places, pagination: { page, limit, total: places.length } };
  },
};

const profileApi = {
  async getMyManagerProfile() {
    return { user: profile };
  },
};

const context = {
  user,
  token: "mock-token",
  managerApi,
  discoveryApi,
  profileApi,
  navigate() {},
  onLogout() {},
  pageNumber: 1,
};

const root = document.querySelector("#test-root");
const results = document.querySelector("#test-results");
const summary = document.querySelector("#test-summary");
let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function waitFor(check, timeout = 2500) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const inspect = () => {
      if (check()) {
        resolve();
      } else if (Date.now() - start >= timeout) {
        reject(new Error("Timed out waiting for the rendered state."));
      } else {
        setTimeout(inspect, 10);
      }
    };
    inspect();
  });
}

async function runTest(name, operation) {
  const item = document.createElement("li");
  try {
    await operation();
    passed += 1;
    item.textContent = `PASS (mocked): ${name}`;
  } catch (error) {
    failed += 1;
    item.textContent = `FAIL (mocked): ${name} - ${error.message}`;
  }
  results.append(item);
  summary.textContent = `${passed} passed, ${failed} failed (mocked UI tests).`;
}

function mountOverview() {
  mountManagerOverview(root, context);
}

async function run() {
  await runTest("Manager overview navigation and API-derived summary render", async () => {
    mountOverview();
    await waitFor(() => root.querySelectorAll(".manager-stat-card").length === 3);
    const navigation = root.querySelector(".dashboard-sidebar__nav").textContent;
    assert(["Overview", "My Tour Plans", "My Schedules", "Participants"]
      .every((label) => navigation.includes(label)), "A required Manager navigation item is missing.");
    assert(root.querySelector(".dashboard-sidebar__footer").textContent.includes("My Profile"), "Manager profile navigation is missing.");
    assert(root.querySelector(".dashboard-sidebar__footer").textContent.includes("Logout"), "Manager logout action is missing.");
    assert(root.textContent.includes("Coastal walk"), "Upcoming schedule data did not render.");
  });

  await runTest("owned plan detail shows plan actions and foreign plans do not", async () => {
    mountManagerPlanDetail(root, { ...context, id: 21 });
    await waitFor(() => root.querySelector('a[href="#manager/plans/21/edit"]'));
    assert(root.querySelector(".manager-place-item img")?.src.endsWith("/tests/fixtures/harbor.svg"), "The plan detail did not render the service image URL.");
    assert(
      [...root.querySelectorAll("button")].some((button) => button.textContent === "Delete plan"),
      "The owned plan did not expose its deletion action.",
    );
    mountManagerPlanDetail(root, { ...context, id: 999 });
    await waitFor(() => root.textContent.includes("This tour plan is not owned by your Manager account."));
    assert(!root.querySelector('a[href="#manager/plans/999/edit"]'), "A foreign plan exposed an edit action.");
    assert(![...root.querySelectorAll("button")].some((button) => button.textContent === "Delete plan"), "A foreign plan exposed a delete action.");
  });

  await runTest("plan form validates ordered places and supports reordering", async () => {
    state.planCreates = 0;
    state.lastPlanBody = null;
    mountManagerPlanForm(root, context);
    await waitFor(() => root.querySelector('#manager-place-picker option[value="5"]'));
    assert(root.querySelectorAll(".manager-plan-group").length === 3, "Plan fields are not grouped into clear sections.");
    assert(root.querySelector(".manager-plan-fields--overview [name='title']"), "The title is not in the plan information group.");
    assert(root.querySelector(".manager-plan-fields [name='status']"), "The status field is missing from the grouped plan details.");
    assert(root.querySelectorAll(".manager-required-indicator").length === 6, "Required fields are not visibly marked.");
    assert(root.querySelector(".manager-required-hint").textContent.includes("required"), "The required-field marker is not explained.");
    for (const input of root.querySelectorAll(".manager-plan-details input, .manager-plan-details textarea")) {
      assert(input.placeholder.trim() !== "", `Missing helpful placeholder for ${input.name}.`);
    }
    for (const [selector, value] of [
      ['[name="title"]', "New mock plan"],
      ['[name="duration_days"]', "2"],
      ['[name="price"]', "40.00"],
      ['[name="currency"]', "USD"],
      ['[name="max_participants"]', "8"],
    ]) {
      root.querySelector(selector).value = value;
    }
    root.querySelector("form.manager-form").dispatchEvent(new Event("submit", {
      bubbles: true,
      cancelable: true,
    }));
    await waitFor(() => root.textContent.includes("Add at least one place by selecting it from the list"));
    assert(state.planCreates === 0, "A plan request was sent without an ordered place.");
    const picker = root.querySelector("#manager-place-picker");
    picker.value = "4";
    picker.dispatchEvent(new Event("change", { bubbles: true }));
    assert(root.querySelectorAll(".manager-ordered-place").length === 1, "Selecting a place did not add it to the itinerary.");
    assert(root.querySelector(".manager-places-count").textContent === "1 place", "The selected-place count was not updated.");
    assert(root.querySelector(".manager-ordered-place__content img")?.src.endsWith("/tests/fixtures/harbor.svg"), "The selected place image did not render.");
    assert(root.querySelector('button[aria-label="Move Lake Tana up"]').disabled, "The first itinerary item should not be movable up.");
    picker.value = "5";
    picker.dispatchEvent(new Event("change", { bubbles: true }));
    assert(root.querySelectorAll(".manager-ordered-place").length === 2, "Added places were not rendered.");
    assert(root.querySelectorAll(".manager-ordered-place__content img").length === 2, "All selected place images did not render.");
    assert(root.querySelector(".manager-places-count").textContent === "2 places", "The selected-place count was not updated.");
    assert(root.querySelector('button[aria-label="Move Rock-Hewn Churches down"]').disabled, "The last itinerary item should not be movable down.");
    root.querySelector('button[aria-label="Move Rock-Hewn Churches up"]').click();
    assert(root.querySelector(".manager-ordered-place__number").textContent === "1", "The visit number did not update after reordering.");
    assert(
      root.querySelector(".manager-ordered-place__name").textContent === "Rock-Hewn Churches - Lalibela, Ethiopia",
      "The complete place name and location did not render.",
    );
    assert(!root.querySelector('button[aria-label="Move Rock-Hewn Churches down"]').disabled, "A non-final itinerary item should be movable down.");
    root.querySelector('button[aria-label="Move Rock-Hewn Churches down"]').click();
    assert(root.querySelector(".manager-ordered-place__name").textContent.startsWith("Lake Tana"), "Moving a place down did not update the order.");
    root.querySelector('button[aria-label="Move Rock-Hewn Churches up"]').click();
    root.querySelector('button[aria-label="Remove Lake Tana"]').click();
    assert(root.querySelectorAll(".manager-ordered-place").length === 1, "Removing a place did not update the itinerary.");
    picker.value = "4";
    picker.dispatchEvent(new Event("change", { bubbles: true }));
    assert(root.querySelectorAll(".manager-ordered-place").length === 2, "A removed place could not be added again.");
    root.querySelector("form.manager-form").dispatchEvent(new Event("submit", {
      bubbles: true,
      cancelable: true,
    }));
    await waitFor(() => state.planCreates === 1);
    assert(
      state.lastPlanBody.places.map(({ id }) => id).join(",") === "5,4",
      "The created plan did not submit the displayed itinerary order.",
    );
  });

  await runTest("Ordered Places fits the current responsive viewport", async () => {
    mountManagerPlanForm(root, context);
    await waitFor(() => root.querySelector('#manager-place-picker option[value="5"]'));
    const picker = root.querySelector("#manager-place-picker");
    for (const id of ["4", "5"]) {
      picker.value = id;
      picker.dispatchEvent(new Event("change", { bubbles: true }));
    }
    const layout = root.querySelector(".manager-places-layout");
    const selector = root.querySelector(".manager-places-panel--picker").getBoundingClientRect();
    const itinerary = root.querySelector(".manager-places-panel--itinerary").getBoundingClientRect();
    const stacked = window.innerWidth <= 640;
    assert(getComputedStyle(layout).gridTemplateColumns.trim().split(/\s+/).length === (stacked ? 1 : 2), "Ordered Places did not use the expected responsive columns.");
    assert(stacked ? itinerary.top >= selector.bottom : itinerary.left >= selector.right, "The selector and itinerary panels overlap.");
    assert(stacked || itinerary.width > selector.width, "The itinerary column should be wider than the selector.");
    assert(document.documentElement.scrollWidth <= window.innerWidth, "The plan form overflows horizontally.");
    for (const item of root.querySelectorAll(".manager-ordered-place")) {
      assert(item.scrollWidth <= item.clientWidth + 1, "A selected-place card overflows its available width.");
      const content = item.querySelector(".manager-ordered-place__content").getBoundingClientRect();
      const actions = item.querySelector(".manager-ordered-place__actions").getBoundingClientRect();
      const name = item.querySelector(".manager-ordered-place__name");
      const nameStyle = getComputedStyle(name);
      const nameWidth = name.getBoundingClientRect().width;
      assert(nameStyle.wordBreak === "normal", "Place names should wrap at word boundaries.");
      assert(nameWidth >= parseFloat(nameStyle.fontSize) * 5, "Place names do not have enough width to remain readable.");
      assert(content.right <= actions.left || content.bottom <= actions.top, "Place text and action buttons overlap.");
    }
    assert(root.querySelector(".manager-form .form-actions .button--primary"), "Create Tour Plan is missing.");
    assert(root.querySelector('.manager-form .form-actions a[href="#manager/plans"]'), "Cancel is missing.");
  });

  await runTest("empty plan results and participant permission errors are announced", async () => {
    state.emptyPlans = true;
    mountManagerPlans(root, { ...context, pageNumber: 1, status: "" });
    await waitFor(() => root.textContent.includes("No tour plans were found for this filter."));
    state.emptyPlans = false;
    state.participantError = true;
    mountManagerParticipants(root, { ...context, scheduleId: "31", pageNumber: 1 });
    await waitFor(() => root.querySelector(".feedback--error"));
    assert(root.textContent.includes("not permitted"), "The backend 403 message was not shown.");
    state.participantError = false;
  });

  await runTest("empty participant results and participant references render safely", async () => {
    state.emptyParticipants = true;
    mountManagerParticipants(root, { ...context, scheduleId: "31", pageNumber: 1 });
    await waitFor(() => root.textContent.includes("No participants were returned for this schedule."));
    state.emptyParticipants = false;
    mountManagerParticipants(root, { ...context, scheduleId: "31", pageNumber: 1 });
    await waitFor(() => root.textContent.includes("MOCK-REF-31"));
    assert(root.querySelector(".manager-pagination") === null, "Pagination appeared for one participant.");
  });

  await runTest("Manager guide profile renders with email read-only and no password inputs", async () => {
    mountManagerProfile(root, context);
    await waitFor(() => root.querySelector('[name="license_number"]'));
    assert(root.querySelector('[name="email"]').readOnly, "Email should be read-only.");
    assert(root.querySelectorAll('input[type="password"]').length === 0, "Password fields are out of scope.");
    for (const input of root.querySelectorAll(".manager-form input:not([readonly]), .manager-form textarea")) {
      assert(input.placeholder.trim() !== "", `Missing helpful placeholder for ${input.name}.`);
    }
  });

  await runTest("Manager workspace fits the current responsive viewport", async () => {
    mountOverview();
    await waitFor(() => root.querySelector(".dashboard-sidebar"));
    const workspace = root.querySelector(".dashboard-shell");
    const columns = getComputedStyle(workspace).gridTemplateColumns.trim().split(/\s+/).length;
    assert(document.documentElement.scrollWidth <= window.innerWidth, "Manager layout overflows horizontally.");
    if (window.innerWidth <= 896) {
      assert(columns === 1, "Manager sidebar should stack at tablet and mobile widths.");
    } else {
      assert(columns === 2, "Manager sidebar and content should use desktop columns.");
    }
  });
}

void run();
