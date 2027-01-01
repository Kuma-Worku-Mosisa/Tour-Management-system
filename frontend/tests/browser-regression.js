import { renderEmptyState, renderFeedback, renderLoading } from "../js/components/feedback.js";
import { isSafeInternalHref, renderNavigation } from "../js/components/navigation.js";

const summary = document.querySelector("#summary");
const results = document.querySelector("#results");
const outcomes = [];

function record(name, operation) {
  try {
    operation();
    outcomes.push({ name, passed: true });
  } catch (error) {
    outcomes.push({ name, passed: false, message: error.message });
  }
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function assertRejectedNavigation(href) {
  const container = document.createElement("div");
  let rejected = false;
  try {
    renderNavigation(container, [{ label: "Unsafe", href }], "");
  } catch (error) {
    rejected = error instanceof TypeError;
  }
  assert(rejected, `Expected unsafe navigation URL to be rejected: ${href}`);
}

async function checkStartupAndResponsiveLayout() {
  const frame = document.createElement("iframe");
  frame.title = "Application startup verification";
  frame.style.position = "fixed";
  frame.style.left = "-2000px";
  frame.style.top = "0";
  frame.style.height = "800px";
  frame.style.width = "360px";

  const loaded = new Promise((resolve) => {
    frame.addEventListener("load", () => resolve(true), { once: true });
    frame.addEventListener("error", () => resolve(false), { once: true });
  });
  frame.src = "../index.html";
  document.body.append(frame);

  if (!await loaded) {
    throw new Error("The application shell did not load in the test frame.");
  }
  await new Promise((resolve) => setTimeout(resolve, 200));

  const appWindow = frame.contentWindow;
  const appDocument = frame.contentDocument;
  const apiRequests = appWindow.performance
    .getEntriesByType("resource")
    .filter((entry) => new URL(entry.name).pathname.includes("/api/v1"));
  assert(apiRequests.length === 0, `Unexpected API requests: ${apiRequests.map((item) => item.name).join(", ")}`);

  const mobileHasNoOverflow = appDocument.documentElement.scrollWidth <= appWindow.innerWidth
    && appDocument.body.scrollWidth <= appWindow.innerWidth;
  assert(mobileHasNoOverflow, "The application shell overflows at a 360px viewport.");

  frame.style.width = "1440px";
  await new Promise((resolve) => setTimeout(resolve, 100));
  const desktopHasNoOverflow = appDocument.documentElement.scrollWidth <= appWindow.innerWidth
    && appDocument.body.scrollWidth <= appWindow.innerWidth;
  assert(desktopHasNoOverflow, "The application shell overflows at a 1440px viewport.");

  frame.remove();
}

record("same-origin navigation renders safely", () => {
  const container = document.createElement("div");
  renderNavigation(container, [{ label: "Home", href: "./index.html" }], "./index.html");
  const link = container.querySelector("a");
  assert(link !== null, "Expected a rendered navigation link.");
  assert(new URL(link.href).origin === window.location.origin, "Navigation link escaped the current origin.");
});

record("cross-origin, protocol-relative, backslash, and unsafe-scheme navigation is rejected", () => {
  for (const href of [
    "https://attacker.example/path",
    "//attacker.example/path",
    "/\\attacker.example/path",
    "javascript:alert(1)",
    "data:text/html,unsafe",
  ]) {
    assertRejectedNavigation(href);
  }
  assert(isSafeInternalHref("./index.html", window.location.href), "Expected relative URL to be accepted.");
});

record("success feedback clears a preceding loading state", () => {
  const container = document.createElement("div");
  renderLoading(container);
  assert(container.getAttribute("aria-busy") === "true", "Loading must set aria-busy.");
  renderFeedback(container, "Saved.", "success");
  assert(container.getAttribute("aria-busy") === "false", "Success must clear aria-busy.");
});

record("error feedback clears a preceding loading state", () => {
  const container = document.createElement("div");
  renderLoading(container);
  renderFeedback(container, "Request failed.", "error");
  assert(container.getAttribute("aria-busy") === "false", "Error must clear aria-busy.");
  assert(container.querySelector('[role="alert"]') !== null, "Error feedback must remain an alert.");
});

record("empty state clears a preceding loading state", () => {
  const container = document.createElement("div");
  renderLoading(container);
  renderEmptyState(container, "No results.");
  assert(container.getAttribute("aria-busy") === "false", "Empty state must clear aria-busy.");
});

const startupResult = await checkStartupAndResponsiveLayout()
  .then(() => ({ name: "startup makes no API requests and layout has no overflow at 360px/1440px", passed: true }))
  .catch((error) => ({
    name: "startup makes no API requests and layout has no overflow at 360px/1440px",
    passed: false,
    message: error.message,
  }));
outcomes.push(startupResult);

for (const outcome of outcomes) {
  const item = document.createElement("li");
  item.textContent = `${outcome.passed ? "PASS" : "FAIL"}: ${outcome.name}${outcome.message ? ` — ${outcome.message}` : ""}`;
  results.append(item);
}

const failures = outcomes.filter((outcome) => !outcome.passed).length;
summary.textContent = `${outcomes.length - failures}/${outcomes.length} browser checks passed.`;
summary.dataset.result = failures === 0 ? "pass" : "fail";
