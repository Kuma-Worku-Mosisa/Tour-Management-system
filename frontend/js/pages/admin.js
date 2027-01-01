import { ApiError } from "../api/client.js";
import {
  renderEmptyState,
  renderFeedback,
  renderLoading,
} from "../components/feedback.js";
import { createDashboardShell } from "../components/dashboard-sidebar.js";
import { createPlaceImage } from "../components/place-image.js";

const PLAN_PAGE_LIMIT = 100;
const PARTICIPANT_PAGE_LIMIT = 20;
const PLACE_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const PLACE_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
let placeToastTimer = null;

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

function showPlaceToast(message, type) {
  if (placeToastTimer !== null) {
    globalThis.clearTimeout(placeToastTimer);
  }
  document.querySelector(".admin-place-toast")?.remove();
  const toast = element("div", `admin-place-toast admin-place-toast--${type}`, message);
  toast.setAttribute("role", type === "error" ? "alert" : "status");
  toast.setAttribute("aria-live", type === "error" ? "assertive" : "polite");
  document.body.append(toast);
  placeToastTimer = globalThis.setTimeout(() => {
    toast.remove();
    placeToastTimer = null;
  }, 5000);
}

function placeImageFileError(file) {
  if (file.size > PLACE_IMAGE_MAX_BYTES) {
    return "Choose an image no larger than 5 MB.";
  }
  const extension = file.name.split(".").pop()?.toLowerCase();
  const allowedExtension = ["jpg", "jpeg", "png", "webp", "gif"].includes(extension);
  if (!allowedExtension || (file.type !== "" && !PLACE_IMAGE_TYPES.has(file.type))) {
    return "Choose a JPG, JPEG, PNG, WEBP, or GIF image.";
  }
  return null;
}

function link(href, text, className = "admin-link") {
  const node = element("a", className, text);
  node.href = href;
  return node;
}

function renderRequestError(container, error, retry) {
  renderFeedback(
    container,
    error instanceof ApiError
      ? error.message
      : "The service could not complete this Admin request.",
    "error",
  );
  if (error instanceof ApiError && error.errors.length > 0) {
    const details = element("ul", "admin-error-details");
    for (const message of error.errors) {
      if (typeof message === "string" && message.trim() !== "") {
        details.append(element("li", "", message));
      }
    }
    if (details.childElementCount > 0) {
      container.append(details);
    }
  }
  if (retry) {
    const button = element("button", "button button--secondary", "Retry");
    button.type = "button";
    button.addEventListener("click", retry);
    container.append(button);
  }
}

function createAdminShell(root, context, activeRoute) {
  const { page, content } = createDashboardShell(root, {
    user: context.user,
    role: "Admin",
    activeRoute,
    onLogout: context.onLogout,
  });
  const main = element("section", "admin-main");
  content.append(main);
  return { page, main };
}

function createHeading(main, title, description, actions = []) {
  const header = element("header", "admin-page-header");
  const heading = element("h1", "", title);
  heading.id = "admin-page-title";
  heading.tabIndex = -1;
  header.append(heading, element("p", "muted-copy", description));
  if (actions.length > 0) {
    const actionGroup = element("div", "admin-page-header__actions");
    actionGroup.append(...actions);
    header.append(actionGroup);
  }
  main.append(header);
  return header;
}

function addField(parent, {
  name,
  label,
  type = "text",
  value = "",
  required = false,
  maxLength,
  min,
  max,
  step,
  readOnly = false,
  hint,
  placeholder,
  options,
  idPrefix = "admin",
}) {
  const field = element("div", "form-field");
  const inputId = `${idPrefix}-${name.replace(/_/g, "-")}`;
  const labelNode = element("label", "", label);
  labelNode.htmlFor = inputId;
  let input;
  if (type === "textarea") {
    input = element("textarea", "form-control");
    input.value = value ?? "";
    input.rows = 4;
  } else {
    input = element(type === "select" ? "select" : "input", "form-control");
    if (type !== "select") {
      input.type = type;
      input.value = value ?? "";
    }
  }
  input.id = inputId;
  input.name = name;
  input.required = required;
  input.readOnly = readOnly;
  if (placeholder && type !== "select" && !readOnly) {
    input.placeholder = placeholder;
  }
  if (maxLength !== undefined) {
    input.maxLength = maxLength;
  }
  if (min !== undefined) {
    input.min = String(min);
  }
  if (max !== undefined) {
    input.max = String(max);
  }
  if (step !== undefined) {
    input.step = String(step);
  }
  if (options) {
    for (const optionData of options) {
      const option = element("option", "", optionData.label);
      option.value = optionData.value;
      input.append(option);
    }
    input.value = value;
  }
  field.append(labelNode, input);
  if (hint) {
    field.append(element("p", "form-hint", hint));
  }
  parent.append(field);
  return input;
}

function appendFact(list, label, value) {
  if (value === null || value === undefined || String(value).trim() === "") {
    return;
  }
  list.append(element("dt", "", label), element("dd", "", String(value)));
}

function renderPagination(container, pagination, navigate) {
  if (pagination.total <= pagination.limit) {
    return;
  }
  const totalPages = Math.ceil(pagination.total / pagination.limit);
  const controls = element("nav", "admin-pagination");
  controls.setAttribute("aria-label", "Result pages");
  if (pagination.page > 1) {
    const previous = link("#", "Previous page", "button button--secondary");
    previous.addEventListener("click", (event) => {
      event.preventDefault();
      navigate(pagination.page - 1);
    });
    controls.append(previous);
  }
  controls.append(element("span", "", `Page ${pagination.page} of ${totalPages}`));
  if (pagination.page < totalPages) {
    const next = link("#", "Next page", "button button--secondary");
    next.addEventListener("click", (event) => {
      event.preventDefault();
      navigate(pagination.page + 1);
    });
    controls.append(next);
  }
  container.append(controls);
}

function addFormActions(form, submitLabel, cancelHref) {
  const actions = element("div", "form-actions");
  const submit = element("button", "button button--primary", submitLabel);
  submit.type = "submit";
  actions.append(submit, link(cancelHref, "Cancel", "button button--secondary"));
  form.append(actions);
  return submit;
}

function allPlanSummaries(adminApi, token) {
  return (async () => {
    const first = await adminApi.listPlans({ page: 1, limit: PLAN_PAGE_LIMIT }, token);
    const plans = [...first.items];
    const pageCount = Math.ceil(first.pagination.total / first.pagination.limit);
    for (let page = 2; page <= pageCount; page += 1) {
      const result = await adminApi.listPlans({ page, limit: PLAN_PAGE_LIMIT }, token);
      plans.push(...result.items);
    }
    return plans;
  })();
}

async function loadScheduleWorkspace(context) {
  const [plans, managers] = await Promise.all([
    allPlanSummaries(context.adminApi, context.token),
    context.adminApi.listUsers({ role: "Manager" }, context.token),
  ]);
  const guideNames = new Map(managers.map((manager) => [String(manager.id), manager.full_name]));
  const schedules = [];
  for (const plan of plans) {
    const result = await context.adminApi.getPlan(plan.id, context.token);
    for (const schedule of result.tourPlan.schedules) {
      schedules.push({
        ...schedule,
        tour_plan_title: plan.title,
        tour_plan_status: plan.status,
        guide_name: guideNames.get(String(schedule.guide_id)) ?? `Guide #${schedule.guide_id}`,
      });
    }
  }
  schedules.sort((first, second) => (
    String(first.start_datetime).localeCompare(String(second.start_datetime))
  ));
  return {
    plans,
    schedules,
    guides: managers.filter((manager) => manager.status === "Active"),
  };
}

