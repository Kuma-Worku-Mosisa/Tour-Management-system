import { createAuthApi } from "../js/api/auth.js";
import { createApiClient } from "../js/api/client.js";
import { createSessionStore } from "../js/auth/session.js";
import { mountLoginPage, mountRegistrationPage } from "../js/pages/auth.js";

const summary = document.querySelector("#phase2a-summary");
const results = document.querySelector("#phase2a-results");
const testRoot = document.querySelector("#phase2a-test-root");
const outcomes = [];
const API_BASE_URL = "https://group9.example.test/proxy/api/v1";

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

async function record(name, operation) {
  try {
    await operation();
    outcomes.push({ name, passed: true });
  } catch (error) {
    outcomes.push({ name, passed: false, message: error.message });
  }
}

function createFixture(mount, authApi) {
  const root = document.createElement("div");
  testRoot.replaceChildren(root);
  const entries = new Map();
  const sessionStore = createSessionStore({
    storage: {
      getItem(key) {
        return entries.get(key) ?? null;
      },
      setItem(key, value) {
        entries.set(key, String(value));
      },
      removeItem(key) {
        entries.delete(key);
      },
    },
  });
  mount(root, { authApi, sessionStore });
  return { root, sessionStore };
}

function fill(root, selector, value) {
  const input = root.querySelector(selector);
  assert(input !== null, `Missing test input: ${selector}`);
  input.value = value;
}

function submit(root) {
  const form = root.querySelector("form");
  assert(form !== null, "Expected an authentication form.");
  form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  return form;
}

function waitFor(predicate, message) {
  return new Promise((resolve, reject) => {
    const started = Date.now();
    function check() {
      if (predicate()) {
        resolve();
      } else if (Date.now() - started > 1500) {
        reject(new Error(message));
      } else {
        setTimeout(check, 0);
      }
    }
    check();
  });
}

function jsonResponse(status, payload) {
  return {
    status,
    ok: status >= 200 && status < 300,
    json: async () => payload,
  };
}

function envelope(status, data = {}, message = "Request completed.", errors = []) {
  return { status, message, data, errors };
}

function authApiFor(status, payload) {
  const client = createApiClient({
    baseUrl: API_BASE_URL,
    fetchImpl: async () => jsonResponse(status, payload),
  });
  return createAuthApi(client);
}

function fillTourist(root) {
  fill(root, "#tourist-full-name", "Tourist Example");
  fill(root, "#tourist-email", "tourist@example.test");
  fill(root, "#tourist-password", "Tourist123");
  fill(root, "#tourist-confirm-password", "Tourist123");
  fill(root, "#tourist-phone", "912345678");
  fill(root, "#tourist-country", "Sri Lanka");
}

function fillGuide(root) {
  fill(root, "#manager-full-name", "Guide Example");
  fill(root, "#manager-email", "guide@example.test");
  fill(root, "#manager-password", "Guide1234");
  fill(root, "#manager-confirm-password", "Guide1234");
  fill(root, "#manager-phone", "912345678");
  fill(root, "#manager-license-number", "LIC-10");
  fill(root, "#manager-languages", "English");
  fill(root, "#manager-experience-years", "4");
  fill(root, "#manager-specialization", "Nature");
  fill(root, "#manager-biography", "An experienced guide.");
}

await record("tourist registration sends the right fields and never authenticates", async () => {
  let call;
  const { root, sessionStore } = createFixture(mountRegistrationPage, {
    async register(accountType, fields) {
      call = { accountType, fields };
      return { user: { id: 5, role: "Customer" } };
    },
  });
  fillTourist(root);
  fill(root, "#tourist-full-name", "  Tourist Example  ");
  fill(root, "#tourist-country", " Ethiopia ");
  submit(root);
  await waitFor(() => root.querySelector("form") === null, "Tourist registration did not finish.");

  assert(call.accountType === "tourist", "Expected canonical tourist account type.");
  assert(call.fields.full_name === "Tourist Example", "Tourist name was not trimmed before submission.");
  assert(call.fields.country === "Ethiopia", "Tourist country was not trimmed before submission.");
  assert(call.fields.password === "Tourist123", "Original password was not preserved.");
  assert(!("confirm_password" in call.fields), "Confirmation password was sent to the API.");
  assert(!("license_number" in call.fields), "Tourist request contained Manager fields.");
  assert(sessionStore.getSession() === null, "Registration must not create a session.");
  assert(root.textContent.includes("Registration succeeded."), "Expected success feedback.");
  assert(root.querySelector('a[href="#login"]') !== null, "Expected sign-in navigation.");
});

