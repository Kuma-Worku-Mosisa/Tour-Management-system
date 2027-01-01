import { ApiError } from "../api/client.js";
import {
  renderEmptyState,
  renderFeedback,
  renderLoading,
} from "../components/feedback.js";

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

function createPage(root, titleText, descriptionText, backHref = "#home") {
  const page = element("section", "discovery-page");
  page.setAttribute("aria-labelledby", "page-title");
  const header = element("header", "discovery-page__header");
  const back = element("a", "text-link", "Back");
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

function renderRequestError(container, error, retry) {
  const message = error instanceof ApiError
    ? error.message
    : "The service could not load this booking information.";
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
  nav.setAttribute("aria-label", "Booking result pages");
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

let bookingToastTimer = null;

function showBookingToast(message, type) {
  if (bookingToastTimer !== null) {
    globalThis.clearTimeout(bookingToastTimer);
  }
  document.querySelector(".booking-toast")?.remove();

  const toast = element("div", `booking-toast booking-toast--${type}`, message);
  toast.setAttribute("role", type === "error" ? "alert" : "status");
  toast.setAttribute("aria-live", type === "error" ? "assertive" : "polite");
  const headerBottom = document.querySelector(".site-header")?.getBoundingClientRect().height ?? 0;
  toast.style.top = `${headerBottom + 200}px`;
  document.body.append(toast);
  bookingToastTimer = globalThis.setTimeout(() => {
    toast.remove();
    bookingToastTimer = null;
  }, 6000);
}

function bookingStartTime(booking) {
  return dateTimeTimestamp(booking.start_datetime);
}

function dateTimeTimestamp(value) {
  if (typeof value !== "string") {
    return null;
  }
  const timestamp = new Date(value.replace(" ", "T")).getTime();
  return Number.isFinite(timestamp) ? timestamp : null;
}

function formatDeparture(booking) {
  const timestamp = bookingStartTime(booking);
  return timestamp === null
    ? booking.start_datetime
    : new Date(timestamp).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });
}

function cancellationUnavailable(booking) {
  const departure = bookingStartTime(booking);
  return departure === null || departure - Date.now() < 24 * 60 * 60 * 1000;
}

function renderBookingStatus(status) {
  const badge = element(
    "span",
    `booking-status booking-status--${status.toLowerCase()}`,
    status,
  );
  return badge;
}

function createCancellationAction(booking, { bookingsApi, token, refresh }) {
  const actions = element("div", "booking-card__actions");
  const cancelButton = element("button", "button button--danger", "Cancel Booking");
  cancelButton.type = "button";
  const unavailable = element(
    "p",
    "booking-cancel-hint",
    "Cancellation unavailable within 24 hours of departure.",
  );
  unavailable.id = `booking-cancel-hint-${booking.id}`;
  cancelButton.setAttribute("aria-describedby", unavailable.id);

  function updateAvailability() {
    const disabled = cancellationUnavailable(booking);
    cancelButton.disabled = disabled;
    unavailable.hidden = !disabled;
    if (disabled) {
      cancelButton.title = "Cancellation unavailable within 24 hours of departure.";
    } else {
      cancelButton.removeAttribute("title");
    }
  }

  updateAvailability();
  cancelButton.addEventListener("click", () => {
    updateAvailability();
    if (!cancelButton.disabled) {
      openCancellationDialog(booking, cancelButton, { bookingsApi, token, refresh });
    }
  });
  actions.append(cancelButton, unavailable);
  return actions;
}

