const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_LETTER = /[A-Za-z]/;
const PASSWORD_DIGIT = /\d/;
const ENGLISH_LETTERS_AND_SPACES = /^[A-Za-z\s]+$/;

function validateText(values, errors, field, label, min, max) {
  const value = typeof values[field] === "string" ? values[field].trim() : "";
  if (value.length < min) {
    const requiredMessages = {
      full_name: "Please enter your full name.",
      email: "Please enter your email address.",
      country: "Please enter your country.",
      license_number: "Please enter your guide license number.",
      languages: "Please enter the languages you speak.",
      specialization: "Please enter your tour guide specialization.",
      biography: "Please enter your professional biography.",
    };
    errors[field] = requiredMessages[field] ?? `${label} is required.`;
    return;
  }
  if (value.length > max) {
    const lengthMessages = {
      full_name: "Full name cannot exceed 150 characters.",
      country: "Country cannot exceed 100 characters.",
      license_number: "License number cannot exceed 100 characters.",
      languages: "Languages cannot exceed 255 characters.",
      specialization: "Specialization cannot exceed 255 characters.",
      biography: "Biography cannot exceed 5000 characters.",
    };
    errors[field] = lengthMessages[field] ?? `${label} cannot exceed ${max} characters.`;
    return;
  }
  if (["full_name", "country"].includes(field) && !ENGLISH_LETTERS_AND_SPACES.test(value)) {
    errors[field] = field === "full_name"
      ? "Full name can contain only English letters and spaces."
      : "Country can contain only English letters and spaces.";
  }
}

function validateEmail(values, errors) {
  const value = typeof values.email === "string" ? values.email.trim() : "";
  if (value === "") {
    errors.email = "Please enter your email address.";
    return;
  }
  if (value.length > 255) {
    errors.email = "Email address cannot exceed 255 characters.";
    return;
  }
  if (!EMAIL_PATTERN.test(value) || value.includes("..")) {
    errors.email = "Please enter a valid email address.";
  }
}

function validatePassword(values, errors) {
  const password = values.password;
  if (typeof password !== "string" || password.length === 0) {
    errors.password = "Please enter a password.";
    return;
  }
  if (password.length < 8) {
    errors.password = "Password must contain at least 8 characters.";
    return;
  }
  if (password.length > 255) {
    errors.password = "Password cannot exceed 255 characters.";
    return;
  }
  if (!PASSWORD_LETTER.test(password) || !PASSWORD_DIGIT.test(password)) {
    errors.password = "Password must include at least one letter and one number.";
  }
}

function validateConfirmPassword(values, errors) {
  const confirmation = values.confirm_password;
  if (typeof confirmation !== "string" || confirmation.length === 0) {
    errors.confirm_password = "Please re-enter your password.";
  } else if (confirmation !== values.password) {
    errors.confirm_password = "Passwords do not match.";
  }
}

export function normalizeEmail(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

export function normalizePhone(value) {
  if (typeof value !== "string") {
    return "";
  }
  const compact = value.trim().replace(/[ -]/g, "");
  const remainder = compact.startsWith("+251") ? compact.slice(4) : compact;
  return /^\d{9}$/.test(remainder) ? `+251${remainder}` : "";
}

function validatePhone(values, errors) {
  const value = typeof values.phone === "string" ? values.phone.trim() : "";
  if (value === "") {
    errors.phone = "Please enter your phone number.";
    return;
  }
  const compact = value.replace(/[ -]/g, "");
  if (/[A-Za-z]/.test(compact) || /[^+\d]/.test(compact)) {
    errors.phone = "Phone number must contain digits only.";
    return;
  }
  if (compact.startsWith("+251")) {
    const remainder = compact.slice(4);
    if (/^\d{9}$/.test(remainder)) {
      return;
    }
    errors.phone = "Enter exactly 9 digits after +251.";
    return;
  }
  if (!/^\d{9}$/.test(compact)) {
    errors.phone = "Enter exactly 9 digits after +251.";
  }
}

export function validateLogin(values) {
  const errors = {};
  validateEmail(values, errors);
  if (typeof values.password !== "string" || values.password === "") {
    errors.password = "Password is required.";
  }
  return errors;
}

export function validateRegistration(values, accountType) {
  const errors = {};
  if (!["tourist", "guide"].includes(accountType)) {
    errors.account_type = "Choose Tourist or Manager registration.";
    return errors;
  }

  validateText(values, errors, "full_name", "Full name", 1, 150);
  validateEmail(values, errors);
  validatePassword(values, errors);
  validateConfirmPassword(values, errors);
  validatePhone(values, errors);

  if (accountType === "tourist") {
    validateText(values, errors, "country", "Country", 1, 100);
    return errors;
  }

  validateText(values, errors, "license_number", "Guide license number", 1, 100);
  validateText(values, errors, "languages", "Languages", 1, 255);
  validateText(values, errors, "specialization", "Specialization", 1, 255);
  validateText(values, errors, "biography", "Biography", 1, 5000);

  const experience = values.experience_years;
  if (typeof experience !== "string" || experience.trim() === "") {
    errors.experience_years = "Please enter your years of experience.";
  } else {
    const trimmed = experience.trim();
    if (/^-\d+$/.test(trimmed) || (/^\d+$/.test(trimmed) && Number(trimmed) > 100)) {
      errors.experience_years = "Experience must be between 0 and 100 years.";
    } else if (!/^\d+$/.test(trimmed)) {
      errors.experience_years = "Experience must be a whole number.";
    }
  }

  return errors;
}