await record("Manager registration sends professional fields without tourist-only fields", async () => {
  let call;
  const { root, sessionStore } = createFixture(mountRegistrationPage, {
    async register(accountType, fields) {
      call = { accountType, fields };
      return { user: { id: 7, role: "Manager" } };
    },
  });
  const managerOption = root.querySelector("#registration-type-guide");
  managerOption.checked = true;
  managerOption.dispatchEvent(new Event("change", { bubbles: true }));
  fillGuide(root);
  submit(root);
  await waitFor(() => root.querySelector("form") === null, "Manager registration did not finish.");

  assert(call.accountType === "guide", "Expected canonical guide account type.");
  assert(call.fields.password === "Guide1234", "Original Manager password was not preserved.");
  assert(!("confirm_password" in call.fields), "Manager confirmation password was sent to the API.");
  assert(call.fields.experience_years === 4, "Expected experience years as an integer.");
  assert(call.fields.biography === "An experienced guide.", "Expected guide biography.");
  assert(!("country" in call.fields), "Manager request contained tourist-only country.");
  assert(sessionStore.getSession() === null, "Manager registration must not create a session.");
});

await record("registration validation is field-level and blocks duplicate submissions", async () => {
  let callCount = 0;
  let finishRequest;
  const request = new Promise((resolve) => {
    finishRequest = resolve;
  });
  const { root } = createFixture(mountRegistrationPage, {
    async register() {
      callCount += 1;
      return request;
    },
  });

  submit(root);
  assert(root.querySelector("#tourist-full-name").getAttribute("aria-invalid") === "true", "Missing name was not identified.");
  assert(root.querySelector("#tourist-email").getAttribute("aria-invalid") === "true", "Missing email was not identified.");
  assert(root.querySelector("#tourist-confirm-password").getAttribute("aria-invalid") === "true", "Missing confirmation was not identified.");
  assert(callCount === 0, "Invalid form should not submit.");

  fillTourist(root);
  const form = root.querySelector("form");
  form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  assert(callCount === 1, "Pending submission was sent more than once.");
  assert(form.querySelector('[type="submit"]').disabled, "Submit button should be disabled while pending.");
  assert(root.querySelector(".auth-feedback").getAttribute("aria-busy") === "true", "Loading state should be announced.");

  finishRequest({ user: { id: 5, role: "Customer" } });
  await waitFor(() => root.querySelector("form") === null, "Pending registration did not finish.");
});

await record("Manager registration rejects invalid email, password, and experience", () => {
  let callCount = 0;
  const { root } = createFixture(mountRegistrationPage, {
    async register() {
      callCount += 1;
      return { user: { id: 8, role: "Manager" } };
    },
  });
  const managerOption = root.querySelector("#registration-type-guide");
  managerOption.checked = true;
  managerOption.dispatchEvent(new Event("change", { bubbles: true }));
  fillGuide(root);
  fill(root, "#manager-email", "bad-email");
  fill(root, "#manager-password", "weak");
  fill(root, "#manager-experience-years", "101");
  submit(root);

  assert(root.querySelector("#manager-email").getAttribute("aria-invalid") === "true", "Invalid Manager email was accepted.");
  assert(root.querySelector("#manager-password").getAttribute("aria-invalid") === "true", "Weak Manager password was accepted.");
  assert(root.querySelector("#manager-experience-years").getAttribute("aria-invalid") === "true", "Out-of-range experience was accepted.");
  assert(callCount === 0, "Invalid Manager registration was submitted.");
});

await record("Manager experience input is constrained to integer years from 0 through 100", () => {
  for (const experience of ["-1", "101", "3.5"]) {
    let callCount = 0;
    const { root } = createFixture(mountRegistrationPage, {
      async register() {
        callCount += 1;
        return { user: { id: 8, role: "Manager" } };
      },
    });
    const managerOption = root.querySelector("#registration-type-guide");
    managerOption.checked = true;
    managerOption.dispatchEvent(new Event("change", { bubbles: true }));
    fillGuide(root);
    const input = root.querySelector("#manager-experience-years");
    assert(input.type === "number", "Experience should use a numeric input.");
    assert(input.min === "0" && input.max === "100" && input.step === "1", "Experience input range and integer step are missing.");
    assert(input.getAttribute("aria-describedby").includes("manager-experience-years-hint"), "Experience range hint is not associated.");
    fill(root, "#manager-experience-years", experience);
    submit(root);
    assert(input.getAttribute("aria-invalid") === "true", `${experience} years should be rejected.`);
    assert(callCount === 0, `${experience} years should not be submitted.`);
  }
});