export function mountAdminOverview(root, context) {
  const { page, main } = createAdminShell(root, context, "admin-overview");
  createHeading(
    main,
    "Admin overview",
    "Manage system users, places, tour plans, schedules, and authorized participant records.",
    [
      link("#admin/users", "Manage users", "button button--primary"),
      link("#admin/places", "Manage places", "button button--secondary"),
    ],
  );
  const status = element("div", "admin-status-region");
  const stats = element("section", "admin-overview-stats");
  stats.setAttribute("aria-label", "Admin overview statistics");
  const shortcuts = element("section", "admin-quick-links");
  shortcuts.setAttribute("aria-label", "Admin dashboard shortcuts");
  shortcuts.append(
    link("#admin/users", "User Management", "admin-quick-link"),
    link("#admin/places", "Places", "admin-quick-link"),
    link("#admin/plans", "Tour Plans", "admin-quick-link"),
    link("#admin/schedules", "Schedules and guide assignment", "admin-quick-link"),
    link("#admin/participants", "Schedule participants", "admin-quick-link"),
    link("#admin/profile", "My Profile", "admin-quick-link"),
  );
  main.append(status, stats, shortcuts);

  async function load() {
    renderLoading(status, "Loading Admin overview...");
    try {
      const [users, plans] = await Promise.all([
        context.adminApi.listUsers({}, context.token),
        context.adminApi.listPlans({ page: 1, limit: PLAN_PAGE_LIMIT }, context.token),
      ]);
      if (!page.isConnected) {
        return;
      }
      stats.replaceChildren();
      for (const [label, count, href] of [
        ["Users", users.length, "#admin/users"],
        ["Tour plans", plans.pagination.total, "#admin/plans"],
      ]) {
        const card = element("article", "admin-stat-card");
        card.append(
          element("p", "admin-stat-card__label", label),
          element("p", "admin-stat-card__value", String(count)),
          link(href, `View ${label.toLowerCase()}`, "admin-link"),
        );
        stats.append(card);
      }
      renderFeedback(status, "Summary counts are based on the current Admin list responses.", "info");
    } catch (error) {
      if (page.isConnected) {
        renderRequestError(status, error, () => void load());
      }
    }
  }
  void load();
}

export function mountAdminUsers(root, context) {
  const { page, main } = createAdminShell(root, context, "admin-users");
  createHeading(main, "User Management", "Search registered users and edit supported roles or account status.");
  const filters = element("form", "admin-filter-form");
  const search = addField(filters, {
    name: "search",
    label: "Search name or email",
    placeholder: "Search by name or email...",
    value: context.search ?? "",
    idPrefix: "admin-users",
  });
  const role = addField(filters, {
    name: "role",
    label: "Filter by role",
    type: "select",
    value: context.role ?? "",
    idPrefix: "admin-users",
    options: [
      { value: "", label: "All roles" },
      ...["Admin", "Manager", "Customer"].map((value) => ({ value, label: value })),
    ],
  });
  const submit = element("button", "button button--primary", "Search users");
  submit.type = "submit";
  const clear = element("button", "button button--secondary", "Clear filters");
  clear.type = "button";
  filters.append(submit, clear);
  const status = element("div", "admin-status-region");
  const emptyState = element("div", "admin-user-empty");
  emptyState.hidden = true;
  const tableRegion = element("div", "admin-user-table-region");
  tableRegion.tabIndex = 0;
  tableRegion.setAttribute("role", "region");
  tableRegion.setAttribute("aria-label", "Registered user results");
  tableRegion.hidden = true;
  const table = element("table", "admin-user-table");
  const caption = element("caption", "", "Registered users");
  const header = element("thead");
  const headerRow = element("tr");
  for (const label of ["User", "Email", "Phone", "Country", "Role", "Account Status", "Created Date", "Actions"]) {
    const cell = element("th", "", label);
    cell.scope = "col";
    headerRow.append(cell);
  }
  header.append(headerRow);
  const body = element("tbody");
  table.append(caption, header, body);
  tableRegion.append(table);
  main.append(filters, status, emptyState, tableRegion);

  clear.addEventListener("click", () => {
    search.value = "";
    role.value = "";
    context.navigate("admin/users", {});
  });

  filters.addEventListener("submit", (event) => {
    event.preventDefault();
    context.navigate("admin/users", {
      ...(search.value.trim() ? { search: search.value.trim() } : {}),
      ...(role.value ? { role: role.value } : {}),
    });
  });

  let users = [];

  function displayValue(value) {
    return typeof value === "string" && value.trim() !== "" ? value : "—";
  }

  function createBadge(kind, value) {
    const badge = element("span", `admin-user-badge admin-user-badge--${kind}-${value.toLowerCase()}`, value);
    return badge;
  }

  function renderRow(user) {
    const row = element("tr", "admin-user-row");
    row.dataset.userId = String(user.id);
    const name = element("th", "admin-user-name", user.full_name);
    name.scope = "row";
    row.append(name);
    for (const value of [
      user.email,
      displayValue(user.phone),
      displayValue(user.country),
    ]) {
      row.append(element("td", "", value));
    }
    const roleCell = element("td");
    roleCell.append(createBadge("role", user.role));
    row.append(roleCell);
    const statusCell = element("td");
    statusCell.append(createBadge("status", user.status));
    row.append(statusCell);
    row.append(element("td", "", displayValue(user.created_at)));
    const actions = element("td", "admin-user-actions");
    const edit = element("button", "button button--secondary", "Edit");
    edit.type = "button";
    edit.setAttribute("aria-label", `Edit ${user.full_name}`);
    edit.addEventListener("click", () => openEditDialog(user, edit));
    actions.append(edit);
    row.append(actions);
    return row;
  }

  function matchesCurrentFilters(user) {
    const query = (context.search ?? "").trim().toLocaleLowerCase();
    return (!context.role || user.role === context.role)
      && (!query
        || user.full_name.toLocaleLowerCase().includes(query)
        || user.email.toLocaleLowerCase().includes(query));
  }

  function openEditDialog(user, trigger) {
    const dialog = element("dialog", "admin-user-dialog");
    const dialogTitle = element("h2", "", `Edit user: ${user.full_name}`);
    dialogTitle.id = `admin-user-dialog-title-${user.id}`;
    const description = element("p", "muted-copy", "Personal information is read-only. Only role and account status can be changed.");
    description.id = `admin-user-dialog-description-${user.id}`;
    dialog.setAttribute("aria-labelledby", dialogTitle.id);
    dialog.setAttribute("aria-describedby", description.id);
    const form = element("form", "admin-user-edit-form");
    form.setAttribute("aria-label", `Edit ${user.full_name}`);
    const fields = element("fieldset", "admin-user-edit-fields");
    fields.append(element("legend", "", "User information"));

    for (const [name, label, value] of [
      ["full_name", "Full name", user.full_name],
      ["email", "Email", user.email],
      ["phone", "Phone", displayValue(user.phone)],
      ["country", "Country", displayValue(user.country)],
    ]) {
      addField(fields, {
        name: `${name}-${user.id}`,
        label,
        value,
        readOnly: true,
        idPrefix: `admin-user-edit-${user.id}`,
      });
    }
    const roleInput = addField(fields, {
      name: `role-${user.id}`,
      label: "Role",
      type: "select",
      value: user.role,
      idPrefix: `admin-user-edit-${user.id}`,
      options: ["Admin", "Manager", "Customer"].map((value) => ({ value, label: value })),
    });
    const accountStatus = addField(fields, {
      name: `status-${user.id}`,
      label: "Account status",
      type: "select",
      value: user.status,
      idPrefix: `admin-user-edit-${user.id}`,
      options: ["Active", "Deactivated"].map((value) => ({ value, label: value })),
    });
    const feedback = element("div", "admin-user-edit-feedback");
    const actions = element("div", "admin-user-edit-actions");
    const save = element("button", "button button--primary", "Save Changes");
    save.type = "submit";
    const cancel = element("button", "button button--secondary", "Cancel");
    cancel.type = "button";
    cancel.addEventListener("click", () => dialog.close());
    actions.append(save, cancel);
    form.append(fields, feedback, actions);
    dialog.append(dialogTitle, description, form);

    dialog.addEventListener("close", () => {
      dialog.remove();
      if (trigger.isConnected) {
        trigger.focus();
      } else {
        tableRegion.focus();
      }
    }, { once: true });
    dialog.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        event.preventDefault();
        dialog.close();
      }
    });
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (save.disabled) {
        return;
      }
      const changes = {};
      if (roleInput.value !== user.role) {
        changes.role = roleInput.value;
      }
      if (accountStatus.value !== user.status) {
        changes.status = accountStatus.value;
      }
      if (Object.keys(changes).length === 0) {
        renderFeedback(feedback, "There are no user changes to save.", "info");
        return;
      }

      save.disabled = true;
      cancel.disabled = true;
      form.setAttribute("aria-busy", "true");
      renderLoading(feedback, "Saving user changes...");
      try {
        const result = await context.adminApi.updateUser(user.id, changes, context.token);
        const index = users.findIndex((item) => String(item.id) === String(user.id));
        if (index < 0) {
          return;
        }
        users[index] = result.user;
        const currentRow = [...body.querySelectorAll("[data-user-id]")]
          .find((row) => row.dataset.userId === String(user.id));
        if (matchesCurrentFilters(result.user)) {
          currentRow?.replaceWith(renderRow(result.user));
        } else {
          currentRow?.remove();
          users = users.filter((item) => String(item.id) !== String(user.id));
        }
        tableRegion.hidden = users.length === 0;
        emptyState.hidden = users.length !== 0;
        if (users.length === 0) {
          renderEmptyState(emptyState, "No users matched this search.");
        }
        const changesAdminAccess = String(result.user.id) === String(context.user.id)
          && (changes.role !== undefined || changes.status === "Deactivated");
        renderFeedback(
          status,
          changesAdminAccess
            ? "Your account change was saved. Its effect on Admin access will be enforced by the service."
            : `Changes for ${result.user.full_name} were saved by the Group 9 service.`,
          changesAdminAccess ? "warning" : "success",
        );
        dialog.close();
      } catch (error) {
        if (dialog.isConnected && dialog.open) {
          renderRequestError(feedback, error);
        }
      } finally {
        save.disabled = false;
        cancel.disabled = false;
        form.setAttribute("aria-busy", "false");
      }
    });

    page.append(dialog);
    dialog.showModal();
    roleInput.focus();
  }

  async function load() {
    renderLoading(status, "Loading users...");
    emptyState.hidden = true;
    tableRegion.hidden = true;
    body.replaceChildren();
    try {
      users = await context.adminApi.listUsers({
        search: context.search ?? "",
        role: context.role ?? "",
      }, context.token);
      if (!page.isConnected) {
        return;
      }
      if (users.length === 0) {
        status.replaceChildren();
        status.setAttribute("aria-busy", "false");
        renderEmptyState(emptyState, "No users matched this search.");
        emptyState.hidden = false;
        return;
      }
      renderFeedback(status, `${users.length} user${users.length === 1 ? "" : "s"} returned.`, "info");
      for (const user of users) {
        body.append(renderRow(user));
      }
      tableRegion.hidden = false;
    } catch (error) {
      if (page.isConnected) {
        renderRequestError(status, error, () => void load());
      }
    }
  }
  void load();
}

