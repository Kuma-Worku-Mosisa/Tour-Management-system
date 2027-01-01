import { createDashboardShell, disposeDashboardShell } from "../js/components/dashboard-sidebar.js";

const root = document.getElementById("test-root");
const summary = document.getElementById("test-summary");
const results = document.getElementById("test-results");
const roles = {
  Customer: {
    user: { id: 1, full_name: "Test Customer", role: "Customer" },
    routes: [
      ["Overview", "layout-dashboard"],
      ["Places", "map-pin"],
      ["Explore Tours", "compass"],
      ["My Bookings", "ticket"],
    ],
    profileIcon: "user-circle",
  },
  Manager: {
    user: { id: 2, full_name: "Test Manager", role: "Manager" },
    routes: [
      ["Overview", "layout-dashboard"],
      ["My Tour Plans", "map"],
      ["My Schedules", "calendar-days"],
      ["Participants", "users-round"],
    ],
    profileIcon: "user-circle",
  },
  Admin: {
    user: { id: 3, full_name: "Test Admin", role: "Admin" },
    routes: [
      ["Overview", "layout-dashboard"],
      ["User Management", "users"],
      ["Places", "map-pin"],
      ["Tour Plans", "map"],
      ["Schedules", "calendar-days"],
      ["Participants", "users-round"],
    ],
    profileIcon: "user-circle",
  },
};

let passed = 0;
const failures = [];

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function mount(role, activeRoute = "home", onLogout = () => {}) {
  return createDashboardShell(root, {
    user: roles[role].user,
    role,
    activeRoute,
    onLogout,
  });
}

async function runTest(name, test) {
  const item = document.createElement("li");
  try {
    await test();
    item.textContent = `PASS ${name}`;
    passed += 1;
  } catch (error) {
    item.textContent = `FAIL ${name}: ${error.message}`;
    failures.push(`${name}: ${error.stack ?? error.message}`);
  }
  results.append(item);
}

for (const [role, configuration] of Object.entries(roles)) {
  await runTest(`${role} navigation exposes only authorized items and expected icons`, () => {
    mount(role);
    const sidebar = root.querySelector(".dashboard-sidebar");
    const links = [...sidebar.querySelectorAll(".dashboard-sidebar__nav a")];
    assert(
      links.map((link) => link.textContent.trim()).join("|")
        === configuration.routes.map(([label]) => label).join("|"),
      `${role} navigation labels do not match its allowed menu.`,
    );
    assert(
      links.map((link) => link.querySelector("svg")?.dataset.icon).join("|")
        === configuration.routes.map(([, icon]) => icon).join("|"),
      `${role} navigation icons do not match the shared icon mapping.`,
    );
    assert(
      sidebar.querySelector(".dashboard-sidebar__footer a svg")?.dataset.icon === configuration.profileIcon,
      `${role} profile icon is missing.`,
    );
    assert(
      sidebar.querySelector(".dashboard-sidebar__footer button svg")?.dataset.icon === "log-out",
      `${role} logout icon is missing.`,
    );
    assert(!sidebar.textContent.includes("Admin-only action"), "The sidebar contains an unauthorized item.");
  });
}

await runTest("Nested Customer, Manager, and Admin routes highlight the correct parent", () => {
  for (const [role, route, href] of [
    ["Customer", "place-detail", "#places"],
    ["Manager", "manager-plan-edit", "#manager/plans"],
    ["Admin", "admin-place-edit", "#admin/places"],
  ]) {
    mount(role, route);
    const active = root.querySelector('[aria-current="page"]');
    assert(active?.getAttribute("href") === href, `${role} nested route did not highlight its parent.`);
  }
});

await runTest("Logout uses only the supplied existing logout callback", () => {
  let logoutCalls = 0;
  mount("Admin", "admin-overview", () => {
    logoutCalls += 1;
  });
  root.querySelector(".dashboard-sidebar__logout").click();
  assert(logoutCalls === 1, "The existing logout callback was not invoked exactly once.");
});

await runTest("Active item has aria-current and navigation has an accessible name", () => {
  mount("Customer", "places");
  assert(
    root.querySelector('.dashboard-sidebar__link[href="#places"][aria-current="page"]') !== null,
    "The active link is missing aria-current=page.",
  );
  assert(
    root.querySelector('nav[aria-label="Customer dashboard menu"]') !== null,
    "The navigation landmark is not named.",
  );
});

await runTest("Mobile drawer opens, traps keyboard focus, closes with Escape, and restores focus", () => {
  mount("Customer", "places");
  const toggle = root.querySelector(".dashboard-drawer-toggle");
  const sidebar = root.querySelector(".dashboard-sidebar");
  if (window.innerWidth > 896) {
    assert(toggle.hidden, "The drawer toggle should not be shown on desktop.");
    return;
  }
  assert(!toggle.hidden, "The drawer toggle should be shown on mobile/tablet.");
  toggle.click();
  assert(toggle.getAttribute("aria-expanded") === "true", "The drawer did not open.");
  assert(!sidebar.inert && sidebar.getAttribute("aria-hidden") === null, "The open drawer is unavailable to assistive technology.");
  assert(sidebar.contains(document.activeElement), "Opening the drawer did not move focus into it.");
  const lastControl = sidebar.querySelector(".dashboard-sidebar__logout");
  lastControl.focus();
  sidebar.closest(".dashboard-shell").dispatchEvent(new KeyboardEvent("keydown", {
    key: "Tab",
    bubbles: true,
  }));
  assert(document.activeElement === sidebar.querySelector("a[href]"), "Tab did not wrap from the last drawer control.");
  sidebar.closest(".dashboard-shell").dispatchEvent(new KeyboardEvent("keydown", {
    key: "Escape",
    bubbles: true,
  }));
  assert(toggle.getAttribute("aria-expanded") === "false", "Escape did not close the drawer.");
  assert(sidebar.inert && sidebar.getAttribute("aria-hidden") === "true", "The closed drawer remains accessible.");
  assert(document.activeElement === toggle, "Closing the drawer did not restore focus.");
});

await runTest("Selecting a mobile navigation item closes the drawer", () => {
  mount("Manager", "manager-overview");
  const toggle = root.querySelector(".dashboard-drawer-toggle");
  if (window.innerWidth > 896) {
    return;
  }
  toggle.click();
  root.querySelector('.dashboard-sidebar__nav a[href="#manager/plans"]').click();
  assert(toggle.getAttribute("aria-expanded") === "false", "Navigation did not close the drawer.");
});

await runTest("Dashboard shell does not cause page-level horizontal overflow", () => {
  mount("Admin", "admin-overview");
  assert(document.documentElement.scrollWidth <= window.innerWidth, "Dashboard overflows the viewport horizontally.");
});

disposeDashboardShell();
summary.textContent = failures.length === 0
  ? `${passed} passed, 0 failed`
  : `${passed} passed, ${failures.length} failed`;
summary.dataset.failed = String(failures.length);
if (failures.length > 0) {
  summary.setAttribute("aria-label", failures.join("\n"));
}
