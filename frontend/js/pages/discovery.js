import { ApiError } from "../api/client.js";
import {
  renderEmptyState,
  renderFeedback,
  renderLoading,
} from "../components/feedback.js";
import { createPlaceImage } from "../components/place-image.js";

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

function addField(form, { name, label, type = "search", value = "", min, step, placeholder }) {
  const wrapper = element("div", "form-field");
  const inputId = `${form.id}-${name}`;
  const labelNode = element("label", "", label);
  labelNode.htmlFor = inputId;
  const input = element("input", "form-control");
  input.id = inputId;
  input.name = name;
  input.type = type;
  input.value = value;
  if (placeholder) {
    input.placeholder = placeholder;
  }
  if (min !== undefined) {
    input.min = String(min);
  }
  if (step !== undefined) {
    input.step = String(step);
  }
  wrapper.append(labelNode, input);
  form.append(wrapper);
  return input;
}

function createSearchForm({ id, className, fields, values, submitLabel, onSubmit }) {
  const form = element("form", className);
  form.id = id;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const formData = new FormData(form);
    const filters = Object.fromEntries(formData.entries());
    onSubmit(filters);
  });

  for (const field of fields) {
    addField(form, { ...field, value: values[field.name] ?? "" });
  }

  const actions = element("div", "form-actions");
  const submit = element("button", "button button--primary", submitLabel);
  submit.type = "submit";
  const clear = element("button", "button button--secondary", "Clear filters");
  clear.type = "button";
  clear.addEventListener("click", () => {
    for (const input of form.querySelectorAll("input")) {
      input.value = "";
    }
    onSubmit({});
  });
  actions.append(submit, clear);
  form.append(actions);
  return form;
}

function createPage(root, titleText, descriptionText, backHref = "#home") {
  const page = element("section", "discovery-page");
  page.setAttribute("aria-labelledby", "page-title");
  const header = element("header", "discovery-page__header");
  const back = element("a", "text-link", "Back to Home");
  back.href = backHref;
  const title = element("h1", "", titleText);
  title.id = "page-title";
  title.tabIndex = -1;
  const description = element("p", "muted-copy", descriptionText);
  header.append(back, title, description);
  page.append(header);
  root.replaceChildren(page);
  return page;
}

function createSearchEntry(root, { title, description, route, onSearch }) {
  const section = element("section", "search-entry");
  section.setAttribute("aria-labelledby", `${route}-search-title`);
  const heading = element("h2", "", title);
  heading.id = `${route}-search-title`;
  const copy = element("p", "muted-copy", description);
  const form = element("form", "search-entry__form");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const keyword = new FormData(form).get("keyword");
    onSearch(route, { keyword: typeof keyword === "string" ? keyword.trim() : "" });
  });
  const label = element("label", "", `Search ${route}`);
  const input = element("input", "form-control");
  input.id = `${route}-home-search`;
  input.type = "search";
  input.name = "keyword";
  input.placeholder = route === "places"
    ? "Search places by name or description..."
    : "Search tours by title or destination...";
  input.autocomplete = "off";
  input.setAttribute("aria-label", `Search ${route}`);
  label.htmlFor = input.id;
  const submit = element(
    "button",
    "button button--primary",
    route === "places" ? "Search places" : "Search tours",
  );
  submit.type = "submit";
  form.append(label, input, submit);
  section.append(heading, copy, form);
  root.append(section);
}

export function renderCustomerHome(root, session, onSearch) {
  const page = element("div", "customer-home");
  const intro = element("section", "customer-hero");
  intro.setAttribute("aria-labelledby", "page-title");
  const eyebrow = element("p", "eyebrow", "Customer discovery");
  const title = element("h1", "", `Welcome, ${session.user.full_name}`);
  title.id = "page-title";
  title.tabIndex = -1;
  const description = element(
    "p",
    "customer-hero__copy",
    "Explore places and published tours, then review the schedules offered by each tour.",
  );
  intro.append(eyebrow, title, description);
  page.append(intro);

  const searchGrid = element("div", "search-entry-grid");
  createSearchEntry(
    searchGrid,
    {
      title: "Discover places",
      description: "Search the available places by name or description.",
      route: "places",
      onSearch,
    },
  );
  createSearchEntry(
    searchGrid,
    {
      title: "Find a published tour",
      description: "Search published tours and explore their itineraries.",
      route: "tours",
      onSearch,
    },
  );
  page.append(searchGrid);
  root.replaceChildren(page);
}