await record("registration confirmation, visibility controls, and payload compatibility work for both types", async () => {
  for (const [type, prefix, fillFields] of [
    ["tourist", "tourist", fillTourist],
    ["guide", "manager", fillGuide],
  ]) {
    let call;
    let callCount = 0;
    const { root } = createFixture(mountRegistrationPage, {
      async register(accountType, fields) {
        call = { accountType, fields };
        callCount += 1;
        return { user: { id: 8, role: type === "guide" ? "Manager" : "Customer" } };
      },
    });
    if (type === "guide") {
      const option = root.querySelector("#registration-type-guide");
      option.checked = true;
      option.dispatchEvent(new Event("change", { bubbles: true }));
    }

    const password = root.querySelector(`#${prefix}-password`);
    const confirmation = root.querySelector(`#${prefix}-confirm-password`);
    const showPassword = root.querySelector(`button[aria-controls="${prefix}-password"]`);
    const showConfirmation = root.querySelector(`button[aria-controls="${prefix}-confirm-password"]`);
    assert(password.type === "password" && confirmation.type === "password", `${type} passwords should start hidden.`);
    assert(showPassword.type === "button" && showConfirmation.type === "button", "Visibility controls must not submit.");

    password.value = "KeepValue123";
    confirmation.value = "KeepValue123";
    showPassword.click();
    assert(password.type === "text" && showPassword.getAttribute("aria-label") === "Hide password", "Show password did not update its accessible state.");
    assert(password.value === "KeepValue123", "Toggling visibility changed the password.");
    assert(confirmation.type === "password", "Password visibility toggle affected confirmation.");
    showConfirmation.click();
    assert(confirmation.type === "text", "Confirmation visibility did not toggle independently.");
    showPassword.click();
    assert(password.type === "password" && confirmation.type === "text", "Hide password affected confirmation visibility.");
    showConfirmation.click();
    assert(confirmation.type === "password" && showConfirmation.getAttribute("aria-label") === "Show re-enter password", "Confirmation visibility did not hide.");

    fillFields(root);
    confirmation.value = "Different123";
    confirmation.dispatchEvent(new Event("blur"));
    assert(confirmation.getAttribute("aria-invalid") === "true", "Mismatched confirmation was not shown on blur.");
    assert(confirmation.parentElement.parentElement.querySelector(".field-error").textContent === "Passwords do not match.", "Expected confirmation mismatch message.");
    confirmation.value = password.value;
    confirmation.dispatchEvent(new Event("input"));
    assert(confirmation.getAttribute("aria-invalid") !== "true", "Matching confirmation did not clear its error.");

    password.dispatchEvent(new Event("blur"));
    confirmation.dispatchEvent(new Event("blur"));
    password.value = "Changed123";
    password.dispatchEvent(new Event("input"));
    assert(confirmation.getAttribute("aria-invalid") === "true", "Changing the original password did not revalidate confirmation.");
    confirmation.value = "Changed123";
    confirmation.dispatchEvent(new Event("input"));
    assert(confirmation.getAttribute("aria-invalid") !== "true", "Corrected confirmation did not clear its error.");

    fillFields(root);
    confirmation.value = "NotMatching123";
    let form = submit(root);
    assert(callCount === 0, `${type} mismatch should block API submission.`);
    assert(confirmation.getAttribute("aria-invalid") === "true", `${type} mismatch should be marked invalid.`);

    confirmation.value = password.value;
    confirmation.dispatchEvent(new Event("input"));
    form = submit(root);
    await waitFor(() => root.querySelector("form") === null, `${type} registration did not finish.`);
    assert(callCount === 1 && call.accountType === type, `${type} registration was not submitted after correction.`);
    assert(call.fields.password === password.value || call.fields.password === (type === "guide" ? "Guide1234" : "Tourist123"), "Original password was not sent unchanged.");
    assert(!("confirm_password" in call.fields), "Confirmation password was sent to the API.");
    assert(!("re_enter_password" in call.fields), "Re-enter password was sent to the API.");
  }
});