function openCancellationDialog(booking, trigger, { bookingsApi, token, refresh }) {
  const dialog = element("dialog", "booking-cancel-dialog");
  dialog.setAttribute("aria-labelledby", `booking-cancel-title-${booking.id}`);
  const heading = element("h2", "", "Cancel this booking?");
  heading.id = `booking-cancel-title-${booking.id}`;
  const facts = element("dl", "detail-facts booking-cancel-dialog__facts");
  for (const [label, value] of [
    ["Booking reference", booking.booking_reference],
    ["Tour", booking.tour_plan_title],
    ["Departure", formatDeparture(booking)],
    ["Participants", booking.participant_count],
  ]) {
    facts.append(element("dt", "", label), element("dd", "", String(value)));
  }
  const note = element(
    "p",
    "muted-copy",
    "Confirming will cancel this booking and restore its seats on the schedule.",
  );
  const actions = element("div", "booking-cancel-dialog__actions");
  const keepButton = element("button", "button button--secondary", "Keep Booking");
  keepButton.type = "button";
  const confirmButton = element("button", "button button--danger", "Confirm Cancellation");
  confirmButton.type = "button";
  actions.append(keepButton, confirmButton);
  dialog.append(heading, facts, note, actions);

  let requestPending = false;
  function setPending(pending) {
    requestPending = pending;
    keepButton.disabled = pending;
    confirmButton.disabled = pending;
    confirmButton.textContent = pending ? "Cancelling…" : "Confirm Cancellation";
    dialog.setAttribute("aria-busy", pending ? "true" : "false");
  }

  dialog.addEventListener("cancel", (event) => {
    if (requestPending) {
      event.preventDefault();
    }
  });
  dialog.addEventListener("close", () => {
    dialog.remove();
    if (trigger.isConnected) {
      trigger.focus();
    }
  });
  keepButton.addEventListener("click", () => dialog.close());
  confirmButton.addEventListener("click", async () => {
    if (requestPending) {
      return;
    }
    setPending(true);
    try {
      const result = await bookingsApi.cancelBooking(booking.id, token);
      dialog.close();
      showBookingToast("Booking cancelled. Seats have been restored.", "success");
      await refresh(result.booking ?? { ...booking, status: "Cancelled" });
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        if (error.message.includes("24 hours before departure")) {
          dialog.close();
          showBookingToast(error.message, "error");
          await refresh();
        } else {
          const message = error.message.toLowerCase().includes("conflicting booking already exists")
            ? "This booking cannot be cancelled because a previous booking for this schedule was already cancelled. Your current booking is still confirmed, and no changes were made."
            : "This booking could not be cancelled because a conflict occurred. Your booking is still confirmed, and no changes were made. Please try again later.";
          showBookingToast(
            message,
            "error",
          );
        }
      } else if (error instanceof ApiError && [400, 422].includes(error.status)) {
        showBookingToast(error.message, "error");
        await refresh();
      } else if (error instanceof ApiError && error.status === 401) {
        showBookingToast("Your session has expired. Sign in again before cancelling this booking.", "error");
      } else if (error instanceof ApiError && error.status === 403) {
        showBookingToast("You are not permitted to cancel this booking. Contact support if you believe this is an error.", "error");
      } else if (error instanceof ApiError && error.status === 404) {
        showBookingToast("This booking could not be found. Refresh the page or return to My Bookings.", "error");
      } else if (error instanceof ApiError && error.code === "NETWORK_ERROR") {
        showBookingToast("The service could not be reached. Check your connection and try again.", "error");
      } else {
        if (!(error instanceof ApiError)) {
          console.error("Unexpected error while cancelling a booking.", error);
        }
        showBookingToast(
          error instanceof ApiError
            ? error.message
            : "The booking could not be cancelled. Please try again.",
          "error",
        );
      }
    } finally {
      if (dialog.isConnected) {
        setPending(false);
      }
    }
  });

  document.body.append(dialog);
  dialog.showModal();
  keepButton.focus();
}

async function findRebookContext(booking, discoveryApi, token) {
  const pageSize = 100;
  let page = 1;
  let total = Number.POSITIVE_INFINITY;
  let matchingTour = null;

  while ((page - 1) * pageSize < total) {
    const result = await discoveryApi.getTours({
      keyword: booking.tour_plan_title,
      page,
      limit: pageSize,
    }, token);
    total = result.pagination.total;

    for (const tour of result.items) {
      if (tour.title !== booking.tour_plan_title) {
        continue;
      }
      matchingTour = tour;
      const { schedules } = await discoveryApi.getTourSchedules(tour.id, token);
      const schedule = schedules.find(
        (item) => Number(item.id) === Number(booking.schedule_id),
      );
      if (schedule !== undefined) {
        return { tour, schedule };
      }
    }
    page += 1;
  }

  return matchingTour === null ? null : { tour: matchingTour, schedule: null };
}

