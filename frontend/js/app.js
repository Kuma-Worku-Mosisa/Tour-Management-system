import { createAuthApi } from "./api/auth.js";
import { ApiError, createApiClient } from "./api/client.js";
import { createBookingsApi } from "./api/bookings.js";
import { createDiscoveryApi } from "./api/discovery.js";
import { createManagerApi } from "./api/manager.js";
import { createProfileApi } from "./api/profile.js";
import { createAdminApi } from "./api/admin.js";
import { parseRoute, resolveRoute } from "./auth/guards.js";
import { createSessionStore } from "./auth/session.js";
import {
  createDashboardShell,
  disposeDashboardShell,
} from "./components/dashboard-sidebar.js";
import { renderFeedback } from "./components/feedback.js";
import { renderNavigation } from "./components/navigation.js";
import { mountBookingDetailPage, mountBookingsPage } from "./pages/bookings.js";
import { mountLoginPage, mountRegistrationPage } from "./pages/auth.js";
import { mountProfilePage } from "./pages/profile.js";
import {
  mountAdminOverview,
  mountAdminParticipants,
  mountAdminPlaceDetail,
  mountAdminPlaceForm,
  mountAdminPlaces,
  mountAdminPlanDetail,
  mountAdminPlanForm,
  mountAdminPlans,
  mountAdminProfile,
  mountAdminScheduleForm,
  mountAdminSchedules,
  mountAdminUsers,
} from "./pages/admin.js";
import {
  mountManagerOverview,
  mountManagerParticipants,
  mountManagerPlanDetail,
  mountManagerPlanForm,
  mountManagerPlans,
  mountManagerProfile,
  mountManagerScheduleForm,
  mountManagerSchedules,
} from "./pages/manager.js";
import {
  mountPlaceDetailPage,
  mountPlacesPage,
  mountTourDetailPage,
  mountToursPage,
  renderCustomerHome,
} from "./pages/discovery.js";
import { mountPublicHome } from "./pages/home.js";

const sessionStore = createSessionStore();
let restorationState = "guest";
let pendingRestoreToken = null;
let sessionNotice = null;
let sessionNoticeTimer = null;
let persistenceWarning = false;
let logoutPending = false;
let activeRoute = "home";

const navigationElement = document.querySelector("#primary-navigation");
const apiStatusElement = document.querySelector("#api-configuration-status");
const routeContentElement = document.querySelector("#route-content");
const sessionStatusElement = document.querySelector("#session-status");
const copyrightYearElement = document.querySelector("#copyright-year");
if (copyrightYearElement !== null) {
  copyrightYearElement.textContent = String(new Date().getFullYear());
}

function setSessionNotice(notice, autoDismissAfterMs = 0) {
  if (sessionNoticeTimer !== null) {
    globalThis.clearTimeout(sessionNoticeTimer);
    sessionNoticeTimer = null;
  }
  sessionNotice = notice;
  if (notice !== null && autoDismissAfterMs > 0) {
    sessionNoticeTimer = globalThis.setTimeout(() => {
      if (sessionNotice !== notice) {
        return;
      }
      sessionNotice = null;
      sessionNoticeTimer = null;
      renderSessionStatus(sessionStore.getSession());
    }, autoDismissAfterMs);
  }
}

function renderSessionStatus(session) {
  sessionStatusElement.setAttribute(
    "aria-busy",
    restorationState === "pending" || logoutPending ? "true" : "false",
  );
  let message = "";
  let kind = "info";
  if (session !== null) {
    sessionStatusElement.hidden = true;
    sessionStatusElement.textContent = "";
    return;
  } else if (restorationState === "pending") {
    message = "Checking the saved session with the service…";
  } else if (restorationState === "unavailable") {
    message = sessionNotice?.message
      ?? "The saved session could not be verified. Protected views are unavailable.";
    kind = sessionNotice?.kind ?? "warning";
  } else if (sessionNotice !== null) {
    message = sessionNotice.message;
    kind = sessionNotice.kind;
  } else if (persistenceWarning) {
    message = "Browser session storage is unavailable. A sign-in will last only on this page.";
    kind = "warning";
  }
  sessionStatusElement.dataset.kind = kind;
  sessionStatusElement.textContent = message;
  sessionStatusElement.hidden = message === "";
}

