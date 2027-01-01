export function isSafeInternalHref(href, baseUrl = globalThis.location?.href) {
  if (
    typeof href !== "string"
    || href.trim() === ""
    || typeof baseUrl !== "string"
    || href.includes("\\")
  ) {
    return false;
  }

  const normalizedHref = href.trim();
  if (normalizedHref.startsWith("//")) {
    return false;
  }

  try {
    const base = new URL(baseUrl);
    const target = new URL(normalizedHref, base);
    return ["http:", "https:"].includes(base.protocol)
      && ["http:", "https:"].includes(target.protocol)
      && target.username === ""
      && target.password === ""
      && target.origin === base.origin;
  } catch {
    return false;
  }
}

export function renderNavigation(container, items, currentHref) {
  if (!(container instanceof Element)) {
    throw new TypeError("Navigation container must be a DOM element.");
  }
  if (!Array.isArray(items)) {
    throw new TypeError("Navigation items must be an array.");
  }

  const nav = document.createElement("nav");
  nav.className = "primary-navigation";
  nav.id = "primary-navigation-menu";
  nav.setAttribute("aria-label", "Primary navigation");
  const list = document.createElement("ul");

  for (const item of items) {
    if (
      item === null
      || typeof item !== "object"
      || typeof item.label !== "string"
      || item.label.trim() === ""
      || (
        item.onActivate === undefined
        && !isSafeInternalHref(item.href, globalThis.location?.href)
      )
      || (
        item.onActivate !== undefined
        && typeof item.onActivate !== "function"
      )
    ) {
      throw new TypeError("Each navigation item needs a label and either a safe link or an action.");
    }

    const listItem = document.createElement("li");
    if (item.onActivate !== undefined) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "navigation-action";
      button.textContent = item.label;
      button.disabled = item.disabled === true;
      button.addEventListener("click", item.onActivate);
      listItem.append(button);
    } else {
      const link = document.createElement("a");
      link.href = item.href;
      link.textContent = item.label;
      if (item.href === currentHref) {
        link.setAttribute("aria-current", "page");
      }
      listItem.append(link);
    }
    list.append(listItem);
  }

  nav.append(list);

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "navigation-toggle";
  toggle.setAttribute("aria-controls", nav.id);
  toggle.setAttribute("aria-expanded", "false");
  toggle.setAttribute("aria-label", "Open navigation menu");
  const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("fill", "none");
  icon.setAttribute("stroke", "currentColor");
  icon.setAttribute("stroke-width", "2");
  icon.setAttribute("stroke-linecap", "round");
  icon.setAttribute("aria-hidden", "true");
  icon.setAttribute("focusable", "false");
  for (const pathData of ["M4 6h16", "M4 12h16", "M4 18h16"]) {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", pathData);
    icon.append(path);
  }
  const toggleText = document.createElement("span");
  toggleText.textContent = "Menu";
  toggle.append(icon, toggleText);

  function closeMenu(restoreFocus = false) {
    container.classList.remove("is-open");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "Open navigation menu");
    if (restoreFocus) {
      toggle.focus();
    }
  }

  toggle.addEventListener("click", () => {
    const opening = !container.classList.contains("is-open");
    if (opening) {
      container.classList.add("is-open");
      toggle.setAttribute("aria-expanded", "true");
      toggle.setAttribute("aria-label", "Close navigation menu");
      nav.querySelector("a[href], button:not(:disabled)")?.focus();
    } else {
      closeMenu(true);
    }
  });
  nav.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && container.classList.contains("is-open")) {
      event.preventDefault();
      closeMenu(true);
    }
  });
  nav.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) {
      return;
    }
    const link = event.target.closest("a[href]");
    if (link !== null) {
      const currentPage = link.getAttribute("aria-current") === "page";
      closeMenu(currentPage);
    }
  });

  container.classList.remove("is-open");
  container.replaceChildren(toggle, nav);
}