await record("registration name and country inline errors clear after correction", () => {
    const { root } = createFixture(mountRegistrationPage, {
      async register() {
        throw new Error("Invalid values must not be submitted.");
      },
    });
    const name = root.querySelector("#tourist-full-name");
    name.value = "Abebe-Kebede";
    name.dispatchEvent(new Event("blur"));
    assert(name.getAttribute("aria-invalid") === "true", "Tourist name punctuation was accepted.");
    name.value = "  Abebe Kebede  ";
    name.dispatchEvent(new Event("input"));
    assert(name.getAttribute("aria-invalid") !== "true", "Corrected Tourist name retained its error.");

    const country = root.querySelector("#tourist-country");
    country.value = "South-Africa";
    country.dispatchEvent(new Event("blur"));
    assert(country.getAttribute("aria-invalid") === "true", "Country punctuation was accepted.");
    country.value = "South Africa";
    country.dispatchEvent(new Event("input"));
    assert(country.getAttribute("aria-invalid") !== "true", "Corrected country retained its error.");

    const guideOption = root.querySelector("#registration-type-guide");
    guideOption.checked = true;
    guideOption.dispatchEvent(new Event("change", { bubbles: true }));
    const guideName = root.querySelector("#manager-full-name");
    guideName.value = "Guide123";
    guideName.dispatchEvent(new Event("blur"));
    assert(guideName.getAttribute("aria-invalid") === "true", "Manager name digits were accepted.");
    guideName.value = "John Michael Smith";
    guideName.dispatchEvent(new Event("input"));
    assert(guideName.getAttribute("aria-invalid") !== "true", "Corrected Manager name retained its error.");
});

await record("registration duplicate and server/network errors are explicit and safe", async () => {
  const validationFixture = createFixture(
    mountRegistrationPage,
    authApiFor(400, envelope("error", {}, "Email must be a valid address.")),
  );
  fillTourist(validationFixture.root);
  submit(validationFixture.root);
  await waitFor(
    () => validationFixture.root.querySelector(".auth-feedback")?.getAttribute("aria-busy") === "false",
    "Server-validation feedback was not shown.",
  );
  assert(validationFixture.root.textContent.includes("Email must be a valid address."), "Safe HTTP 400 feedback was not preserved.");

  const duplicateFixture = createFixture(
    mountRegistrationPage,
    authApiFor(409, envelope("error", {}, "Email is already registered.")),
  );
  fillTourist(duplicateFixture.root);
  submit(duplicateFixture.root);
  await waitFor(
    () => duplicateFixture.root.querySelector(".auth-feedback")?.getAttribute("aria-busy") === "false",
    "Duplicate-email feedback was not shown.",
  );
  assert(duplicateFixture.root.textContent.includes("Email is already registered."), "Duplicate email message was not preserved.");
  assert(duplicateFixture.root.querySelector("#tourist-password").value === "", "Password was retained after registration failure.");
  assert(duplicateFixture.root.querySelector("#tourist-confirm-password").value === "", "Confirmation password was retained after registration failure.");
  assert(duplicateFixture.sessionStore.getSession() === null, "Registration failure must not authenticate.");

  const guideDuplicateFixture = createFixture(
    mountRegistrationPage,
    authApiFor(409, envelope("error", {}, "Email or guide license number is already registered.")),
  );
  guideDuplicateFixture.root.querySelector("#registration-type-guide").checked = true;
  guideDuplicateFixture.root.querySelector("#registration-type-guide").dispatchEvent(new Event("change", { bubbles: true }));
  fillGuide(guideDuplicateFixture.root);
  submit(guideDuplicateFixture.root);
  await waitFor(
    () => guideDuplicateFixture.root.querySelector(".auth-feedback")?.getAttribute("aria-busy") === "false",
    "Manager duplicate feedback was not shown.",
  );
  assert(guideDuplicateFixture.root.textContent.includes("Email or guide license number is already registered."), "Manager duplicate feedback was not preserved.");

  const touristServerFixture = createFixture(
    mountRegistrationPage,
    authApiFor(500, envelope("error", {}, "Internal exception detail: private-stack-trace")),
  );
  fillTourist(touristServerFixture.root);
  submit(touristServerFixture.root);
  await waitFor(
    () => touristServerFixture.root.querySelector(".auth-feedback")?.getAttribute("aria-busy") === "false",
    "Tourist server-error feedback was not shown.",
  );
  assert(touristServerFixture.root.textContent.includes("The service could not complete this request."), "Expected generic Tourist server error.");
  assert(!touristServerFixture.root.textContent.includes("private-stack-trace"), "Tourist flow rendered an internal exception.");

  const managerFixture = createFixture(
    mountRegistrationPage,
    authApiFor(500, envelope("error", {}, "Internal exception detail: private-stack-trace")),
  );
  managerFixture.root.querySelector("#registration-type-guide").checked = true;
  managerFixture.root.querySelector("#registration-type-guide").dispatchEvent(new Event("change", { bubbles: true }));
  fillGuide(managerFixture.root);
  submit(managerFixture.root);
  await waitFor(
    () => managerFixture.root.querySelector(".auth-feedback")?.getAttribute("aria-busy") === "false",
    "Manager server-error feedback was not shown.",
  );
  assert(managerFixture.root.textContent.includes("The service could not complete this request."), "Expected generic Manager server error.");
  assert(!managerFixture.root.textContent.includes("private-stack-trace"), "Internal exception was rendered.");
  assert(managerFixture.sessionStore.getSession() === null, "Manager registration failure must not authenticate.");

  const networkClient = createApiClient({
    baseUrl: API_BASE_URL,
    fetchImpl: async () => {
      throw new TypeError("Failed to fetch");
    },
  });
  const networkFixture = createFixture(mountRegistrationPage, createAuthApi(networkClient));
  fillTourist(networkFixture.root);
  submit(networkFixture.root);
  await waitFor(
    () => networkFixture.root.querySelector(".auth-feedback")?.getAttribute("aria-busy") === "false",
    "Registration network feedback was not shown.",
  );
  assert(networkFixture.root.textContent.includes("could not be reached"), "Expected registration network feedback.");
});