function renderPlaceCard(place) {
  const card = element("article", "admin-card admin-place-card");
  const image = createPlaceImage(place.image_url, `View of ${place.name}`);
  if (image !== null) {
    card.append(image);
  }
  card.append(
    element("h2", "", place.name),
    element("p", "admin-card__subtitle", `${place.city}, ${place.country} · ${place.category}`),
    element("p", "", place.short_description || "No short description was provided."),
    link(`#admin/places/${encodeURIComponent(String(place.id))}`, "View place", "button button--secondary"),
  );
  return card;
}

function renderPlaceDetails(container, place) {
  appendFact(container, "City", place.city);
  appendFact(container, "Country", place.country);
  appendFact(container, "Category", place.category);
  appendFact(container, "Short description", place.short_description);
}

export function mountAdminPlaces(root, context) {
  const { page, main } = createAdminShell(root, context, "admin-places");
  createHeading(main, "Place Management", "Browse, inspect, create, and update destination records.", [
    link("#admin/places/new", "Create place", "button button--primary"),
  ]);
  const filters = element("form", "admin-filter-form");
  const keyword = addField(filters, {
    name: "keyword",
    label: "Keyword",
    placeholder: "Search by place name or description...",
    value: context.filters?.keyword ?? "",
    idPrefix: "admin-places",
  });
  const country = addField(filters, {
    name: "country",
    label: "Country",
    placeholder: "Enter a country",
    value: context.filters?.country ?? "",
    idPrefix: "admin-places",
  });
  const city = addField(filters, {
    name: "city",
    label: "City",
    placeholder: "Enter a city",
    value: context.filters?.city ?? "",
    idPrefix: "admin-places",
  });
  const category = addField(filters, {
    name: "category",
    label: "Category",
    placeholder: "Enter a category",
    value: context.filters?.category ?? "",
    idPrefix: "admin-places",
  });
  const apply = element("button", "button button--secondary", "Apply filters");
  apply.type = "submit";
  filters.append(apply);
  const status = element("div", "admin-status-region");
  const cards = element("div", "admin-card-list");
  main.append(filters, status, cards);

  filters.addEventListener("submit", (event) => {
    event.preventDefault();
    context.navigate("admin/places", {
      ...(keyword.value.trim() ? { keyword: keyword.value.trim() } : {}),
      ...(country.value.trim() ? { country: country.value.trim() } : {}),
      ...(city.value.trim() ? { city: city.value.trim() } : {}),
      ...(category.value.trim() ? { category: category.value.trim() } : {}),
      page: 1,
    });
  });

  async function load(pageNumber) {
    renderLoading(status, "Loading places...");
    cards.replaceChildren();
    try {
      const result = await context.adminApi.listPlaces({
        ...context.filters,
        page: pageNumber,
        limit: 20,
      }, context.token);
      if (!page.isConnected) {
        return;
      }
      if (result.items.length === 0) {
        renderEmptyState(status, "No places matched these filters.");
        return;
      }
      renderFeedback(status, `${result.pagination.total} place${result.pagination.total === 1 ? "" : "s"} found.`, "info");
      for (const place of result.items) {
        cards.append(renderPlaceCard(place));
      }
      renderPagination(status, result.pagination, (nextPage) => context.navigate("admin/places", {
        ...context.filters,
        page: nextPage,
      }));
    } catch (error) {
      if (page.isConnected) {
        renderRequestError(status, error, () => void load(pageNumber));
      }
    }
  }
  void load(context.pageNumber ?? 1);
}

export function mountAdminPlaceDetail(root, context) {
  const { page, main } = createAdminShell(root, context, "admin-place-detail");
  const status = element("div", "admin-status-region");
  const detail = element("section", "admin-card admin-detail-card");
  main.append(status, detail);

  async function load() {
    renderLoading(status, "Loading place details...");
    try {
      const result = await context.adminApi.getPlace(context.id, context.token);
      if (!page.isConnected) {
        return;
      }
      const place = result.place;
      createHeading(main, place.name, "Place details returned by the Group 9 service.", [
        link(`#admin/places/${encodeURIComponent(String(place.id))}/edit`, "Edit place", "button button--primary"),
        link("#admin/places", "Back to places", "button button--secondary"),
      ]);
      const facts = element("dl", "admin-detail-facts");
      renderPlaceDetails(facts, place);
      const image = createPlaceImage(place.image_url, `View of ${place.name}`);
      const description = typeof place.description === "string" && place.description.trim() !== ""
        ? element("p", "admin-place-detail-description", place.description)
        : null;
      const remove = element("button", "button button--danger", "Delete place");
      remove.type = "button";
      remove.addEventListener("click", async () => {
        if (!globalThis.confirm("Delete this place? The service will reject deletion if a tour plan references it.")) {
          return;
        }
        remove.disabled = true;
        renderLoading(status, "Deleting place...");
        try {
          await context.adminApi.deletePlace(place.id, context.token);
          context.navigate("admin/places");
        } catch (error) {
          if (page.isConnected) {
            renderRequestError(status, error);
          }
        } finally {
          remove.disabled = false;
        }
      });
      detail.replaceChildren(...[image, facts, description, remove].filter(Boolean));
      status.replaceChildren();
    } catch (error) {
      if (page.isConnected) {
        renderRequestError(status, error, () => void load());
      }
    }
  }
  void load();
}

