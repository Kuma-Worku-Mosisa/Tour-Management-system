import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeEmail,
  normalizePhone,
  validateLogin,
  validateRegistration,
} from "../js/auth/validation.js";

const validTourist = {
  full_name: "Tourist Example",
  email: "tourist@example.test",
  password: "Tourist123",
  confirm_password: "Tourist123",
  phone: "912345678",
  country: "Sri Lanka",
};

const validGuide = {
  full_name: "Guide Example",
  email: "guide@example.test",
  password: "Guide1234",
  confirm_password: "Guide1234",
  phone: "912345678",
  license_number: "LIC-10",
  languages: "English",
  experience_years: "4",
  specialization: "Nature",
  biography: "An experienced guide.",
};

test("accepts valid tourist registration and reports missing, invalid, and over-limit values", () => {
  assert.deepEqual(validateRegistration(validTourist, "tourist"), {});
  assert.deepEqual(
    validateRegistration({
      ...validTourist,
      full_name: " ",
      email: "not-an-email",
      password: "short",
      confirm_password: "short",
      phone: "",
      country: "x".repeat(101),
    }, "tourist"),
    {
      full_name: "Please enter your full name.",
      email: "Please enter a valid email address.",
      password: "Password must contain at least 8 characters.",
      phone: "Please enter your phone number.",
      country: "Country cannot exceed 100 characters.",
    },
  );
});

test("validates all tourist field rules and normalizes email and Ethiopian phone", () => {
  assert.equal(normalizeEmail("  Tourist@Example.Test "), "tourist@example.test");
  assert.equal(normalizePhone("912345678"), "+251912345678");
  assert.equal(normalizePhone("+251 912 345 678"), "+251912345678");

  assert.equal(validateRegistration({ ...validTourist, full_name: "x".repeat(151) }, "tourist").full_name,
    "Full name cannot exceed 150 characters.");
  assert.equal(validateRegistration({ ...validTourist, email: `${"x".repeat(250)}@example.test` }, "tourist").email,
    "Email address cannot exceed 255 characters.");
  assert.equal(validateRegistration({ ...validTourist, password: "1234567" }, "tourist").password,
    "Password must contain at least 8 characters.");
  assert.equal(validateRegistration({ ...validTourist, password: "12345678" }, "tourist").password,
    "Password must include at least one letter and one number.");
  assert.equal(validateRegistration({ ...validTourist, password: "abcdefgh" }, "tourist").password,
    "Password must include at least one letter and one number.");
  assert.equal(validateRegistration({ ...validTourist, password: "x".repeat(256) }, "tourist").password,
    "Password cannot exceed 255 characters.");
  assert.equal(validateRegistration({ ...validTourist, phone: "91234567" }, "tourist").phone,
    "Enter exactly 9 digits after +251.");
  assert.equal(validateRegistration({ ...validTourist, phone: "9123456789" }, "tourist").phone,
    "Enter exactly 9 digits after +251.");
  assert.equal(validateRegistration({ ...validTourist, phone: "91234567A" }, "tourist").phone,
    "Phone number must contain digits only.");
  assert.equal(validateRegistration({ ...validTourist, phone: "+251912345678" }, "tourist").phone,
    undefined);
  assert.equal(validateRegistration({ ...validTourist, country: " " }, "tourist").country,
    "Please enter your country.");
});

