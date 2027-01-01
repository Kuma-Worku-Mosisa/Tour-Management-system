const FEEDBACK_KINDS = new Set(["info", "success", "warning", "error"]);

export function renderFeedback(container, message, kind = "info") {
  if (!(container instanceof Element)) {
    throw new TypeError("Feedback container must be a DOM element.");
  }
  if (typeof message !== "string" || message.trim() === "") {
    throw new TypeError("Feedback message must be a non-empty string.");
  }
  if (!FEEDBACK_KINDS.has(kind)) {
    throw new TypeError("Feedback kind must be info, success, warning, or error.");
  }

  const paragraph = document.createElement("p");
  paragraph.className = `feedback feedback--${kind}`;
  paragraph.setAttribute("role", kind === "error" ? "alert" : "status");
  paragraph.setAttribute("aria-live", kind === "error" ? "assertive" : "polite");
  paragraph.textContent = message;
  container.setAttribute("aria-busy", "false");
  container.replaceChildren(paragraph);
}

export function renderLoading(container, message = "Loading…") {
  if (!(container instanceof Element)) {
    throw new TypeError("Loading container must be a DOM element.");
  }
  if (typeof message !== "string" || message.trim() === "") {
    throw new TypeError("Loading message must be a non-empty string.");
  }

  const paragraph = document.createElement("p");
  paragraph.className = "state-message state-message--loading";
  paragraph.setAttribute("role", "status");
  paragraph.setAttribute("aria-live", "polite");
  paragraph.textContent = message;
  container.setAttribute("aria-busy", "true");
  container.replaceChildren(paragraph);
}

export function renderEmptyState(container, message) {
  if (!(container instanceof Element)) {
    throw new TypeError("Empty-state container must be a DOM element.");
  }
  if (typeof message !== "string" || message.trim() === "") {
    throw new TypeError("Empty-state message must be a non-empty string.");
  }

  const paragraph = document.createElement("p");
  paragraph.className = "state-message";
  paragraph.setAttribute("role", "status");
  paragraph.textContent = message;
  container.setAttribute("aria-busy", "false");
  container.replaceChildren(paragraph);
}