function resultError(container, error, retry) {
  const message = error instanceof ApiError
    ? error.message
    : "The service could not load this information.";
  renderFeedback(container, message, "error");
  const button = element("button", "button button--secondary", "Retry");
  button.type = "button";
  button.addEventListener("click", retry);
  container.append(button);
}

function createPagination({ page, limit, total, onPage }) {
  const pageCount = Math.max(1, Math.ceil(total / limit));
  if (pageCount <= 1) {
    return null;
  }
  const nav = element("nav", "pagination");
  nav.setAttribute("aria-label", "Search result pages");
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

function renderPlaceCard(place) {
  const card = element("article", "discovery-card place-card");
  const image = createPlaceImage(place.image_url, `View of ${place.name}`);
  if (image !== null) {
    card.append(image);
  }
  const content = element("div", "discovery-card__content");
  const heading = element("h2");
  const link = element("a", "", place.name);
  link.href = `#place/${encodeURIComponent(String(place.id))}`;
  heading.append(link);
  const location = element("p", "eyebrow", [place.city, place.country].filter(Boolean).join(", "));
  const category = element("p", "muted-copy", place.category);
  content.append(location, heading, category);
  if (typeof place.short_description === "string" && place.short_description.trim() !== "") {
    content.append(element("p", "", place.short_description));
  }
  card.append(content);
  return card;
}

function renderTourCard(tour) {
  const card = element("article", "discovery-card");
  const content = element("div", "discovery-card__content");
  const heading = element("h2");
  const link = element("a", "", tour.title);
  link.href = `#tour/${encodeURIComponent(String(tour.id))}`;
  heading.append(link);
  content.append(heading);
  if (typeof tour.itinerary_summary === "string" && tour.itinerary_summary.trim() !== "") {
    content.append(element("p", "", tour.itinerary_summary));
  } else if (typeof tour.description === "string" && tour.description.trim() !== "") {
    content.append(element("p", "", tour.description));
  }
  const facts = element("dl", "tour-facts");
  facts.append(
    element("dt", "", "Duration"),
    element("dd", "", `${tour.duration_days} ${Number(tour.duration_days) === 1 ? "day" : "days"}`),
    element("dt", "", "Tour plan price"),
    element("dd", "", `${tour.currency} ${tour.price}`),
  );
  content.append(facts);
  card.append(content);
  return card;
}

function renderCollectionPage({
  root,
  title,
  description,
  formFields,
  filters,
  submitLabel,
  apiCall,
  renderCard,
  emptyMessage,
  navigate,
}) {
  const page = createPage(root, title, description);
  const form = createSearchForm({
    id: `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-filters`,
    className: "filter-form",
    fields: formFields,
    values: filters,
    submitLabel,
    onSubmit: (nextFilters) => navigate(nextFilters),
  });
  const resultStatus = element("div", "result-status");
  const results = element("div", "discovery-grid");
  page.append(form, resultStatus, results);

  async function load() {
    renderLoading(resultStatus, `Loading ${title.toLowerCase()}…`);
    results.replaceChildren();
    let result;
    try {
      result = await apiCall(filters);
    } catch (error) {
      if (!root.isConnected) {
        return;
      }
      resultError(resultStatus, error, () => {
        void load();
      });
      return;
    }

    if (!root.isConnected) {
      return;
    }
    resultStatus.replaceChildren();
    if (result.items.length === 0) {
      renderEmptyState(resultStatus, emptyMessage);
    } else {
      results.replaceChildren(...result.items.map(renderCard));
      renderEmptyState(
        resultStatus,
        `${result.pagination.total} ${result.pagination.total === 1 ? "result" : "results"} found.`,
      );
    }
    const pagination = createPagination({
      ...result.pagination,
      onPage: (pageNumber) => navigate({ ...filters, page: pageNumber }),
    });
    if (pagination !== null) {
      page.append(pagination);
    }
  }

  void load();
}

const PLACE_FIELDS = [
  { name: "keyword", label: "Keyword", placeholder: "Search by place name or keyword..." },
  { name: "country", label: "Country", type: "text", placeholder: "Enter a country" },
  { name: "city", label: "City", type: "text", placeholder: "Enter a city" },
  { name: "category", label: "Category", type: "text", placeholder: "Enter a category" },
];
export function mountPlacesPage(root, { discoveryApi, token, filters, navigate }) {
  renderCollectionPage({
    root,
    title: "Places",
    description: "Browse places returned by the Group 9 service. Sign-in is required.",
    formFields: PLACE_FIELDS,
    filters,
    submitLabel: "Search places",
    apiCall: (currentFilters) => discoveryApi.getPlaces({
      ...currentFilters,
      page: currentFilters.page ?? 1,
      limit: currentFilters.limit ?? 12,
    }, token),
    renderCard: renderPlaceCard,
    emptyMessage: "No places matched these filters. Try changing your search.",
    navigate,
  });
}

const TOUR_FIELDS = [
  { name: "keyword", label: "Keyword", placeholder: "Search by tour title or keyword..." },
  { name: "country", label: "Country", type: "text", placeholder: "Enter a country" },
  { name: "city", label: "City", type: "text", placeholder: "Enter a city" },
  { name: "min_price", label: "Minimum price", type: "number", placeholder: "Enter minimum price", min: 0, step: "0.01" },
  { name: "max_price", label: "Maximum price", type: "number", placeholder: "Enter maximum price", min: 0, step: "0.01" },
  { name: "duration", label: "Duration in days", type: "number", placeholder: "Enter minimum duration", min: 1, step: 1 },
  { name: "departure_from", label: "Departure from", type: "date" },
  { name: "departure_to", label: "Departure to", type: "date" },
];

export function mountToursPage(root, { discoveryApi, token, filters, navigate }) {
  renderCollectionPage({
    root,
    title: "Published tours",
    description: "Customer tour results are limited to Published plans by the Group 9 service.",
    formFields: TOUR_FIELDS,
    filters,
    submitLabel: "Search tours",
    apiCall: (currentFilters) => discoveryApi.getTours({
      ...currentFilters,
      page: currentFilters.page ?? 1,
      limit: currentFilters.limit ?? 12,
    }, token),
    renderCard: renderTourCard,
    emptyMessage: "No published tours matched these filters.",
    navigate,
  });
}

function addDefinitionItem(list, label, value) {
  if (value === null || value === undefined || String(value).trim() === "") {
    return;
  }
  list.append(element("dt", "", label), element("dd", "", String(value)));
}

function formatLocation(place) {
  return [place.city, place.country].filter((value) => typeof value === "string" && value !== "").join(", ");
}

export function mountPlaceDetailPage(root, { discoveryApi, token, id }) {
  const page = createPage(root, "Place details", "Place information returned by the Group 9 service.");
  const content = element("div", "detail-content");
  page.append(content);
  renderLoading(content, "Loading place details…");

  async function load() {
    renderLoading(content, "Loading place details…");
    let result;
    try {
      result = await discoveryApi.getPlace(id, token);
    } catch (error) {
      if (root.isConnected) {
        resultError(content, error, () => void load());
      }
      return;
    }
    if (!root.isConnected) {
      return;
    }
    const { place } = result;
    const detail = element("article", "detail-card");
    const heading = element("h2", "", place.name);
    const image = createPlaceImage(place.image_url, `View of ${place.name}`);
    const facts = element("dl", "detail-facts");
    addDefinitionItem(facts, "Location", formatLocation(place));
    addDefinitionItem(facts, "Category", place.category);
    addDefinitionItem(facts, "Short description", place.short_description);
    detail.append(heading);
    if (image !== null) {
      detail.append(image);
    }
    detail.append(facts);
    if (typeof place.description === "string" && place.description.trim() !== "") {
      detail.append(element("p", "", place.description));
    }
    content.replaceChildren(detail);
  }

  void load();
}

function renderTourPlaces(tour) {
  const section = element("section", "detail-section");
  section.append(element("h2", "", "Itinerary"));
  if (tour.places.length === 0) {
    renderEmptyState(section, "No itinerary places were returned for this tour.");
    return section;
  }
  const list = element("ol", "itinerary-list");
  for (const place of tour.places) {
    const item = element("li");
    const heading = element("h3", "", place.name);
    const location = element("p", "muted-copy", formatLocation(place));
    const order = place.visit_order === undefined
      ? null
      : element("p", "eyebrow", `Visit ${place.visit_order}`);
    item.append(heading, location);
    if (order !== null) {
      item.append(order);
    }
    if (typeof place.short_description === "string" && place.short_description.trim() !== "") {
      item.append(element("p", "", place.short_description));
    }
    list.append(item);
  }
  section.append(list);
  return section;
}

function renderPlanOwner(tour) {
  const owner = tour.guide;
  if (!owner || typeof owner !== "object") {
    return null;
  }
  const section = element("section", "detail-section");
  section.append(element("h2", "", "Plan owner"));
  if (typeof owner.full_name === "string" && owner.full_name.trim() !== "") {
    section.append(element("p", "", owner.full_name));
  }
  const facts = element("dl", "detail-facts");
  addDefinitionItem(facts, "Specialization", owner.specialization);
  addDefinitionItem(facts, "Languages", owner.languages);
  addDefinitionItem(facts, "Experience (years)", owner.experience_years);
  addDefinitionItem(facts, "Biography", owner.biography);
  if (facts.childElementCount > 0) {
    section.append(facts);
  }
  return section;
}

function renderBookingForm(root, bookingApi, token, schedule) {
  const form = element("form", "booking-form");
  const heading = element("h3", "", "Booking details");
  heading.id = "booking-form-title";
  form.setAttribute("aria-labelledby", heading.id);

  const participantCountField = element("div", "form-field");
  const participantCountId = "booking-participant-count";
  const participantCountLabel = element("label", "", "Number of participants");
  participantCountLabel.htmlFor = participantCountId;
  const participantCount = element("input", "form-control");
  participantCount.id = participantCountId;
  participantCount.name = "participant_count";
  participantCount.type = "number";
  participantCount.min = "1";
  participantCount.max = String(schedule.available_seats);
  participantCount.step = "1";
  participantCount.value = "1";
  participantCount.placeholder = "Enter number of participants";
  participantCount.required = true;
  participantCountField.append(participantCountLabel, participantCount);

  const namesField = element("div", "form-field");
  const namesId = "booking-participant-names";
  const namesLabel = element("label", "", "Participant names");
  namesLabel.htmlFor = namesId;
  const names = element("textarea", "form-control");
  names.id = namesId;
  names.name = "participant_names";
  names.rows = 4;
  names.placeholder = "Enter one participant name per line";
  names.required = true;
  const namesHint = element("p", "form-hint", "Enter one participant name per line, in the same order as the participant count.");
  namesHint.id = `${namesId}-hint`;
  names.setAttribute("aria-describedby", namesHint.id);
  namesField.append(namesLabel, names, namesHint);

  const phoneField = element("div", "form-field");
  const phoneId = "booking-contact-phone";
  const phoneLabel = element("label", "", "Contact phone");
  phoneLabel.htmlFor = phoneId;
  const phone = element("input", "form-control");
  phone.id = phoneId;
  phone.name = "contact_phone";
  phone.type = "tel";
  phone.placeholder = "Enter your contact phone number";
  phone.autocomplete = "tel";
  phone.maxLength = 50;
  phone.required = true;
  phoneField.append(phoneLabel, phone);

  const feedback = element("div", "booking-feedback");
  const actions = element("div", "form-actions");
  const submit = element("button", "button button--primary", "Submit booking");
  submit.type = "submit";
  actions.append(submit);
  form.append(heading, participantCountField, namesField, phoneField, feedback, actions);

  let pending = false;
  let completed = false;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (pending || completed || !form.reportValidity()) {
      return;
    }

    const count = Number(participantCount.value);
    const participantNames = names.value
      .split(/\r?\n/)
      .map((name) => name.trim());
    if (
      !Number.isSafeInteger(count)
      || count < 1
      || count > Number(schedule.available_seats)
      || participantNames.length !== count
      || participantNames.some((name) => name === "")
      || phone.value.trim().length > 50
    ) {
      renderFeedback(
        feedback,
        "Enter one non-empty name per participant and a valid contact phone; the participant count cannot exceed the seats currently shown.",
        "error",
      );
      return;
    }

    pending = true;
    submit.disabled = true;
    form.setAttribute("aria-busy", "true");
    renderLoading(feedback, "Submitting booking to the Group 9 service…");
    try {
      const { booking } = await bookingApi.createBooking({
        schedule_id: Number(schedule.id),
        participant_count: count,
        participant_names: participantNames,
        contact_phone: phone.value.trim(),
      }, token);
      if (!root.isConnected) {
        return;
      }
      completed = true;
      for (const control of form.elements) {
        control.disabled = true;
      }
      renderFeedback(
        feedback,
        `Booking confirmed. Reference: ${booking.booking_reference}. Total returned by the service: ${booking.currency} ${booking.total_price}.`,
        "success",
      );
      const detailsLink = element("a", "text-link", "View booking details");
      detailsLink.href = `#booking/${encodeURIComponent(String(booking.id))}`;
      feedback.append(detailsLink);
    } catch (error) {
      if (!root.isConnected) {
        return;
      }
      const message = error instanceof ApiError
        ? error.message
        : "The booking could not be submitted. Please try again.";
      renderFeedback(feedback, message, "error");
    } finally {
      pending = false;
      form.setAttribute("aria-busy", "false");
      if (!completed) {
        submit.disabled = false;
      }
    }
  });

  return form;
}

