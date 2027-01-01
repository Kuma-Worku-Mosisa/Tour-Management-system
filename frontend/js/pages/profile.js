import { ApiError } from "../api/client.js";
import {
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

function addInput(form, {
  name,
  label,
  type = "text",
  value = "",
  readOnly = false,
  required = false,
  maxLength,
  autocomplete,
  placeholder,
}) {
  const field = element("div", "form-field");
  const inputId = `profile-${name.replace(/_/g, "-")}`;
  const labelNode = element("label", "", label);
  labelNode.htmlFor = inputId;
  const input = element("input", "form-control");
  input.id = inputId;
  input.name = name;
  input.type = type;
  input.value = value ?? "";
  if (placeholder && !readOnly) {
    input.placeholder = placeholder;
  }
  input.readOnly = readOnly;
  input.required = required;
  if (maxLength !== undefined) {
    input.maxLength = maxLength;
  }
  if (autocomplete) {
    input.autocomplete = autocomplete;
  }
  field.append(labelNode, input);
  form.append(field);
  return input;
}

function createPage(root) {
  const page = element("section", "discovery-page");
  page.setAttribute("aria-labelledby", "page-title");
  const header = element("header", "discovery-page__header");
  const back = element("a", "text-link", "Back to Home");
  back.href = "#home";
  const title = element("h1", "", "My profile");
  title.id = "page-title";
  title.tabIndex = -1;
  const description = element("p", "muted-copy", "View and update your own Customer profile. Your email address cannot be changed here.");
  header.append(back, title, description);
  page.append(header);
  root.replaceChildren(page);
  return page;
}

function renderRequestError(container, error, retry) {
  renderFeedback(
    container,
    error instanceof ApiError
      ? error.message
      : "The service could not load or update your profile.",
    "error",
  );
  if (retry) {
    const button = element("button", "button button--secondary", "Retry");
    button.type = "button";
    button.addEventListener("click", retry);
    container.append(button);
  }
}

function validatePassword(password) {
  return password.length >= 8
    && /[A-Za-z]/.test(password)
    && /\d/.test(password);
}

export function mountProfilePage(root, { profileApi, token }) {
  const page = createPage(root);
  const status = element("div", "profile-status");
  page.append(status);

  async function load() {
    renderLoading(status, "Loading your profile…");
    let result;
    try {
      result = await profileApi.getMyProfile(token);
    } catch (error) {
      if (root.isConnected) {
        renderRequestError(status, error, () => void load());
      }
      return;
    }
    if (!root.isConnected) {
      return;
    }

    renderForm(result.user);
  }

  function renderForm(user) {
    const form = element("form", "profile-form");
    const profileFields = element("fieldset", "form-fieldset");
    profileFields.append(element("legend", "", "Profile information"));
    const name = addInput(profileFields, {
      name: "full_name",
      label: "Full name",
      placeholder: "Enter your full name",
      value: user.full_name,
      required: true,
      maxLength: 150,
      autocomplete: "name",
    });
    addInput(profileFields, {
      name: "email",
      label: "Email address (cannot be changed)",
      value: user.email,
      readOnly: true,
      autocomplete: "email",
    });
    const phone = addInput(profileFields, {
      name: "phone",
      label: "Phone",
      placeholder: "Enter your phone number",
      value: user.phone,
      required: true,
      maxLength: 50,
      autocomplete: "tel",
    });
    const country = addInput(profileFields, {
      name: "country",
      label: "Country",
      placeholder: "Enter your country",
      value: user.country,
      required: true,
      maxLength: 100,
      autocomplete: "country-name",
    });

    const passwordFields = element("fieldset", "form-fieldset");
    passwordFields.append(element("legend", "", "Change password (optional)"));
    const currentPassword = addInput(passwordFields, {
      name: "current_password",
      label: "Current password",
      type: "password",
      placeholder: "Enter your current password",
      autocomplete: "current-password",
    });
    const newPassword = addInput(passwordFields, {
      name: "password",
      label: "New password",
      type: "password",
      placeholder: "Enter a new password",
      autocomplete: "new-password",
    });
    const passwordHint = element("p", "form-hint", "Use at least eight characters with a letter and a digit. Enter both password fields to change it.");
    passwordFields.append(passwordHint);

    const feedback = element("div", "profile-feedback");
    const actions = element("div", "form-actions");
    const submit = element("button", "button button--primary", "Save profile changes");
    submit.type = "submit";
    actions.append(submit);
    form.append(profileFields, passwordFields, feedback, actions);
    status.replaceChildren(form);

    let pending = false;
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (pending || !form.reportValidity()) {
        return;
      }

      const fields = {};
      if (name.value.trim() !== user.full_name.trim()) {
        fields.full_name = name.value.trim();
      }
      if (phone.value.trim() !== (user.phone ?? "").trim()) {
        fields.phone = phone.value.trim();
      }
      if (country.value.trim() !== (user.country ?? "").trim()) {
        fields.country = country.value.trim();
      }

      const currentValue = currentPassword.value;
      const newValue = newPassword.value;
      if (currentValue !== "" || newValue !== "") {
        if (currentValue === "" || newValue === "") {
          renderFeedback(feedback, "Enter both your current and new passwords to change your password.", "error");
          return;
        }
        if (!validatePassword(newValue)) {
          renderFeedback(feedback, "New password must contain at least eight characters, a letter, and a digit.", "error");
          return;
        }
        fields.current_password = currentValue;
        fields.password = newValue;
      }

      if (Object.keys(fields).length === 0) {
        renderFeedback(feedback, "There are no profile changes to save.", "info");
        return;
      }

      pending = true;
      submit.disabled = true;
      form.setAttribute("aria-busy", "true");
      renderLoading(feedback, "Saving your profile…");
      try {
        const updated = await profileApi.updateMyProfile(fields, token);
        if (!root.isConnected) {
          return;
        }
        name.value = updated.user.full_name;
        phone.value = updated.user.phone ?? "";
        country.value = updated.user.country ?? "";
        renderFeedback(feedback, "Your profile was updated by the Group 9 service.", "success");
      } catch (error) {
        if (root.isConnected) {
          renderRequestError(feedback, error);
        }
      } finally {
        currentPassword.value = "";
        newPassword.value = "";
        pending = false;
        form.setAttribute("aria-busy", "false");
        submit.disabled = false;
      }
    });
  }

  void load();
}
