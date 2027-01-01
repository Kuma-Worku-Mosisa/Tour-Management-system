import { ApiError } from "../js/api/client.js";
import { createPlaceImage } from "../js/components/place-image.js";
import {
  mountAdminOverview,
  mountAdminParticipants,
  mountAdminPlaceDetail,
  mountAdminPlaceForm,
  mountAdminPlaces,
  mountAdminPlanDetail,
  mountAdminPlanForm,
  mountAdminProfile,
  mountAdminScheduleForm,
  mountAdminSchedules,
  mountAdminUsers,
} from "../js/pages/admin.js";

const admin = { id: 2, full_name: "Mock Admin", role: "Admin" };
const usersSeed = [
  {
    id: 2,
    full_name: "Mock Admin",
    email: "admin@example.test",
    phone: "555-0100",
    country: "Testland",
    role: "Admin",
    status: "Active",
    created_at: "2030-01-01 10:00:00",
    updated_at: "2030-01-01 10:00:00",
  },
  {
    id: 8,
    full_name: "Guide One",
    email: "guide1@example.test",
    phone: "555-0101",
    country: "Testland",
    role: "Manager",
    status: "Active",
    created_at: "2030-01-02 10:00:00",
    updated_at: "2030-01-02 10:00:00",
  },
  {
    id: 9,
    full_name: "Guide Two",
    email: "guide2@example.test",
    phone: "555-0102",
    country: "Testland",
    role: "Manager",
    status: "Active",
    created_at: "2030-01-03 10:00:00",
    updated_at: "2030-01-03 10:00:00",
  },
  {
    id: 3,
    full_name: "Tourist One",
    email: "tourist@example.test",
    phone: null,
    country: null,
    role: "Customer",
    status: "Active",
    created_at: "2030-01-04 10:00:00",
    updated_at: "2030-01-04 10:00:00",
  },
];
const places = [
  {
    id: 4,
    name: "Harbor",
    country: "Testland",
    city: "Bay City",
    category: "Coast",
    short_description: "Harbor view",
    description: "Synthetic destination details",
    image_url: "./fixtures/harbor.svg",
  },
  {
    id: 5,
    name: "Ridge",
    country: "Testland",
    city: "Hill Town",
    category: "Hiking",
    short_description: "Ridge view",
    description: "Synthetic trail details",
    image_url: "./fixtures/harbor.svg",
  },
];
const scheduleSeed = {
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
  description: "Synthetic plan details",
  itinerary_summary: "Harbor route",
  duration_days: 1,
  price: "125.00",
  currency: "USD",
  max_participants: 12,
  inclusions: ["Guide"],
  status: "Published",
  places: [{ ...places[0], visit_order: 1 }],
  schedules: [{ ...scheduleSeed }],
};

const state = {
  users: usersSeed.map((user) => ({ ...user })),
  userError: false,
  userEmpty: false,
  userListPending: null,
  lastUserFilters: null,
  lastUserChanges: null,
  userUpdateError: null,
  userUpdateCalls: 0,
  emptyPlaces: false,
  placeCreates: 0,
  placeConflict: false,
  lastPlaceBody: null,
  placeImageUploads: 0,
  lastPlaceImageFile: null,
  lastPlaceUpdate: null,
  placeDeletes: 0,
  planCreates: 0,
  planBody: null,
  planDeleteConflict: false,
  scheduleCreates: 0,
  scheduleBody: null,
  assignments: 0,
  participantError: false,
  lastParticipantsPage: 0,
  lastNavigation: null,
};