await record("login stores only validated session data and exposes no credentials", async () => {
  const payload = envelope("success", {
    token: "secret-access-token",
    expires_at: "2026-12-19 14:00:00",
    user: {
      id: 9,
      full_name: "Tourist Example",
      email: "tourist@example.test",
      phone: "+251912345678",
      country: "Sri Lanka",
      role: "Customer",
      status: "Active",
      password: "must-not-render",
    },
  });
  const { root, sessionStore } = createFixture(
    mountLoginPage,
    authApiFor(200, payload),
  );
  const originalStorageKeys = {
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
    cookies: document.cookie,
  };
  const logs = [];
  const originalLog = console.log;
  const originalWarn = console.warn;
  const originalError = console.error;
  console.log = (...values) => logs.push(values.join(" "));
  console.warn = (...values) => logs.push(values.join(" "));
  console.error = (...values) => logs.push(values.join(" "));
  fill(root, "#login-email", "tourist@example.test");
  fill(root, "#login-password", "Tourist123");
  try {
    submit(root);
    await waitFor(() => root.querySelector("form") === null, "Login did not finish.");
  } finally {
    console.log = originalLog;
    console.warn = originalWarn;
    console.error = originalError;
  }

  assert(sessionStore.getSession().token === "secret-access-token", "Expected token in the in-memory session.");
  assert(JSON.stringify(sessionStore.getSession().user) === JSON.stringify({
    id: 9,
    full_name: "Tourist Example",
    role: "Customer",
  }), "Session contains unexpected user fields.");
  assert(!root.textContent.includes("secret-access-token"), "Token was rendered in the page.");
  assert(!root.textContent.includes("Tourist123"), "Password was rendered in the page.");
  assert(!root.textContent.includes("must-not-render"), "Unexpected user fields were rendered.");
  assert(!location.href.includes("secret-access-token"), "Token appeared in the URL.");
  assert(!location.href.includes("Tourist123"), "Password appeared in the URL.");
  assert(logs.length === 0, "Authentication flow wrote data to a console log.");
  assert(JSON.stringify(Object.keys(localStorage)) === JSON.stringify(originalStorageKeys.local), "Successful login changed localStorage.");
  assert(JSON.stringify(Object.keys(sessionStorage)) === JSON.stringify(originalStorageKeys.session), "Successful login changed sessionStorage.");
  assert(document.cookie === originalStorageKeys.cookies, "Successful login changed cookies.");
  assert(root.querySelector('a[href="#home"]') !== null, "Expected Home navigation after login.");
});

