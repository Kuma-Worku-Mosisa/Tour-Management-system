import { ApiError } from "../api/client.js";
import {
  renderEmptyState,
  renderFeedback,
  renderLoading,
} from "../components/feedback.js";
import { createDashboardShell } from "../components/dashboard-sidebar.js";
import { createPlaceImage } from "../components/place-image.js";

const PLAN_PAGE_LIMIT = 100;
const DEFAULT_PAGE_LIMIT = 20;

function element(tagName, className, text) {
  const node = document.createElement(tagName);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function makeLink(href, label, className = "text-link") {
  const link = element("a", className, label);
  link.href = href;
  return link;
}

function appendFact(list, label, value) {
  if (value === null || value === undefined || String(value).trim() === "") {
    return;
  }
  list.append(element("dt", "", label), element("dd", "", String(value)));
}

function clearRegion(container) {
  container.replaceChildren();
  container.setAttribute("aria-busy", "false");
}

function createManagerShell(root, { user, activeRoute, onLogout }) {
  const { page, content } = createDashboardShell(root, {
    user,
    role: "Manager",
    activeRoute,
    onLogout,
  });
  const main = element("section", "manager-main");
  content.append(main);
  return { page, main };
}

function createHeading(main, titleText, descriptionText, actions = []) {
  const header = element("header", "manager-page-header");
  const heading = element("h1", "", titleText);
  heading.tabIndex = -1;
  const description = element("p", "muted-copy", descriptionText);
  const actionList = element("div", "manager-page-header__actions");
  actionList.append(...actions);
  header.append(heading, description, actionList);
  main.append(header);
  return header;
}

function renderRequestError(container, error, retry) {
  const message = error instanceof ApiError
    ? error.message
    : "The service could not complete this Manager request.";
  renderFeedback(container, message, "error");
  if (error instanceof ApiError && Array.isArray(error.errors) && error.errors.length > 0) {
    const details = element("ul", "manager-error-details");
    for (const item of error.errors) {
      if (typeof item === "string" && item.trim() !== "") {
        details.append(element("li", "", item));
      } else if (item !== null && typeof item === "object" && !Array.isArray(item)) {
        for (const [field, value] of Object.entries(item)) {
          if (/password|token|secret/i.test(field)) {
            continue;
          }
          const text = typeof value === "string" ? value : "";
          if (text.trim() !== "") {
            details.append(element("li", "", `${field}: ${text}`));
          }
        }
      }
    }
    if (details.childElementCount > 0) {
      container.append(details);
    }
  }
  if (typeof retry === "function") {
    const button = element("button", "button button--secondary", "Retry");
    button.type = "button";
    button.addEventListener("click", retry);
    container.append(button);
  }
}

function createPagination({ page, limit, total, onPage, label }) {
  const pageCount = Math.max(1, Math.ceil(total / limit));
  if (pageCount <= 1) {
    return null;
  }
  const nav = element("nav", "pagination manager-pagination");
  nav.setAttribute("aria-label", label);
  const previous = element("button", "button button--secondary", "Previous");
  previous.type = "button";
  previous.disabled = page <= 1;
  previous.addEventListener("click", () => onPage(page - 1));
  const current = element("p", "pagination__status", `Page ${page} of ${pageCount}`);
  const next = element("button", "button button--secondary", "Next");
  next.type = "button";
  next.disabled = page >= pageCount;
  next.addEventListener("click", () => onPage(page + 1));
  nav.append(previous, current, next);
  return nav;
}

async function loadAllOwnPlans(managerApi, token) {
  const first = await managerApi.listPlans({ page: 1, limit: PLAN_PAGE_LIMIT }, token);
  const items = [...first.items];
  const pageCount = Math.ceil(first.pagination.total / first.pagination.limit);
  for (let page = 2; page <= pageCount; page += 1) {
    const result = await managerApi.listPlans({ page, limit: PLAN_PAGE_LIMIT }, token);
    items.push(...result.items);
  }
  return items;
}

async function loadManagerSchedules(managerApi, token, userId, loadedPlans) {
  const plans = loadedPlans ?? await loadAllOwnPlans(managerApi, token);
  const ownPlanIds = new Set(plans.map((plan) => String(plan.id)));
  const planResults = await Promise.all(plans.map(async (plan) => {
    const [{ tourPlan }, upcoming] = await Promise.all([
      managerApi.getPlan(plan.id, token),
      managerApi.listPlanSchedules(plan.id, token),
    ]);
    if (String(tourPlan.owner_id) !== String(userId)) {
      throw new ApiError("FORBIDDEN", "The service returned a tour plan that is not owned by this Manager.");
    }
    const byId = new Map(tourPlan.schedules.map((schedule) => [
      String(schedule.id),
      {
        ...schedule,
        tour_plan_id: plan.id,
        tour_plan_title: plan.title,
        ownedPlan: true,
        assignedToMe: String(schedule.guide_id) === String(userId),
      },
    ]));
    for (const schedule of upcoming) {
      const current = byId.get(String(schedule.id)) ?? {};
      byId.set(String(schedule.id), {
        ...current,
        ...schedule,
        tour_plan_id: plan.id,
        tour_plan_title: plan.title,
        ownedPlan: true,
        assignedToMe: String(schedule.guide_id) === String(userId),
      });
    }
    return [...byId.values()];
  }));
  const schedulesById = new Map(planResults.flat().map((schedule) => [
    String(schedule.id),
    schedule,
  ]));
  const assignedSchedules = await managerApi.listMyAssignedSchedules(token);
  for (const schedule of assignedSchedules) {
    const current = schedulesById.get(String(schedule.id)) ?? {};
    schedulesById.set(String(schedule.id), {
      ...current,
      ...schedule,
      tour_plan_id: schedule.tour_plan_id,
      tour_plan_title: schedule.tour_plan_title,
      ownedPlan: ownPlanIds.has(String(schedule.tour_plan_id)),
      assignedToMe: true,
    });
  }
  return [...schedulesById.values()].sort((first, second) => (
    String(first.start_datetime).localeCompare(String(second.start_datetime))
  ));
}

async function loadAllPlaces(discoveryApi, token) {
  const first = await discoveryApi.getPlaces({ page: 1, limit: PLAN_PAGE_LIMIT }, token);
  const places = [...first.items];
  const pageCount = Math.ceil(first.pagination.total / first.pagination.limit);
  for (let page = 2; page <= pageCount; page += 1) {
    const result = await discoveryApi.getPlaces({ page, limit: PLAN_PAGE_LIMIT }, token);
    places.push(...result.items);
  }
  return places;
}

function planFacts(plan) {
  const facts = element("dl", "detail-facts");
  for (const [label, value] of [
    ["Status", plan.status],
    ["Duration", `${plan.duration_days} days`],
    ["Price", `${plan.currency} ${plan.price}`],
    ["Maximum participants", plan.max_participants],
  ]) {
    appendFact(facts, label, value);
  }
  return facts;
}

function renderPlanCard(plan) {
  const card = element("article", "manager-card");
  const heading = element("h2");
  heading.append(makeLink(`#manager/plans/${encodeURIComponent(String(plan.id))}`, plan.title));
  card.append(
    heading,
    element("p", "manager-status", plan.status),
    planFacts(plan),
    makeLink(`#manager/plans/${encodeURIComponent(String(plan.id))}`, "View tour plan", "button button--secondary"),
  );
  return card;
}

export function mountManagerOverview(root, context) {
  const { page, main } = createManagerShell(root, {
    ...context,
    activeRoute: "manager-overview",
  });
  createHeading(main, "Manager overview", "A summary of your tour plans and upcoming schedules.", [
    makeLink("#manager/plans/new", "Create a tour plan", "button button--primary"),
  ]);
  const status = element("div", "manager-status-region");
  const overview = element("section", "manager-overview");
  overview.setAttribute("aria-label", "Manager overview statistics");
  const quickLinks = element("section", "manager-quick-links");
  quickLinks.setAttribute("aria-label", "Manager dashboard shortcuts");
  quickLinks.append(
    makeLink("#manager/plans", "My Tour Plans", "manager-quick-link"),
    makeLink("#manager/schedules", "My Schedules", "manager-quick-link"),
    makeLink("#manager/participants", "Participants", "manager-quick-link"),
    makeLink("#manager/profile", "My Profile", "manager-quick-link"),
  );
  const upcomingSection = element("section", "manager-section");
  upcomingSection.append(element("h2", "", "Upcoming schedules"));
  const upcoming = element("div", "manager-card-list");
  main.append(status, overview, quickLinks, upcomingSection);
  upcomingSection.append(upcoming);

  async function load() {
    renderLoading(status, "Loading your Manager dashboard...");
    try {
      const plans = await loadAllOwnPlans(context.managerApi, context.token);
      const schedules = await loadManagerSchedules(
        context.managerApi,
        context.token,
        context.user.id,
        plans,
      );
      if (!page.isConnected) {
        return;
      }
      const scheduled = schedules.filter((schedule) => (
        schedule.status === "Scheduled"
        && Number.isFinite(Date.parse(String(schedule.start_datetime).replace(" ", "T")))
        && Date.parse(String(schedule.start_datetime).replace(" ", "T")) > Date.now()
      ));
      const cards = [
        ["My tour plans", plans.length, "#manager/plans"],
        ["Published plans", plans.filter((plan) => plan.status === "Published").length, "#manager/plans?status=Published"],
        ["Upcoming schedules", scheduled.length, "#manager/schedules"],
      ];
      overview.replaceChildren(...cards.map(([label, count, href]) => {
        const card = element("article", "manager-stat-card");
        card.append(element("p", "manager-stat-card__label", label));
        card.append(element("p", "manager-stat-card__value", String(count)));
        card.append(makeLink(href, `View ${label.toLowerCase()}`));
        return card;
      }));
      const visibleSchedules = scheduled.slice(0, 5);
      if (visibleSchedules.length === 0) {
        renderEmptyState(upcoming, "No upcoming schedules were returned for your owned plans or assigned guide schedules.");
      } else {
        upcoming.replaceChildren(...visibleSchedules.map((schedule) => {
          const card = element("article", "manager-card manager-schedule-card");
          card.append(
            element("h3", "", schedule.tour_plan_title || "Tour schedule"),
            element("p", "", schedule.start_datetime),
            element("p", "muted-copy", schedule.meeting_point),
            makeLink(`#manager/participants?schedule_id=${encodeURIComponent(String(schedule.id))}`, "View participants", "button button--secondary"),
          );
          return card;
        }));
      }
      clearRegion(status);
    } catch (error) {
      if (page.isConnected) {
        renderRequestError(status, error, () => void load());
      }
    }
  }

  void load();
}

export function mountManagerPlans(root, context) {
  const { page, main } = createManagerShell(root, {
    ...context,
    activeRoute: "manager-plans",
  });
  createHeading(main, "My tour plans", "View and manage tour plans owned by your Manager account.", [
    makeLink("#manager/plans/new", "Create a tour plan", "button button--primary"),
  ]);
  const filters = element("form", "manager-filter-form");
  const statusLabel = element("label", "", "Filter by status");
  statusLabel.htmlFor = "manager-plan-status";
  const statusSelect = element("select", "form-control");
  statusSelect.id = "manager-plan-status";
  statusSelect.name = "status";
  for (const [value, label] of [["", "All statuses"], ["Draft", "Draft"], ["Published", "Published"]]) {
    const option = element("option", "", label);
    option.value = value;
    statusSelect.append(option);
  }
  statusSelect.value = context.status ?? "";
  const filterActions = element("div", "form-actions");
  const apply = element("button", "button button--secondary", "Apply filter");
  apply.type = "submit";
  filterActions.append(apply);
  filters.append(statusLabel, statusSelect, filterActions);
  const status = element("div", "manager-status-region");
  const cards = element("div", "manager-card-list");
  main.append(filters, status, cards);

  filters.addEventListener("submit", (event) => {
    event.preventDefault();
    context.navigate("manager/plans", {
      page: 1,
      ...(statusSelect.value ? { status: statusSelect.value } : {}),
    });
  });

  async function load(pageNumber) {
    renderLoading(status, "Loading your tour plans...");
    cards.replaceChildren();
    for (const pagination of main.querySelectorAll(".manager-pagination")) {
      pagination.remove();
    }
    try {
      const result = await context.managerApi.listPlans({
        page: pageNumber,
        limit: DEFAULT_PAGE_LIMIT,
        ...(context.status ? { status: context.status } : {}),
      }, context.token);
      if (!page.isConnected) {
        return;
      }
      if (result.items.length === 0) {
        renderEmptyState(status, "No tour plans were found for this filter.");
      } else {
        renderFeedback(
          status,
          `${result.pagination.total} ${result.pagination.total === 1 ? "tour plan" : "tour plans"} found. Only plans returned for your Manager account are shown.`,
          "info",
        );
        cards.replaceChildren(...result.items.map(renderPlanCard));
      }
      const pagination = createPagination({
        ...result.pagination,
        onPage: (nextPage) => context.navigate("manager/plans", {
          page: nextPage,
          ...(context.status ? { status: context.status } : {}),
        }),
        label: "Tour plan result pages",
      });
      if (pagination) {
        main.append(pagination);
      }
    } catch (error) {
      if (page.isConnected) {
        renderRequestError(status, error, () => void load(pageNumber));
      }
    }
  }

  void load(context.pageNumber);
}

export function mountManagerPlanDetail(root, context) {
  const { page, main } = createManagerShell(root, {
    ...context,
    activeRoute: "manager-plan-detail",
  });
  const status = element("div", "manager-status-region");
  const content = element("div", "manager-detail-content");
  main.append(status, content);

  async function load() {
    renderLoading(status, "Loading tour plan details...");
    content.replaceChildren();
    try {
      const { tourPlan } = await context.managerApi.getPlan(context.id, context.token);
      if (!page.isConnected) {
        return;
      }
      if (String(tourPlan.owner_id) !== String(context.user.id)) {
        renderFeedback(status, "This tour plan is not owned by your Manager account.", "error");
        return;
      }
      clearRegion(status);
      const actions = element("div", "form-actions");
      actions.append(
        makeLink(`#manager/plans/${encodeURIComponent(String(tourPlan.id))}/edit`, "Edit plan", "button button--primary"),
        makeLink(`#manager/schedules/new?plan_id=${encodeURIComponent(String(tourPlan.id))}`, "Create schedule", "button button--secondary"),
      );
      const remove = element("button", "button button--secondary", "Delete plan");
      remove.type = "button";
      remove.addEventListener("click", async () => {
        if (!globalThis.confirm("Delete this tour plan? The service will reject deletion if related records prevent it.")) {
          return;
        }
        remove.disabled = true;
        renderLoading(status, "Deleting your tour plan...");
        try {
          await context.managerApi.deletePlan(tourPlan.id, context.token);
          context.navigate("manager/plans");
        } catch (error) {
          if (page.isConnected) {
            renderRequestError(status, error);
          }
          remove.disabled = false;
        }
      });
      actions.append(remove);
      const detail = element("article", "manager-card manager-plan-detail");
      detail.append(
        element("p", "eyebrow", "Tour plan"),
        element("h1", "", tourPlan.title),
        planFacts(tourPlan),
      );
      appendFact(detail, "Description", tourPlan.description);
      appendFact(detail, "Itinerary summary", tourPlan.itinerary_summary);
      if (Array.isArray(tourPlan.inclusions) && tourPlan.inclusions.length > 0) {
        const inclusionList = element("ul", "manager-list");
        for (const inclusion of tourPlan.inclusions) {
          inclusionList.append(element("li", "", inclusion));
        }
        detail.append(element("h2", "", "Inclusions"), inclusionList);
      }
      const placesSection = element("section", "manager-section");
      placesSection.append(element("h2", "", "Ordered places"));
      if (tourPlan.places.length === 0) {
        renderEmptyState(placesSection, "No places were returned for this tour plan.");
      } else {
        const ordered = element("ol", "manager-list");
        for (const place of [...tourPlan.places].sort((a, b) => Number(a.visit_order) - Number(b.visit_order))) {
          const item = element("li", "manager-place-item");
          const image = createPlaceImage(place.image_url, `View of ${place.name}`);
          if (image !== null) {
            item.append(image);
          }
          item.append(element("span", "", `${place.name} - ${place.city}, ${place.country}`));
          ordered.append(item);
        }
        placesSection.append(ordered);
      }
      content.replaceChildren(actions, detail, placesSection);
    } catch (error) {
      if (page.isConnected) {
        renderRequestError(status, error, () => void load());
      }
    }
  }

  void load();
}

function addField(form, {
  name,
  label,
  type = "text",
  value = "",
  required = false,
  maxLength,
  min,
  max,
  step,
  hint,
  placeholder,
}) {
  const wrapper = element("div", "form-field");
  const id = `manager-${name.replace(/_/g, "-")}`;
  const labelNode = element("label", "", label);
  labelNode.htmlFor = id;
  let input;
  if (type === "textarea") {
    input = element("textarea", "form-control");
  } else if (type === "select") {
    input = element("select", "form-control");
  } else {
    input = element("input", "form-control");
    input.type = type;
  }
  input.id = id;
  input.name = name;
  input.value = value ?? "";
  input.required = required;
  if (placeholder && type !== "select") {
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
  wrapper.append(labelNode, input);
  if (hint) {
    wrapper.append(element("p", "form-hint", hint));
  }
  form.append(wrapper);
  return input;
}

async function renderPlanForm(root, context, plan = null) {
  const { page, main } = createManagerShell(root, {
    ...context,
    activeRoute: plan ? "manager-plan-edit" : "manager-plan-create",
  });
  const heading = createHeading(
    main,
    plan ? "Edit tour plan" : "Create a tour plan",
    "Manage the details and ordered places for a tour plan owned by your account.",
  );
  const status = element("div", "manager-status-region");
  const form = element("form", "manager-form");
  form.setAttribute("aria-label", plan ? "Edit tour plan" : "Create tour plan");
  const fields = element("fieldset", "form-fieldset manager-plan-details");
  fields.append(element("legend", "", "Tour plan details"));
  fields.append(element("p", "form-hint manager-required-hint", "Fields marked * are required."));

  const information = element("fieldset", "form-fieldset manager-plan-group manager-plan-group--overview");
  information.append(element("legend", "", "Plan information"));
  const informationFields = element("div", "manager-plan-fields manager-plan-fields--overview");
  const title = addField(informationFields, {
    name: "title",
    label: "Title",
    placeholder: "Enter a tour plan title",
    value: plan?.title ?? "",
    required: true,
    maxLength: 200,
  });
  const description = addField(informationFields, {
    name: "description",
    label: "Description",
    type: "textarea",
    placeholder: "Describe the tour plan",
    value: plan?.description ?? "",
    maxLength: 10000,
  });
  const itinerarySummary = addField(informationFields, {
    name: "itinerary_summary",
    label: "Itinerary summary",
    type: "textarea",
    placeholder: "Summarize the itinerary",
    value: plan?.itinerary_summary ?? "",
    maxLength: 10000,
  });
  information.append(informationFields);

  const logistics = element("fieldset", "form-fieldset manager-plan-group manager-plan-group--logistics");
  logistics.append(element("legend", "", "Duration and pricing"));
  const logisticsFields = element("div", "manager-plan-fields");
  const duration = addField(logisticsFields, {
    name: "duration_days",
    label: "Duration (days)",
    type: "number",
    placeholder: "Enter duration in days",
    value: plan?.duration_days ?? "",
    required: true,
    min: 1,
    step: 1,
  });
  const price = addField(logisticsFields, {
    name: "price",
    label: "Price per participant",
    type: "number",
    placeholder: "Enter price per participant",
    value: plan?.price ?? "",
    required: true,
    min: 0,
    step: "0.01",
  });
  const currency = addField(logisticsFields, {
    name: "currency",
    label: "Currency (3 characters)",
    placeholder: "Enter a 3-letter currency code",
    value: plan?.currency ?? "",
    required: true,
    maxLength: 3,
  });
  const maximum = addField(logisticsFields, {
    name: "max_participants",
    label: "Maximum participants",
    type: "number",
    placeholder: "Enter maximum participants",
    value: plan?.max_participants ?? "",
    required: true,
    min: 1,
    step: 1,
  });
  const statusSelect = addField(logisticsFields, {
    name: "status",
    label: "Status",
    type: "select",
    value: plan?.status ?? "Draft",
    required: true,
  });
  for (const [value, label] of [["Draft", "Draft"], ["Published", "Published"]]) {
    const option = element("option", "", label);
    option.value = value;
    statusSelect.append(option);
  }
  statusSelect.value = plan?.status ?? "Draft";
  logistics.append(logisticsFields);

  const inclusionsGroup = element("fieldset", "form-fieldset manager-plan-group manager-plan-group--inclusions");
  inclusionsGroup.append(element("legend", "", "What's included"));
  const inclusionsFields = element("div", "manager-plan-fields manager-plan-fields--inclusions");
  const inclusions = addField(inclusionsFields, {
    name: "inclusions",
    label: "Inclusions (one item per line)",
    type: "textarea",
    placeholder: "List each inclusion on a new line",
    value: Array.isArray(plan?.inclusions) ? plan.inclusions.join("\n") : "",
    hint: "Add one item per line.",
  });
  inclusionsGroup.append(inclusionsFields);

  fields.append(information, logistics, inclusionsGroup);
  for (const input of [title, duration, price, currency, maximum, statusSelect]) {
    const label = fields.querySelector(`label[for="${input.id}"]`);
    const marker = element("span", "manager-required-indicator", " *");
    marker.setAttribute("aria-hidden", "true");
    label.append(marker);
  }

  const placesFieldset = element("fieldset", "form-fieldset manager-places-fieldset");
  placesFieldset.append(element("legend", "", "Ordered places"));
  placesFieldset.append(element("p", "form-hint", "Select one or more places to add them to the itinerary, then use the move controls to set their visit order."));
  const placesLayout = element("div", "manager-places-layout");
  const pickerPanel = element("section", "manager-places-panel manager-places-panel--picker");
  pickerPanel.append(element("h3", "", "Add places"));
  const pickerLabel = element("label", "manager-places-label", "Add a place");
  const placePicker = element("select", "form-control");
  placePicker.id = "manager-place-picker";
  pickerLabel.htmlFor = placePicker.id;
  const pickerPlaceholder = element("option", "", "Choose a place");
  pickerPlaceholder.value = "";
  placePicker.append(pickerPlaceholder);
  pickerPanel.append(pickerLabel, placePicker);
  const orderedPlaces = element("ol", "manager-ordered-places");
  const placeFeedback = element("div", "manager-place-feedback");
  pickerPanel.append(placeFeedback);
  const itineraryPanel = element("section", "manager-places-panel manager-places-panel--itinerary");
  const itineraryHeading = element("div", "manager-places-panel__heading");
  itineraryHeading.append(element("h3", "", "Your itinerary"));
  const placeCount = element("span", "manager-places-count", "0 places");
  placeCount.setAttribute("aria-live", "polite");
  placeCount.setAttribute("aria-atomic", "true");
  itineraryHeading.append(placeCount);
  const emptyItinerary = element("p", "manager-places-empty", "No places have been added yet.");
  itineraryPanel.append(itineraryHeading, emptyItinerary, orderedPlaces);
  placesLayout.append(pickerPanel, itineraryPanel);
  placesFieldset.append(placesLayout);

  const formFeedback = element("div", "manager-form-feedback");
  const actions = element("div", "form-actions manager-plan-actions");
  const submit = element("button", "button button--primary", plan ? "Save tour plan" : "Create tour plan");
  submit.type = "submit";
  const cancel = makeLink(plan ? `#manager/plans/${plan.id}` : "#manager/plans", "Cancel", "button button--secondary");
  actions.append(cancel, submit);
  form.append(fields, placesFieldset, formFeedback, actions);
  main.append(status, form);
  renderLoading(status, "Loading place options...");

  let places;
  try {
    places = await loadAllPlaces(context.discoveryApi, context.token);
  } catch (error) {
    if (page.isConnected) {
      renderRequestError(status, error, () => void renderPlanForm(root, context, plan));
    }
    return;
  }
  if (!page.isConnected) {
    return;
  }
  clearRegion(status);
  for (const place of places) {
    const option = element("option", "", `${place.name} - ${place.city}, ${place.country}`);
    option.value = String(place.id);
    placePicker.append(option);
  }

  let orderedIds = Array.isArray(plan?.places)
    ? [...plan.places]
      .sort((a, b) => Number(a.visit_order) - Number(b.visit_order))
      .map((place) => String(place.id))
    : [];
  function renderOrderedPlaces() {
    orderedPlaces.replaceChildren();
    placeCount.textContent = `${orderedIds.length} ${orderedIds.length === 1 ? "place" : "places"}`;
    emptyItinerary.hidden = orderedIds.length > 0;
    orderedIds.forEach((id, index) => {
      const place = places.find((candidate) => String(candidate.id) === id);
      if (!place) {
        return;
      }
      const item = element("li", "manager-ordered-place");
      const number = element("span", "manager-ordered-place__number", String(index + 1));
      number.setAttribute("aria-label", `Visit ${index + 1}`);
      const details = element("div", "manager-ordered-place__details");
      const content = element("div", "manager-ordered-place__content");
      const image = createPlaceImage(place.image_url, `View of ${place.name}`);
      if (image !== null) {
        content.append(image);
      }
      content.append(element("span", "manager-ordered-place__name", `${place.name} - ${place.city}, ${place.country}`));
      details.append(number, content);
      const controls = element("div", "manager-ordered-place__actions");
      const up = element("button", "button button--secondary", "Move up");
      up.type = "button";
      up.disabled = index === 0;
      up.setAttribute("aria-label", `Move ${place.name} up`);
      up.addEventListener("click", () => {
        [orderedIds[index - 1], orderedIds[index]] = [orderedIds[index], orderedIds[index - 1]];
        renderOrderedPlaces();
      });
      const down = element("button", "button button--secondary", "Move down");
      down.type = "button";
      down.disabled = index === orderedIds.length - 1;
      down.setAttribute("aria-label", `Move ${place.name} down`);
      down.addEventListener("click", () => {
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
      controls.append(up, down, remove);
      item.append(details, controls);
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
      renderFeedback(placeFeedback, "Add at least one place by selecting it from the list before creating the tour plan.", "error");
      placePicker.focus();
      return;
    }
    const inclusionValues = inclusions.value.split(/\r?\n/).map((value) => value.trim()).filter(Boolean);
    const body = {
      title: title.value.trim(),
      description: description.value.trim() || null,
      itinerary_summary: itinerarySummary.value.trim() || null,
      duration_days: Number(duration.value),
      price: price.value,
      currency: currency.value.trim().toUpperCase(),
      max_participants: Number(maximum.value),
      status: statusSelect.value,
      inclusions: inclusionValues.length > 0 ? inclusionValues : null,
      places: orderedIds.map((id, index) => ({ id, visit_order: index + 1 })),
    };
    submit.disabled = true;
    form.setAttribute("aria-busy", "true");
    renderLoading(formFeedback, plan ? "Saving your tour plan..." : "Creating your tour plan...");
    try {
      const result = plan
        ? await context.managerApi.updatePlan(plan.id, body, context.token)
        : await context.managerApi.createPlan(body, context.token);
      if (!page.isConnected) {
        return;
      }
      renderFeedback(formFeedback, "The Group 9 service saved your tour plan.", "success");
      context.navigate(`manager/plans/${encodeURIComponent(String(result.tourPlan.id))}`);
    } catch (error) {
      if (page.isConnected) {
        renderRequestError(formFeedback, error);
      }
    } finally {
      submit.disabled = false;
      form.setAttribute("aria-busy", "false");
    }
  });
}

export function mountManagerPlanForm(root, context) {
  if (context.id === undefined || context.id === null) {
    void renderPlanForm(root, context);
    return;
  }
  const { page, main } = createManagerShell(root, {
    ...context,
    activeRoute: "manager-plan-edit",
  });
  createHeading(main, "Edit tour plan", "Loading the tour plan owned by your account.");
  const status = element("div", "manager-status-region");
  main.append(status);
  async function load() {
    renderLoading(status, "Loading the tour plan...");
    try {
      const { tourPlan } = await context.managerApi.getPlan(context.id, context.token);
      if (!page.isConnected) {
        return;
      }
      if (String(tourPlan.owner_id) !== String(context.user.id)) {
        renderFeedback(status, "This tour plan is not owned by your Manager account.", "error");
        return;
      }
      await renderPlanForm(root, context, tourPlan);
    } catch (error) {
      if (page.isConnected) {
        renderRequestError(status, error, () => void load());
      }
    }
  }
  void load();
}

function scheduleFacts(schedule) {
  const facts = element("dl", "detail-facts");
  for (const [label, value] of [
    ["Departure", schedule.start_datetime],
    ["End", schedule.end_datetime],
    ["Meeting point", schedule.meeting_point],
    ["Total seats", schedule.total_seats],
    ["Available seats", schedule.available_seats],
    ["Status", schedule.status],
  ]) {
    appendFact(facts, label, value);
  }
  return facts;
}

function renderScheduleCard(schedule) {
  const card = element("article", "manager-card manager-schedule-card");
  const heading = element("h2", "", schedule.tour_plan_title || "Tour schedule");
  const tags = element("div", "manager-tags");
  tags.append(element("span", "manager-tag", schedule.status));
  if (schedule.ownedPlan) {
    tags.append(element("span", "manager-tag manager-tag--owned", "Plan owned by you"));
  }
  if (schedule.assignedToMe) {
    tags.append(element("span", "manager-tag manager-tag--assigned", "Assigned to you"));
  }
  const actions = element("div", "form-actions");
  actions.append(
    makeLink(
      `#manager/participants?schedule_id=${encodeURIComponent(String(schedule.id))}`,
      "View participants",
      "button button--secondary",
    ),
  );
  if (schedule.ownedPlan) {
    actions.append(
      makeLink(
        `#manager/schedules/${encodeURIComponent(String(schedule.id))}/edit`,
        "Edit schedule",
        "button button--primary",
      ),
    );
  } else {
    const note = element("p", "form-hint", "Schedule editing is limited to the owner of its tour plan.");
    card.append(note);
  }
  card.append(heading, tags, scheduleFacts(schedule), actions);
  return card;
}

export function mountManagerSchedules(root, context) {
  const { page, main } = createManagerShell(root, {
    ...context,
    activeRoute: "manager-schedules",
  });
  createHeading(main, "My schedules", "Schedules from tour plans you own and schedules assigned to you as a guide.", [
    makeLink("#manager/schedules/new", "Create schedule", "button button--primary"),
  ]);
  const status = element("div", "manager-status-region");
  const cards = element("div", "manager-card-list");
  main.append(status, cards);

  async function load() {
    renderLoading(status, "Loading your owned and assigned schedules...");
    cards.replaceChildren();
    try {
      const schedules = await loadManagerSchedules(
        context.managerApi,
        context.token,
        context.user.id,
      );
      if (!page.isConnected) {
        return;
      }
      if (schedules.length === 0) {
        renderEmptyState(status, "No schedules were returned for your owned plans or assigned guide sessions.");
        return;
      }
      clearRegion(status);
      cards.replaceChildren(...schedules.map(renderScheduleCard));
    } catch (error) {
      if (page.isConnected) {
        renderRequestError(status, error, () => void load());
      }
    }
  }

  void load();
}

function localDateTimeValue(value) {
  return typeof value === "string" ? value.replace(" ", "T").slice(0, 16) : "";
}

function apiDateTimeValue(value) {
  return value.replace("T", " ") + ":00";
}

export function mountManagerScheduleForm(root, context) {
  const isEditing = context.id !== undefined && context.id !== null;
  const { page, main } = createManagerShell(root, {
    ...context,
    activeRoute: isEditing ? "manager-schedule-edit" : "manager-schedule-create",
  });
  createHeading(
    main,
    isEditing ? "Edit schedule" : "Create a schedule",
    isEditing
      ? "Update a schedule for a tour plan owned by your account."
      : "Create a schedule for one of your own tour plans. Guide assignment remains controlled by the service.",
  );
  const status = element("div", "manager-status-region");
  main.append(status);

  async function load() {
    renderLoading(status, isEditing ? "Loading the schedule..." : "Loading your tour plans...");
    try {
      const plans = await loadAllOwnPlans(context.managerApi, context.token);
      let schedule = null;
      if (isEditing) {
        const schedules = await loadManagerSchedules(
          context.managerApi,
          context.token,
          context.user.id,
        );
        schedule = schedules.find((item) => String(item.id) === String(context.id)) ?? null;
        if (schedule === null || !schedule.ownedPlan) {
          renderFeedback(
            status,
            "This schedule is unavailable for editing. Only schedules belonging to your own plans can be edited here.",
            "error",
          );
          return;
        }
      }
      if (!page.isConnected) {
        return;
      }
      const planId = isEditing
        ? String(schedule.tour_plan_id)
        : context.query?.get("plan_id") ?? "";
      renderScheduleForm(root, context, plans, schedule, planId);
    } catch (error) {
      if (page.isConnected) {
        renderRequestError(status, error, () => void load());
      }
    }
  }

  void load();
}

function renderScheduleForm(root, context, plans, schedule, initialPlanId) {
  const isEditing = schedule !== null;
  const { page, main } = createManagerShell(root, {
    ...context,
    activeRoute: isEditing ? "manager-schedule-edit" : "manager-schedule-create",
  });
  createHeading(
    main,
    isEditing ? "Edit schedule" : "Create a schedule",
    isEditing
      ? `Update the schedule for ${schedule.tour_plan_title || "your tour plan"}.`
      : "Set a date, meeting point, and optional seat limit for an owned tour plan.",
  );
  const status = element("div", "manager-status-region");
  if (!isEditing && plans.length === 0) {
    renderEmptyState(status, "Create a tour plan before adding a schedule.");
    main.append(status, makeLink("#manager/plans/new", "Create a tour plan", "button button--primary"));
    return;
  }
  const form = element("form", "manager-form");
  form.setAttribute("aria-label", isEditing ? "Edit schedule" : "Create schedule");
  const fields = element("fieldset", "form-fieldset");
  fields.append(element("legend", "", "Schedule details"));
  if (!isEditing) {
    const planSelect = addField(fields, {
      name: "tour_plan_id",
      label: "Tour plan",
      type: "select",
      required: true,
      value: initialPlanId,
    });
    const placeholder = element("option", "", "Choose one of your tour plans");
    placeholder.value = "";
    planSelect.append(placeholder);
    for (const plan of plans) {
      const option = element("option", "", `${plan.title} (${plan.status})`);
      option.value = String(plan.id);
      option.dataset.maxParticipants = String(plan.max_participants);
      planSelect.append(option);
    }
    planSelect.value = initialPlanId;
  } else {
    const planName = element("p", "manager-form-readonly", `Tour plan: ${schedule.tour_plan_title || "Owned plan"}`);
    fields.append(planName);
  }
  const start = addField(fields, {
    name: "start_datetime",
    label: "Departure date and time",
    type: "datetime-local",
    value: localDateTimeValue(schedule?.start_datetime),
    required: true,
    step: 60,
  });
  const end = addField(fields, {
    name: "end_datetime",
    label: "End date and time",
    type: "datetime-local",
    value: localDateTimeValue(schedule?.end_datetime),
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
    hint: isEditing ? "Seat reductions below confirmed participant totals are rejected by the service."
      : "Leave blank to use the tour plan's maximum participant count.",
  });
  const totalSeatsHint = fields.querySelector(".form-hint");
  const planSelect = fields.querySelector('[name="tour_plan_id"]');
  if (planSelect) {
    const updateSeatHint = () => {
      const selected = planSelect.selectedOptions[0];
      if (selected?.dataset.maxParticipants && totalSeatsHint) {
        totalSeatsHint.textContent = `Leave blank to use this plan's maximum of ${selected.dataset.maxParticipants} participants.`;
      }
    };
    planSelect.addEventListener("change", updateSeatHint);
    updateSeatHint();
  }
  const feedback = element("div", "manager-form-feedback");
  const actions = element("div", "form-actions");
  const submit = element("button", "button button--primary", isEditing ? "Save schedule" : "Create schedule");
  submit.type = "submit";
  actions.append(
    submit,
    makeLink("#manager/schedules", "Cancel", "button button--secondary"),
  );
  form.append(fields, feedback, actions);
  main.append(status, form);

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
      start_datetime: apiDateTimeValue(start.value),
      end_datetime: apiDateTimeValue(end.value),
      meeting_point: meetingPoint.value.trim(),
    };
    if (totalSeats.value !== "") {
      body.total_seats = Number(totalSeats.value);
    }
    if (isEditing && totalSeats.value === "") {
      renderFeedback(feedback, "Enter a total seat count before saving this schedule.", "error");
      totalSeats.focus();
      return;
    }
    const selectedPlanId = isEditing
      ? String(schedule.tour_plan_id)
      : fields.querySelector('[name="tour_plan_id"]').value;
    if (!selectedPlanId) {
      renderFeedback(feedback, "Choose one of your tour plans.", "error");
      fields.querySelector('[name="tour_plan_id"]').focus();
      return;
    }
    submit.disabled = true;
    form.setAttribute("aria-busy", "true");
    renderLoading(feedback, isEditing ? "Saving your schedule..." : "Creating your schedule...");
    try {
      if (isEditing) {
        await context.managerApi.updateSchedule(schedule.id, body, context.token);
      } else {
        await context.managerApi.createSchedule(selectedPlanId, body, context.token);
      }
      if (!page.isConnected) {
        return;
      }
      context.navigate("manager/schedules");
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

function renderParticipantCard(participant) {
  const card = element("article", "manager-card manager-participant-card");
  card.append(
    element("p", "eyebrow", participant.booking_reference),
    element("h3", "", participant.participant_names.join(", ")),
  );
  const facts = element("dl", "detail-facts");
  appendFact(facts, "Contact phone", participant.contact_phone);
  appendFact(facts, "Participant count", participant.participant_count);
  appendFact(facts, "Booking status", participant.status);
  card.append(facts);
  return card;
}

export function mountManagerParticipants(root, context) {
  const { page, main } = createManagerShell(root, {
    ...context,
    activeRoute: "manager-participants",
  });
  createHeading(
    main,
    "Schedule participants",
    "View participant information only for schedules where the service authorizes your Manager account.",
  );
  const status = element("div", "manager-status-region");
  const selection = element("form", "manager-filter-form");
  const selectionLabel = element("label", "", "Choose a schedule");
  selectionLabel.htmlFor = "manager-participant-schedule";
  const scheduleSelect = element("select", "form-control");
  scheduleSelect.id = "manager-participant-schedule";
  scheduleSelect.required = true;
  const placeholder = element("option", "", "Select an owned or assigned schedule");
  placeholder.value = "";
  scheduleSelect.append(placeholder);
  const selectionButton = element("button", "button button--primary", "View participants");
  selectionButton.type = "submit";
  selection.append(selectionLabel, scheduleSelect, selectionButton);
  const summary = element("section", "manager-participant-summary");
  const cards = element("div", "manager-card-list");
  main.append(status, selection, summary, cards);

  async function load() {
    renderLoading(status, "Loading schedules available to your Manager account...");
    try {
      const schedules = await loadManagerSchedules(
        context.managerApi,
        context.token,
        context.user.id,
      );
      if (!page.isConnected) {
        return;
      }
      for (const schedule of schedules) {
        const option = element(
          "option",
          "",
          `${schedule.tour_plan_title || "Tour"} - ${schedule.start_datetime} (${schedule.status})`,
        );
        option.value = String(schedule.id);
        scheduleSelect.append(option);
      }
      if (context.scheduleId !== undefined && context.scheduleId !== null) {
        scheduleSelect.value = String(context.scheduleId);
      }
      clearRegion(status);
      if (scheduleSelect.value === "" && schedules.length > 0) {
        renderEmptyState(status, "Choose an owned or assigned schedule to view its participants.");
      } else if (schedules.length === 0) {
        renderEmptyState(status, "No owned or assigned schedules are available.");
      }
      if (scheduleSelect.value !== "") {
        await loadParticipants(scheduleSelect.value, context.pageNumber);
      }
    } catch (error) {
      if (page.isConnected) {
        renderRequestError(status, error, () => void load());
      }
    }
  }

  selection.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!scheduleSelect.value) {
      scheduleSelect.focus();
      return;
    }
    context.navigate("manager/participants", {
      schedule_id: scheduleSelect.value,
      page: 1,
    });
  });

  async function loadParticipants(scheduleId, pageNumber) {
    renderLoading(status, "Loading authorized schedule participants...");
    summary.replaceChildren();
    cards.replaceChildren();
    for (const pagination of main.querySelectorAll(".manager-pagination")) {
      pagination.remove();
    }
    try {
      const result = await context.managerApi.listParticipants(
        scheduleId,
        { page: pageNumber, limit: DEFAULT_PAGE_LIMIT },
        context.token,
      );
      if (!page.isConnected) {
        return;
      }
      const summaryCard = element("article", "manager-card");
      summaryCard.append(element("h2", "", `Schedule ${result.schedule.id}`));
      const facts = element("dl", "detail-facts");
      for (const [label, value] of [
        ["Status", result.schedule.status],
        ["Total seats", result.schedule.total_seats],
        ["Confirmed participants", result.schedule.total_confirmed_participants],
        ["Remaining seats", result.schedule.remaining_seats],
      ]) {
        appendFact(facts, label, value);
      }
      summaryCard.append(facts);
      summary.replaceChildren(summaryCard);
      if (result.participants.length === 0) {
        renderEmptyState(status, "No participants were returned for this schedule.");
      } else {
        clearRegion(status);
        cards.replaceChildren(...result.participants.map(renderParticipantCard));
      }
      const pagination = createPagination({
        ...result.pagination,
        onPage: (nextPage) => context.navigate("manager/participants", {
          schedule_id: scheduleId,
          page: nextPage,
        }),
        label: "Participant result pages",
      });
      if (pagination) {
        main.append(pagination);
      }
    } catch (error) {
      if (page.isConnected) {
        renderRequestError(status, error, () => void loadParticipants(scheduleId, pageNumber));
      }
    }
  }

  void load();
}

export function mountManagerProfile(root, context) {
  const { page, main } = createManagerShell(root, {
    ...context,
    activeRoute: "manager-profile",
  });
  createHeading(
    main,
    "My profile",
    "Manage your own contact details and professional guide profile. Email and password are not editable here.",
  );
  const status = element("div", "manager-status-region");
  main.append(status);

  async function load() {
    renderLoading(status, "Loading your Manager profile...");
    try {
      const result = await context.profileApi.getMyManagerProfile(context.token);
      if (!page.isConnected) {
        return;
      }
      renderManagerProfileForm(root, context, result.user);
    } catch (error) {
      if (page.isConnected) {
        renderRequestError(status, error, () => void load());
      }
    }
  }
  void load();
}

function renderManagerProfileForm(root, context, initialUser) {
  const { page, main } = createManagerShell(root, {
    ...context,
    activeRoute: "manager-profile",
  });
  createHeading(
    main,
    "My profile",
    "Update contact details and professional guide information returned for your account.",
  );
  const form = element("form", "manager-form");
  form.setAttribute("aria-label", "Manager profile");
  const account = element("fieldset", "form-fieldset");
  account.append(element("legend", "", "Account information"));
  const name = addField(account, {
    name: "full_name",
    label: "Full name",
    placeholder: "Enter your full name",
    value: initialUser.full_name,
    required: true,
    maxLength: 150,
  });
  const email = addField(account, {
    name: "email",
    label: "Email address (read only)",
    value: initialUser.email,
  });
  email.readOnly = true;
  const phone = addField(account, {
    name: "phone",
    label: "Phone",
    placeholder: "Enter your phone number",
    value: initialUser.phone,
    required: true,
    maxLength: 50,
  });

  const professional = element("fieldset", "form-fieldset");
  professional.append(element("legend", "", "Professional guide profile"));
  let license;
  let languages;
  let experience;
  let specialization;
  let biography;
  if (initialUser.guide_profile === null) {
    professional.append(element(
      "p",
      "form-hint",
      "No professional guide profile was returned for this account. Contact an administrator to resolve this; this page does not create guide profiles.",
    ));
  } else {
    license = addField(professional, {
      name: "license_number",
      label: "License number",
      placeholder: "Enter your license number",
      value: initialUser.guide_profile.license_number,
      required: true,
      maxLength: 100,
    });
    languages = addField(professional, {
      name: "languages",
      label: "Languages",
      placeholder: "Enter languages you speak",
      value: initialUser.guide_profile.languages,
      required: true,
      maxLength: 255,
    });
    experience = addField(professional, {
      name: "experience_years",
      label: "Years of experience",
      type: "number",
      placeholder: "Enter years of experience",
      value: initialUser.guide_profile.experience_years,
      required: true,
      min: 0,
      max: 100,
      step: 1,
    });
    specialization = addField(professional, {
      name: "specialization",
      label: "Specialization",
      placeholder: "Enter your specialization",
      value: initialUser.guide_profile.specialization,
      required: true,
      maxLength: 255,
    });
    biography = addField(professional, {
      name: "biography",
      label: "Biography",
      type: "textarea",
      placeholder: "Write a short professional biography",
      value: initialUser.guide_profile.biography,
      required: true,
      maxLength: 5000,
    });
  }
  const feedback = element("div", "manager-form-feedback");
  const actions = element("div", "form-actions");
  const submit = element("button", "button button--primary", "Save profile");
  submit.type = "submit";
  actions.append(submit);
  form.append(account, professional, feedback, actions);
  main.append(form);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) {
      return;
    }
    const body = {};
    if (name.value.trim() !== initialUser.full_name) {
      body.full_name = name.value.trim();
    }
    if (phone.value.trim() !== (initialUser.phone ?? "")) {
      body.phone = phone.value.trim();
    }
    const guideBody = {};
    if (initialUser.guide_profile !== null) {
      const original = initialUser.guide_profile;
      if (license.value.trim() !== original.license_number) {
        guideBody.license_number = license.value.trim();
      }
      if (languages.value.trim() !== original.languages) {
        guideBody.languages = languages.value.trim();
      }
      if (Number(experience.value) !== Number(original.experience_years)) {
        guideBody.experience_years = Number(experience.value);
      }
      if (specialization.value.trim() !== original.specialization) {
        guideBody.specialization = specialization.value.trim();
      }
      if (biography.value.trim() !== original.biography) {
        guideBody.biography = biography.value.trim();
      }
    }
    Object.assign(body, guideBody);
    if (Object.keys(body).length === 0) {
      renderFeedback(feedback, "There are no profile changes to save.", "info");
      return;
    }
    submit.disabled = true;
    form.setAttribute("aria-busy", "true");
    renderLoading(feedback, "Saving your profile...");
    try {
      const updated = await context.profileApi.updateMyManagerProfile(body, context.token);
      if (!page.isConnected) {
        return;
      }
      initialUser = {
        ...initialUser,
        ...updated.user,
        guide_profile: initialUser.guide_profile === null
          ? null
          : { ...initialUser.guide_profile, ...guideBody },
      };
      name.value = initialUser.full_name;
      phone.value = initialUser.phone ?? "";
      if (initialUser.guide_profile !== null) {
        license.value = initialUser.guide_profile.license_number;
        languages.value = initialUser.guide_profile.languages;
        experience.value = String(initialUser.guide_profile.experience_years);
        specialization.value = initialUser.guide_profile.specialization;
        biography.value = initialUser.guide_profile.biography;
      }
      renderFeedback(feedback, "The Group 9 service saved your profile changes.", "success");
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