function renderSchedules(schedules, tour, { root, bookingApi, token }) {
  const section = element("section", "detail-section");
  section.append(element("h2", "", "Available schedules"));
  const note = element(
    "p",
    "muted-copy",
    "Select an available schedule, then submit booking details. A booking is confirmed only after the Group 9 service returns success.",
  );
  section.append(note);
  if (schedules.length === 0) {
    renderEmptyState(section, "No upcoming schedules were returned for this tour.");
    return section;
  }

  const fieldset = element("fieldset", "schedule-options");
  const legend = element("legend", "", "Choose an available schedule");
  fieldset.append(legend);
  const selectedStatus = element("p", "schedule-selection-status");
  selectedStatus.setAttribute("role", "status");
  selectedStatus.setAttribute("aria-live", "polite");
  const bookingSlot = element("div", "booking-form-slot");
  schedules.forEach((schedule) => {
    const unavailable = Number(schedule.available_seats) <= 0;
    const label = element(
      "label",
      unavailable ? "schedule-option schedule-option--unavailable" : "schedule-option",
    );
    const input = element("input");
    input.type = "radio";
    input.name = "selected-schedule";
    input.value = String(schedule.id);
    input.disabled = unavailable;
    input.addEventListener("change", () => {
      selectedStatus.textContent = "Schedule selected. Complete the booking details below.";
      bookingSlot.replaceChildren(renderBookingForm(root, bookingApi, token, schedule));
    });
    const detail = element("span", "schedule-option__details");
    detail.append(
      element("strong", "", schedule.start_datetime),
      element("span", "", `Meeting point: ${schedule.meeting_point}`),
      element("span", "", `Assigned guide: ${schedule.guide_name}`),
      element("span", "", `Available seats: ${schedule.available_seats}`),
      element("span", "", `Tour plan price: ${tour.currency} ${tour.price}`),
    );
    if (unavailable) {
      detail.append(element("span", "muted-copy", "No seats are currently available."));
    }
    label.append(input, detail);
    fieldset.append(label);
  });
  section.append(fieldset, selectedStatus, bookingSlot);
  return section;
}

