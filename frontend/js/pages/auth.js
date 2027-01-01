import { ApiError } from "../api/client.js";
import { renderFeedback, renderLoading } from "../components/feedback.js";
import {
  normalizeEmail,
  normalizePhone,
  validateLogin,
  validateRegistration,
} from "../auth/validation.js";

function createElement(document, tag, { className, id, text, attributes = {} } = {}) {
  const element = document.createElement(tag);
  if (className) {
    element.className = className;
  }
  if (id) {
    element.id = id;
  }
  if (text !== undefined) {
    element.textContent = text;
  }
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, value);
  }
  return element;
}

function createField(document, parent, {
  prefix,
  name,
  label,
  type = "text",
  autocomplete,
  maxLength,
  min,
  max,
  step,
  placeholder,
  hint,
  phonePrefix,
  visibilityToggle = false,
  multiline = false,
}) {
  const field = createElement(document, "div", { className: "form-field" });
  const inputId = `${prefix}-${name.replaceAll("_", "-")}`;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const labelElement = createElement(document, "label", {
    text: label,
    attributes: { for: inputId },
  });
  const input = createElement(document, multiline ? "textarea" : "input", {
    id: inputId,
    className: "form-control",
  });

  input.name = name;
  if (placeholder) {
    input.placeholder = placeholder;
  }
  if (!multiline) {
    input.type = type;
  }
  input.required = true;
  if (autocomplete) {
    input.autocomplete = autocomplete;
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
  if (type === "number") {
    input.inputMode = "numeric";
  }

  let visibilityButton = null;
  if (visibilityToggle) {
    visibilityButton = createElement(document, "button", {
      className: "button button--secondary password-visibility-toggle",
      text: "Show",
      attributes: {
        type: "button",
        "aria-label": `Show ${label.toLowerCase()}`,
        "aria-controls": inputId,
      },
    });
    visibilityButton.addEventListener("click", () => {
      const visible = input.type === "password";
      input.type = visible ? "text" : "password";
      visibilityButton.textContent = visible ? "Hide" : "Show";
      visibilityButton.setAttribute(
        "aria-label",
        `${visible ? "Hide" : "Show"} ${label.toLowerCase()}`,
      );
    });
  }

  const control = phonePrefix || visibilityButton
    ? createElement(document, "div", {
      className: phonePrefix ? "phone-prefix-control" : "password-control",
    })
    : null;
  if (phonePrefix) {
    control.append(
      createElement(document, "span", {
        className: "phone-prefix",
        text: phonePrefix,
        attributes: { "aria-label": "+251 country prefix" },
      }),
    );
  }
  if (control !== null) {
    control.append(input);
    if (visibilityButton !== null) {
      control.append(visibilityButton);
    }
  }

  const describedBy = [];
  if (hint) {
    const hintElement = createElement(document, "p", {
      id: hintId,
      className: "form-hint",
      text: hint,
    });
    field.append(labelElement, control ?? input, hintElement);
    describedBy.push(hintId);
  } else {
    field.append(labelElement, control ?? input);
  }

  const errorElement = createElement(document, "p", {
    id: errorId,
    className: "field-error",
    attributes: { role: "alert", "aria-live": "polite" },
  });
  errorElement.hidden = true;
  field.append(errorElement);
  input.setAttribute("aria-describedby", describedBy.join(" "));
  parent.append(field);

  return { name, input, errorElement };
}

function createFormHeader(document, root, title, description) {
  const section = createElement(document, "section", {
    className: "auth-panel",
    attributes: { "aria-labelledby": "auth-page-title" },
  });
  section.append(
    createElement(document, "p", { className: "eyebrow", text: "Account access" }),
    createElement(document, "h1", {
      id: "auth-page-title",
      text: title,
      attributes: { tabindex: "-1" },
    }),
    createElement(document, "p", { className: "auth-intro", text: description }),
  );
  const feedback = createElement(document, "div", {
    className: "auth-feedback",
    attributes: { "aria-busy": "false" },
  });
  section.append(feedback);
  root.replaceChildren(section);
  return { section, feedback };
}

function createAuthLink(document, href, label) {
  const link = createElement(document, "a", {
    className: "auth-link",
    text: label,
    attributes: { href },
  });
  return link;
}

function setFieldErrors(fields, errors) {
  for (const field of fields) {
    const message = errors[field.name];
    if (message) {
      field.input.setAttribute("aria-invalid", "true");
      field.errorElement.textContent = message;
      field.errorElement.hidden = false;
      const ids = (field.input.getAttribute("aria-describedby") || "").split(/\s+/).filter(Boolean);
      if (!ids.includes(field.errorElement.id)) {
        ids.push(field.errorElement.id);
      }
      field.input.setAttribute("aria-describedby", ids.join(" "));
    } else {
      field.input.removeAttribute("aria-invalid");
      field.errorElement.textContent = "";
      field.errorElement.hidden = true;
      const ids = (field.input.getAttribute("aria-describedby") || "")
        .split(/\s+/)
        .filter((id) => id && id !== field.errorElement.id);
      if (ids.length > 0) {
        field.input.setAttribute("aria-describedby", ids.join(" "));
      } else {
        field.input.removeAttribute("aria-describedby");
      }
    }
  }
}

function focusFirstError(fields, errors) {
  const first = fields.find((field) => Object.hasOwn(errors, field.name));
  first?.input.focus();
}

function readValues(fieldset) {
  const values = {};
  for (const control of fieldset.querySelectorAll("input[name], textarea[name]")) {
    values[control.name] = control.value;
  }
  return values;
}

function registrationPayload(values, accountType) {
  const payload = {
    full_name: values.full_name.trim(),
    email: normalizeEmail(values.email),
    password: values.password,
    phone: normalizePhone(values.phone),
  };
  if (accountType === "tourist") {
    payload.country = values.country.trim();
  } else {
    payload.license_number = values.license_number.trim();
    payload.languages = values.languages.trim();
    payload.experience_years = Number(values.experience_years);
    payload.specialization = values.specialization.trim();
    payload.biography = values.biography.trim();
  }
  return payload;
}

function apiErrorMessage(error, operation) {
  if (!(error instanceof ApiError)) {
    throw error;
  }
  if (error.code === "API_CONFIGURATION") {
    return "The Group 9 service is not configured yet. Please try again later.";
  }
  if (error.status === 500) {
    return "The service could not complete this request. Please try again later.";
  }
  if (operation === "login" && error.status === 401) {
    return "Email or password is incorrect.";
  }
  if (error.code === "INVALID_RESPONSE" || error.code === "UNEXPECTED_STATUS") {
    return "The service returned an unexpected response. Please try again.";
  }
  return error.message;
}

function clearPassword(fieldset) {
  for (const password of fieldset.querySelectorAll(
    'input[name="password"], input[name="confirm_password"]',
  )) {
    password.value = "";
  }
}

function renderRegistrationSuccess(root) {
  const { section, feedback } = createFormHeader(
    root.ownerDocument,
    root,
    "Registration complete",
    "Your account has been created. Sign in separately to continue.",
  );
  renderFeedback(feedback, "Registration succeeded. Sign in separately to continue.", "success");
  const actions = createElement(root.ownerDocument, "div", { className: "form-actions" });
  actions.append(createAuthLink(root.ownerDocument, "#login", "Continue to sign in"));
  section.append(actions);
  section.querySelector("h1").focus();
}

function renderLoginSuccess(root, user, persistenceAvailable) {
  const document = root.ownerDocument;
  const { section, feedback } = createFormHeader(
    document,
    root,
    "Sign-in successful",
    `Welcome, ${user.full_name}.`,
  );
  renderFeedback(
    feedback,
    persistenceAvailable
      ? "Your session is saved for this tab and will be validated with the service after a refresh."
      : "You are signed in on this page only. Session storage is unavailable, so refreshing will sign you out.",
    persistenceAvailable ? "success" : "warning",
  );
  const note = createElement(document, "p", {
    className: "muted-copy",
    text: "Protected features are not part of this phase.",
  });
  const actions = createElement(document, "div", { className: "form-actions" });
  actions.append(createAuthLink(document, "#home", "Continue to Home"));
  section.append(note, actions);
  section.querySelector("h1").focus();
}

function createGroup(document, id, legend) {
  const fieldset = createElement(document, "fieldset", {
    id,
    className: "form-fieldset",
  });
  fieldset.append(createElement(document, "legend", { text: legend }));
  return fieldset;
}

function createRegistrationType(document, form) {
  const fieldset = createElement(document, "fieldset", {
    className: "account-type-options",
  });
  fieldset.append(createElement(document, "legend", { text: "Account type" }));
  for (const option of [
    { value: "tourist", id: "registration-type-tourist", label: "Tourist" },
    { value: "guide", id: "registration-type-guide", label: "Manager (Tour Guide)" },
  ]) {
    const label = createElement(document, "label", { className: "account-type-option" });
    const input = createElement(document, "input", {
      id: option.id,
      attributes: { type: "radio", name: "registration_account_type", value: option.value },
    });
    input.required = true;
    if (option.value === "tourist") {
      input.checked = true;
    }
    label.append(input, document.createTextNode(option.label));
    fieldset.append(label);
  }
  form.append(fieldset);
  return fieldset;
}

export function mountRegistrationPage(root, { authApi }) {
  if (!(root instanceof Element) || !authApi || typeof authApi.register !== "function") {
    throw new TypeError("Registration requires a DOM root and authentication API.");
  }

  const document = root.ownerDocument;
  const { section, feedback } = createFormHeader(
    document,
    root,
    "Create an account",
    "Choose Tourist or Manager registration. Admin self-registration is not available.",
  );
  const form = createElement(document, "form", {
    className: "auth-form",
    attributes: { novalidate: "", method: "post" },
  });
  const accountTypeFieldset = createRegistrationType(document, form);
  const touristFieldset = createGroup(document, "tourist-registration-fields", "Tourist details");
  const managerFieldset = createGroup(document, "manager-registration-fields", "Manager (Tour Guide) details");
  const touristFields = [
    createField(document, touristFieldset, {
      prefix: "tourist",
      name: "full_name",
      label: "Full name",
      placeholder: "Enter your full name",
      autocomplete: "name",
      maxLength: 150,
    }),
    createField(document, touristFieldset, {
      prefix: "tourist",
      name: "email",
      label: "Email address",
      type: "email",
      placeholder: "name@example.com",
      autocomplete: "email",
      maxLength: 255,
    }),
    createField(document, touristFieldset, {
      prefix: "tourist",
      name: "password",
      label: "Password",
      type: "password",
      placeholder: "Enter a password",
      autocomplete: "new-password",
      maxLength: 255,
      hint: "Use at least 8 characters, including a letter and a number.",
      visibilityToggle: true,
    }),
    createField(document, touristFieldset, {
      prefix: "tourist",
      name: "confirm_password",
      label: "Re-enter Password",
      type: "password",
      placeholder: "Re-enter your password",
      autocomplete: "new-password",
      maxLength: 255,
      visibilityToggle: true,
    }),
    createField(document, touristFieldset, {
      prefix: "tourist",
      name: "phone",
      label: "Phone",
      type: "tel",
      placeholder: "912345678",
      autocomplete: "tel",
      maxLength: 9,
      phonePrefix: "+251",
    }),
    createField(document, touristFieldset, {
      prefix: "tourist",
      name: "country",
      label: "Country",
      placeholder: "Enter your country",
      autocomplete: "country-name",
      maxLength: 100,
    }),
  ];
  const managerFields = [
    createField(document, managerFieldset, {
      prefix: "manager",
      name: "full_name",
      label: "Full name",
      placeholder: "Enter your full name",
      autocomplete: "name",
      maxLength: 150,
    }),
    createField(document, managerFieldset, {
      prefix: "manager",
      name: "email",
      label: "Email address",
      type: "email",
      placeholder: "name@example.com",
      autocomplete: "email",
      maxLength: 255,
    }),
    createField(document, managerFieldset, {
      prefix: "manager",
      name: "password",
      label: "Password",
      type: "password",
      placeholder: "Enter a password",
      autocomplete: "new-password",
      maxLength: 255,
      hint: "Use at least 8 characters, including a letter and a number.",
      visibilityToggle: true,
    }),
    createField(document, managerFieldset, {
      prefix: "manager",
      name: "confirm_password",
      label: "Re-enter Password",
      type: "password",
      placeholder: "Re-enter your password",
      autocomplete: "new-password",
      maxLength: 255,
      visibilityToggle: true,
    }),
    createField(document, managerFieldset, {
      prefix: "manager",
      name: "phone",
      label: "Phone",
      type: "tel",
      placeholder: "912345678",
      autocomplete: "tel",
      maxLength: 9,
      phonePrefix: "+251",
    }),
    createField(document, managerFieldset, {
      prefix: "manager",
      name: "license_number",
      label: "Guide license number",
      placeholder: "Enter your license number",
      maxLength: 100,
    }),
    createField(document, managerFieldset, {
      prefix: "manager",
      name: "languages",
      label: "Languages",
      placeholder: "Enter languages you speak",
      maxLength: 255,
    }),
    createField(document, managerFieldset, {
      prefix: "manager",
      name: "experience_years",
      label: "Years of experience",
      type: "number",
      placeholder: "Enter years of experience",
      min: 0,
      max: 100,
      step: 1,
      hint: "Enter a whole number from 0 to 100.",
    }),
    createField(document, managerFieldset, {
      prefix: "manager",
      name: "specialization",
      label: "Specialization",
      placeholder: "Enter your specialization",
      maxLength: 255,
    }),
    createField(document, managerFieldset, {
      prefix: "manager",
      name: "biography",
      label: "Biography",
      placeholder: "Write a short professional biography",
      maxLength: 5000,
      multiline: true,
    }),
  ];
  const submitButton = createElement(document, "button", {
    className: "button button--primary",
    text: "Create tourist account",
    attributes: { type: "submit" },
  });
  const actions = createElement(document, "div", { className: "form-actions" });
  actions.append(submitButton);
  const accountLink = createElement(document, "p", {
    className: "auth-alternate",
    text: "Already registered? ",
  });
  accountLink.append(createAuthLink(document, "#login", "Sign in"));
  form.append(touristFieldset, managerFieldset, actions, accountLink);
  section.append(form);

  let pending = false;
  function selectedType() {
    return accountTypeFieldset.querySelector('input[name="registration_account_type"]:checked')?.value;
  }
  function updateGroups() {
    const type = selectedType();
    touristFieldset.hidden = type !== "tourist";
    managerFieldset.hidden = type !== "guide";
    touristFieldset.disabled = pending || type !== "tourist";
    managerFieldset.disabled = pending || type !== "guide";
    submitButton.textContent = type === "guide" ? "Create Manager account" : "Create tourist account";
  }
  accountTypeFieldset.addEventListener("change", () => {
    setFieldErrors(touristFields, {});
    setFieldErrors(managerFields, {});
    updateGroups();
  });
  updateGroups();

  const touchedFields = new WeakMap([
    [touristFieldset, new Set()],
    [managerFieldset, new Set()],
  ]);

  function bindFieldValidation(fields, fieldset) {
    const touched = touchedFields.get(fieldset);
    function revalidate(field) {
      const errors = validateRegistration(readValues(fieldset), selectedType());
      setFieldErrors([field], Object.hasOwn(errors, field.name) ? errors : {});
    }

    for (const field of fields) {
      field.input.addEventListener("blur", () => {
        if (fieldset.hidden || fieldset.disabled) {
          return;
        }
        touched.add(field.name);
        revalidate(field);
        if (field.name === "password" && touched.has("confirm_password")) {
          revalidate(fields.find((candidate) => candidate.name === "confirm_password"));
        }
      });
      field.input.addEventListener("input", () => {
        if (fieldset.hidden || fieldset.disabled) {
          return;
        }
        if (field.name === "confirm_password") {
          touched.add(field.name);
        }
        if (touched.has(field.name) || field.input.getAttribute("aria-invalid") === "true") {
          revalidate(field);
        }
        if (
          field.name === "password"
          && (
            touched.has("confirm_password")
            || readValues(fieldset).confirm_password !== ""
          )
        ) {
          revalidate(fields.find((candidate) => candidate.name === "confirm_password"));
        }
      });
    }
  }
  bindFieldValidation(touristFields, touristFieldset);
  bindFieldValidation(managerFields, managerFieldset);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (pending) {
      return;
    }

    const accountType = selectedType();
    const activeFieldset = accountType === "guide" ? managerFieldset : touristFieldset;
    const activeFields = accountType === "guide" ? managerFields : touristFields;
    const values = readValues(activeFieldset);
    const errors = validateRegistration(values, accountType);
    activeFields.forEach((field) => touchedFields.get(activeFieldset).add(field.name));
    setFieldErrors(activeFields, errors);
    if (Object.keys(errors).length > 0) {
      renderFeedback(feedback, "Please correct the highlighted fields.", "error");
      focusFirstError(activeFields, errors);
      return;
    }

    const payload = registrationPayload(values, accountType);
    pending = true;
    updateGroups();
    accountTypeFieldset.querySelectorAll("input").forEach((input) => {
      input.disabled = true;
    });
    submitButton.disabled = true;
    form.setAttribute("aria-busy", "true");
    renderLoading(feedback, "Creating your account…");
    try {
      await authApi.register(accountType, payload);
      clearPassword(activeFieldset);
      renderRegistrationSuccess(root);
    } catch (error) {
      clearPassword(activeFieldset);
      renderFeedback(feedback, apiErrorMessage(error, "registration"), "error");
    } finally {
      if (form.isConnected) {
        pending = false;
        form.setAttribute("aria-busy", "false");
        accountTypeFieldset.querySelectorAll("input").forEach((input) => {
          input.disabled = false;
        });
        updateGroups();
        submitButton.disabled = false;
      }
    }
  });
}