function rebookUnavailableReason(context, booking) {
  if (context === null || context.tour === null) {
    return "This tour is no longer published and cannot be rebooked.";
  }
  if (context.schedule === null) {
    return "This schedule is no longer available for booking.";
  }
  const departure = dateTimeTimestamp(context.schedule.start_datetime);
  if (departure === null || departure <= Date.now()) {
    return "This schedule has already departed.";
  }
  const seats = Number(context.schedule.available_seats);
  const required = Number(booking.participant_count);
  if (seats < required) {
    return `Only ${seats} seat${seats === 1 ? "" : "s"} remain; ${required} are needed for this group.`;
  }
  return null;
}

function appendScheduleFacts(facts, booking, context) {
  const schedule = context?.schedule;
  const tour = context?.tour;
  for (const [label, value] of [
    ["Tour", tour?.title ?? booking.tour_plan_title],
    ["Departure", schedule === null || schedule === undefined
      ? formatDeparture(booking)
      : formatDeparture(schedule)],
    ["Remaining seats", schedule?.available_seats ?? "Unavailable"],
    ["Price per participant", tour === null || tour === undefined
      ? "Unavailable"
      : `${tour.currency} ${tour.price}`],
  ]) {
    facts.append(element("dt", "", label), element("dd", "", String(value)));
  }
}

