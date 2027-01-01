import assert from "node:assert/strict";
import test from "node:test";
import { isSafeInternalHref } from "../js/components/navigation.js";

const currentPage = "https://tour.example.test/deployment/index.html";

test("accepts same-origin relative and absolute HTTP(S) links", () => {
  for (const href of [
    "./index.html",
    "../places?country=LK",
    "#main-content",
    "https://tour.example.test/profile",
  ]) {
    assert.equal(isSafeInternalHref(href, currentPage), true, href);
  }
});

test("rejects cross-origin and protocol-relative links", () => {
  for (const href of [
    "https://attacker.example/path",
    "//attacker.example/path",
    "//tour.example.test/absolute-protocol-relative",
  ]) {
    assert.equal(isSafeInternalHref(href, currentPage), false, href);
  }
});

test("rejects backslash URL bypasses and unsafe schemes", () => {
  for (const href of [
    "/\\attacker.example/path",
    "\\\\attacker.example/path",
    "javascript:alert(1)",
    "data:text/html,unsafe",
    "mailto:guide@example.test",
  ]) {
    assert.equal(isSafeInternalHref(href, currentPage), false, href);
  }
});

test("rejects links when the current page URL is unavailable or invalid", () => {
  assert.equal(isSafeInternalHref("./index.html", undefined), false);
  assert.equal(isSafeInternalHref("./index.html", "not a URL"), false);
});