function renderPlaceForm(root, context, initialPlace) {
  const isEditing = initialPlace !== null;
  const { page, main } = createAdminShell(
    root,
    context,
    isEditing ? "admin-place-edit" : "admin-place-create",
  );
  createHeading(
    main,
    isEditing ? "Edit place" : "Create place",
    "Update only the place fields supported by the Group 9 service.",
  );
  const status = element("div", "admin-status-region");
  const form = element("form", "admin-form");
  form.setAttribute("aria-label", isEditing ? "Edit place" : "Create place");
  const fields = element("fieldset", "form-fieldset");
  fields.append(element("legend", "", "Place information"));
  const name = addField(fields, {
    name: "name",
    label: "Place name",
    placeholder: "Enter a place name",
    value: initialPlace?.name ?? "",
    required: true,
    maxLength: 150,
  });
  const country = addField(fields, {
    name: "country",
    label: "Country",
    placeholder: "Enter a country",
    value: initialPlace?.country ?? "",
    required: true,
    maxLength: 100,
  });
  const city = addField(fields, {
    name: "city",
    label: "City",
    placeholder: "Enter a city",
    value: initialPlace?.city ?? "",
    required: true,
    maxLength: 100,
  });
  const category = addField(fields, {
    name: "category",
    label: "Category",
    placeholder: "Enter a category",
    value: initialPlace?.category ?? "",
    required: true,
    maxLength: 100,
  });
  const shortDescription = addField(fields, {
    name: "short_description",
    label: "Short description",
    type: "textarea",
    placeholder: "Summarize this place in a sentence",
    value: initialPlace?.short_description ?? "",
    maxLength: 500,
  });
  const description = addField(fields, {
    name: "description",
    label: "Description",
    type: "textarea",
    placeholder: "Describe the place and its highlights",
    value: initialPlace?.description ?? "",
    maxLength: 10000,
  });
  const imageUrl = addField(fields, {
    name: "image_url",
    label: "Image URL",
    placeholder: "https://example.com/image.jpg",
    value: initialPlace?.image_url ?? "",
    maxLength: 1000,
  });
  const imagePreview = element("div", "admin-place-image-preview");
  imagePreview.setAttribute("role", "status");
  imagePreview.setAttribute("aria-label", "Place image preview");
  const imageUploadField = element("div", "form-field admin-place-image-upload");
  const imageUploadLabel = element("label", "", "Upload image");
  const imageFile = element("input", "form-control");
  imageFile.type = "file";
  imageFile.accept = "image/jpeg,image/png,image/webp,image/gif";
  imageFile.id = "admin-place-image-file";
  imageFile.setAttribute("aria-describedby", "admin-place-image-help");
  imageUploadLabel.htmlFor = imageFile.id;
  const imageHelp = element(
    "p",
    "form-hint",
    "Enter an image URL or upload a JPG, PNG, WEBP, or GIF file (maximum 5 MB).",
  );
  imageHelp.id = "admin-place-image-help";
  const clearImageFile = element("button", "button button--secondary", "Remove selected file");
  clearImageFile.type = "button";
  clearImageFile.hidden = true;
  imageUploadField.append(imageUploadLabel, imageFile, imageHelp, clearImageFile);
  fields.append(imageUploadField);
  fields.append(imagePreview);
  let selectedImageFile = null;
  let filePreviewUrl = null;
  function releaseFilePreview() {
    if (filePreviewUrl === null) {
      return;
    }
    const url = filePreviewUrl;
    filePreviewUrl = null;
    const previewImage = [...imagePreview.querySelectorAll("img")]
      .find((image) => image.src === url);
    if (previewImage !== undefined && !previewImage.complete) {
      const revoke = () => URL.revokeObjectURL(url);
      previewImage.addEventListener("load", revoke, { once: true });
      previewImage.addEventListener("error", revoke, { once: true });
      return;
    }
    URL.revokeObjectURL(url);
  }
  function renderImagePreview() {
    if (selectedImageFile !== null && filePreviewUrl !== null) {
      const image = element("img", "place-card__image");
      image.src = filePreviewUrl;
      image.alt = `Preview of ${name.value.trim() || "place"}`;
      imagePreview.replaceChildren(element("p", "form-hint", "Selected image preview"), image);
      return;
    }
    const image = createPlaceImage(
      imageUrl.value,
      `Preview of ${name.value.trim() || "place"}`,
    );
    if (image !== null) {
      imagePreview.replaceChildren(element("p", "form-hint", "Image preview"), image);
    } else if (imageUrl.value.trim() !== "") {
      renderFeedback(imagePreview, "This image URL cannot be previewed safely.", "info");
    } else {
      imagePreview.replaceChildren();
    }
  }
  imageUrl.addEventListener("input", renderImagePreview);
  name.addEventListener("input", renderImagePreview);
  imageFile.addEventListener("change", () => {
    const file = imageFile.files?.[0] ?? null;
    if (file === null) {
      return;
    }
    const error = placeImageFileError(file);
    if (error !== null) {
      imageFile.value = "";
      selectedImageFile = null;
      releaseFilePreview();
      clearImageFile.hidden = true;
      renderImagePreview();
      showPlaceToast(error, "error");
      return;
    }
    selectedImageFile = file;
    releaseFilePreview();
    filePreviewUrl = URL.createObjectURL(file);
    clearImageFile.hidden = false;
    renderImagePreview();
  });
  clearImageFile.addEventListener("click", () => {
    imageFile.value = "";
    selectedImageFile = null;
    releaseFilePreview();
    clearImageFile.hidden = true;
    renderImagePreview();
  });
  renderImagePreview();
  const feedback = element("div", "admin-form-feedback");
  form.append(fields, feedback);
  addFormActions(form, isEditing ? "Save place" : "Create place", "#admin/places");
  main.append(status, form);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) {
      return;
    }
    const body = {
      name: name.value.trim(),
      country: country.value.trim(),
      city: city.value.trim(),
      category: category.value.trim(),
      short_description: shortDescription.value.trim() || null,
      description: description.value.trim() || null,
      image_url: selectedImageFile ? null : imageUrl.value.trim() || null,
    };
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    form.setAttribute("aria-busy", "true");
    let saved = false;
    try {
      if (selectedImageFile !== null) {
        renderLoading(feedback, "Uploading place image...");
        const upload = await context.adminApi.uploadPlaceImage(selectedImageFile, context.token);
        body.image_url = upload.image_url;
      }
      renderLoading(feedback, isEditing ? "Saving place..." : "Creating place...");
      const result = isEditing
        ? await context.adminApi.updatePlace(initialPlace.id, body, context.token)
        : await context.adminApi.createPlace(body, context.token);
      if (!page.isConnected) {
        return;
      }
      saved = true;
      showPlaceToast("Place changes were saved.", "success");
      renderFeedback(feedback, "Place changes were saved by the Group 9 service.", "success");
      if (result.place?.id !== undefined) {
        context.navigate(`admin/places/${encodeURIComponent(String(result.place.id))}`);
      }
    } catch (error) {
      if (page.isConnected) {
        renderRequestError(feedback, error);
        showPlaceToast(
          error instanceof ApiError
            ? error.message
            : "The service could not complete this Admin request.",
          "error",
        );
      }
    } finally {
      if (saved) {
        releaseFilePreview();
      }
      submit.disabled = false;
      form.setAttribute("aria-busy", "false");
    }
  });
}

export function mountAdminPlaceForm(root, context) {
  if (context.id === undefined || context.id === null) {
    renderPlaceForm(root, context, null);
    return;
  }
  const { page, main } = createAdminShell(root, context, "admin-place-edit");
  const status = element("div", "admin-status-region");
  main.append(status);
  async function load() {
    renderLoading(status, "Loading place information...");
    try {
      const result = await context.adminApi.getPlace(context.id, context.token);
      if (page.isConnected) {
        renderPlaceForm(root, context, result.place);
      }
    } catch (error) {
      if (page.isConnected) {
        renderRequestError(status, error, () => void load());
      }
    }
  }
  void load();
}

function renderPlanCard(plan) {
  const card = element("article", "admin-card");
  const heading = element("h2");
  heading.append(link(`#admin/plans/${encodeURIComponent(String(plan.id))}`, plan.title));
  const facts = element("dl", "admin-detail-facts");
  appendFact(facts, "Status", plan.status);
  appendFact(facts, "Duration", `${plan.duration_days} day${Number(plan.duration_days) === 1 ? "" : "s"}`);
  appendFact(facts, "Price", `${plan.currency} ${plan.price}`);
  appendFact(facts, "Maximum participants", plan.max_participants);
  card.append(
    heading,
    facts,
    link(`#admin/plans/${encodeURIComponent(String(plan.id))}`, "View plan", "button button--secondary"),
  );
  return card;
}

export function mountAdminPlans(root, context) {
  const { page, main } = createAdminShell(root, context, "admin-plans");
  createHeading(main, "Tour Plan Management", "View and manage tour plans across the system.", [
    link("#admin/plans/new", "Create tour plan", "button button--primary"),
  ]);
  const filters = element("form", "admin-filter-form admin-plan-filter-form");
  const keyword = addField(filters, {
    name: "keyword",
    label: "Keyword",
    placeholder: "Search by tour title or keyword...",
    value: context.filters?.keyword ?? "",
    idPrefix: "admin-plans",
  });
  const country = addField(filters, {
    name: "country",
    label: "Country",
    placeholder: "Enter a country",
    value: context.filters?.country ?? "",
    idPrefix: "admin-plans",
  });
  const city = addField(filters, {
    name: "city",
    label: "City",
    placeholder: "Enter a city",
    value: context.filters?.city ?? "",
    idPrefix: "admin-plans",
  });
  const statusFilter = addField(filters, {
    name: "status",
    label: "Plan status",
    type: "select",
    value: context.filters?.status ?? "",
    idPrefix: "admin-plans",
    options: [
      { value: "", label: "All statuses" },
      { value: "Draft", label: "Draft" },
      { value: "Published", label: "Published" },
    ],
  });
  const apply = element("button", "button button--secondary", "Apply filters");
  apply.type = "submit";
  filters.append(apply);
  const status = element("div", "admin-status-region");
  const cards = element("div", "admin-card-list");
  main.append(filters, status, cards);

  filters.addEventListener("submit", (event) => {
    event.preventDefault();
    context.navigate("admin/plans", {
      ...(keyword.value.trim() ? { keyword: keyword.value.trim() } : {}),
      ...(country.value.trim() ? { country: country.value.trim() } : {}),
      ...(city.value.trim() ? { city: city.value.trim() } : {}),
      ...(statusFilter.value ? { status: statusFilter.value } : {}),
      page: 1,
    });
  });

  async function load(pageNumber) {
    renderLoading(status, "Loading tour plans...");
    cards.replaceChildren();
    try {
      const result = await context.adminApi.listPlans({
        ...context.filters,
        page: pageNumber,
        limit: 20,
      }, context.token);
      if (!page.isConnected) {
        return;
      }
      if (result.items.length === 0) {
        renderEmptyState(status, "No tour plans matched these filters.");
        return;
      }
      renderFeedback(status, `${result.pagination.total} tour plan${result.pagination.total === 1 ? "" : "s"} found.`, "info");
      for (const plan of result.items) {
        cards.append(renderPlanCard(plan));
      }
      renderPagination(status, result.pagination, (nextPage) => context.navigate("admin/plans", {
        ...context.filters,
        page: nextPage,
      }));
    } catch (error) {
      if (page.isConnected) {
        renderRequestError(status, error, () => void load(pageNumber));
      }
    }
  }
  void load(context.pageNumber ?? 1);
}