test("validates English-letter names and country with whitespace trimming", () => {
  for (const full_name of ["Abebe", "Abebe Kebede", "John Michael Smith", "  Abebe Kebede  "]) {
    assert.equal(validateRegistration({ ...validTourist, full_name }, "tourist").full_name, undefined);
    assert.equal(validateRegistration({ ...validGuide, full_name }, "guide").full_name, undefined);
  }
  for (const full_name of ["Abebe123", "Abebe@Kebede", "Abebe-Kebede", "123456"]) {
    assert.equal(
      validateRegistration({ ...validTourist, full_name }, "tourist").full_name,
      "Full name can contain only English letters and spaces.",
    );
    assert.equal(
      validateRegistration({ ...validGuide, full_name }, "guide").full_name,
      "Full name can contain only English letters and spaces.",
    );
  }
  assert.equal(validateRegistration({ ...validTourist, full_name: " " }, "tourist").full_name,
    "Please enter your full name.");
  assert.equal(validateRegistration({ ...validTourist, full_name: "x".repeat(151) }, "tourist").full_name,
    "Full name cannot exceed 150 characters.");

  for (const country of ["Ethiopia", "United States", "South Africa", "United Kingdom", " Ethiopia "]) {
    assert.equal(validateRegistration({ ...validTourist, country }, "tourist").country, undefined);
  }
  for (const country of ["Ethiopia123", "South-Africa", "United@States", "United.States"]) {
    assert.equal(validateRegistration({ ...validTourist, country }, "tourist").country,
      "Country can contain only English letters and spaces.");
  }
  assert.equal(validateRegistration({ ...validTourist, country: " " }, "tourist").country,
    "Please enter your country.");
  assert.equal(validateRegistration({ ...validTourist, country: "x".repeat(101) }, "tourist").country,
    "Country cannot exceed 100 characters.");
});

test("requires an exact confirmation password and validates changed password values", () => {
  assert.deepEqual(validateRegistration(validTourist, "tourist"), {});
  assert.equal(validateRegistration({ ...validTourist, confirm_password: "" }, "tourist").confirm_password,
    "Please re-enter your password.");
  assert.equal(validateRegistration({ ...validTourist, confirm_password: "tourist123" }, "tourist").confirm_password,
    "Passwords do not match.");
  assert.equal(validateRegistration({ ...validTourist, password: "Tourist456" }, "tourist").confirm_password,
    "Passwords do not match.");
  assert.equal(validateRegistration({ ...validGuide, password: "Guide5678" }, "guide").confirm_password,
    "Passwords do not match.");
});

test("accepts guide experience endpoints and rejects missing professional fields or invalid years", () => {
  assert.deepEqual(
    validateRegistration({ ...validGuide, experience_years: "0" }, "guide"),
    {},
  );
  assert.deepEqual(
    validateRegistration({ ...validGuide, experience_years: "100" }, "guide"),
    {},
  );
  const errors = validateRegistration({
    ...validGuide,
    confirm_password: "",
    license_number: "",
    languages: "",
    specialization: "",
    biography: "",
    experience_years: "3.5",
  }, "guide");
  assert.deepEqual(errors, {
    confirm_password: "Please re-enter your password.",
    license_number: "Please enter your guide license number.",
    languages: "Please enter the languages you speak.",
    specialization: "Please enter your tour guide specialization.",
    biography: "Please enter your professional biography.",
    experience_years: "Experience must be a whole number.",
  });
  assert.equal(validateRegistration({ ...validGuide, experience_years: "-1" }, "guide").experience_years,
    "Experience must be between 0 and 100 years.");
  assert.equal(validateRegistration({ ...validGuide, experience_years: "3.5" }, "guide").experience_years,
    "Experience must be a whole number.");
  assert.equal(validateRegistration({ ...validGuide, experience_years: "101" }, "guide").experience_years,
    "Experience must be between 0 and 100 years.");
  assert.equal(validateRegistration({ ...validGuide, license_number: "x".repeat(101) }, "guide").license_number,
    "License number cannot exceed 100 characters.");
  assert.equal(validateRegistration({ ...validGuide, biography: "x".repeat(5001) }, "guide").biography,
    "Biography cannot exceed 5000 characters.");
});

test("requires valid login email and a non-empty password", () => {
  assert.deepEqual(validateLogin({
    email: "tourist@example.test",
    password: "existing-password",
  }), {});
  assert.deepEqual(validateLogin({ email: "bad", password: "" }), {
    email: "Please enter a valid email address.",
    password: "Password is required.",
  });
});
