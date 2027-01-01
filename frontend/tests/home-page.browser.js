const SESSION_KEY = "group9.auth.session.v1";
const root = document.querySelector("#route-content");
const summary = document.querySelector("#home-test-summary");
const results = document.querySelector("#home-test-results");
const requestLog = [];
let passed = 0;
const failures = [];
const scenario = new URLSearchParams(globalThis.location.search).get("scenario");

if (scenario?.startsWith("logout")) {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify({
    version: 1,
    token: "synthetic-home-test-token",
    expiresAt: "2030-01-01T00:00:00.000Z",
    user: { id: 42, full_name: "Test Customer", role: "Customer" },
  }));
} else {
  sessionStorage.removeItem(SESSION_KEY);
}

function mockResponse(statusCode, data) {
  return {
    status: statusCode,
    ok: statusCode >= 200 && statusCode < 300,
    json: async () => ({
      status: statusCode >= 200 && statusCode < 300 ? "success" : "error",
      message: "Mocked response.",
      data,
      errors: [],
    }),
  };
}

globalThis.__homePageRequestLog = requestLog;
globalThis.fetch = async (input, options = {}) => {
  const url = new URL(input);
  const method = options.method ?? "GET";
  requestLog.push({
    path: url.pathname,
    method,
  });
  if (scenario?.startsWith("logout") && method === "GET" && url.pathname.endsWith("/users/me")) {
    return mockResponse(200, {
      user: { id: 42, full_name: "Test Customer", role: "Customer" },
    });
  }
  if (scenario === "logout" && method === "POST" && url.pathname.endsWith("/auth/logout")) {
    return mockResponse(200, { logged_out: true });
  }
  if (scenario === "logout-denied" && method === "POST" && url.pathname.endsWith("/auth/logout")) {
    return mockResponse(403, []);
  }
  throw new Error("Unexpected request in the mocked Home page test.");
};

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function waitFor(predicate, message) {
  const deadline = Date.now() + 2000;
  while (Date.now() < deadline) {
    if (predicate()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error(message);
}

async function runTest(name, operation) {
  const item = document.createElement("li");
  try {
    await operation();
    item.textContent = `PASS ${name}`;
    passed += 1;
  } catch (error) {
    item.textContent = `FAIL ${name}: ${error.message}`;
    failures.push(`${name}: ${error.stack ?? error.message}`);
  }
  results.append(item);
  summary.textContent = `${passed} passed, ${failures.length} failed`;
  summary.dataset.failed = String(failures.length);
}

await import("../js/app.js");

async function runGuestHomeTests() {
  await runTest("Landing page renders the requested tourism sections and primary actions", () => {
    assert(root.querySelector("h1")?.textContent === "Discover Places. Experience More.", "The tourism hero heading is missing.");
    assert(root.querySelector("#home-introduction-title") !== null, "The welcome section is missing.");
    assert(root.querySelector("#home-features-title") !== null, "The platform features section is missing.");
    assert(root.querySelectorAll(".home-feature").length === 3, "The three platform features did not render.");
    assert(root.querySelector("#home-getting-started-title") !== null, "The getting-started section is missing.");
    assert(root.querySelector('a[href="#tours"]').textContent === "Explore Tours", "The Explore Tours action is missing.");
    assert(root.querySelector('a[href="#login"]').textContent === "Sign in", "The sign-in action is missing.");
  });

  await runTest("Hero artwork is accessible and does not claim a real destination", () => {
    const artwork = root.querySelector(".home-hero__illustration");
    assert(artwork?.getAttribute("role") === "img", "The illustration is not exposed as an image.");
    assert(artwork.querySelector("title")?.textContent === "Abstract travel illustration", "The illustration title is missing.");
    assert(artwork.querySelector("desc")?.textContent.includes("does not depict a specific destination"), "The illustration description makes no destination claim.");
  });

  await runTest("Guest discovery links pass through the existing sign-in guard", async () => {
    root.querySelector('a[href="#tours"]').click();
    await waitFor(
      () => globalThis.location.hash === "#login" && root.querySelector("h1")?.textContent === "Sign in",
      "The protected tour route did not redirect the guest to the existing sign-in page.",
    );
    globalThis.location.hash = "#home";
    await waitFor(
      () => root.querySelector(".home-page") !== null,
      "The guest Home route did not return after sign-in navigation was tested.",
    );
  });

  await runTest("Header navigation has active state and a working mobile menu", () => {
    const container = document.querySelector("#primary-navigation");
    const homeLink = container.querySelector('a[href="#home"]');
    const toggle = container.querySelector(".navigation-toggle");
    assert(homeLink?.getAttribute("aria-current") === "page", "Home is not marked as the active navigation item.");
    assert(toggle?.getAttribute("aria-controls") === "primary-navigation-menu", "The menu toggle does not identify its navigation.");
    if (window.innerWidth <= 640) {
      toggle.click();
      assert(toggle.getAttribute("aria-expanded") === "true", "The mobile navigation did not open.");
      assert(document.activeElement === container.querySelector('a[href="#home"]'), "Opening the menu did not move focus into it.");
      container.querySelector(".primary-navigation").dispatchEvent(new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
      }));
      assert(toggle.getAttribute("aria-expanded") === "false", "Escape did not close the mobile navigation.");
      assert(document.activeElement === toggle, "Closing the menu did not restore focus.");
    } else {
      assert(getComputedStyle(toggle).display === "none", "The mobile menu toggle is visible on desktop.");
    }
  });

  await runTest("Selecting a mobile navigation link closes the menu and uses the existing route", async () => {
    const container = document.querySelector("#primary-navigation");
    if (window.innerWidth > 640) {
      return;
    }
    container.querySelector(".navigation-toggle").click();
    container.querySelector('a[href="#login"]').click();
    await waitFor(
      () => globalThis.location.hash === "#login" && root.querySelector("h1")?.textContent === "Sign in",
      "Selecting Sign in from the mobile menu did not navigate to the existing sign-in page.",
    );
    assert(
      document.querySelector("#primary-navigation .navigation-toggle").getAttribute("aria-expanded") === "false",
      "The mobile menu remained expanded after navigation.",
    );
    globalThis.location.hash = "#home";
    await waitFor(() => root.querySelector(".home-page") !== null, "The Home page did not return after navigation testing.");
  });

  await runTest("Footer includes the platform description and existing public routes", () => {
    const footer = document.querySelector(".site-footer");
    assert(footer.textContent.includes("Group 9 Tour Management"), "The platform name is missing from the footer.");
    assert(footer.querySelector('a[href="#home"]') !== null, "The footer Home link is missing.");
    assert(footer.querySelector('a[href="#login"]') !== null, "The footer Sign in link is missing.");
    assert(footer.querySelector('a[href="#register"]') !== null, "The footer Register link is missing.");
    assert(footer.textContent.includes(String(new Date().getFullYear())), "The footer copyright year is missing or stale.");
  });

  await runTest("Ordinary homepage hides API diagnostics and performs no startup API request", () => {
    assert(document.querySelector("#api-configuration-status").hidden, "Development API diagnostics are visible to ordinary visitors.");
    assert(!document.body.textContent.includes("API URL configured"), "Technical API configuration text is visible on Home.");
    assert(requestLog.length === 0, "The guest homepage made an unnecessary API request.");
  });
}

