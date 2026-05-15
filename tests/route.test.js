import { test } from "node:test";
import assert from "node:assert/strict";

import {
  compilePath,
  matchPath,
  testRoute,
  findMatchingParen,
  CompileError,
} from "../route.js";

test("compilePath: static path matches itself and rejects extras", () => {
  const c = compilePath("/users");
  assert.deepEqual(c.keys, []);
  assert.ok(c.regex.test("/users"));
  assert.ok(!c.regex.test("/users/"));
  assert.ok(!c.regex.test("/users/1"));
});

test("compilePath: a single :param captures one segment", () => {
  const c = compilePath("/users/:id");
  assert.equal(c.keys.length, 1);
  assert.equal(c.keys[0].name, "id");
  const r = matchPath(c, "/users/42");
  assert.deepEqual(r.params, { id: "42" });
});

test("compilePath: :param does NOT span across /", () => {
  const c = compilePath("/users/:id");
  assert.equal(matchPath(c, "/users/42/extra"), null);
});

test("compilePath: multiple :params in one path", () => {
  const c = compilePath("/posts/:year/:month/:day");
  const r = matchPath(c, "/posts/2026/05/16");
  assert.deepEqual(r.params, { year: "2026", month: "05", day: "16" });
});

test("compilePath: :param? makes the segment + leading slash optional", () => {
  const c = compilePath("/users/:id?");
  const r1 = matchPath(c, "/users");
  const r2 = matchPath(c, "/users/42");
  assert.equal(r1.params.id, null);
  assert.equal(r2.params.id, "42");
});

test("compilePath: inline regex constrains the segment to a custom pattern", () => {
  const c = compilePath("/users/:id(\\d+)");
  assert.equal(matchPath(c, "/users/42").params.id, "42");
  assert.equal(matchPath(c, "/users/abc"), null);
});

test("compilePath: inline regex supports complex alternations", () => {
  const c = compilePath("/api/:version(v1|v2|v3)");
  assert.equal(matchPath(c, "/api/v2").params.version, "v2");
  assert.equal(matchPath(c, "/api/v9"), null);
});

test("compilePath: * wildcard captures the rest of the path", () => {
  const c = compilePath("/files/*");
  const r = matchPath(c, "/files/a/b/c.txt");
  assert.equal(r.params.wild, "a/b/c.txt");
});

test("compilePath: escapes regex meta characters in static segments", () => {
  const c = compilePath("/foo.bar");
  // Without escaping the `.`, '/fooXbar' would also match.
  assert.ok(c.regex.test("/foo.bar"));
  assert.ok(!c.regex.test("/fooXbar"));
});

test("compilePath: rejects ':' with no name", () => {
  assert.throws(() => compilePath("/users/:"), CompileError);
});

test("compilePath: rejects unmatched '(' in inline regex", () => {
  assert.throws(() => compilePath("/users/:id(\\d+"), /unmatched/);
});

test("compilePath: rejects empty inline regex", () => {
  assert.throws(() => compilePath("/users/:id()"), /empty/);
});

test("compilePath: non-string pattern throws CompileError", () => {
  assert.throws(() => compilePath(null), CompileError);
  assert.throws(() => compilePath(42), CompileError);
});

test("findMatchingParen finds the right close paren", () => {
  assert.equal(findMatchingParen("(\\d+)", 0), 4);
  assert.equal(findMatchingParen("((a)(b))", 0), 7);
  assert.equal(findMatchingParen("(a", 0), -1);
});

test("findMatchingParen respects backslash escapes", () => {
  // The escaped ')' should not be treated as a matching close.
  assert.equal(findMatchingParen("(\\))", 0), 3);
});

test("matchPath: strips query string before matching", () => {
  const c = compilePath("/users/:id");
  const r = matchPath(c, "/users/42?include=author");
  assert.equal(r.params.id, "42");
  assert.equal(r.query, "include=author");
});

test("matchPath: strips hash fragment before matching", () => {
  const c = compilePath("/users/:id");
  const r = matchPath(c, "/users/42#section");
  assert.equal(r.params.id, "42");
});

test("matchPath: URL-decodes captured values", () => {
  const c = compilePath("/users/:name");
  const r = matchPath(c, "/users/%E5%B1%B1%E7%94%B0");
  assert.equal(r.params.name, "山田"); // "yamada" in kanji
});

test("matchPath: malformed percent-encoding returns the raw value", () => {
  const c = compilePath("/users/:name");
  // Lone '%' is not a valid percent-encoding sequence.
  const r = matchPath(c, "/users/foo%bar");
  // Should not throw; the param is whatever decodeURIComponent threw on.
  assert.ok(r !== null);
  assert.ok(typeof r.params.name === "string");
});

test("matchPath: returns null for non-string url", () => {
  const c = compilePath("/users/:id");
  assert.equal(matchPath(c, null), null);
  assert.equal(matchPath(c, 42), null);
});

test("testRoute is the compile-then-match shortcut", () => {
  assert.deepEqual(testRoute("/users/:id", "/users/42").params, { id: "42" });
  assert.equal(testRoute("/users/:id", "/users"), null);
});

test("testRoute returns null on compile error rather than throwing", () => {
  assert.equal(testRoute("/users/:", "/users/42"), null);
});

test("compilePath: combinations — multi-param with inline regex + ? modifier", () => {
  const c = compilePath("/api/:version(v\\d+)/users/:id(\\d+)?");
  assert.deepEqual(matchPath(c, "/api/v2/users").params, {
    version: "v2", id: null,
  });
  assert.deepEqual(matchPath(c, "/api/v2/users/42").params, {
    version: "v2", id: "42",
  });
  assert.equal(matchPath(c, "/api/v2/users/abc"), null);
});