function renderHome(root, session) {
  if (session?.user.role !== "Customer") {
    disposeDashboardShell();
  }
  if (session?.user.role === "Customer") {
    renderCustomerHome(root, session, navigateToSearch);
    return;
  }
  if (session === null) {
    mountPublicHome(root);
    return;
  }

  const document = root.ownerDocument;
  const intro = document.createElement("section");
  intro.className = "intro";
  intro.setAttribute("aria-labelledby", "page-title");
  const eyebrow = document.createElement("p");
  eyebrow.className = "eyebrow";
  eyebrow.textContent = "Group 9";
  const title = document.createElement("h1");
  title.id = "page-title";
  title.tabIndex = -1;
  title.textContent = session?.user.role === "Manager"
    ? "Your Manager dashboard"
    : session?.user.role === "Admin"
      ? "Your Admin dashboard"
      : "Tour Management";
  const copy = document.createElement("p");
  copy.className = "intro__copy";
  copy.textContent = session?.user.role === "Manager"
    ? "Open your Manager workspace to manage your own tour plans, schedules, participants, and professional profile."
    : session?.user.role === "Admin"
      ? "Open your Admin workspace to manage users, places, tour plans, schedules, participants, and your profile."
      : "A separate, accessible frontend for the Group 9 Tour Management System.";
  intro.append(eyebrow, title, copy);

  const panel = document.createElement("section");
  panel.className = "foundation-panel";
  panel.setAttribute("aria-labelledby", "foundation-title");
  const heading = document.createElement("div");
  heading.className = "foundation-panel__heading";
  const mark = document.createElement("span");
  mark.className = "status-mark";
  mark.setAttribute("aria-hidden", "true");
  const headingContent = document.createElement("div");
  const panelEyebrow = document.createElement("p");
  panelEyebrow.className = "eyebrow";
  panelEyebrow.textContent = session === null ? "Welcome" : "Account access";
  const panelTitle = document.createElement("h2");
  panelTitle.id = "foundation-title";
  if (session?.user.role === "Manager") {
    panelTitle.textContent = "Manager workspace";
  } else if (session?.user.role === "Admin") {
    panelTitle.textContent = "Administrator workspace";
  } else if (session !== null) {
    panelTitle.textContent = "You are signed in";
  } else if (restorationState === "pending") {
    panelTitle.textContent = "Checking your saved session";
  } else if (restorationState === "unavailable") {
    panelTitle.textContent = "Session verification unavailable";
  } else {
    panelTitle.textContent = "Explore Group 9 Tour Management";
  }
  headingContent.append(panelEyebrow, panelTitle);
  heading.append(mark, headingContent);

  const description = document.createElement("p");
  description.className = "muted-copy";
  if (session?.user.role === "Manager") {
    description.textContent = "Use the Manager dashboard for tools authorized to your own plans and assigned schedules.";
  } else if (session?.user.role === "Admin") {
    description.textContent = "Use the Admin dashboard to manage the system through the permissions provided by the Group 9 service.";
  } else if (session !== null) {
    description.textContent = "Authentication is available in this phase; role-specific tools and protected features are not.";
  } else if (restorationState === "pending") {
    description.textContent = "Your saved credentials are not trusted until the service confirms the current account and role.";
  } else if (restorationState === "unavailable") {
    description.textContent = "The service could not verify the saved session. Retry when connectivity is available, or sign in again.";
  } else {
    description.textContent = "Create a Tourist or Manager account, or sign in with an existing account. Registration and login are separate steps.";
  }
  panel.append(heading, description);
  if (session?.user.role === "Manager" || session?.user.role === "Admin") {
    const dashboardLink = document.createElement("a");
    dashboardLink.className = "button button--primary";
    dashboardLink.href = session.user.role === "Admin" ? "#admin" : "#manager";
    dashboardLink.textContent = session.user.role === "Admin"
      ? "Open Admin dashboard"
      : "Open Manager dashboard";
    panel.append(dashboardLink);
  }

  if (persistenceWarning && session !== null) {
    const warning = document.createElement("p");
    warning.className = "muted-copy";
    warning.textContent = "This session is active only on this page because browser session storage is unavailable.";
    panel.append(warning);
  }

  if (restorationState === "unavailable") {
    const retryButton = document.createElement("button");
    retryButton.type = "button";
    retryButton.className = "button button--primary";
    retryButton.textContent = "Retry session check";
    retryButton.addEventListener("click", () => {
      void restoreSavedSession();
    });
    panel.append(retryButton);
  }

  root.replaceChildren(intro, panel);
}

