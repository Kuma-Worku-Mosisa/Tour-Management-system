const FEATURE_ICONS = Object.freeze({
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
});

function createElement(document, tagName, className = "", text) {
  const element = document.createElement(tagName);
  if (className !== "") {
    element.className = className;
  }
  if (text !== undefined) {
    element.textContent = text;
  }
  return element;
}

function createIcon(document, name) {
  const shapes = FEATURE_ICONS[name];
  if (shapes === undefined) {
    throw new TypeError(`Unsupported home page icon: ${name}`);
  }
  const namespace = "http://www.w3.org/2000/svg";
  const icon = document.createElementNS(namespace, "svg");
  icon.classList.add("home-feature__icon");
  icon.setAttribute("viewBox", "0 0 24 24");
  icon.setAttribute("fill", "none");
  icon.setAttribute("stroke", "currentColor");
  icon.setAttribute("stroke-width", "1.8");
  icon.setAttribute("stroke-linecap", "round");
  icon.setAttribute("stroke-linejoin", "round");
  icon.setAttribute("aria-hidden", "true");
  icon.setAttribute("focusable", "false");
  for (const [shapeName, attributes] of shapes) {
    const shape = document.createElementNS(namespace, shapeName);
    for (const [attribute, value] of Object.entries(attributes)) {
      shape.setAttribute(attribute, value);
    }
    icon.append(shape);
  }
  return icon;
}

function createHeroIllustration(document) {
  const namespace = "http://www.w3.org/2000/svg";
  const illustration = document.createElementNS(namespace, "svg");
  illustration.classList.add("home-hero__illustration");
  illustration.setAttribute("viewBox", "0 0 640 480");
  illustration.setAttribute("role", "img");
  illustration.setAttribute("aria-labelledby", "home-art-title home-art-description");

  const title = document.createElementNS(namespace, "title");
  title.id = "home-art-title";
  title.textContent = "Abstract travel illustration";
  const description = document.createElementNS(namespace, "desc");
  description.id = "home-art-description";
  description.textContent = "A stylized winding path between layered hills; it does not depict a specific destination.";

  const shapes = [
    ["rect", { width: "640", height: "480", rx: "32", fill: "var(--color-primary-soft)" }],
    ["circle", { cx: "472", cy: "112", r: "48", fill: "var(--color-accent-soft)" }],
    ["path", { d: "M0 265C97 205 171 228 253 279c82 50 151 43 232-13 59-41 111-47 155-37v251H0V265Z", fill: "var(--color-border)" }],
    ["path", { d: "M0 330c109-81 209-64 300-5 87 57 202 63 340-34v189H0V330Z", fill: "var(--color-primary)" }],
    ["path", { d: "M0 399c118-54 205-38 289 8 103 56 216 29 351-48v91H0v-51Z", fill: "var(--color-primary-strong)" }],
    ["path", { d: "M153 480c16-55 42-91 81-113 35-20 41-54 16-82m-12 82c32 1 57 16 73 43", fill: "none", stroke: "var(--color-surface)", "stroke-width": "13", "stroke-linecap": "round", "stroke-dasharray": "1 1" }],
    ["circle", { cx: "250", cy: "282", r: "10", fill: "var(--color-accent)", stroke: "var(--color-surface)", "stroke-width": "5" }],
  ];

  illustration.append(title, description);
  for (const [shapeName, attributes] of shapes) {
    const shape = document.createElementNS(namespace, shapeName);
    for (const [attribute, value] of Object.entries(attributes)) {
      shape.setAttribute(attribute, value);
    }
    illustration.append(shape);
  }
  return illustration;
}

function createFeature(document, { icon, title, description }) {
  const feature = createElement(document, "article", "home-feature");
  const iconFrame = createElement(document, "span", "home-feature__icon-frame");
  iconFrame.append(createIcon(document, icon));
  feature.append(
    iconFrame,
    createElement(document, "h3", "", title),
    createElement(document, "p", "", description),
  );
  return feature;
}