export function mountAdminPlanDetail(root, context) {
  const { page, main } = createAdminShell(root, context, "admin-plan-detail");
  const status = element("div", "admin-status-region");
  main.append(status);

  async function load() {
    renderLoading(status, "Loading tour plan details...");
    try {
      const result = await context.adminApi.getPlan(context.id, context.token);
      if (!page.isConnected) {
        return;
      }
      const plan = result.tourPlan;
      const header = createHeading(main, plan.title, "Tour plan details and ordered itinerary.", [
        link(`#admin/plans/${encodeURIComponent(String(plan.id))}/edit`, "Edit tour plan", "button button--primary"),
        link(`#admin/schedules/new?plan_id=${encodeURIComponent(String(plan.id))}`, "Create schedule", "button button--secondary"),
        link("#admin/plans", "Back to plans", "button button--secondary"),
      ]);
      main.insertBefore(header, status);
      const facts = element("dl", "admin-detail-facts");
      for (const [label, value] of [
        ["Status", plan.status],
        ["Duration", `${plan.duration_days} day${Number(plan.duration_days) === 1 ? "" : "s"}`],
        ["Price", `${plan.currency} ${plan.price}`],
        ["Maximum participants", plan.max_participants],
        ["Description", plan.description],
        ["Itinerary summary", plan.itinerary_summary],
      ]) {
        appendFact(facts, label, value);
      }
      const placesSection = element("section", "admin-section");
      placesSection.append(element("h2", "", "Ordered places"));
      if (plan.places.length === 0) {
        renderEmptyState(placesSection, "No places were returned for this tour plan.");
      } else {
        const ordered = element("ol", "admin-ordered-places");
        for (const place of [...plan.places].sort((a, b) => Number(a.visit_order) - Number(b.visit_order))) {
          const item = element("li", "admin-place-item");
          const image = createPlaceImage(place.image_url, `View of ${place.name}`);
          if (image !== null) {
            item.append(image);
          }
          item.append(element("span", "", `${place.name} — ${place.city}, ${place.country}`));
          ordered.append(item);
        }
        placesSection.append(ordered);
      }
      const schedulesSection = element("section", "admin-section");
      schedulesSection.append(element("h2", "", "Schedules"));
      if (plan.schedules.length === 0) {
        renderEmptyState(schedulesSection, "No schedules are attached to this plan.");
      } else {
        const scheduleList = element("div", "admin-card-list");
        for (const schedule of plan.schedules) {
          const card = element("article", "admin-card");
          card.append(
            element("h3", "", `Schedule ${schedule.id}`),
            element("p", "admin-status-tag", schedule.status),
          );
          const scheduleFacts = element("dl", "admin-detail-facts");
          for (const [label, value] of [
            ["Departure", schedule.start_datetime],
            ["End", schedule.end_datetime],
            ["Meeting point", schedule.meeting_point],
            ["Total seats", schedule.total_seats],
            ["Available seats", schedule.available_seats],
            ["Guide ID", schedule.guide_id],
          ]) {
            appendFact(scheduleFacts, label, value);
          }
          card.append(scheduleFacts);
          scheduleList.append(card);
        }
        schedulesSection.append(scheduleList);
      }
      const remove = element("button", "button button--danger", "Delete tour plan");
      remove.type = "button";
      remove.addEventListener("click", async () => {
        if (!globalThis.confirm("Delete this tour plan? The service will reject deletion when related bookings prevent it.")) {
          return;
        }
        remove.disabled = true;
        renderLoading(status, "Deleting tour plan...");
        try {
          await context.adminApi.deletePlan(plan.id, context.token);
          context.navigate("admin/plans");
        } catch (error) {
          if (page.isConnected) {
            renderRequestError(status, error);
          }
        } finally {
          remove.disabled = false;
        }
      });
      const actions = element("div", "admin-page-header__actions");
      actions.append(remove, link("#admin/participants", "View participants", "button button--secondary"));
      const planBody = element("div", "admin-detail-layout");
      planBody.append(facts, placesSection, schedulesSection, actions);
      main.append(planBody);
      status.replaceChildren();
    } catch (error) {
      if (page.isConnected) {
        renderRequestError(status, error, () => void load());
      }
    }
  }
  void load();
}

async function loadAllAdminPlaces(adminApi, token) {
  const first = await adminApi.listPlaces({ page: 1, limit: PLAN_PAGE_LIMIT }, token);
  const places = [...first.items];
  const pageCount = Math.ceil(first.pagination.total / first.pagination.limit);
  for (let page = 2; page <= pageCount; page += 1) {
    const result = await adminApi.listPlaces({ page, limit: PLAN_PAGE_LIMIT }, token);
    places.push(...result.items);
  }
  return places;
}