function renderNavigationForSession(session, route) {
  if (session !== null) {
    document.body.classList.add("dashboard-app");
    document.body.classList.remove("public-home");
    navigationElement.replaceChildren();
    return;
  }

  document.body.classList.remove("dashboard-app");
  document.body.classList.toggle("public-home", route === "home");
  const items = [
    { href: "#home", label: "Home" },
    { href: "#login", label: "Sign in" },
    { href: "#register", label: "Register" },
  ];
  const currentHref = route.startsWith("admin-")
    ? "#admin"
    : route === "place-detail"
    ? "#places"
    : route === "tour-detail"
      ? "#tours"
      : `#${route}`;
  renderNavigation(navigationElement, items, currentHref);
}

function renderApiConfigurationStatus(apiClient) {
  if (new URLSearchParams(globalThis.location.search).get("diagnostics") !== "1") {
    apiStatusElement.hidden = true;
    apiStatusElement.replaceChildren();
    return;
  }
  apiStatusElement.hidden = false;
  try {
    apiClient.getBaseUrl();
    renderFeedback(
      apiStatusElement,
      "Development diagnostic: API URL configured. Connectivity is not tested until you submit a request.",
      "info",
    );
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== "API_CONFIGURATION") {
      throw error;
    }
    renderFeedback(
      apiStatusElement,
      "Development diagnostic: the Group 9 API URL is not configured. Registration and sign-in cannot be submitted yet. No API request was made.",
      "warning",
    );
  }
}

function goHome() {
  const session = sessionStore.getSession();
  const nextHash = session?.user.role === "Manager"
    ? "#manager"
    : session?.user.role === "Admin"
      ? "#admin"
      : "#home";
  activeRoute = session?.user.role === "Manager"
    ? "manager-overview"
    : session?.user.role === "Admin"
      ? "admin-overview"
      : "home";
  if (globalThis.location.hash !== nextHash) {
    globalThis.location.hash = nextHash;
  }
  renderRoute();
}

function handleUnauthorized(requestToken) {
  if (typeof requestToken !== "string") {
    return;
  }

  const activeSession = sessionStore.getSession();
  const activeTokenMatches = activeSession?.token === requestToken;
  const pendingTokenMatches = pendingRestoreToken === requestToken;
  if (!activeTokenMatches && !pendingTokenMatches) {
    return;
  }

  pendingRestoreToken = null;
  restorationState = "guest";
  setSessionNotice({
    message: "This session is no longer valid. Please sign in again.",
    kind: "warning",
  });
  if (pendingTokenMatches) {
    sessionStore.clearStoredSession(requestToken);
  }
  if (activeTokenMatches) {
    sessionStore.clearSessionIfToken(requestToken);
  }
  goHome();
}

const apiClient = createApiClient({ onUnauthorized: handleUnauthorized });
const authApi = createAuthApi(apiClient);
const discoveryApi = createDiscoveryApi(apiClient);
const bookingsApi = createBookingsApi(apiClient);
const profileApi = createProfileApi(apiClient);
const managerApi = createManagerApi(apiClient);
const adminApi = createAdminApi(apiClient, {
  planApi: managerApi,
  discoveryApi,
});

function navigateToSearch(route, filters) {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (typeof value === "string" && value.trim() !== "") {
      search.set(key, value.trim());
    } else if (typeof value === "number" && Number.isFinite(value)) {
      search.set(key, String(value));
    }
  }
  const nextHash = `#${route}${search.size > 0 ? `?${search.toString()}` : ""}`;
  if (globalThis.location.hash === nextHash) {
    renderRoute();
  } else {
    globalThis.location.hash = nextHash;
  }
}