const adminApi = {
  async listUsers({ search = "", role = "" } = {}) {
    state.lastUserFilters = { search, role };
    if (state.userListPending !== null) {
      await state.userListPending;
    }
    if (state.userError) {
      throw new ApiError("FORBIDDEN", "The service denied this Admin request.", { status: 403 });
    }
    if (state.userEmpty) {
      return [];
    }
    const query = search.toLowerCase();
    return state.users.filter((user) => (
      (!role || user.role === role)
      && (!query || user.full_name.toLowerCase().includes(query) || user.email.toLowerCase().includes(query))
    )).map((user) => ({ ...user }));
  },
  async updateUser(id, changes) {
    state.userUpdateCalls += 1;
    state.lastUserChanges = { ...changes };
    if (state.userUpdateError !== null) {
      throw state.userUpdateError;
    }
    const user = state.users.find((candidate) => String(candidate.id) === String(id));
    Object.assign(user, changes);
    return { user: { ...user } };
  },
  async listPlaces({ page = 1, limit = 20 } = {}) {
    const items = state.emptyPlaces ? [] : places;
    return { items, pagination: { page, limit, total: items.length } };
  },
  async getPlace(id) {
    return { place: places.find((candidate) => String(candidate.id) === String(id)) };
  },
  async createPlace(body) {
    state.placeCreates += 1;
    if (state.placeConflict) {
      throw new ApiError("CONFLICT", "The service could not save this place.", { status: 409 });
    }
    state.lastPlaceBody = body;
    return { place: { ...body, id: 44 } };
  },
  async uploadPlaceImage(file) {
    state.placeImageUploads += 1;
    state.lastPlaceImageFile = file;
    return { image_url: "/backend/public/uploads/places/mock-image.png" };
  },
  async updatePlace(id, body) {
    state.lastPlaceUpdate = { id, body };
    return { place: { ...places.find((candidate) => String(candidate.id) === String(id)), ...body } };
  },
  async deletePlace() {
    state.placeDeletes += 1;
  },
  async listPlans({ page = 1, limit = 20 } = {}) {
    return { items: [{ ...plan }], pagination: { page, limit, total: 1 } };
  },
  async getPlan() {
    return { tourPlan: { ...plan, places: [...plan.places], schedules: [{ ...scheduleSeed }] } };
  },
  async createPlan(body) {
    state.planCreates += 1;
    state.planBody = body;
    return { tourPlan: { ...plan, id: 44 } };
  },
  async updatePlan() {
    return { tourPlan: plan };
  },
  async deletePlan() {
    if (state.planDeleteConflict) {
      throw new ApiError("CONFLICT", "Tour plan cannot be deleted because related records exist.", { status: 409 });
    }
  },
  async listPlanSchedules() {
    return [{ ...scheduleSeed }];
  },
  async createSchedule(planId, body) {
    state.scheduleCreates += 1;
    state.scheduleBody = { planId, ...body };
    return { schedule: { ...scheduleSeed, ...body, tour_plan_id: Number(planId) } };
  },
  async updateSchedule(id, body) {
    return { schedule: { ...scheduleSeed, ...body, id } };
  },
  async assignGuide(id, guideId) {
    state.assignments += 1;
    return { schedule: { ...scheduleSeed, id, guide_id: Number(guideId) } };
  },
  async getParticipants(id, { page = 1 } = {}) {
    if (state.participantError) {
      throw new ApiError("FORBIDDEN", "The service denied participant access.", { status: 403 });
    }
    state.lastParticipantsPage = page;
    return {
      schedule: {
        id: Number(id),
        status: "Scheduled",
        total_seats: 12,
        total_confirmed_participants: 3,
        remaining_seats: 9,
      },
      participants: [{
        booking_reference: "MOCK-REF-31",
        participant_names: ["Synthetic Participant"],
        contact_phone: "555-0199",
        participant_count: 1,
        status: "Confirmed",
      }],
      pagination: { page, limit: 20, total: 25 },
    };
  },
};

const profileApi = {
  async getMyProfile() {
    return { user: { ...usersSeed[0] } };
  },
  async updateMyProfile(changes) {
    return { user: { ...usersSeed[0], ...changes } };
  },
};