export function mountPublicHome(root) {
  if (!(root instanceof Element)) {
    throw new TypeError("Home page root must be a DOM element.");
  }

  const document = root.ownerDocument;
  const page = createElement(document, "div", "home-page");

  const hero = createElement(document, "section", "home-hero");
  hero.setAttribute("aria-labelledby", "home-hero-title");
  const heroCopy = createElement(document, "div", "home-hero__copy");
  heroCopy.append(
    createElement(document, "p", "eyebrow", "Group 9 Tour Management"),
    createElement(document, "h1", "", "Discover Places. Experience More."),
    createElement(
      document,
      "p",
      "home-hero__description",
      "Explore tourism opportunities and manage your travel experience through one convenient platform.",
    ),
  );
  heroCopy.querySelector("h1").id = "home-hero-title";
  heroCopy.querySelector("h1").tabIndex = -1;

  const heroActions = createElement(document, "div", "home-hero__actions");
  const exploreLink = createElement(document, "a", "button button--primary", "Explore Tours");
  exploreLink.href = "#tours";
  const signInLink = createElement(document, "a", "button button--secondary", "Sign in");
  signInLink.href = "#login";
  heroActions.append(exploreLink, signInLink);
  heroCopy.append(
    heroActions,
    createElement(document, "p", "home-hero__access-note", "Sign in to browse tours and schedules."),
  );

  const heroVisual = createElement(document, "div", "home-hero__visual");
  heroVisual.append(createHeroIllustration(document));
  hero.append(heroCopy, heroVisual);

  const introduction = createElement(document, "section", "home-introduction");
  introduction.setAttribute("aria-labelledby", "home-introduction-title");
  introduction.append(
    createElement(document, "p", "eyebrow", "Welcome"),
    createElement(document, "h2", "", "Travel planning, brought together"),
    createElement(
      document,
      "p",
      "home-section-copy",
      "Group 9 Tour Management brings destination discovery, tour schedules, and travel management into one connected experience. Sign in to explore the services available to your account.",
    ),
  );
  introduction.querySelector("h2").id = "home-introduction-title";

  const featuresSection = createElement(document, "section", "home-features");
  featuresSection.setAttribute("aria-labelledby", "home-features-title");
  const featuresHeading = createElement(document, "header", "home-section-heading");
  featuresHeading.append(
    createElement(document, "p", "eyebrow", "What you can do"),
    createElement(document, "h2", "", "One platform, useful tools"),
  );
  featuresHeading.querySelector("h2").id = "home-features-title";
  const features = createElement(document, "div", "home-feature-grid");
  features.append(
    createFeature(document, {
      icon: "compass",
      title: "Explore",
      description: "Discover available places and published tours, then review their itineraries.",
    }),
    createFeature(document, {
      icon: "ticket",
      title: "Book",
      description: "Review available schedules and submit a tour booking from your account.",
    }),
    createFeature(document, {
      icon: "map",
      title: "Manage",
      description: "Manage tour plans, schedules, and participants with role-appropriate access.",
    }),
  );
  featuresSection.append(featuresHeading, features);

  const gettingStarted = createElement(document, "section", "home-getting-started");
  gettingStarted.setAttribute("aria-labelledby", "home-getting-started-title");
  const gettingStartedCopy = createElement(document, "div", "home-getting-started__copy");
  gettingStartedCopy.append(
    createElement(document, "p", "eyebrow", "Getting started"),
    createElement(document, "h2", "", "Start with the account that fits"),
    createElement(
      document,
      "p",
      "home-section-copy",
      "Register as a Tourist to explore and book tours, or as a Manager to work with your tour plans and schedules. Registration and sign in are separate steps.",
    ),
  );
  gettingStartedCopy.querySelector("h2").id = "home-getting-started-title";
  const gettingStartedActions = createElement(document, "div", "home-getting-started__actions");
  const registerLink = createElement(document, "a", "button button--primary", "Create an account");
  registerLink.href = "#register";
  const gettingStartedSignIn = createElement(document, "a", "button button--secondary", "Sign in");
  gettingStartedSignIn.href = "#login";
  gettingStartedActions.append(registerLink, gettingStartedSignIn);
  gettingStarted.append(gettingStartedCopy, gettingStartedActions);

  page.append(hero, introduction, featuresSection, gettingStarted);
  root.replaceChildren(page);
}