function routeFilters(query, allowedFields) {
  const filters = {};
  for (const field of allowedFields) {
    const value = query?.get(field);
    if (value !== null && value !== undefined && value.trim() !== "") {
      filters[field] = value.trim();
    }
  }
  return filters;
}

function isCustomerRoute(route) {
  return [
    "places",
    "place-detail",
    "tours",
    "tour-detail",
    "bookings",
    "booking-detail",
    "profile",
  ].includes(route);
}

function isAdminRoute(route) {
  return route.startsWith("admin-");
}

function isManagerRoute(route) {
  return [
    "manager-overview",
    "manager-plans",
    "manager-plan-create",
    "manager-plan-detail",
    "manager-plan-edit",
    "manager-schedules",
    "manager-schedule-create",
    "manager-schedule-edit",
    "manager-participants",
    "manager-profile",
  ].includes(route);
}

function navigateManager(route, filters = {}) {
  navigateToSearch(route, filters);
}

function navigateAdmin(route, filters = {}) {
  navigateToSearch(route, filters);
}

async function restoreSavedSession(preloadedSession) {
  if (restorationState === "pending" && preloadedSession === undefined) {
    return;
  }

  const savedSession = preloadedSession ?? sessionStore.readStoredSession();
  persistenceWarning = sessionStore.getPersistenceStatus() !== "available";
  if (savedSession === null) {
    pendingRestoreToken = null;
    restorationState = "guest";
    setSessionNotice(null);
    renderSessionStatus(null);
    if (activeRoute === "home") {
      renderHome(routeContentElement, null);
    }
    return;
  }

  const token = savedSession.token;
  pendingRestoreToken = token;
  restorationState = "pending";
  setSessionNotice(null);
  renderSessionStatus(null);
  if (activeRoute === "home") {
    renderHome(routeContentElement, null);
  }

  try {
    const result = await authApi.getCurrentUser(token);
    if (pendingRestoreToken !== token) {
      return;
    }

    pendingRestoreToken = null;
    restorationState = "authenticated";
    setSessionNotice(null);
    sessionStore.setSession({
      token,
      expiresAt: savedSession.expiresAt,
      user: result.user,
    });
    persistenceWarning = sessionStore.getPersistenceStatus() !== "available";
    renderRoute();
  } catch (error) {
    if (pendingRestoreToken !== token) {
      return;
    }
    restorationState = "unavailable";
    setSessionNotice({
      message: error instanceof ApiError && error.status === 403
        ? "Access denied while validating the saved session. Protected views remain unavailable."
        : "The saved session could not be verified. Check the connection and retry.",
      kind: "warning",
    });
    renderSessionStatus(null);
    goHome();
  }
}

async function logout() {
  if (logoutPending) {
    return;
  }
  const currentSession = sessionStore.getSession();
  if (currentSession === null) {
    return;
  }

  logoutPending = true;
  const token = currentSession.token;
  pendingRestoreToken = null;
  restorationState = "guest";
  setSessionNotice({ message: "Signing out…", kind: "info" });
  sessionStore.clearSession();
  const storageCleared = sessionStore.getPersistenceStatus() === "available";
  goHome();

  let outcome;
  try {
    await authApi.logout(token);
    outcome = {
      message: "You are signed out. The service confirmed that this token was revoked.",
      kind: "success",
    };
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      outcome = {
        message: "You are signed out. The service had already rejected this token.",
        kind: "info",
      };
    } else if (error instanceof ApiError && error.status === 403) {
      outcome = {
        message: "You are signed out on this page. The service denied the logout request, so remote revocation is unconfirmed.",
        kind: "warning",
      };
    } else {
      outcome = {
        message: "You are signed out on this page, but the service could not confirm token revocation.",
        kind: "warning",
      };
    }
  } finally {
    logoutPending = false;
  }

  if (sessionStore.getSession() !== null) {
    setSessionNotice(null);
    renderSessionStatus(sessionStore.getSession());
    renderNavigationForSession(sessionStore.getSession(), activeRoute);
    if (activeRoute === "home") {
      renderHome(routeContentElement, sessionStore.getSession());
    }
    return;
  }

  if (!storageCleared) {
    outcome.message += " The browser could not confirm removal of the saved session record.";
    outcome.kind = "warning";
  }
  setSessionNotice(outcome, 6500);
  renderSessionStatus(null);
  renderNavigationForSession(null, activeRoute);
  if (activeRoute === "home") {
    renderHome(routeContentElement, null);
  }
}

