const ICONS = Object.freeze({
  "layout-dashboard": [
    ["rect", { x: "3", y: "3", width: "7", height: "9", rx: "1" }],
    ["rect", { x: "14", y: "3", width: "7", height: "5", rx: "1" }],
    ["rect", { x: "14", y: "12", width: "7", height: "9", rx: "1" }],
    ["rect", { x: "3", y: "16", width: "7", height: "5", rx: "1" }],
  ],
  "map-pin": [
    ["path", { d: "M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" }],
    ["circle", { cx: "12", cy: "10", r: "3" }],
  ],
  compass: [
    ["circle", { cx: "12", cy: "12", r: "10" }],
    ["path", { d: "m16.2 7.8-4.1 8.4-4.3 2 2-4.3 6.4-6.1Z" }],
  ],
  ticket: [
    ["path", { d: "M2 9a3 3 0 0 0 0 6v3a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-3a3 3 0 0 1 0-6V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v3Z" }],
    ["path", { d: "M13 5v2m0 4v2m0 4v2" }],
  ],
  map: [
    ["path", { d: "m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3V6Z" }],
    ["path", { d: "M9 3v15m6-12v15" }],
  ],
  "calendar-days": [
    ["rect", { x: "3", y: "4", width: "18", height: "17", rx: "2" }],
    ["path", { d: "M16 2v4M8 2v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01M16 17h.01" }],
  ],
  "users-round": [
    ["path", { d: "M18 21a8 8 0 0 0-16 0" }],
    ["circle", { cx: "10", cy: "8", r: "5" }],
    ["path", { d: "M20 21a8 8 0 0 0-5.5-7.6M16 3.1a5 5 0 0 1 0 9.8" }],
  ],
  users: [
    ["path", { d: "M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" }],
    ["circle", { cx: "10", cy: "7", r: "4" }],
    ["path", { d: "M20 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" }],
  ],
  "user-circle": [
    ["circle", { cx: "12", cy: "12", r: "10" }],
    ["circle", { cx: "12", cy: "8", r: "3" }],
    ["path", { d: "M5.5 20a7 7 0 0 1 13 0" }],
  ],
  "log-out": [
    ["path", { d: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" }],
    ["path", { d: "m16 17 5-5-5-5m5 5H9" }],
  ],
  menu: [
    ["path", { d: "M4 6h16M4 12h16M4 18h16" }],
  ],
  x: [
    ["path", { d: "m18 6-12 12M6 6l12 12" }],
  ],
});

const ROLE_NAVIGATION = Object.freeze({
  Customer: {
    overviewHref: "#home",
    items: [
      { label: "Overview", href: "#home", icon: "layout-dashboard", routes: ["home"] },
      { label: "Places", href: "#places", icon: "map-pin", routes: ["places", "place-detail"] },
      { label: "Explore Tours", href: "#tours", icon: "compass", routes: ["tours", "tour-detail"] },
      { label: "My Bookings", href: "#bookings", icon: "ticket", routes: ["bookings", "booking-detail"] },
    ],
    profile: { label: "My Profile", href: "#profile", icon: "user-circle", routes: ["profile"] },
  },
  Manager: {
    overviewHref: "#manager",
    items: [
      { label: "Overview", href: "#manager", icon: "layout-dashboard", routes: ["manager-overview"] },
      { label: "My Tour Plans", href: "#manager/plans", icon: "map", routes: ["manager-plans", "manager-plan-create", "manager-plan-detail", "manager-plan-edit"] },
      { label: "My Schedules", href: "#manager/schedules", icon: "calendar-days", routes: ["manager-schedules", "manager-schedule-create", "manager-schedule-edit"] },
      { label: "Participants", href: "#manager/participants", icon: "users-round", routes: ["manager-participants"] },
    ],
    profile: { label: "My Profile", href: "#manager/profile", icon: "user-circle", routes: ["manager-profile"] },
  },
  Admin: {
    overviewHref: "#admin",
    items: [
      { label: "Overview", href: "#admin", icon: "layout-dashboard", routes: ["admin-overview"] },
      { label: "User Management", href: "#admin/users", icon: "users", routes: ["admin-users"] },
      { label: "Places", href: "#admin/places", icon: "map-pin", routes: ["admin-places", "admin-place-create", "admin-place-detail", "admin-place-edit"] },
      { label: "Tour Plans", href: "#admin/plans", icon: "map", routes: ["admin-plans", "admin-plan-create", "admin-plan-detail", "admin-plan-edit"] },
      { label: "Schedules", href: "#admin/schedules", icon: "calendar-days", routes: ["admin-schedules", "admin-schedule-create", "admin-schedule-edit"] },
      { label: "Participants", href: "#admin/participants", icon: "users-round", routes: ["admin-participants"] },
    ],
    profile: { label: "My Profile", href: "#admin/profile", icon: "user-circle", routes: ["admin-profile"] },
  },
});

let activeShellCleanup = null;

function element(tagName, className = "", text) {
  const node = document.createElement(tagName);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function createIcon(name) {
  const shapes = ICONS[name];
  if (shapes === undefined) {
    throw new TypeError(`Unsupported dashboard icon: ${name}`);
  }
  const namespace = "http://www.w3.org/2000/svg";
  const icon = document.createElementNS(namespace, "svg");
  icon.classList.add("dashboard-icon");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("fill", "none");
  icon.setAttribute("stroke", "currentColor");
  icon.setAttribute("stroke-width", "2");
  icon.setAttribute("stroke-linecap", "round");
  icon.setAttribute("stroke-linejoin", "round");
  icon.setAttribute("aria-hidden", "true");
  icon.setAttribute("focusable", "false");
  icon.setAttribute("data-icon", name);
  for (const [shapeName, attributes] of shapes) {
    const shape = document.createElementNS(namespace, shapeName);
    for (const [attribute, value] of Object.entries(attributes)) {
      shape.setAttribute(attribute, value);
    }
    icon.append(shape);
  }
  return icon;
}

export function disposeDashboardShell() {
  if (activeShellCleanup !== null) {
    activeShellCleanup();
    activeShellCleanup = null;
  }
}

export function createDashboardShell(root, { user, role, activeRoute, onLogout }) {
  if (!(root instanceof Element)) {
    throw new TypeError("Dashboard root must be a DOM element.");
  }
  const navigationConfig = ROLE_NAVIGATION[role];
  if (
    navigationConfig === undefined
    || user === null
    || typeof user !== "object"
    || typeof user.full_name !== "string"
    || typeof activeRoute !== "string"
    || typeof onLogout !== "function"
  ) {
    throw new TypeError("A supported dashboard role, user, route, and logout action are required.");
  }

  disposeDashboardShell();

  const page = element("section", "dashboard-shell");
  page.setAttribute("aria-label", `${role} dashboard`);

  const sidebar = element("aside", "dashboard-sidebar");
  sidebar.id = `dashboard-sidebar-${role.toLowerCase()}`;
  sidebar.setAttribute("aria-label", `${role} dashboard navigation`);

  const brand = element("a", "dashboard-brand");
  brand.href = navigationConfig.overviewHref;
  brand.setAttribute("aria-label", "Group 9 Tour Management overview");
  brand.append(
    element("span", "dashboard-brand__mark", "G9"),
    element("span", "dashboard-brand__name", "Tour Management"),
  );
  const identity = element("div", "dashboard-sidebar__identity");
  identity.append(
    element("p", "dashboard-sidebar__name", user.full_name),
    element("p", "dashboard-sidebar__role", role),
  );

  const navigation = element("nav", "dashboard-sidebar__nav");
  navigation.setAttribute("aria-label", `${role} dashboard menu`);
  const list = element("ul");
  const content = element("div", "dashboard-page-content");
  const drawerToggle = element("button", "dashboard-drawer-toggle");
  drawerToggle.type = "button";
  drawerToggle.setAttribute("aria-controls", sidebar.id);
  drawerToggle.setAttribute("aria-expanded", "false");
  drawerToggle.setAttribute("aria-label", "Open navigation menu");
  drawerToggle.append(createIcon("menu"), element("span", "", "Menu"));

  function closeDrawer(restoreFocus = true) {
    const wasOpen = sidebar.classList.contains("is-open");
    drawerOpen = false;
    sidebar.classList.remove("is-open");
    sidebar.inert = true;
    sidebar.setAttribute("aria-hidden", "true");
    sidebar.removeAttribute("role");
    sidebar.removeAttribute("aria-modal");
    drawerToggle.setAttribute("aria-expanded", "false");
    drawerToggle.setAttribute("aria-label", "Open navigation menu");
    drawerToggle.replaceChildren(createIcon("menu"), element("span", "", "Menu"));
    backdrop.hidden = true;
    if (restoreFocus && wasOpen) {
      drawerToggle.focus();
    }
  }

  function onNavigation(event) {
    const target = event.currentTarget;
    if (sidebar.classList.contains("is-open")) {
      closeDrawer(false);
    }
    if (target.hash === globalThis.location.hash) {
      content.querySelector("h1")?.focus();
    }
  }

  for (const item of navigationConfig.items) {
    const listItem = element("li");
    const anchor = element("a", "dashboard-sidebar__link");
    anchor.href = item.href;
    anchor.dataset.navId = item.href.slice(1).replaceAll("/", "-");
    anchor.append(createIcon(item.icon), element("span", "", item.label));
    if (item.routes.includes(activeRoute)) {
      anchor.setAttribute("aria-current", "page");
    }
    anchor.addEventListener("click", onNavigation);
    listItem.append(anchor);
    list.append(listItem);
  }
  navigation.append(list);

  const footer = element("div", "dashboard-sidebar__footer");
  const profileLink = element("a", "dashboard-sidebar__link");
  profileLink.href = navigationConfig.profile.href;
  profileLink.dataset.navId = navigationConfig.profile.href.slice(1).replaceAll("/", "-");
  profileLink.append(createIcon(navigationConfig.profile.icon), element("span", "", navigationConfig.profile.label));
  if (navigationConfig.profile.routes.includes(activeRoute)) {
    profileLink.setAttribute("aria-current", "page");
  }
  profileLink.addEventListener("click", onNavigation);
  const logoutButton = element("button", "dashboard-sidebar__link dashboard-sidebar__logout");
  logoutButton.type = "button";
  logoutButton.append(createIcon("log-out"), element("span", "", "Logout"));
  logoutButton.addEventListener("click", () => {
    closeDrawer(false);
    onLogout();
  });
  footer.append(profileLink, logoutButton);
  sidebar.append(brand, identity, navigation, footer);

  const backdrop = element("div", "dashboard-drawer-backdrop");
  backdrop.setAttribute("aria-hidden", "true");
  backdrop.hidden = true;
  backdrop.addEventListener("click", () => closeDrawer());

  const topbar = element("header", "dashboard-topbar");
  const topbarBrand = element("p", "dashboard-topbar__brand", "Group 9 Tour Management");
  const topbarIdentity = element("div", "dashboard-topbar__identity");
  topbarIdentity.append(
    element("span", "dashboard-topbar__name", user.full_name),
    element("span", "dashboard-topbar__role", role),
  );
  topbar.append(drawerToggle, topbarBrand, topbarIdentity);

  const main = element("div", "dashboard-main");
  main.append(topbar, content);
  page.append(sidebar, backdrop, main);
  root.replaceChildren(page);

  let drawerOpen = false;
  const mobileViewport = globalThis.matchMedia("(max-width: 56rem)");

  function syncResponsiveState() {
    drawerOpen = false;
    sidebar.classList.remove("is-open");
    backdrop.hidden = true;
    drawerToggle.hidden = !mobileViewport.matches;
    if (mobileViewport.matches) {
      sidebar.inert = true;
      sidebar.setAttribute("aria-hidden", "true");
      sidebar.removeAttribute("role");
      sidebar.removeAttribute("aria-modal");
    } else {
      sidebar.inert = false;
      sidebar.removeAttribute("aria-hidden");
      sidebar.removeAttribute("role");
      sidebar.removeAttribute("aria-modal");
    }
    drawerToggle.setAttribute("aria-expanded", "false");
    drawerToggle.setAttribute("aria-label", "Open navigation menu");
    drawerToggle.replaceChildren(createIcon("menu"), element("span", "", "Menu"));
  }

  function openDrawer() {
    if (!mobileViewport.matches) {
      return;
    }
    drawerOpen = true;
    sidebar.inert = false;
    sidebar.removeAttribute("aria-hidden");
    sidebar.setAttribute("role", "dialog");
    sidebar.setAttribute("aria-modal", "true");
    sidebar.classList.add("is-open");
    backdrop.hidden = false;
    drawerToggle.setAttribute("aria-expanded", "true");
    drawerToggle.setAttribute("aria-label", "Close navigation menu");
    drawerToggle.replaceChildren(createIcon("x"), element("span", "", "Close"));
    sidebar.querySelector("a[href]")?.focus();
  }

  drawerToggle.addEventListener("click", () => {
    if (drawerOpen) {
      closeDrawer();
    } else {
      openDrawer();
    }
  });

  page.addEventListener("keydown", (event) => {
    if (!drawerOpen) {
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      closeDrawer();
      return;
    }
    if (event.key !== "Tab") {
      return;
    }
    const focusable = [...sidebar.querySelectorAll("a[href], button:not(:disabled)")];
    if (focusable.length === 0) {
      event.preventDefault();
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || !sidebar.contains(document.activeElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !sidebar.contains(document.activeElement))) {
      event.preventDefault();
      first.focus();
    }
  });

  const onViewportChange = () => syncResponsiveState();
  if (typeof mobileViewport.addEventListener === "function") {
    mobileViewport.addEventListener("change", onViewportChange);
    activeShellCleanup = () => mobileViewport.removeEventListener("change", onViewportChange);
  } else {
    mobileViewport.addListener(onViewportChange);
    activeShellCleanup = () => mobileViewport.removeListener(onViewportChange);
  }
  syncResponsiveState();

  return { page, sidebar, content };
}