const context = {
  user: admin,
  token: "synthetic-admin-token",
  adminApi,
  profileApi,
  pageNumber: 1,
  filters: {},
  navigate(route, query = {}) {
    state.lastNavigation = { route, query };
  },
  onLogout() {},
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

function waitFor(check, timeout = 3000) {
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

function selectImageFile(input, file) {
  const transfer = new DataTransfer();
  transfer.items.add(file);
  input.files = transfer.files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

function createImageFile(name) {
  const encoded = atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jkV4AAAAASUVORK5CYII=");
  const bytes = Uint8Array.from(encoded, (character) => character.charCodeAt(0));
  return new File([bytes], name, { type: "image/png" });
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
  summary.textContent = `${passed} passed, ${failed} failed (mocked Admin UI tests).`;
}

async function run() {
  await runTest("place images use safe HTTP URLs and reject credential-bearing URLs", async () => {
    const image = createPlaceImage("./fixtures/harbor.svg", "View of Harbor");
    assert(image?.src.endsWith("/tests/fixtures/harbor.svg"), "The place image URL was not resolved from its API value.");
    assert(image.alt === "View of Harbor", "The place image is missing alternative text.");
    assert(image.loading === "lazy", "Place images should load lazily.");
    assert(image.referrerPolicy === "no-referrer", "Place images should not leak the page URL as a referrer.");
    assert(createPlaceImage("javascript:alert(1)", "Unsafe") === null, "An unsafe image scheme was accepted.");
    assert(createPlaceImage("https://images.example.test/photo.jpg?token=secret", "Secret") === null, "A credential-bearing image URL was accepted.");
  });

  await runTest("Admin overview shows role-appropriate navigation and API-derived counts", async () => {
    mountAdminOverview(root, context);
    await waitFor(() => root.querySelectorAll(".admin-stat-card").length === 2);
    const navigation = root.querySelector(".dashboard-sidebar__nav").textContent;
    assert(
      ["Overview", "User Management", "Places", "Tour Plans", "Schedules", "Participants"]
        .every((label) => navigation.includes(label)),
      "A required Admin navigation item is missing.",
    );
    assert(root.querySelector(".dashboard-sidebar__footer").textContent.includes("My Profile"), "Admin profile navigation is missing.");
    assert(root.querySelector(".dashboard-sidebar__footer").textContent.includes("Logout"), "Admin logout action is missing.");
    assert(root.textContent.includes("4"), "The user total from the mocked response did not render.");
  });

  await runTest("user results render as a semantic table with placeholders for missing optional fields", async () => {
    state.users = usersSeed.map((user) => ({ ...user }));
    delete state.users[3].phone;
    delete state.users[3].country;
    delete state.users[3].created_at;
    mountAdminUsers(root, context);
    await waitFor(() => root.querySelectorAll(".admin-user-table tbody tr").length === 4);
    assert(root.querySelector('[name="search"]').placeholder === "Search by name or email...", "User search placeholder is missing.");
    assert(root.querySelector('[name="role"]').options[0].textContent === "All roles", "Role filter prompt is missing.");
    const table = root.querySelector(".admin-user-table");
    assert(table instanceof HTMLTableElement, "User results must use semantic table markup.");
    assert(
      [...table.querySelectorAll("thead th")].map((cell) => cell.textContent).join("|")
        === "User|Email|Phone|Country|Role|Account Status|Created Date|Actions",
      "The required user table columns did not render in order.",
    );
    const row = table.querySelector('[data-user-id="3"]');
    assert(row.children[2].textContent === "—", "A missing phone should show the placeholder.");
    assert(row.children[3].textContent === "—", "A missing country should show the placeholder.");
    assert(row.children[6].textContent === "—", "A missing created date should show the placeholder.");
    assert(row.querySelector(".admin-user-badge--role-customer"), "The role badge is missing its text-based role.");
    assert(row.querySelector(".admin-user-badge--status-active"), "The status badge is missing its text-based status.");
    assert(
      document.documentElement.scrollWidth <= window.innerWidth,
      "The responsive user table caused horizontal page overflow.",
    );
    assert(
      root.querySelector(".admin-user-table-region").scrollWidth
        > root.querySelector(".admin-user-table-region").clientWidth,
      "The wide table should scroll inside its own controlled overflow region.",
    );
  });

  await runTest("user search filters by name/email and role, and Clear filters resets the route query", async () => {
    state.users = usersSeed.map((user) => ({ ...user }));
    state.lastUserFilters = null;
    mountAdminUsers(root, { ...context, search: "Guide", role: "Manager" });
    await waitFor(() => root.querySelectorAll(".admin-user-table tbody tr").length === 2);
    assert(state.lastUserFilters.search === "Guide", "The name search was not passed to the existing API query.");
    assert(state.lastUserFilters.role === "Manager", "The role filter was not passed to the existing API query.");
    assert(root.textContent.includes("Guide One"), "The filtered user list did not render.");

    mountAdminUsers(root, { ...context, search: "tourist@example.test", role: "" });
    await waitFor(() => root.querySelectorAll(".admin-user-table tbody tr").length === 1);
    assert(
      state.lastUserFilters.search === "tourist@example.test",
      "The email search was not passed to the existing API query.",
    );
    root.querySelector('button[type="button"].button--secondary').click();
    assert(state.lastNavigation.route === "admin/users", "Clear filters did not return to User Management.");
    assert(Object.keys(state.lastNavigation.query).length === 0, "Clear filters retained a search or role parameter.");
  });

  await runTest("Edit dialog keeps personal fields read-only and submits only changed role/status once", async () => {
    state.users = usersSeed.map((user) => ({ ...user }));
    state.userUpdateError = null;
    state.userUpdateCalls = 0;
    state.lastUserChanges = null;
    mountAdminUsers(root, context);
    await waitFor(() => root.querySelector('[data-user-id="8"] button[aria-label="Edit Guide One"]'));
    const trigger = root.querySelector('[data-user-id="8"] button[aria-label="Edit Guide One"]');
    trigger.click();
    let dialog = root.querySelector("dialog.admin-user-dialog");
    await waitFor(() => dialog?.open === true);
    const personalFields = ["full_name-8", "email-8", "phone-8", "country-8"];
    assert(
      personalFields.every((name) => dialog.querySelector(`[name="${name}"]`)?.readOnly),
      "Personal user information must be read-only in the edit dialog.",
    );
    assert(dialog.querySelector('[name="role-8"]'), "The role field is missing from the edit dialog.");
    assert(dialog.querySelector('[name="status-8"]'), "The account status field is missing from the edit dialog.");
    assert(
      dialog.querySelector('[name="role-8"]') === document.activeElement,
      "Opening the edit dialog should place focus on the first editable field.",
    );
    dialog.querySelector(".admin-user-edit-actions button[type='button']").click();
    await waitFor(() => root.querySelector("dialog.admin-user-dialog") === null);
    assert(document.activeElement === trigger, "Cancel should restore focus to the Edit action.");

    trigger.click();
    dialog = root.querySelector("dialog.admin-user-dialog");
    await waitFor(() => dialog?.open === true);
    dialog.dispatchEvent(new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    }));
    await waitFor(() => root.querySelector("dialog.admin-user-dialog") === null);
    assert(document.activeElement === trigger, "Escape should close the dialog and restore focus.");

    trigger.click();
    dialog = root.querySelector("dialog.admin-user-dialog");
    await waitFor(() => dialog?.open === true);
    dialog.querySelector('[name="role-8"]').value = "Admin";
    dialog.querySelector('[name="status-8"]').value = "Deactivated";
    const form = dialog.querySelector("form");
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await waitFor(() => state.userUpdateCalls === 1 && root.querySelector("dialog.admin-user-dialog") === null);
    assert(
      JSON.stringify(state.lastUserChanges) === JSON.stringify({ role: "Admin", status: "Deactivated" }),
      "The update request must contain only the changed role and status.",
    );
    assert(root.querySelector('[data-user-id="8"] .admin-user-badge--role-admin'), "The verified response role was not rendered.");
    assert(root.querySelector('[data-user-id="8"] .admin-user-badge--status-deactivated'), "The verified response status was not rendered.");
    const success = root.querySelector(".admin-status-region .feedback--success");
    assert(success?.getAttribute("role") === "status", "Successful updates must be announced politely.");
  });

  await runTest("editing the signed-in Admin preserves the access-impact warning", async () => {
    state.users = usersSeed.map((user) => ({ ...user }));
    state.userUpdateError = null;
    mountAdminUsers(root, context);
    await waitFor(() => root.querySelector('[data-user-id="2"] button[aria-label="Edit Mock Admin"]'));
    root.querySelector('[data-user-id="2"] button[aria-label="Edit Mock Admin"]').click();
    const dialog = root.querySelector("dialog.admin-user-dialog");
    await waitFor(() => dialog?.open === true);
    dialog.querySelector('[name="status-2"]').value = "Deactivated";
    dialog.querySelector("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await waitFor(() => root.querySelector(".admin-status-region .feedback--warning"));
    assert(
      root.textContent.includes("Its effect on Admin access will be enforced by the service."),
      "The service-authoritative Admin access warning was not preserved.",
    );
  });

  await runTest("user list loading, empty, and denied states are explicit", async () => {
    state.users = usersSeed.map((user) => ({ ...user }));
    state.userError = false;
    state.userEmpty = false;
    let releaseUsers;
    state.userListPending = new Promise((resolve) => {
      releaseUsers = resolve;
    });
    mountAdminUsers(root, context);
    assert(root.textContent.includes("Loading users..."), "The loading state was not announced.");
    releaseUsers();
    state.userListPending = null;
    await waitFor(() => root.querySelectorAll(".admin-user-table tbody tr").length === 4);

    state.userEmpty = true;
    mountAdminUsers(root, context);
    await waitFor(() => root.textContent.includes("No users matched this search."));
    state.userEmpty = false;

    state.userError = true;
    mountAdminUsers(root, context);
    await waitFor(() => root.querySelector(".feedback--error"));
    assert(root.textContent.includes("denied this Admin request"), "The 403 list error was not shown.");
    state.userError = false;
  });

  await runTest("user update failures show validation, 401, 403, conflict, and network feedback", async () => {
    const failures = [
      {
        error: new ApiError("VALIDATION", "The service rejected the role change.", {
          status: 400,
          errors: ["Choose a permitted role."],
        }),
        message: "The service rejected the role change.",
      },
      {
        error: new ApiError("UNAUTHORIZED", "Your session has expired.", { status: 401 }),
        message: "Your session has expired.",
      },
      {
        error: new ApiError("FORBIDDEN", "The service denied this update.", { status: 403 }),
        message: "The service denied this update.",
      },
      {
        error: new ApiError("CONFLICT", "The user update conflicts with current records.", { status: 409 }),
        message: "The user update conflicts with current records.",
      },
      {
        error: new Error("Network unavailable."),
        message: "The service could not complete this Admin request.",
      },
    ];
    for (const { error, message } of failures) {
      state.users = usersSeed.map((user) => ({ ...user }));
      state.userUpdateError = error;
      state.userUpdateCalls = 0;
      mountAdminUsers(root, context);
      await waitFor(() => root.querySelector('[data-user-id="8"] button[aria-label="Edit Guide One"]'));
      root.querySelector('[data-user-id="8"] button[aria-label="Edit Guide One"]').click();
      const dialog = root.querySelector("dialog.admin-user-dialog");
      await waitFor(() => dialog?.open === true);
      dialog.querySelector('[name="status-8"]').value = "Deactivated";
      dialog.querySelector("form").dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      await waitFor(() => dialog.querySelector(".feedback--error"));
      assert(dialog.querySelector(".feedback--error").textContent.includes(message), "The specific failure message was not shown.");
      assert(!dialog.querySelector("button[type='submit']").disabled, "A failed save should allow retry.");
      assert(
        state.users.find((user) => user.id === 8).status === "Active",
        "A failed save must not update the displayed user record.",
      );
      assert(state.userUpdateCalls === 1, "Each failed operation should send one update request.");
      dialog.close();
      await waitFor(() => root.querySelector("dialog.admin-user-dialog") === null);
    }
    state.userUpdateError = null;
  });

  await runTest("place creation validates required fields and supports a mocked 409 conflict", async () => {
    state.placeCreates = 0;
    state.placeConflict = false;
    mountAdminPlaceForm(root, context);
    const form = root.querySelector("form.admin-form");
    for (const input of form.querySelectorAll('input:not([type="file"]), textarea')) {
      assert(input.placeholder.trim() !== "", `Missing helpful place-form placeholder for ${input.name}.`);
    }
    assert(
      form.querySelector('input[type="file"]').accept === "image/jpeg,image/png,image/webp,image/gif",
      "The image upload field does not restrict its accepted MIME types.",
    );
    for (const [name, value] of [
      ["name", "New place"],
      ["country", "Testland"],
      ["city", "New City"],
      ["category", "Culture"],
      ["image_url", "./fixtures/harbor.svg"],
    ]) {
      form.querySelector(`[name="${name}"]`).value = value;
    }
    form.querySelector('[name="image_url"]').dispatchEvent(new Event("input", { bubbles: true }));
    assert(form.querySelector(".admin-place-image-preview img")?.src.endsWith("/tests/fixtures/harbor.svg"), "The image URL preview did not use the entered API value.");
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await waitFor(() => state.placeCreates === 1);
    assert(state.lastPlaceBody.name === "New place", "The place request body did not use form values.");
    assert(state.lastPlaceBody.image_url === "./fixtures/harbor.svg", "URL-only place creation did not send image_url.");
    assert(state.lastNavigation.route === "admin/places/44", "Create navigation did not use the service-returned ID.");

    mountAdminPlaceForm(root, context);
    const uploadForm = root.querySelector("form.admin-form");
    for (const [name, value] of [
      ["name", "Uploaded place"],
      ["country", "Testland"],
      ["city", "New City"],
      ["category", "Culture"],
    ]) {
      uploadForm.querySelector(`[name="${name}"]`).value = value;
    }
    const uploadFile = createImageFile("place.png");
    selectImageFile(uploadForm.querySelector('input[type="file"]'), uploadFile);
    assert(
      uploadForm.querySelector(".admin-place-image-preview img")?.src.startsWith("blob:"),
      "The selected file did not appear in the live preview.",
    );
    await uploadForm.querySelector(".admin-place-image-preview img").decode();
    const removeUploadedFile = uploadForm.querySelector(".admin-place-image-upload button");
    assert(!removeUploadedFile.hidden, "The selected-file removal control did not appear.");
    uploadForm.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await waitFor(() => state.placeCreates === 2);
    assert(state.placeImageUploads === 1, "The selected image file was not uploaded before place creation.");
    assert(state.lastPlaceImageFile === uploadFile, "The image upload did not use the selected file.");
    assert(
      state.lastPlaceBody.image_url === "/backend/public/uploads/places/mock-image.png",
      "The returned image URL was not used by JSON place creation.",
    );

    state.lastPlaceUpdate = null;
    mountAdminPlaceForm(root, { ...context, id: 4 });
    await waitFor(() => root.querySelector('form.admin-form [name="image_url"]'));
    const preserveForm = root.querySelector("form.admin-form");
    assert(
      preserveForm.querySelector(".admin-place-image-preview img")?.src.endsWith("/tests/fixtures/harbor.svg"),
      "The existing image was not previewed when editing.",
    );
    preserveForm.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await waitFor(() => state.lastPlaceUpdate !== null);
    assert(
      state.lastPlaceUpdate.body.image_url === "./fixtures/harbor.svg",
      "Editing without an image change did not preserve the existing image URL.",
    );

    state.lastPlaceUpdate = null;
    mountAdminPlaceForm(root, { ...context, id: 4 });
    await waitFor(() => root.querySelector('form.admin-form [name="image_url"]'));
    const replaceForm = root.querySelector("form.admin-form");
    const replacementFile = createImageFile("replacement.png");
    const replaceInput = replaceForm.querySelector('input[type="file"]');
    selectImageFile(replaceInput, replacementFile);
    const clearReplacement = replaceForm.querySelector(".admin-place-image-upload button");
    clearReplacement.click();
    assert(clearReplacement.hidden, "Clearing the selected file did not hide its removal control.");
    assert(
      replaceForm.querySelector(".admin-place-image-preview img")?.src.endsWith("/tests/fixtures/harbor.svg"),
      "Clearing the selected file did not restore the existing image preview.",
    );
    selectImageFile(replaceInput, replacementFile);
    replaceForm.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await waitFor(() => state.lastPlaceUpdate !== null);
    assert(
      state.lastPlaceUpdate.body.image_url === "/backend/public/uploads/places/mock-image.png",
      "The new upload URL was not used to replace the existing image.",
    );
    assert(state.placeImageUploads === 2, "Editing with a new image did not upload it.");

    mountAdminPlaceForm(root, context);
    const invalidForm = root.querySelector("form.admin-form");
    const invalidInput = invalidForm.querySelector('input[type="file"]');
    const priorUploads = state.placeImageUploads;
    const invalidType = new File(["not an image"], "notes.txt", { type: "text/plain" });
    selectImageFile(invalidInput, invalidType);
    assert(
      document.querySelector(".admin-place-toast--error")?.textContent.includes("JPG, JPEG, PNG, WEBP, or GIF"),
      "An invalid file type did not show an error toast.",
    );
    const oversizedFile = new File(
      [new Uint8Array(5 * 1024 * 1024 + 1)],
      "large.png",
      { type: "image/png" },
    );
    selectImageFile(invalidInput, oversizedFile);
    assert(
      document.querySelector(".admin-place-toast--error")?.textContent.includes("no larger than 5 MB"),
      "An oversized image did not show an error toast.",
    );
    assert(state.placeImageUploads === priorUploads, "An invalid file was uploaded.");

    state.placeConflict = true;
    mountAdminPlaceForm(root, context);
    const conflictForm = root.querySelector("form.admin-form");
    for (const [name, value] of [
      ["name", "Conflict place"],
      ["country", "Testland"],
      ["city", "New City"],
      ["category", "Culture"],
    ]) {
      conflictForm.querySelector(`[name="${name}"]`).value = value;
    }
    conflictForm.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await waitFor(() => root.textContent.includes("could not save this place"));
    state.placeConflict = false;
  });

  await runTest("place list shows an explicit empty state", async () => {
    state.emptyPlaces = true;
    mountAdminPlaces(root, { ...context, filters: {}, pageNumber: 1 });
    await waitFor(() => root.textContent.includes("No places matched these filters."));
    state.emptyPlaces = false;
  });

  await runTest("place list renders and fetches the image URL returned by the API", async () => {
    state.emptyPlaces = false;
    mountAdminPlaces(root, { ...context, filters: {}, pageNumber: 1 });
    await waitFor(() => root.querySelector(".admin-place-card img"));
    const image = root.querySelector(".admin-place-card img");
    assert(image.src.endsWith("/tests/fixtures/harbor.svg"), "The place card did not use the service image URL.");
    image.loading = "eager";
    await waitFor(() => image.complete && image.naturalWidth > 0);
  });

  await runTest("place detail confirms delete and uses mocked service response", async () => {
    state.placeDeletes = 0;
    const originalConfirm = globalThis.confirm;
    globalThis.confirm = () => true;
    try {
      mountAdminPlaceDetail(root, { ...context, id: "4" });
      await waitFor(() => root.querySelector(".admin-detail-card button"));
      assert(root.querySelector(".admin-detail-card img")?.src.endsWith("/tests/fixtures/harbor.svg"), "The place detail did not render the service image URL.");
      root.querySelector(".admin-detail-card button").click();
      await waitFor(() => state.placeDeletes === 1);
      assert(state.lastNavigation.route === "admin/places", "Place deletion did not return to place management.");
    } finally {
      globalThis.confirm = originalConfirm;
    }
  });

  await runTest("tour plan ordered-place selection and create request use displayed order", async () => {
    state.planCreates = 0;
    state.planBody = null;
    mountAdminPlanForm(root, context);
    await waitFor(() => root.querySelector('select[name="place_picker"] option[value="5"]'));
    for (const input of root.querySelectorAll("form.admin-form input, form.admin-form textarea")) {
      assert(input.placeholder.trim() !== "", `Missing helpful tour-plan placeholder for ${input.name}.`);
    }
    assert(root.querySelector(".admin-places-layout"), "Ordered places did not render as a two-panel layout.");
    assert(root.querySelector(".admin-places-count").textContent === "0 places selected", "The empty itinerary count is incorrect.");
    assert(root.querySelector(".admin-places-empty"), "The empty itinerary guidance is missing.");
    assert(root.querySelector('select[name="place_picker"] option').textContent === "Choose a place", "Place selection prompt is missing.");
    for (const [name, value] of [
      ["title", "Admin plan"],
      ["duration_days", "2"],
      ["price", "45.00"],
      ["currency", "USD"],
      ["max_participants", "8"],
    ]) {
      root.querySelector(`[name="${name}"]`).value = value;
    }
    const picker = root.querySelector('select[name="place_picker"]');
    picker.value = "4";
    picker.dispatchEvent(new Event("change", { bubbles: true }));
    picker.value = "5";
    picker.dispatchEvent(new Event("change", { bubbles: true }));
    assert(root.querySelectorAll(".admin-ordered-place").length === 2, "Selecting places did not add them to the itinerary.");
    assert(root.querySelector(".admin-places-count").textContent === "2 places selected", "The selected-place count did not update.");
    assert(root.querySelectorAll(".admin-ordered-place__content img").length === 2, "Selected place images did not render in the ordered itinerary.");
    root.querySelector('button[aria-label="Move Ridge up"]').click();
    assert(root.querySelector('button[aria-label="Move Ridge up"]').disabled, "Move up should be disabled for the first itinerary item.");
    assert(root.querySelector('button[aria-label="Move Harbor down"]').disabled, "Move down should be disabled for the last itinerary item.");
    root.querySelector("form.admin-form").dispatchEvent(new Event("submit", {
      bubbles: true,
      cancelable: true,
    }));
    await waitFor(() => state.planCreates === 1);
    assert(state.planBody.places.map((item) => item.id).join(",") === "5,4", "Ordered places were submitted in the wrong order.");
    root.querySelector('button[aria-label="Remove Ridge"]').click();
    assert(root.querySelectorAll(".admin-ordered-place").length === 1, "Removing a place did not update the itinerary.");
    assert(root.querySelector(".admin-places-count").textContent === "1 place selected", "The selected-place count did not update after removal.");
  });

  await runTest("tour plan deletion uses confirmation and shows a mocked 409 conflict", async () => {
    state.planDeleteConflict = true;
    const originalConfirm = globalThis.confirm;
    globalThis.confirm = () => true;
    try {
      mountAdminPlanDetail(root, { ...context, id: "21" });
      await waitFor(() => root.querySelector(".admin-place-item img"));
      await waitFor(() => [...root.querySelectorAll("button")]
        .some((button) => button.textContent === "Delete tour plan"));
      [...root.querySelectorAll("button")]
        .find((button) => button.textContent === "Delete tour plan")
        .click();
      await waitFor(() => root.textContent.includes("related records exist"));
    } finally {
      globalThis.confirm = originalConfirm;
      state.planDeleteConflict = false;
    }
  });

  await runTest("schedule list renders guide details and performs mocked Admin guide assignment", async () => {
    state.users = usersSeed.map((user) => ({ ...user }));
    state.assignments = 0;
    mountAdminSchedules(root, context);
    await waitFor(() => root.querySelector(".admin-schedule-card"));
    const card = root.querySelector(".admin-schedule-card");
    assert(card.textContent.includes("Guide One"), "The assigned guide name was not rendered.");
    const guideSelect = card.querySelector('select[name="guide-31"]');
    guideSelect.value = "9";
    card.querySelector("form").dispatchEvent(new Event("submit", {
      bubbles: true,
      cancelable: true,
    }));
    await waitFor(() => state.assignments === 1);
    assert(card.querySelector(".admin-assigned-guide").textContent.includes("Guide Two"), "Reassignment was not reflected in the card.");
    assert(![...card.querySelectorAll("button")].some((button) => /cancel|delete/i.test(button.textContent)), "Schedule cancellation/deletion must not be exposed.");
  });

  await runTest("schedule creation includes a selected guide while edit fields remain source-supported", async () => {
    state.scheduleCreates = 0;
    mountAdminScheduleForm(root, context);
    await waitFor(() => root.querySelector('select[name="tour_plan_id"] option[value="21"]'));
    for (const input of root.querySelectorAll('form.admin-form input:not([type="datetime-local"]), form.admin-form textarea')) {
      assert(input.placeholder.trim() !== "", `Missing helpful schedule placeholder for ${input.name}.`);
    }
    root.querySelector('[name="tour_plan_id"]').value = "21";
    root.querySelector('[name="start_datetime"]').value = "2035-06-01T09:00";
    root.querySelector('[name="end_datetime"]').value = "2035-06-01T13:00";
    root.querySelector('[name="meeting_point"]').value = "Harbor entrance";
    root.querySelector('[name="total_seats"]').value = "12";
    root.querySelector('[name="guide_id"]').value = "9";
    root.querySelector("form.admin-form").dispatchEvent(new Event("submit", {
      bubbles: true,
      cancelable: true,
    }));
    await waitFor(() => state.scheduleCreates === 1);
    assert(state.scheduleBody.planId === "21", "The selected plan ID was not submitted.");
    assert(state.scheduleBody.guide_id === 9, "The selected guide ID was not submitted.");
  });

  await runTest("Admin participants render only API-provided participant fields and pagination", async () => {
    state.participantError = false;
    mountAdminParticipants(root, { ...context, scheduleId: "31", pageNumber: 2 });
    await waitFor(() => root.textContent.includes("MOCK-REF-31"));
    assert(root.textContent.includes("Synthetic Participant"), "Participant name did not render.");
    assert(root.textContent.includes("Confirmed participants"), "Schedule participant totals did not render.");
    assert(root.querySelector(".admin-pagination"), "Participant pagination was not rendered.");
    assert(state.lastParticipantsPage === 2, "The selected participant page was not requested.");
    assert(![...root.querySelectorAll("button")].some((button) => /cancel booking|edit booking/i.test(button.textContent)), "Booking modification actions must not be exposed.");
  });

  await runTest("Admin participant permission errors are announced", async () => {
    state.participantError = true;
    mountAdminParticipants(root, { ...context, scheduleId: "31", pageNumber: 1 });
    await waitFor(() => root.querySelector(".feedback--error"));
    assert(root.textContent.includes("denied participant access"), "The backend 403 feedback was not shown.");
    state.participantError = false;
  });

  await runTest("Admin profile uses shared profile endpoints and keeps email read-only", async () => {
    mountAdminProfile(root, context);
    await waitFor(() => root.querySelector('[name="email"]'));
    assert(root.querySelector('[name="email"]').readOnly, "Admin email should remain read-only.");
    assert(root.querySelectorAll('input[type="password"]').length === 0, "Admin profile must not expose password fields.");
    for (const input of root.querySelectorAll(".admin-form input:not([readonly]), .admin-form textarea")) {
      assert(input.placeholder.trim() !== "", `Missing helpful profile placeholder for ${input.name}.`);
    }
  });

  await runTest("Admin dashboard fits narrow, tablet, and desktop viewports", async () => {
    mountAdminOverview(root, context);
    await waitFor(() => root.querySelector(".dashboard-sidebar"));
    assert(document.documentElement.scrollWidth <= window.innerWidth, "Admin layout overflows horizontally.");
    const columns = getComputedStyle(root.querySelector(".dashboard-shell"))
      .gridTemplateColumns.trim().split(/\s+/).length;
    if (window.innerWidth <= 896) {
      assert(columns === 1, "Admin sidebar should stack at mobile and tablet widths.");
    } else {
      assert(columns === 2, "Admin sidebar and content should use desktop columns.");
    }
  });

  await runTest("ordered places uses responsive panels without horizontal overflow", async () => {
    mountAdminPlanForm(root, context);
    await waitFor(() => root.querySelector(".admin-places-layout"));
    assert(root.querySelectorAll(".admin-places-panel").length === 2, "The selector and itinerary panels are missing.");
    assert(document.documentElement.scrollWidth <= window.innerWidth, "Ordered places causes horizontal overflow.");
  });
}

void run();