function renderAdminPlanForm(root, context, plan, places) {
  const isEditing = plan !== null;
  const { page, main } = createAdminShell(
    root,
    context,
    isEditing ? "admin-plan-edit" : "admin-plan-create",
  );
  createHeading(
    main,
    isEditing ? "Edit tour plan" : "Create tour plan",
    "Manage the plan fields and ordered places supported by the Group 9 service.",
  );
  const form = element("form", "admin-form");
  form.setAttribute("aria-label", isEditing ? "Edit tour plan" : "Create tour plan");
  const fields = element("fieldset", "form-fieldset");
  fields.append(element("legend", "", "Tour plan information"));
  const title = addField(fields, {
    name: "title",
    label: "Title",
    placeholder: "Enter a tour plan title",
    value: plan?.title ?? "",
    required: true,
    maxLength: 200,
  });
  const description = addField(fields, {
    name: "description",
    label: "Description",
    type: "textarea",
    placeholder: "Describe the tour plan",
    value: plan?.description ?? "",
    maxLength: 10000,
  });
  const itinerarySummary = addField(fields, {
    name: "itinerary_summary",
    label: "Itinerary summary",
    type: "textarea",
    placeholder: "Summarize the itinerary",
    value: plan?.itinerary_summary ?? "",
    maxLength: 10000,
  });
  const duration = addField(fields, {
    name: "duration_days",
    label: "Duration (days)",
    type: "number",
    placeholder: "Enter duration in days",
    value: plan?.duration_days ?? "",
    required: true,
    min: 1,
    step: 1,
  });
  const price = addField(fields, {
    name: "price",
    label: "Price per participant",
    type: "number",
    placeholder: "Enter price per participant",
    value: plan?.price ?? "",
    required: true,
    min: 0,
    step: "0.01",
  });
  const currency = addField(fields, {
    name: "currency",
    label: "Currency (3 characters)",
    placeholder: "Enter a 3-letter currency code",
    value: plan?.currency ?? "",
    required: true,
    maxLength: 3,
  });
  const maximum = addField(fields, {
    name: "max_participants",
    label: "Maximum participants",
    type: "number",
    placeholder: "Enter maximum participants",
    value: plan?.max_participants ?? "",
    required: true,
    min: 1,
    step: 1,
  });
  const planStatus = addField(fields, {
    name: "status",
    label: "Status",
    type: "select",
    value: plan?.status ?? "Draft",
    required: true,
    options: [
      { value: "Draft", label: "Draft" },
      { value: "Published", label: "Published" },
    ],
  });
  const inclusions = addField(fields, {
    name: "inclusions",
    label: "Inclusions (one item per line)",
    type: "textarea",
    placeholder: "List each inclusion on a new line",
    value: Array.isArray(plan?.inclusions) ? plan.inclusions.join("\n") : "",
  });

  const itinerary = element("fieldset", "form-fieldset admin-itinerary");
  itinerary.append(
    element("legend", "", "Ordered places"),
    element("p", "form-hint", "Select places to add them to the itinerary, then use the move controls to set their order."),
  );
  const placesLayout = element("div", "admin-places-layout");
  const pickerPanel = element("div", "admin-places-panel");
  const pickerHeading = element("h3", "", "Add places");
  pickerHeading.id = "admin-plan-place-picker-heading";
  pickerPanel.setAttribute("aria-labelledby", pickerHeading.id);
  pickerPanel.append(pickerHeading);
  const placePicker = addField(itinerary, {
    name: "place_picker",
    label: "Add a place",
    type: "select",
    value: "",
    idPrefix: "admin-plan",
    options: [
      { value: "", label: "Choose a place" },
      ...places.map((place) => ({
        value: String(place.id),
        label: `${place.name} — ${place.city}, ${place.country}`,
      })),
    ],
  });
  const placeFeedback = element("div", "admin-place-feedback");
  pickerPanel.append(placePicker, placeFeedback);

  const itineraryPanel = element("div", "admin-places-panel");
  const itineraryHeading = element("h3", "", "Your itinerary");
  itineraryHeading.id = "admin-plan-itinerary-heading";
  itineraryPanel.setAttribute("aria-labelledby", itineraryHeading.id);
  const itineraryPanelHeading = element("div", "admin-places-panel__heading");
  const placeCount = element("span", "admin-places-count", "0 places selected");
  placeCount.setAttribute("aria-live", "polite");
  placeCount.setAttribute("aria-atomic", "true");
  itineraryPanelHeading.append(itineraryHeading, placeCount);
  const orderedPlaces = element("ol", "admin-ordered-places");
  orderedPlaces.setAttribute("aria-label", "Places in visit order");
  itineraryPanel.append(itineraryPanelHeading, orderedPlaces);
  placesLayout.append(pickerPanel, itineraryPanel);
  itinerary.append(placesLayout);
  const feedback = element("div", "admin-form-feedback");
  form.append(fields, itinerary, feedback);
  addFormActions(form, isEditing ? "Save tour plan" : "Create tour plan", "#admin/plans");
  main.append(form);

  let orderedIds = Array.isArray(plan?.places)
    ? [...plan.places]
      .sort((first, second) => Number(first.visit_order) - Number(second.visit_order))
      .map((place) => String(place.id))
    : [];
  function renderOrderedPlaces() {
    orderedPlaces.replaceChildren();
    placeCount.textContent = `${orderedIds.length} ${orderedIds.length === 1 ? "place" : "places"} selected`;
    if (orderedIds.length === 0) {
      orderedPlaces.append(element(
        "li",
        "admin-places-empty",
        "No places added yet. Choose a place to start your itinerary.",
      ));
      return;
    }
    orderedIds.forEach((id, index) => {
      const place = places.find((candidate) => String(candidate.id) === id);
      if (!place) {
        return;
      }
      const item = element("li", "admin-ordered-place");
      item.append(element("span", "admin-ordered-place__number", String(index + 1)));
      const content = element("div", "admin-ordered-place__content");
      const image = createPlaceImage(place.image_url, `View of ${place.name}`);
      if (image !== null) {
        content.append(image);
      }
      const details = element("div", "admin-ordered-place__details");
      details.append(
        element("strong", "admin-ordered-place__name", place.name),
        element("span", "admin-ordered-place__location", `${place.city}, ${place.country}`),
      );
      content.append(details);
      const controls = element("div", "admin-ordered-place__actions");
      const moveUp = element("button", "button button--secondary", "Move up");
      moveUp.type = "button";
      moveUp.disabled = index === 0;
      moveUp.setAttribute("aria-label", `Move ${place.name} up`);
      moveUp.addEventListener("click", () => {
        [orderedIds[index - 1], orderedIds[index]] = [orderedIds[index], orderedIds[index - 1]];
        renderOrderedPlaces();
      });
      const moveDown = element("button", "button button--secondary", "Move down");
      moveDown.type = "button";
      moveDown.disabled = index === orderedIds.length - 1;
      moveDown.setAttribute("aria-label", `Move ${place.name} down`);
      moveDown.addEventListener("click", () => {
        [orderedIds[index], orderedIds[index + 1]] = [orderedIds[index + 1], orderedIds[index]];
        renderOrderedPlaces();
      });
      const remove = element("button", "button button--secondary", "Remove");
      remove.type = "button";
      remove.setAttribute("aria-label", `Remove ${place.name}`);
      remove.addEventListener("click", () => {
        orderedIds = orderedIds.filter((current) => current !== id);
        renderOrderedPlaces();
      });
      controls.append(moveUp, moveDown, remove);
      item.append(content, controls);
      orderedPlaces.append(item);
    });
  }
  placePicker.addEventListener("change", () => {
    const selectedId = placePicker.value;
    if (!selectedId) {
      return;
    }
    if (orderedIds.includes(selectedId)) {
      renderFeedback(placeFeedback, "That place is already in the itinerary.", "error");
      placePicker.value = "";
      return;
    }
    orderedIds.push(selectedId);
    placePicker.value = "";
    placeFeedback.replaceChildren();
    renderOrderedPlaces();
  });
  renderOrderedPlaces();

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) {
      return;
    }
    if (orderedIds.length === 0) {
      renderFeedback(placeFeedback, "Select at least one place for the ordered itinerary.", "error");
      placePicker.focus();
      return;
    }
    const body = {
      title: title.value.trim(),
      description: description.value.trim() || null,
      itinerary_summary: itinerarySummary.value.trim() || null,
      duration_days: Number(duration.value),
      price: price.value,
      currency: currency.value.trim().toUpperCase(),
      max_participants: Number(maximum.value),
      status: planStatus.value,
      inclusions: inclusions.value.split(/\r?\n/).map((value) => value.trim()).filter(Boolean),
      places: orderedIds.map((id, index) => ({ id, visit_order: index + 1 })),
    };
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    form.setAttribute("aria-busy", "true");
    renderLoading(feedback, isEditing ? "Saving tour plan..." : "Creating tour plan...");
    try {
      const result = isEditing
        ? await context.adminApi.updatePlan(plan.id, body, context.token)
        : await context.adminApi.createPlan(body, context.token);
      if (page.isConnected) {
        context.navigate(`admin/plans/${encodeURIComponent(String(result.tourPlan.id))}`);
      }
    } catch (error) {
      if (page.isConnected) {
        renderRequestError(feedback, error);
      }
    } finally {
      submit.disabled = false;
      form.setAttribute("aria-busy", "false");
    }
  });
}

export function mountAdminPlanForm(root, context) {
  const isEditing = context.id !== undefined && context.id !== null;
  const { page, main } = createAdminShell(
    root,
    context,
    isEditing ? "admin-plan-edit" : "admin-plan-create",
  );
  const status = element("div", "admin-status-region");
  main.append(status);

  async function load() {
    renderLoading(status, "Loading plan and place options...");
    try {
      const [planResult, places] = await Promise.all([
        isEditing ? context.adminApi.getPlan(context.id, context.token) : Promise.resolve(null),
        loadAllAdminPlaces(context.adminApi, context.token),
      ]);
      if (page.isConnected) {
        renderAdminPlanForm(root, context, planResult?.tourPlan ?? null, places);
      }
    } catch (error) {
      if (page.isConnected) {
        renderRequestError(status, error, () => void load());
      }
    }
  }
  void load();
}

function renderGuideAssignmentForm(card, schedule, guides, context) {
  const form = element("form", "admin-inline-form");
  form.setAttribute("aria-label", `Assign guide to schedule ${schedule.id}`);
  const fields = element("fieldset", "admin-inline-form__fields");
  fields.append(element("legend", "", "Assigned guide"));
  const options = [
    { value: "", label: "Choose an active guide" },
    ...guides.map((guide) => ({
      value: String(guide.id),
      label: `${guide.full_name} (${guide.email})`,
    })),
  ];
  const guideSelect = addField(fields, {
    name: `guide-${schedule.id}`,
    label: "Registered guide",
    type: "select",
    value: guides.some((guide) => String(guide.id) === String(schedule.guide_id))
      ? String(schedule.guide_id)
      : "",
    idPrefix: `admin-schedule-${schedule.id}`,
    options,
  });
  if (!guides.some((guide) => String(guide.id) === String(schedule.guide_id))) {
    fields.append(element("p", "form-hint", "The current guide is not an active Manager. Choose an active guide to reassign this schedule."));
  }
  const feedback = element("div", "admin-card-feedback");
  const submit = element("button", "button button--secondary", "Assign guide");
  submit.type = "submit";
  form.append(fields, submit, feedback);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!guideSelect.value) {
      renderFeedback(feedback, "Choose a registered active Manager as the guide.", "error");
      guideSelect.focus();
      return;
    }
    if (guideSelect.value === String(schedule.guide_id)) {
      renderFeedback(feedback, "This guide is already assigned to the schedule.", "info");
      return;
    }
    submit.disabled = true;
    form.setAttribute("aria-busy", "true");
    renderLoading(feedback, "Assigning guide...");
    try {
      const result = await context.adminApi.assignGuide(
        schedule.id,
        guideSelect.value,
        context.token,
      );
      if (!card.isConnected) {
        return;
      }
      schedule.guide_id = result.schedule.guide_id;
      schedule.guide_name = guides.find((guide) => String(guide.id) === String(schedule.guide_id))?.full_name
        ?? `Guide #${schedule.guide_id}`;
      renderFeedback(feedback, `Schedule assigned to ${schedule.guide_name}.`, "success");
      const assigned = card.querySelector(".admin-assigned-guide");
      if (assigned) {
        assigned.textContent = `Assigned guide: ${schedule.guide_name}`;
      }
    } catch (error) {
      if (card.isConnected) {
        renderRequestError(feedback, error);
      }
    } finally {
      submit.disabled = false;
      form.setAttribute("aria-busy", "false");
    }
  });
  card.append(form);
}