function openRebookDialog(
  booking,
  context,
  { bookingsApi, token, refresh, navigateToBooking },
) {
  const { schedule, tour } = context;
  const dialog = element("dialog", "booking-rebook-dialog");
  const heading = element("h2", "", "Rebook this tour?");
  heading.id = `booking-rebook-title-${booking.id}`;
  dialog.setAttribute("aria-labelledby", heading.id);

  const facts = element("dl", "detail-facts booking-rebook-dialog__facts");
  appendScheduleFacts(facts, booking, context);
  const warning = element(
    "p",
    "booking-rebook-warning",
    "You can book this tour again. If your plans change, contact the tour team. Online cancellation may not be available.",
  );

  const form = element("form", "booking-rebook-form");
  const participantCountField = element("div", "form-field");
  const participantCountId = `rebook-participant-count-${booking.id}`;
  const participantCountLabel = element("label", "", "Number of participants");
  participantCountLabel.htmlFor = participantCountId;
  const participantCountInput = element("input", "form-control");
  participantCountInput.id = participantCountId;
  participantCountInput.name = "participant_count";
  participantCountInput.type = "number";
  participantCountInput.min = "1";
  participantCountInput.max = String(schedule.available_seats);
  participantCountInput.step = "1";
  participantCountInput.value = String(booking.participant_count);
  participantCountInput.required = true;
  participantCountField.append(participantCountLabel, participantCountInput);

  const participantNamesField = element("div", "form-field");
  const participantNamesId = `rebook-participant-names-${booking.id}`;
  const participantNamesLabel = element("label", "", "Participant names");
  participantNamesLabel.htmlFor = participantNamesId;
  const participantNamesInput = element("textarea", "form-control");
  participantNamesInput.id = participantNamesId;
  participantNamesInput.name = "participant_names";
  participantNamesInput.rows = 4;
  participantNamesInput.value = booking.participant_names.join("\n");
  participantNamesInput.required = true;
  const participantNamesHint = element(
    "p",
    "form-hint",
    "Enter one name per participant, in the same order as the participant count.",
  );
  participantNamesHint.id = `${participantNamesId}-hint`;
  participantNamesInput.setAttribute("aria-describedby", participantNamesHint.id);
  participantNamesField.append(
    participantNamesLabel,
    participantNamesInput,
    participantNamesHint,
  );

  const contactPhoneField = element("div", "form-field");
  const contactPhoneId = `rebook-contact-phone-${booking.id}`;
  const contactPhoneLabel = element("label", "", "Contact phone");
  contactPhoneLabel.htmlFor = contactPhoneId;
  const contactPhoneInput = element("input", "form-control");
  contactPhoneInput.id = contactPhoneId;
  contactPhoneInput.name = "contact_phone";
  contactPhoneInput.type = "tel";
  contactPhoneInput.autocomplete = "tel";
  contactPhoneInput.maxLength = 50;
  contactPhoneInput.value = booking.contact_phone;
  contactPhoneInput.required = true;
  contactPhoneField.append(contactPhoneLabel, contactPhoneInput);

  const feedback = element("p", "booking-rebook-feedback");
  feedback.setAttribute("role", "alert");
  feedback.setAttribute("aria-live", "assertive");
  const actions = element("div", "booking-rebook-dialog__actions");
  const closeButton = element("button", "button button--secondary", "Not Now");
  closeButton.type = "button";
  const submitButton = element("button", "button button--primary", "Confirm Rebooking");
  submitButton.type = "submit";
  actions.append(closeButton, submitButton);
  form.append(
    participantCountField,
    participantNamesField,
    contactPhoneField,
    feedback,
    actions,
  );
  dialog.append(heading, facts, warning, form);

  let requestPending = false;
  function setPending(pending) {
    requestPending = pending;
    for (const control of form.elements) {
      control.disabled = pending;
    }
    submitButton.textContent = pending ? "Rebooking…" : "Confirm Rebooking";
    dialog.setAttribute("aria-busy", pending ? "true" : "false");
  }

  dialog.addEventListener("cancel", (event) => {
    if (requestPending) {
      event.preventDefault();
    }
  });
  dialog.addEventListener("close", () => dialog.remove());
  closeButton.addEventListener("click", () => dialog.close());
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (requestPending || !form.reportValidity()) {
      return;
    }

    const participantCount = Number(participantCountInput.value);
    const participantNames = participantNamesInput.value
      .split(/\r?\n/)
      .map((name) => name.trim());
    if (
      !Number.isSafeInteger(participantCount)
      || participantCount < 1
      || participantCount > Number(schedule.available_seats)
      || participantNames.length !== participantCount
      || participantNames.some((name) => name === "")
      || contactPhoneInput.value.trim().length > 50
    ) {
      feedback.textContent = "Enter one non-empty name for each participant and a valid contact phone; the count cannot exceed the remaining seats.";
      return;
    }

    setPending(true);
    feedback.textContent = "";
    try {
      const { booking: newBooking } = await bookingsApi.createBooking({
        schedule_id: Number(schedule.id),
        participant_count: participantCount,
        participant_names: participantNames,
        contact_phone: contactPhoneInput.value.trim(),
      }, token);
      dialog.close();
      showBookingToast(
        `Rebooking confirmed. Reference: ${newBooking.booking_reference}.`,
        "success",
      );
      navigateToBooking(newBooking.id);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) {
        showBookingToast(
          `This schedule could not be rebooked because of a booking or capacity conflict. No new booking was created. Service message: ${error.message}`,
          "error",
        );
        await refresh();
      } else if (error instanceof ApiError && [400, 422].includes(error.status)) {
        showBookingToast(error.message, "error");
      } else if (error instanceof ApiError && error.status === 401) {
        showBookingToast(`Your session has expired. Sign in again before rebooking. Service message: ${error.message}`, "error");
      } else if (error instanceof ApiError && error.status === 403) {
        showBookingToast(`You are not permitted to rebook this tour. Service message: ${error.message}`, "error");
      } else if (error instanceof ApiError && error.status === 404) {
        showBookingToast(`This tour or schedule could not be found. Service message: ${error.message}`, "error");
      } else if (error instanceof ApiError && error.code === "NETWORK_ERROR") {
        showBookingToast("The service could not be reached. Check your connection and try again.", "error");
      } else {
        if (!(error instanceof ApiError)) {
          console.error("Unexpected error while rebooking a tour.", error);
        }
        showBookingToast(
          error instanceof ApiError
            ? error.message
            : "The tour could not be rebooked. Please try again.",
          "error",
        );
      }
    } finally {
      if (dialog.isConnected) {
        setPending(false);
      }
    }
  });

  document.body.append(dialog);
  dialog.showModal();
  participantCountInput.focus();
}