export function mountTourDetailPage(root, { discoveryApi, bookingApi, token, id }) {
  const page = createPage(root, "Tour details", "Tour and schedule information returned by the Group 9 service.");
  const content = element("div", "detail-content");
  page.append(content);

  async function load() {
    renderLoading(content, "Loading tour and schedule details…");
    let result;
    try {
      result = await Promise.all([
        discoveryApi.getTour(id, token),
        discoveryApi.getTourSchedules(id, token),
      ]);
    } catch (error) {
      if (root.isConnected) {
        resultError(content, error, () => void load());
      }
      return;
    }
    if (!root.isConnected) {
      return;
    }
    const [{ tour }, { schedules }] = result;
    const detail = element("article", "detail-card");
    detail.append(element("h2", "", tour.title));
    if (typeof tour.description === "string" && tour.description.trim() !== "") {
      detail.append(element("p", "", tour.description));
    }
    if (typeof tour.itinerary_summary === "string" && tour.itinerary_summary.trim() !== "") {
      detail.append(element("p", "", tour.itinerary_summary));
    }
    const facts = element("dl", "detail-facts");
    addDefinitionItem(facts, "Duration", `${tour.duration_days} ${Number(tour.duration_days) === 1 ? "day" : "days"}`);
    addDefinitionItem(facts, "Tour plan price", `${tour.currency} ${tour.price}`);
    addDefinitionItem(facts, "Maximum participants", tour.max_participants);
    addDefinitionItem(facts, "Status", tour.status);
    detail.append(facts);
    const ownerSection = renderPlanOwner(tour);
    content.replaceChildren(
      detail,
      renderTourPlaces(tour),
      ...(ownerSection ? [ownerSection] : []),
      renderSchedules(schedules, tour, { root, bookingApi, token }),
    );
  }

  void load();
}