await record("login prevents repeated submission while the request is pending", async () => {
  let callCount = 0;
  let finishRequest;
  const request = new Promise((resolve) => {
    finishRequest = resolve;
  });
  const { root } = createFixture(mountLoginPage, {
    async login() {
      callCount += 1;
      return request;
    },
  });
  fill(root, "#login-email", "tourist@example.test");
  fill(root, "#login-password", "Tourist123");
  const form = root.querySelector("form");
  form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  assert(callCount === 1, "Pending login was sent more than once.");
  assert(form.querySelector('[type="submit"]').disabled, "Login button should be disabled while pending.");
  assert(form.getAttribute("aria-busy") === "true", "Pending login should mark the form busy.");
  finishRequest({
    token: "in-memory-token",
    expiresAt: "2026-12-19 14:00:00",
    user: { id: 12, full_name: "Tourist Example", role: "Customer" },
  });
  await waitFor(() => root.querySelector("form") === null, "Pending login did not finish.");
});

await record("401 login responses are generic and redact echoed credentials", async () => {
  const originalStorageKeys = {
    local: Object.keys(localStorage),
    session: Object.keys(sessionStorage),
    cookies: document.cookie,
  };
  const payload = envelope(
    "error",
    {},
    "Invalid email or password. Authorization: Bearer echoed-token password=Tourist123",
    [{ field: "body", message: "Invalid email or password." }],
  );
  const { root, sessionStore } = createFixture(
    mountLoginPage,
    authApiFor(401, payload),
  );
  fill(root, "#login-email", "tourist@example.test");
  fill(root, "#login-password", "Tourist123");
  const logs = [];
  const originalLog = console.log;
  const originalWarn = console.warn;
  const originalError = console.error;
  console.log = (...values) => logs.push(values.join(" "));
  console.warn = (...values) => logs.push(values.join(" "));
  console.error = (...values) => logs.push(values.join(" "));
  try {
    submit(root);
    await waitFor(
      () => root.querySelector(".auth-feedback")?.getAttribute("aria-busy") === "false",
      "Login error feedback was not shown.",
    );
  } finally {
    console.log = originalLog;
    console.warn = originalWarn;
    console.error = originalError;
  }

  assert(root.textContent.includes("Email or password is incorrect."), "Expected generic login feedback.");
  assert(!root.textContent.includes("echoed-token"), "Bearer token leaked into feedback.");
  assert(!root.textContent.includes("Tourist123"), "Password leaked into feedback.");
  assert(logs.length === 0, "Authentication flow wrote data to a console log.");
  assert(root.querySelector("#login-password").value === "", "Password was retained after login failure.");
  assert(sessionStore.getSession() === null, "Failed login must not create a session.");
  assert(JSON.stringify(Object.keys(localStorage)) === JSON.stringify(originalStorageKeys.local), "localStorage changed.");
  assert(JSON.stringify(Object.keys(sessionStorage)) === JSON.stringify(originalStorageKeys.session), "sessionStorage changed.");
  assert(document.cookie === originalStorageKeys.cookies, "Cookies changed.");
});

await record("inactive-account and lockout-style 401 responses keep generic login feedback", async () => {
  for (const reason of ["inactive account", "active lockout"]) {
    const { root, sessionStore } = createFixture(
      mountLoginPage,
      authApiFor(401, envelope("error", {}, "Invalid email or password.")),
    );
    fill(root, "#login-email", `${reason.replace(" ", ".")}@example.test`);
    fill(root, "#login-password", "Attempt123");
    submit(root);
    await waitFor(
      () => root.querySelector(".auth-feedback")?.getAttribute("aria-busy") === "false",
      `${reason} feedback was not shown.`,
    );
    assert(root.textContent.includes("Email or password is incorrect."), `${reason} was identified to the user.`);
    assert(sessionStore.getSession() === null, `${reason} response created a session.`);
  }
});

await record("missing login credentials are identified before any request", () => {
  let callCount = 0;
  const { root, sessionStore } = createFixture(mountLoginPage, {
    async login() {
      callCount += 1;
      throw new Error("Login must not be called for invalid credentials.");
    },
  });
  submit(root);
  assert(root.querySelector("#login-email").getAttribute("aria-invalid") === "true", "Missing email was not identified.");
  assert(root.querySelector("#login-password").getAttribute("aria-invalid") === "true", "Missing password was not identified.");
  assert(callCount === 0, "Missing credentials were submitted.");
  assert(sessionStore.getSession() === null, "Missing credentials must not create a session.");
});