function renderRebookPanel(
  container,
  booking,
  state,
  { bookingsApi, discoveryApi, token, refresh, navigateToBooking },
) {
  const panel = element("section", "booking-rebook-panel");
  panel.append(element("h2", "", "Rebook this tour"));
  const facts = element("dl", "detail-facts");
  appendScheduleFacts(facts, booking, state.context);
  panel.append(facts);

  let reason = state.status === "error"
    ? `Schedule availability could not be refreshed. ${state.error.message}`
    : state.status === "loading"
      ? "Refreshing schedule availability…"
      : rebookUnavailableReason(state.context, booking);
  const button = element("button", "button button--primary", "Rebook Tour");
  button.type = "button";
  button.disabled = reason !== null;
  const hintClass = state.status === "loading"
    ? "booking-rebook-hint booking-rebook-hint--loading"
    : "booking-rebook-hint";
  const hint = element("p", hintClass, reason ?? "");
  hint.id = `booking-rebook-hint-${booking.id}`;
  button.setAttribute("aria-describedby", hint.id);
  if (reason === null) {
    button.addEventListener("click", () => openRebookDialog(booking, state.context, {
      bookingsApi,
      token,
      refresh,
      navigateToBooking,
    }));
  }
  panel.append(button, hint);

  if (state.status === "error") {
    const retryButton = element("button", "button button--secondary", "Retry availability check");
    retryButton.type = "button";
    retryButton.addEventListener("click", () => void refresh());
    panel.append(retryButton);
  }
  container.replaceChildren(panel);
}

function renderBookingCard(booking, cancellation) {
  const card = element("article", "discovery-card booking-card");
  const content = element("div", "discovery-card__content");
  const heading = element("h2");
  const link = element("a", "", booking.tour_plan_title);
  link.href = `#booking/${encodeURIComponent(String(booking.id))}`;
  heading.append(link);
  const facts = element("dl", "detail-facts");
  for (const [label, value] of [
    ["Booking reference", booking.booking_reference],
    ["Departure", booking.start_datetime],
    ["Participants", booking.participant_count],
    ["Total", `${booking.currency} ${booking.total_price}`],
  ]) {
    facts.append(
      element("dt", "", label),
      element("dd", "", String(value)),
    );
  }
  const statusValue = element("dd");
  statusValue.append(renderBookingStatus(booking.status));
  facts.append(element("dt", "", "Status"), statusValue);
  content.append(heading, facts);
  if (booking.status === "Confirmed") {
    content.append(createCancellationAction(booking, cancellation));
  }
  card.append(content);
  return card;
}

export function mountBookingsPage(root, { bookingsApi, token, pageNumber, navigate }) {
  const page = createPage(
    root,
    "My bookings",
    "View bookings created by your signed-in Customer account.",
  );
  const status = element("div", "result-status");
  const results = element("div", "discovery-grid");
  page.append(status, results);

  async function load(currentPage) {
    renderLoading(status, "Loading your bookings…");
    results.replaceChildren();
    for (const pagination of page.querySelectorAll(".pagination")) {
      pagination.remove();
    }

    let result;
    try {
      result = await bookingsApi.listBookings({ page: currentPage, limit: 20 }, token);
    } catch (error) {
      if (root.isConnected) {
        renderRequestError(status, error, () => void load(currentPage));
      }
      return;
    }
    if (!root.isConnected) {
      return;
    }

    status.replaceChildren();
    if (result.items.length === 0) {
      renderEmptyState(status, "You do not have any bookings on this page.");
      const toursLink = element("a", "text-link", "Browse published tours");
      toursLink.href = "#tours";
      status.append(toursLink);
    } else {
      renderEmptyState(
        status,
        `${result.pagination.total} ${result.pagination.total === 1 ? "booking" : "bookings"} found.`,
      );
      results.replaceChildren(...result.items.map((booking) => renderBookingCard(booking, {
        bookingsApi,
        token,
        refresh: () => load(currentPage),
      })));
    }

    const pagination = createPagination({
      ...result.pagination,
      onPage: navigate,
    });
    if (pagination !== null) {
      page.append(pagination);
    }
  }

  void load(pageNumber);
}

