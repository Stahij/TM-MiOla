import test from "node:test";
import assert from "node:assert/strict";
import { hasSameOriginRequest } from "./request-security";

test("accepts a request whose Origin matches the externally visible host", () => {
  const request = new Request("https://internal:3000/api/account/login", {
    headers: {
      origin: "https://shop.example",
      "x-forwarded-host": "shop.example",
      "x-forwarded-proto": "https",
    },
  });

  assert.equal(hasSameOriginRequest(request), true);
});

test("rejects a request from a different origin", () => {
  const request = new Request("https://internal:3000/api/account/login", {
    headers: {
      origin: "https://attacker.example",
      "x-forwarded-host": "shop.example",
      "x-forwarded-proto": "https",
    },
  });

  assert.equal(hasSameOriginRequest(request), false);
});

test("rejects malformed Origin values", () => {
  const request = new Request("https://shop.example/api/account/login", {
    headers: {
      origin: "not a valid URL",
      "x-forwarded-host": "shop.example",
      "x-forwarded-proto": "https",
    },
  });

  assert.equal(hasSameOriginRequest(request), false);
});

test("uses the forwarded host and protocol behind a TLS proxy", () => {
  const request = new Request("http://internal:3000/api/account/login", {
    headers: {
      origin: "https://shop.example",
      "x-forwarded-host": "shop.example",
      "x-forwarded-proto": "https",
    },
  });

  assert.equal(hasSameOriginRequest(request), true);
});

test("rejects a request with a mismatched scheme even when the host matches", () => {
  const request = new Request("https://internal:3000/api/account/login", {
    headers: {
      origin: "http://shop.example",
      "x-forwarded-host": "shop.example",
      "x-forwarded-proto": "https",
    },
  });

  assert.equal(hasSameOriginRequest(request), false);
});

test("rejects an Origin header when no host can be established", () => {
  const request = new Request("https://shop.example/api/account/login", {
    headers: {
      origin: "https://shop.example",
    },
  });

  assert.equal(hasSameOriginRequest(request), false);
});

test("allows requests without an Origin header for non-browser clients", () => {
  const request = new Request("https://shop.example/api/account/login");

  assert.equal(hasSameOriginRequest(request), true);
});