await record("500 and network errors produce safe, honest feedback", async () => {
  const serverError = envelope(
    "error",
    {},
    "Internal exception detail: private-stack-trace",
  );
  const serverFixture = createFixture(mountLoginPage, authApiFor(500, serverError));
  fill(serverFixture.root, "#login-email", "tourist@example.test");
  fill(serverFixture.root, "#login-password", "Tourist123");
  submit(serverFixture.root);
  await waitFor(
    () => serverFixture.root.querySelector(".auth-feedback")?.getAttribute("aria-busy") === "false",
    "Server error feedback was not shown.",
  );
  assert(serverFixture.root.textContent.includes("The service could not complete this request."), "Expected generic server error.");
  assert(!serverFixture.root.textContent.includes("private-stack-trace"), "Internal exception was rendered.");
  assert(serverFixture.sessionStore.getSession() === null, "Server error must not create a session.");

  const networkClient = createApiClient({
    baseUrl: API_BASE_URL,
    fetchImpl: async () => {
      throw new TypeError("Failed to fetch");
    },
  });
  const networkFixture = createFixture(mountLoginPage, createAuthApi(networkClient));
  fill(networkFixture.root, "#login-email", "tourist@example.test");
  fill(networkFixture.root, "#login-password", "Tourist123");
  submit(networkFixture.root);
  await waitFor(
    () => networkFixture.root.querySelector(".auth-feedback")?.getAttribute("aria-busy") === "false",
    "Network error feedback was not shown.",
  );
  assert(networkFixture.root.textContent.includes("could not be reached"), "Expected network feedback.");
  assert(networkFixture.sessionStore.getSession() === null, "Network error must not create a session.");
});

await record("invalid response envelopes do not authenticate", async () => {
  const { root, sessionStore } = createFixture(
    mountLoginPage,
    authApiFor(200, { status: "success", message: "Missing data." }),
  );
  fill(root, "#login-email", "tourist@example.test");
  fill(root, "#login-password", "Tourist123");
  submit(root);
  await waitFor(
    () => root.querySelector(".auth-feedback")?.getAttribute("aria-busy") === "false",
    "Invalid response feedback was not shown.",
  );
  assert(root.textContent.includes("unexpected response"), "Expected invalid-response feedback.");
  assert(sessionStore.getSession() === null, "Invalid response must not create a session.");
});

await record("registration fields have labels and hide the unselected account fields", () => {
  const { root } = createFixture(mountRegistrationPage, {
    async register() {
      return { user: { id: 5, role: "Customer" } };
    },
  });
  for (const control of root.querySelectorAll("input:not([type=radio]), textarea")) {
    assert(control.labels?.length > 0, `Missing accessible label for ${control.id}.`);
    assert(control.placeholder.trim() !== "", `Missing helpful placeholder for ${control.id}.`);
  }
  assert(root.querySelector("form").method === "post", "Credentials must never be submitted using a URL query.");
  const panel = root.querySelector(".auth-panel");
  assert(panel !== null, "Expected the registration panel.");
  assert(getComputedStyle(panel).maxWidth !== "0px", "Registration panel should be visible.");
  assert(
    getComputedStyle(root.querySelector("#manager-registration-fields")).display === "none",
    "Unselected Manager fields should not be displayed.",
  );
  const login = createFixture(mountLoginPage, {
    async login() {
      return { user: { id: 5, role: "Customer" }, token: "synthetic-token" };
    },
  }).root;
  assert(login.querySelector("#login-email").placeholder === "name@example.com", "Login email should show an example address format.");
  assert(login.querySelector("#login-password").placeholder === "Enter your password", "Login password should show an instruction, not an example.");
});

for (const outcome of outcomes) {
  const item = document.createElement("li");
  item.textContent = `${outcome.passed ? "PASS" : "FAIL"}: ${outcome.name}${outcome.message ? ` — ${outcome.message}` : ""}`;
  results.append(item);
}

const failures = outcomes.filter((outcome) => !outcome.passed).length;
summary.textContent = `${outcomes.length - failures}/${outcomes.length} Phase 2A browser checks passed.`;
summary.dataset.result = failures === 0 ? "pass" : "fail";
