const AVAILABLE_ROUTES = new Set([
  "home",
  "login",
  "register",
  "places",
  "place-detail",
  "tours",
  "tour-detail",
  "bookings",
  "booking-detail",
  "profile",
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
  "admin-overview",
  "admin-users",
  "admin-places",
  "admin-place-create",
  "admin-place-detail",
  "admin-place-edit",
  "admin-plans",
  "admin-plan-create",
  "admin-plan-detail",
  "admin-plan-edit",
  "admin-schedules",
  "admin-schedule-create",
  "admin-schedule-edit",
  "admin-participants",
  "admin-profile",
]);
const CUSTOMER_ROUTES = new Set([
  "places",
  "place-detail",
  "tours",
  "tour-detail",
  "bookings",
  "booking-detail",
  "profile",
]);
const MANAGER_ROUTES = new Set([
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
]);
const ADMIN_ROUTES = new Set([
  "admin-overview",
  "admin-users",
  "admin-places",
  "admin-place-create",
  "admin-place-detail",
  "admin-place-edit",
  "admin-plans",
  "admin-plan-create",
  "admin-plan-detail",
  "admin-plan-edit",
  "admin-schedules",
  "admin-schedule-create",
  "admin-schedule-edit",
  "admin-participants",
  "admin-profile",
]);

export function parseRoute(hash) {
  if (typeof hash !== "string") {
    return null;
  }

  const routeText = hash.replace(/^#/, "");
  const queryIndex = routeText.indexOf("?");
  const path = (queryIndex === -1 ? routeText : routeText.slice(0, queryIndex)).toLowerCase();
  const query = new URLSearchParams(queryIndex === -1 ? "" : routeText.slice(queryIndex + 1));

  if (/^place\/[1-9]\d*$/.test(path)) {
    return {
      route: "place-detail",
      id: path.slice("place/".length),
      query,
    };
  }
  if (/^tour\/[1-9]\d*$/.test(path)) {
    return {
      route: "tour-detail",
      id: path.slice("tour/".length),
      query,
    };
  }
  if (/^booking\/[1-9]\d*$/.test(path)) {
    return {
      route: "booking-detail",
      id: path.slice("booking/".length),
      query,
    };
  }
  if (path === "manager") {
    return { route: "manager-overview", query };
  }
  if (path === "manager/plans") {
    return { route: "manager-plans", query };
  }
  if (path === "manager/plans/new") {
    return { route: "manager-plan-create", query };
  }
  if (/^manager\/plans\/[1-9]\d*$/.test(path)) {
    return {
      route: "manager-plan-detail",
      id: path.slice("manager/plans/".length),
      query,
    };
  }
  if (/^manager\/plans\/[1-9]\d*\/edit$/.test(path)) {
    return {
      route: "manager-plan-edit",
      id: path.split("/")[2],
      query,
    };
  }
  if (path === "manager/schedules") {
    return { route: "manager-schedules", query };
  }
  if (path === "manager/schedules/new") {
    return { route: "manager-schedule-create", query };
  }
  if (/^manager\/schedules\/[1-9]\d*\/edit$/.test(path)) {
    return {
      route: "manager-schedule-edit",
      id: path.split("/")[2],
      query,
    };
  }
  if (path === "manager/participants") {
    return { route: "manager-participants", query };
  }
  if (path === "manager/profile") {
    return { route: "manager-profile", query };
  }
  if (path === "admin") {
    return { route: "admin-overview", query };
  }
  if (path === "admin/users") {
    return { route: "admin-users", query };
  }
  if (path === "admin/places") {
    return { route: "admin-places", query };
  }
  if (path === "admin/places/new") {
    return { route: "admin-place-create", query };
  }
  if (/^admin\/places\/[1-9]\d*\/edit$/.test(path)) {
    return {
      route: "admin-place-edit",
      id: path.split("/")[2],
      query,
    };
  }
  if (/^admin\/places\/[1-9]\d*$/.test(path)) {
    return {
      route: "admin-place-detail",
      id: path.slice("admin/places/".length),
      query,
    };
  }
  if (path === "admin/plans") {
    return { route: "admin-plans", query };
  }
  if (path === "admin/plans/new") {
    return { route: "admin-plan-create", query };
  }
  if (/^admin\/plans\/[1-9]\d*\/edit$/.test(path)) {
    return {
      route: "admin-plan-edit",
      id: path.split("/")[2],
      query,
    };
  }
  if (/^admin\/plans\/[1-9]\d*$/.test(path)) {
    return {
      route: "admin-plan-detail",
      id: path.slice("admin/plans/".length),
      query,
    };
  }
  if (path === "admin/schedules") {
    return { route: "admin-schedules", query };
  }
  if (path === "admin/schedules/new") {
    return { route: "admin-schedule-create", query };
  }
  if (/^admin\/schedules\/[1-9]\d*\/edit$/.test(path)) {
    return {
      route: "admin-schedule-edit",
      id: path.split("/")[2],
      query,
    };
  }
  if (path === "admin/participants") {
    return { route: "admin-participants", query };
  }
  if (path === "admin/profile") {
    return { route: "admin-profile", query };
  }
  if (!AVAILABLE_ROUTES.has(path)) {
    return null;
  }
  return { route: path, query };
}

export function resolveRoute(hash, session) {
  const parsed = parseRoute(hash);

  if (parsed === null) {
    return Object.freeze({ route: "home", redirect: true });
  }

  if (session !== null && ["login", "register"].includes(parsed.route)) {
    return Object.freeze({ route: "home", redirect: true });
  }

  if (session?.user?.role === "Manager" && parsed.route === "home") {
    return Object.freeze({ route: "manager-overview", redirect: true });
  }
  if (session?.user?.role === "Admin" && parsed.route === "home") {
    return Object.freeze({ route: "admin-overview", redirect: true });
  }

  if (CUSTOMER_ROUTES.has(parsed.route)) {
    if (session === null) {
      return Object.freeze({ route: "login", redirect: true });
    }
    if (session.user?.role !== "Customer") {
      return Object.freeze({ route: "home", redirect: true });
    }
  }
  if (MANAGER_ROUTES.has(parsed.route)) {
    if (session === null) {
      return Object.freeze({ route: "login", redirect: true });
    }
    if (session.user?.role !== "Manager") {
      return Object.freeze({ route: "home", redirect: true });
    }
  }
  if (ADMIN_ROUTES.has(parsed.route)) {
    if (session === null) {
      return Object.freeze({ route: "login", redirect: true });
    }
    if (session.user?.role !== "Admin") {
      return Object.freeze({ route: "home", redirect: true });
    }
  }

  const result = { route: parsed.route, redirect: false };
  if (parsed.id !== undefined) {
    result.id = parsed.id;
  }
  if (parsed.query.size > 0) {
    result.query = parsed.query;
  }
  return Object.freeze(result);
}