function renderScheduleCard(schedule, guides, context) {
  const card = element("article", "admin-card admin-schedule-card");
  card.append(
    element("h2", "", schedule.tour_plan_title),
    element("p", "admin-card__subtitle", `Tour plan status: ${schedule.tour_plan_status}`),
    element("p", "admin-status-tag", schedule.status),
    element("p", "admin-assigned-guide", `Assigned guide: ${schedule.guide_name}`),
  );
  const facts = element("dl", "admin-detail-facts");
  for (const [label, value] of [
    ["Departure", schedule.start_datetime],
    ["End", schedule.end_datetime],
    ["Meeting point", schedule.meeting_point],
    ["Total seats", schedule.total_seats],
    ["Available seats", schedule.available_seats],
  ]) {
    appendFact(facts, label, value);
  }
  const actions = element("div", "admin-card-actions");
  actions.append(
    link(`#admin/schedules/${encodeURIComponent(String(schedule.id))}/edit`, "Edit schedule", "button button--primary"),
    link(`#admin/participants?schedule_id=${encodeURIComponent(String(schedule.id))}`, "View participants", "button button--secondary"),
  );
  card.append(facts, actions);
  renderGuideAssignmentForm(card, schedule, guides, context);
  return card;
}

export function mountAdminSchedules(root, context) {
  const { page, main } = createAdminShell(root, context, "admin-schedules");
  createHeading(main, "Schedule Management", "Review schedules across tour plans, edit supported schedule details, and assign registered active guides.", [
    link("#admin/schedules/new", "Create schedule", "button button--primary"),
  ]);
  const status = element("div", "admin-status-region");
  const cards = element("div", "admin-card-list");
  main.append(status, cards);

  async function load() {
    renderLoading(status, "Loading schedules across tour plans...");
    cards.replaceChildren();
    try {
      const result = await loadScheduleWorkspace(context);
      if (!page.isConnected) {
        return;
      }
      if (result.schedules.length === 0) {
        renderEmptyState(status, "No schedules were returned for the available tour plans.");
        return;
      }
      renderFeedback(status, `${result.schedules.length} schedule${result.schedules.length === 1 ? "" : "s"} found across ${result.plans.length} tour plan${result.plans.length === 1 ? "" : "s"}.`, "info");
      for (const schedule of result.schedules) {
        cards.append(renderScheduleCard(schedule, result.guides, context));
      }
    } catch (error) {
      if (page.isConnected) {
        renderRequestError(status, error, () => void load());
      }
    }
  }
  void load();
}

function toLocalDateTime(value) {
  if (typeof value !== "string") {
    return "";
  }
  return value.replace(" ", "T").slice(0, 16);
}

function toApiDateTime(value) {
  return value.replace("T", " ") + ":00";
}

function renderAdminScheduleForm(root, context, workspace, schedule = null) {
  const isEditing = schedule !== null;
  const { page, main } = createAdminShell(
    root,
    context,
    isEditing ? "admin-schedule-edit" : "admin-schedule-create",
  );
  createHeading(
    main,
    isEditing ? "Edit schedule" : "Create schedule",
    isEditing
      ? `Update schedule ${schedule.id} for ${schedule.tour_plan_title}. Guide reassignment is a separate Admin action.`
      : "Create a schedule for a tour plan. The service validates guide availability and schedule conflicts.",
  );
  const form = element("form", "admin-form");
  form.setAttribute("aria-label", isEditing ? "Edit schedule" : "Create schedule");
  const fields = element("fieldset", "form-fieldset");
  fields.append(element("legend", "", "Schedule information"));
  let planSelect = null;
  if (isEditing) {
    fields.append(element("p", "admin-form-readonly", `Tour plan: ${schedule.tour_plan_title}`));
  } else {
    planSelect = addField(fields, {
      name: "tour_plan_id",
      label: "Tour plan",
      type: "select",
      value: context.planId ?? "",
      required: true,
      options: [
        { value: "", label: "Choose a tour plan" },
        ...workspace.plans.map((plan) => ({
          value: String(plan.id),
          label: `${plan.title} (${plan.status})`,
        })),
      ],
    });
  }
  const start = addField(fields, {
    name: "start_datetime",
    label: "Departure date and time",
    type: "datetime-local",
    value: toLocalDateTime(schedule?.start_datetime),
    required: true,
    step: 60,
  });
  const end = addField(fields, {
    name: "end_datetime",
    label: "End date and time",
    type: "datetime-local",
    value: toLocalDateTime(schedule?.end_datetime),
    required: true,
    step: 60,
  });
  const meetingPoint = addField(fields, {
    name: "meeting_point",
    label: "Meeting point",
    placeholder: "Enter the meeting location",
    value: schedule?.meeting_point ?? "",
    required: true,
    maxLength: 255,
  });
  const totalSeats = addField(fields, {
    name: "total_seats",
    label: isEditing ? "Total seats" : "Total seats (optional)",
    type: "number",
    placeholder: "Enter total number of seats",
    value: schedule?.total_seats ?? "",
    required: isEditing,
    min: 1,
    step: 1,
    hint: isEditing
      ? "The service rejects a seat count below confirmed participants."
      : "Leave blank to use the tour plan's maximum participant count.",
  });
  let guideSelect = null;
  if (!isEditing) {
    guideSelect = addField(fields, {
      name: "guide_id",
      label: "Registered guide",
      type: "select",
      value: "",
      required: true,
      hint: "Choose an active Manager. Admin accounts cannot serve as guides.",
      options: [
        { value: "", label: "Choose an active guide" },
        ...workspace.guides.map((guide) => ({
          value: String(guide.id),
          label: `${guide.full_name} (${guide.email})`,
        })),
      ],
    });
  }
  const feedback = element("div", "admin-form-feedback");
  form.append(fields, feedback);
  addFormActions(form, isEditing ? "Save schedule" : "Create schedule", "#admin/schedules");
  main.append(form);
  if (isEditing) {
    const assignmentSection = element("section", "admin-section");
    assignmentSection.append(element("h2", "", "Guide assignment"));
    renderGuideAssignmentForm(assignmentSection, schedule, workspace.guides, context);
    main.append(assignmentSection);
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) {
      return;
    }
    const startTime = new Date(start.value).getTime();
    const endTime = new Date(end.value).getTime();
    if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || endTime <= startTime) {
      renderFeedback(feedback, "End date and time must be after the departure date and time.", "error");
      end.focus();
      return;
    }
    const body = {
      start_datetime: toApiDateTime(start.value),
      end_datetime: toApiDateTime(end.value),
      meeting_point: meetingPoint.value.trim(),
    };
    if (totalSeats.value !== "") {
      body.total_seats = Number(totalSeats.value);
    }
    if (!isEditing && guideSelect?.value) {
      body.guide_id = Number(guideSelect.value);
    }
    if (isEditing && totalSeats.value === "") {
      renderFeedback(feedback, "Enter a total seat count before saving this schedule.", "error");
      totalSeats.focus();
      return;
    }
    if (!isEditing && !planSelect?.value) {
      renderFeedback(feedback, "Choose one of the listed tour plans.", "error");
      planSelect?.focus();
      return;
    }
    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    form.setAttribute("aria-busy", "true");
    renderLoading(feedback, isEditing ? "Saving schedule..." : "Creating schedule...");
    try {
      if (isEditing) {
        await context.adminApi.updateSchedule(schedule.id, body, context.token);
      } else {
        await context.adminApi.createSchedule(planSelect.value, body, context.token);
      }
      if (page.isConnected) {
        context.navigate("admin/schedules");
      }
    } catch (error) {
      if (page.isConnected) {
        renderRequestError(feedback, error);
      }
    } finally {
      submit.disabled = false;
      form.setAttribute("aria-busy", "false");
    }
  });
}