export function mountLoginPage(root, { authApi, sessionStore, onAuthenticated = () => {} }) {
  if (!(root instanceof Element) || !authApi || typeof authApi.login !== "function") {
    throw new TypeError("Login requires a DOM root and authentication API.");
  }
  if (!sessionStore || typeof sessionStore.setSession !== "function") {
    throw new TypeError("Login requires the existing session store.");
  }
  if (typeof onAuthenticated !== "function") {
    throw new TypeError("The authenticated callback must be a function.");
  }

  const document = root.ownerDocument;
  const { section, feedback } = createFormHeader(
    document,
    root,
    "Sign in",
    "Sign in to your Group 9 Tour Management account.",
  );
  const form = createElement(document, "form", {
    className: "auth-form",
    attributes: { novalidate: "", method: "post" },
  });
  const fieldset = createGroup(document, "login-fields", "Account credentials");
  const fields = [
    createField(document, fieldset, {
      prefix: "login",
      name: "email",
      label: "Email address",
      type: "email",
      placeholder: "name@example.com",
      autocomplete: "username",
      maxLength: 255,
    }),
    createField(document, fieldset, {
      prefix: "login",
      name: "password",
      label: "Password",
      type: "password",
      placeholder: "Enter your password",
      autocomplete: "current-password",
      maxLength: 255,
    }),
  ];
  const submitButton = createElement(document, "button", {
    className: "button button--primary",
    text: "Sign in",
    attributes: { type: "submit" },
  });
  const actions = createElement(document, "div", { className: "form-actions" });
  actions.append(submitButton);
  const accountLink = createElement(document, "p", {
    className: "auth-alternate",
    text: "New to Group 9? ",
  });
  accountLink.append(createAuthLink(document, "#register", "Create an account"));
  form.append(fieldset, actions, accountLink);
  section.append(form);

  let pending = false;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (pending) {
      return;
    }

    const credentials = readValues(fieldset);
    const errors = validateLogin(credentials);
    setFieldErrors(fields, errors);
    if (Object.keys(errors).length > 0) {
      renderFeedback(feedback, "Enter a valid email address and password.", "error");
      focusFirstError(fields, errors);
      return;
    }

    pending = true;
    fieldset.disabled = true;
    submitButton.disabled = true;
    form.setAttribute("aria-busy", "true");
    renderLoading(feedback, "Signing in…");
    try {
      const result = await authApi.login({
        email: credentials.email.trim(),
        password: credentials.password,
      });
      sessionStore.setSession({
        token: result.token,
        expiresAt: result.expiresAt,
        user: result.user,
      });
      clearPassword(fieldset);
      renderLoginSuccess(
        root,
        result.user,
        sessionStore.getPersistenceStatus?.() === "available",
      );
      onAuthenticated();
    } catch (error) {
      clearPassword(fieldset);
      renderFeedback(feedback, apiErrorMessage(error, "login"), "error");
    } finally {
      if (form.isConnected) {
        pending = false;
        fieldset.disabled = false;
        submitButton.disabled = false;
        form.setAttribute("aria-busy", "false");
      }
    }
  });
}