if (scenario?.startsWith("logout")) {
  await runTest("Mocked Customer session loads without a live API request", async () => {
    await waitFor(
      () => document.querySelector(".dashboard-shell") !== null,
      "The synthetic Customer session was not validated through the mocked API.",
    );
    assert(requestLog.filter(({ path }) => path.endsWith("/users/me")).length === 1, "The session validation request was not mocked exactly once.");
  });

  await runTest("Logout feedback is accurate, accessible, and temporary", async () => {
    document.querySelector(".dashboard-sidebar__logout").click();
    const status = document.querySelector("#session-status");
    const expectedMessage = scenario === "logout"
      ? "service confirmed that this token was revoked"
      : "remote revocation is unconfirmed";
    await waitFor(
      () => !status.hidden && status.textContent.includes(expectedMessage),
      "The mocked logout feedback did not match the service outcome.",
    );
    assert(
      status.dataset.kind === (scenario === "logout" ? "success" : "warning"),
      "Logout feedback did not reflect the service outcome.",
    );
    if (scenario === "logout-denied") {
      assert(!status.textContent.includes("confirmed that this token was revoked"), "A denied logout was shown as successfully revoked.");
    }
    assert(status.getAttribute("role") === "status", "Logout feedback is not announced as a status.");
    assert(requestLog.filter(({ path, method }) => path.endsWith("/auth/logout") && method === "POST").length === 1, "Logout sent a duplicate request.");
    await new Promise((resolve) => setTimeout(resolve, 6700));
    assert(status.hidden, "Logout feedback did not clear after its temporary display.");
    assert(document.querySelector(".home-page") !== null, "Clearing logout feedback removed the public Home page.");
  });
} else {
  await runGuestHomeTests();
}