export function mountAdminScheduleForm(root, context) {
  const isEditing = context.id !== undefined && context.id !== null;
  const { page, main } = createAdminShell(
    root,
    context,
    isEditing ? "admin-schedule-edit" : "admin-schedule-create",
  );
  const status = element("div", "admin-status-region");
  main.append(status);

  async function load() {
    renderLoading(status, "Loading tour plans, schedules, and guides...");
    try {
      const workspace = await loadScheduleWorkspace(context);
      if (!page.isConnected) {
        return;
      }
      if (isEditing) {
        const schedule = workspace.schedules.find((entry) => String(entry.id) === String(context.id));
        if (!schedule) {
          renderFeedback(status, "Schedule not found in the Admin-accessible plan results.", "error");
          return;
        }
        renderAdminScheduleForm(root, context, workspace, schedule);
        return;
      }
      if (workspace.plans.length === 0) {
        renderEmptyState(status, "Create a tour plan before adding a schedule.");
        return;
      }
      renderAdminScheduleForm(root, context, workspace);
    } catch (error) {
      if (page.isConnected) {
        renderRequestError(status, error, () => void load());
      }
    }
  }
  void load();
}

export function mountAdminParticipants(root, context) {
  const { page, main } = createAdminShell(root, context, "admin-participants");
  createHeading(main, "Schedule Participants", "View participant records for schedules accessible to the Admin role.");
  const status = element("div", "admin-status-region");
  const selectorForm = element("form", "admin-filter-form");
  const results = element("div", "admin-participant-results");
  main.append(status, selectorForm, results);

  async function load() {
    renderLoading(status, "Loading schedules...");
    selectorForm.replaceChildren();
    results.replaceChildren();
    try {
      const workspace = await loadScheduleWorkspace(context);
      if (!page.isConnected) {
        return;
      }
      if (workspace.schedules.length === 0) {
        renderEmptyState(status, "No schedules are available for participant lookup.");
        return;
      }
      const scheduleSelect = addField(selectorForm, {
        name: "schedule_id",
        label: "Schedule",
        type: "select",
        value: context.scheduleId ?? "",
        idPrefix: "admin-participants",
        options: [
          { value: "", label: "Choose a schedule" },
          ...workspace.schedules.map((schedule) => ({
            value: String(schedule.id),
            label: `${schedule.tour_plan_title} — ${schedule.start_datetime} (${schedule.status})`,
          })),
        ],
      });
      const submit = element("button", "button button--primary", "View participants");
      submit.type = "submit";
      selectorForm.append(submit);
      selectorForm.addEventListener("submit", (event) => {
        event.preventDefault();
        if (!scheduleSelect.value) {
          renderFeedback(status, "Choose a schedule to view its participants.", "error");
          scheduleSelect.focus();
          return;
        }
        context.navigate("admin/participants", {
          schedule_id: scheduleSelect.value,
          page: 1,
        });
      }, { once: true });
      status.replaceChildren();
      const requestedSchedule = workspace.schedules.find(
        (schedule) => String(schedule.id) === String(context.scheduleId),
      );
      if (context.scheduleId && !requestedSchedule) {
        renderFeedback(status, "The selected schedule is unavailable in the current Admin results.", "error");
        return;
      }
      if (requestedSchedule) {
        await loadParticipants(requestedSchedule, context.pageNumber ?? 1);
      } else {
        renderFeedback(status, "Choose a schedule to view its participants.", "info");
      }
    } catch (error) {
      if (page.isConnected) {
        renderRequestError(status, error, () => void load());
      }
    }
  }

  async function loadParticipants(schedule, pageNumber) {
    renderLoading(results, "Loading schedule participants...");
    try {
      const result = await context.adminApi.getParticipants(
        schedule.id,
        { page: pageNumber, limit: PARTICIPANT_PAGE_LIMIT },
        context.token,
      );
      if (!page.isConnected) {
        return;
      }
      const summary = element("section", "admin-section");
      summary.append(element("h2", "", `${schedule.tour_plan_title} — Schedule ${schedule.id}`));
      const summaryFacts = element("dl", "admin-detail-facts");
      for (const [label, value] of [
        ["Status", result.schedule.status],
        ["Total seats", result.schedule.total_seats],
        ["Confirmed participants", result.schedule.total_confirmed_participants],
        ["Remaining seats", result.schedule.remaining_seats],
      ]) {
        appendFact(summaryFacts, label, value);
      }
      summary.append(summaryFacts);
      const cards = element("div", "admin-card-list");
      if (result.participants.length === 0) {
        renderEmptyState(cards, "No participants were returned for this schedule.");
      } else {
        for (const participant of result.participants) {
          const card = element("article", "admin-card");
          card.append(
            element("p", "eyebrow", participant.booking_reference),
            element("h3", "", participant.participant_names.join(", ")),
          );
          const facts = element("dl", "admin-detail-facts");
          appendFact(facts, "Contact phone", participant.contact_phone);
          appendFact(facts, "Participant count", participant.participant_count);
          appendFact(facts, "Booking status", participant.status);
          card.append(facts);
          cards.append(card);
        }
      }
      results.replaceChildren(summary, cards);
      renderPagination(results, result.pagination, (nextPage) => context.navigate("admin/participants", {
        schedule_id: schedule.id,
        page: nextPage,
      }));
    } catch (error) {
      if (page.isConnected) {
        renderRequestError(results, error, () => void loadParticipants(schedule, pageNumber));
      }
    }
  }
  void load();
}

export function mountAdminProfile(root, context) {
  const { page, main } = createAdminShell(root, context, "admin-profile");
  createHeading(main, "My Profile", "View and update your own administrator account information.");
  const status = element("div", "admin-status-region");
  main.append(status);

  async function load() {
    renderLoading(status, "Loading your profile...");
    try {
      const result = await context.profileApi.getMyProfile(context.token);
      if (!page.isConnected) {
        return;
      }
      const user = result.user;
      const form = element("form", "admin-form");
      form.setAttribute("aria-label", "Admin profile");
      const fields = element("fieldset", "form-fieldset");
      fields.append(element("legend", "", "Account information"));
      const name = addField(fields, {
        name: "full_name",
        label: "Full name",
        placeholder: "Enter your full name",
        value: user.full_name,
        required: true,
        maxLength: 150,
      });
      addField(fields, {
        name: "email",
        label: "Email address (read-only)",
        value: user.email,
        readOnly: true,
      });
      const phone = addField(fields, {
        name: "phone",
        label: "Phone",
        placeholder: "Enter your phone number",
        value: user.phone ?? "",
        maxLength: 50,
      });
      const country = addField(fields, {
        name: "country",
        label: "Country",
        placeholder: "Enter your country",
        value: user.country ?? "",
        maxLength: 100,
      });
      const roleStatus = element("dl", "admin-detail-facts");
      appendFact(roleStatus, "Role", user.role);
      appendFact(roleStatus, "Account status", user.status);
      fields.append(roleStatus);
      const feedback = element("div", "admin-form-feedback");
      form.append(fields, feedback);
      const submit = addFormActions(form, "Save profile changes", "#admin");
      status.replaceChildren(form);

      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (!form.reportValidity()) {
          return;
        }
        const changes = {};
        if (name.value.trim() !== user.full_name) {
          changes.full_name = name.value.trim();
        }
        if (phone.value.trim() !== (user.phone ?? "")) {
          changes.phone = phone.value.trim();
        }
        if (country.value.trim() !== (user.country ?? "")) {
          changes.country = country.value.trim();
        }
        if (Object.keys(changes).length === 0) {
          renderFeedback(feedback, "There are no profile changes to save.", "info");
          return;
        }
        submit.disabled = true;
        form.setAttribute("aria-busy", "true");
        renderLoading(feedback, "Saving profile changes...");
        try {
          const updated = await context.profileApi.updateMyProfile(changes, context.token);
          if (!page.isConnected) {
            return;
          }
          name.value = updated.user.full_name;
          phone.value = updated.user.phone ?? "";
          country.value = updated.user.country ?? "";
          renderFeedback(feedback, "Your profile was updated by the Group 9 service.", "success");
        } catch (error) {
          if (page.isConnected) {
            renderRequestError(feedback, error);
          }
        } finally {
          submit.disabled = false;
          form.setAttribute("aria-busy", "false");
        }
      });
    } catch (error) {
      if (page.isConnected) {
        renderRequestError(status, error, () => void load());
      }
    }
  }
  void load();
}