function addDefinitionItem(list, label, value) {
  if (value === null || value === undefined || String(value).trim() === "") {
    return;
  }
  list.append(element("dt", "", label), element("dd", "", String(value)));
}

export function mountBookingDetailPage(root, {
  bookingsApi,
  discoveryApi,
  token,
  id,
  navigateToBooking,
}) {
  const page = createPage(
    root,
    "Booking details",
    "Details for a booking belonging to your signed-in Customer account.",
    "#bookings",
  );
  const content = element("div", "detail-content");
  page.append(content);

  let loadGeneration = 0;
  async function load(bookingFromCancellation) {
    const generation = ++loadGeneration;
    renderLoading(content, "Loading booking details…");
    let booking;
    try {
      booking = bookingFromCancellation?.status === "Cancelled"
        && Number(bookingFromCancellation.id) === Number(id)
        ? bookingFromCancellation
        : (await bookingsApi.getBooking(id, token)).booking;
    } catch (error) {
      if (root.isConnected) {
        renderRequestError(content, error, () => void load());
      }
      return;
    }
    if (!root.isConnected) {
      return;
    }

    const detail = element("article", "detail-card");
    detail.append(
      element("h2", "", booking.tour_plan_title),
      element("p", "eyebrow", `Booking reference: ${booking.booking_reference}`),
    );
    const facts = element("dl", "detail-facts");
    for (const [label, value] of [
      ["Departure", booking.start_datetime],
      ["End", booking.end_datetime],
      ["Meeting point", booking.meeting_point],
      ["Participants", booking.participant_count],
      ["Contact phone", booking.contact_phone],
      ["Total", `${booking.currency} ${booking.total_price}`],
    ]) {
      addDefinitionItem(facts, label, value);
    }
    const statusTerm = element("dt", "", "Status");
    const statusValue = element("dd");
    statusValue.append(renderBookingStatus(booking.status));
    facts.append(statusTerm, statusValue);
    detail.append(facts);
    if (booking.status === "Confirmed") {
      detail.append(createCancellationAction(booking, {
        bookingsApi,
        token,
        refresh: load,
      }));
    }

    const sections = [detail];
    let rebookPanel = null;
    if (booking.status === "Cancelled") {
      detail.append(element(
        "p",
        "booking-cancelled-notice",
        "This booking has been cancelled. The participant seats have been restored to the schedule.",
      ));
      rebookPanel = element("div", "booking-rebook-slot");
      renderRebookPanel(rebookPanel, booking, {
        status: "loading",
        context: null,
      }, {
        bookingsApi,
        discoveryApi,
        token,
        refresh: load,
        navigateToBooking,
      });
      sections.push(rebookPanel);
    }

    const participants = element("section", "detail-section");
    participants.append(element("h2", "", "Participants"));
    const names = element("ol", "itinerary-list");
    for (const name of booking.participant_names) {
      names.append(element("li", "", name));
    }
    participants.append(names);
    sections.push(participants);
    content.replaceChildren(...sections);

    if (rebookPanel !== null) {
      let state;
      try {
        state = {
          status: "ready",
          context: await findRebookContext(booking, discoveryApi, token),
        };
      } catch (error) {
        state = { status: "error", context: null, error };
      }
      if (root.isConnected && generation === loadGeneration) {
        renderRebookPanel(rebookPanel, booking, state, {
          bookingsApi,
          discoveryApi,
          token,
          refresh: load,
          navigateToBooking,
        });
      }
    }
  }

  void load();
}