function renderRoute() {
  const session = sessionStore.getSession();
  const parsed = parseRoute(globalThis.location.hash);
  if (
    restorationState === "pending"
    && session === null
    && parsed !== null
    && (isCustomerRoute(parsed.route) || isManagerRoute(parsed.route) || isAdminRoute(parsed.route))
  ) {
    activeRoute = "home";
    document.title = "Group 9 Tour Management";
    renderNavigationForSession(null, activeRoute);
    renderHome(routeContentElement, null);
    renderSessionStatus(null);
    return;
  }

  const resolved = resolveRoute(globalThis.location.hash, session);
  activeRoute = resolved.route;
  const redirectTarget = resolved.route === "manager-overview"
    ? "manager"
    : resolved.route === "admin-overview"
      ? "admin"
      : resolved.route;
  if (resolved.redirect && globalThis.location.hash !== `#${redirectTarget}`) {
    globalThis.location.hash = `#${redirectTarget}`;
  }

  document.title = activeRoute === "login"
    ? "Sign in | Group 9 Tour Management"
    : activeRoute === "register"
      ? "Register | Group 9 Tour Management"
      : activeRoute === "places"
        ? "Places | Group 9 Tour Management"
        : activeRoute === "place-detail"
          ? "Place details | Group 9 Tour Management"
          : activeRoute === "tours"
            ? "Published tours | Group 9 Tour Management"
            : activeRoute === "tour-detail"
              ? "Tour details | Group 9 Tour Management"
            : activeRoute === "bookings"
              ? "My bookings | Group 9 Tour Management"
              : activeRoute === "booking-detail"
                ? "Booking details | Group 9 Tour Management"
                : activeRoute === "profile"
                  ? "My profile | Group 9 Tour Management"
      : activeRoute.startsWith("manager-")
                ? `${activeRoute.replace("manager-", "").replace(/-/g, " ")} | Manager Dashboard`
      : activeRoute.startsWith("admin-")
        ? `${activeRoute.replace("admin-", "").replace(/-/g, " ")} | Admin Dashboard`
      : "Group 9 Tour Management";
  renderNavigationForSession(
    session,
    activeRoute === "booking-detail" ? "bookings" : activeRoute,
  );
  let pageRoot = routeContentElement;
  if (session?.user.role === "Customer") {
    pageRoot = createDashboardShell(routeContentElement, {
      user: session.user,
      role: "Customer",
      activeRoute,
      onLogout: () => void logout(),
    }).content;
  } else {
    disposeDashboardShell();
  }

  if (activeRoute === "login") {
    mountLoginPage(routeContentElement, {
      authApi,
      sessionStore,
      onAuthenticated: () => {
        setSessionNotice(null);
        goHome();
      },
    });
  } else if (activeRoute === "register") {
    mountRegistrationPage(routeContentElement, { authApi });
  } else if (activeRoute === "places") {
    const filters = routeFilters(
      resolved.query,
      ["country", "city", "category", "keyword", "page", "limit"],
    );
    mountPlacesPage(pageRoot, {
      discoveryApi,
      token: session.token,
      filters,
      navigate: (nextFilters) => navigateToSearch("places", nextFilters),
    });
  } else if (activeRoute === "place-detail") {
    mountPlaceDetailPage(pageRoot, {
      discoveryApi,
      token: session.token,
      id: resolved.id,
    });
  } else if (activeRoute === "tours") {
    const filters = routeFilters(
      resolved.query,
      [
        "keyword",
        "country",
        "city",
        "min_price",
        "max_price",
        "duration",
        "departure_from",
        "departure_to",
        "page",
        "limit",
      ],
    );
    mountToursPage(pageRoot, {
      discoveryApi,
      token: session.token,
      filters,
      navigate: (nextFilters) => navigateToSearch("tours", nextFilters),
    });
  } else if (activeRoute === "tour-detail") {
    mountTourDetailPage(pageRoot, {
      discoveryApi,
      bookingApi: bookingsApi,
      token: session.token,
      id: resolved.id,
    });
  } else if (activeRoute === "bookings") {
    const page = resolved.query?.get("page") ?? 1;
    mountBookingsPage(pageRoot, {
      bookingsApi,
      token: session.token,
      pageNumber: page,
      navigate: (nextPage) => navigateToSearch("bookings", { page: nextPage }),
    });
  } else if (activeRoute === "booking-detail") {
    mountBookingDetailPage(pageRoot, {
      bookingsApi,
      discoveryApi,
      token: session.token,
      id: resolved.id,
      navigateToBooking: (bookingId) => {
        globalThis.location.hash = `#booking/${encodeURIComponent(String(bookingId))}`;
      },
    });
  } else if (activeRoute === "profile") {
    mountProfilePage(pageRoot, {
      profileApi,
      token: session.token,
    });
  } else if (activeRoute === "manager-overview") {
    mountManagerOverview(routeContentElement, {
      user: session.user,
      token: session.token,
      managerApi,
      onLogout: () => void logout(),
      navigate: navigateManager,
    });
  } else if (activeRoute === "manager-plans") {
    mountManagerPlans(routeContentElement, {
      user: session.user,
      token: session.token,
      managerApi,
      pageNumber: Number(resolved.query?.get("page") ?? 1),
      status: resolved.query?.get("status") ?? "",
      navigate: navigateManager,
      onLogout: () => void logout(),
    });
  } else if (activeRoute === "manager-plan-create" || activeRoute === "manager-plan-edit") {
    mountManagerPlanForm(routeContentElement, {
      user: session.user,
      token: session.token,
      managerApi,
      discoveryApi,
      id: resolved.id,
      navigate: navigateManager,
      onLogout: () => void logout(),
    });
  } else if (activeRoute === "manager-plan-detail") {
    mountManagerPlanDetail(routeContentElement, {
      user: session.user,
      token: session.token,
      managerApi,
      id: resolved.id,
      navigate: navigateManager,
      onLogout: () => void logout(),
    });
  } else if (activeRoute === "manager-schedules") {
    mountManagerSchedules(routeContentElement, {
      user: session.user,
      token: session.token,
      managerApi,
      navigate: navigateManager,
      onLogout: () => void logout(),
    });
  } else if (activeRoute === "manager-schedule-create" || activeRoute === "manager-schedule-edit") {
    mountManagerScheduleForm(routeContentElement, {
      user: session.user,
      token: session.token,
      managerApi,
      id: resolved.id,
      query: resolved.query,
      navigate: navigateManager,
      onLogout: () => void logout(),
    });
  } else if (activeRoute === "manager-participants") {
    mountManagerParticipants(routeContentElement, {
      user: session.user,
      token: session.token,
      managerApi,
      scheduleId: resolved.query?.get("schedule_id"),
      pageNumber: Number(resolved.query?.get("page") ?? 1),
      navigate: navigateManager,
      onLogout: () => void logout(),
    });
  } else if (activeRoute === "manager-profile") {
    mountManagerProfile(routeContentElement, {
      user: session.user,
      token: session.token,
      profileApi,
      navigate: navigateManager,
      onLogout: () => void logout(),
    });
  } else if (activeRoute === "admin-overview") {
    mountAdminOverview(routeContentElement, {
      user: session.user,
      token: session.token,
      adminApi,
      onLogout: () => void logout(),
      navigate: navigateAdmin,
    });
  } else if (activeRoute === "admin-users") {
    mountAdminUsers(routeContentElement, {
      user: session.user,
      token: session.token,
      adminApi,
      search: resolved.query?.get("search") ?? "",
      role: resolved.query?.get("role") ?? "",
      onLogout: () => void logout(),
      navigate: navigateAdmin,
    });
  } else if (activeRoute === "admin-places") {
    const filters = routeFilters(resolved.query, ["keyword", "country", "city", "category"]);
    mountAdminPlaces(routeContentElement, {
      user: session.user,
      token: session.token,
      adminApi,
      filters,
      pageNumber: Number(resolved.query?.get("page") ?? 1),
      onLogout: () => void logout(),
      navigate: navigateAdmin,
    });
  } else if (activeRoute === "admin-place-detail") {
    mountAdminPlaceDetail(routeContentElement, {
      user: session.user,
      token: session.token,
      adminApi,
      id: resolved.id,
      onLogout: () => void logout(),
      navigate: navigateAdmin,
    });
  } else if (activeRoute === "admin-place-create" || activeRoute === "admin-place-edit") {
    mountAdminPlaceForm(routeContentElement, {
      user: session.user,
      token: session.token,
      adminApi,
      id: resolved.id,
      onLogout: () => void logout(),
      navigate: navigateAdmin,
    });
  } else if (activeRoute === "admin-plans") {
    const filters = routeFilters(resolved.query, [
      "keyword",
      "country",
      "city",
      "min_price",
      "max_price",
      "duration",
      "departure_from",
      "departure_to",
      "status",
    ]);
    mountAdminPlans(routeContentElement, {
      user: session.user,
      token: session.token,
      adminApi,
      filters,
      pageNumber: Number(resolved.query?.get("page") ?? 1),
      onLogout: () => void logout(),
      navigate: navigateAdmin,
    });
  } else if (activeRoute === "admin-plan-detail") {
    mountAdminPlanDetail(routeContentElement, {
      user: session.user,
      token: session.token,
      adminApi,
      id: resolved.id,
      onLogout: () => void logout(),
      navigate: navigateAdmin,
    });
  } else if (activeRoute === "admin-plan-create" || activeRoute === "admin-plan-edit") {
    mountAdminPlanForm(routeContentElement, {
      user: session.user,
      token: session.token,
      adminApi,
      id: resolved.id,
      onLogout: () => void logout(),
      navigate: navigateAdmin,
    });
  } else if (activeRoute === "admin-schedules") {
    mountAdminSchedules(routeContentElement, {
      user: session.user,
      token: session.token,
      adminApi,
      onLogout: () => void logout(),
      navigate: navigateAdmin,
    });
  } else if (activeRoute === "admin-schedule-create" || activeRoute === "admin-schedule-edit") {
    mountAdminScheduleForm(routeContentElement, {
      user: session.user,
      token: session.token,
      adminApi,
      id: resolved.id,
      planId: resolved.query?.get("plan_id") ?? "",
      onLogout: () => void logout(),
      navigate: navigateAdmin,
    });
  } else if (activeRoute === "admin-participants") {
    mountAdminParticipants(routeContentElement, {
      user: session.user,
      token: session.token,
      adminApi,
      scheduleId: resolved.query?.get("schedule_id") ?? "",
      pageNumber: Number(resolved.query?.get("page") ?? 1),
      onLogout: () => void logout(),
      navigate: navigateAdmin,
    });
  } else if (activeRoute === "admin-profile") {
    mountAdminProfile(routeContentElement, {
      user: session.user,
      token: session.token,
      profileApi,
      onLogout: () => void logout(),
      navigate: navigateAdmin,
    });
  } else {
    renderHome(pageRoot, session);
  }
  renderSessionStatus(session);
}

sessionStore.subscribe((session) => {
  if (session !== null) {
    restorationState = "authenticated";
    pendingRestoreToken = null;
    setSessionNotice(null);
    persistenceWarning = sessionStore.getPersistenceStatus() !== "available";
  }
  renderSessionStatus(session);
  if (activeRoute === "home") {
    renderRoute();
  } else {
    renderNavigationForSession(session, activeRoute);
  }
});

const initialSession = sessionStore.readStoredSession();
persistenceWarning = sessionStore.getPersistenceStatus() !== "available";
if (initialSession !== null) {
  pendingRestoreToken = initialSession.token;
  restorationState = "pending";
}

renderApiConfigurationStatus(apiClient);
renderRoute();
if (initialSession !== null) {
  void restoreSavedSession(initialSession);
}

globalThis.addEventListener("hashchange", () => {
  renderRoute();
  routeContentElement.querySelector("h1")?.focus();
});
