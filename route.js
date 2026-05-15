// Pure Express-style route pattern compiler + matcher.
//
// The pattern grammar we support is a usable subset of path-to-regexp@6
// (the version Express 4 ships):
//
//   /static/segments             — verbatim text (regex meta chars are escaped)
//   /users/:id                   — named parameter, matches one segment ([^/]+)
//   /users/:id?                  — optional named parameter
//   /users/:id(\\d+)             — named parameter constrained to a custom regex
//   /files/*                     — wildcard, captures the rest of the path (.*)
//
// What we deliberately don't implement:
//
//   :name+ / :name*              — "one or more / zero or more segments"
//                                  rarely seen in real Express apps; complicates
//                                  the regex without much payoff for a teaching tool.
//   unnamed regex groups         — uncommon and easily confused with the inline
//                                  regex syntax above.
//
// All exports are pure / DOM-free. The UI in script.js wraps them.

export class CompileError extends Error {
  constructor(message, pos) {
    super(message);
    this.pos = pos;
    this.name = "CompileError";
  }
}

const REGEX_META = "+?.^$()[]{}|\\";

// Match all the characters that are legal in a `:name` identifier.
function isNameChar(ch) {
  return /[A-Za-z0-9_]/.test(ch);
}

// Find the index of the matching `)` for the `(` at position `start`.
// Counts nested parens and respects backslash-escapes inside the regex.
// Returns -1 if no matching paren is found.
export function findMatchingParen(s, start) {
  if (s[start] !== "(") return -1;
  let depth = 0;
  for (let i = start; i < s.length; i++) {
    if (s[i] === "\\") { i++; continue; }
    if (s[i] === "(") depth++;
    else if (s[i] === ")") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

// Compile a pattern into `{ regex, keys, source }`. Throws CompileError
// on malformed input (unmatched paren, empty name, etc.).
export function compilePath(pattern) {
  if (typeof pattern !== "string") {
    throw new CompileError("pattern must be a string", 0);
  }
  const keys = [];
  let re = "^";
  let i = 0;

  while (i < pattern.length) {
    const ch = pattern[i];

    if (ch === ":") {
      // Named param.
      const colonPos = i;
      i++;
      const nameStart = i;
      while (i < pattern.length && isNameChar(pattern[i])) i++;
      const name = pattern.slice(nameStart, i);
      if (!name) {
        throw new CompileError("expected parameter name after ':'", colonPos);
      }

      // Optional inline regex.
      let custom = null;
      if (pattern[i] === "(") {
        const end = findMatchingParen(pattern, i);
        if (end === -1) {
          throw new CompileError("unmatched '(' in inline regex", i);
        }
        custom = pattern.slice(i + 1, end);
        if (!custom) {
          throw new CompileError("empty inline regex", i);
        }
        i = end + 1;
      }

      // Optional modifier.
      let modifier = "";
      if (pattern[i] === "?") {
        modifier = "?";
        i++;
      }

      keys.push({ name, modifier, custom });

      // For optional segments, the leading slash is part of the optional
      // group so `/users/:id?` matches both `/users` and `/users/123`.
      const seg = custom || "[^/]+";
      if (modifier === "?") {
        // Walk back to absorb the preceding `/` into the optional group.
        if (re.endsWith("\\/")) {
          re = re.slice(0, -2) + `(?:\\/(${seg}))?`;
        } else {
          re += `(${seg})?`;
        }
      } else {
        re += `(${seg})`;
      }
    } else if (ch === "*") {
      keys.push({ name: "wild", modifier: "*", custom: null });
      re += "(.*)";
      i++;
    } else if (REGEX_META.includes(ch)) {
      re += "\\" + ch;
      i++;
    } else if (ch === "/") {
      re += "\\/";
      i++;
    } else {
      re += ch;
      i++;
    }
  }
  re += "$";

  let regex;
  try {
    regex = new RegExp(re);
  } catch (err) {
    throw new CompileError(`invalid generated regex: ${err.message}`, 0);
  }
  return { regex, keys, source: pattern, generated: re };
}

// Test a compiled pattern against a URL. Returns `null` on no match,
// otherwise `{ url, pathPart, query, params }` where `params` is keyed
// by the parameter name and URL-decoded.
//
// `?query` is split off before matching so `/users/:id` matches both
// `/users/42` and `/users/42?include=author`. The query is returned as
// a separate field for the UI to display, but does not affect the match.
export function matchPath(compiled, url) {
  if (!compiled || !compiled.regex) return null;
  if (typeof url !== "string") return null;

  const hashPos = url.indexOf("#");
  const noHash = hashPos === -1 ? url : url.slice(0, hashPos);
  const qPos = noHash.indexOf("?");
  const pathPart = qPos === -1 ? noHash : noHash.slice(0, qPos);
  const query = qPos === -1 ? "" : noHash.slice(qPos + 1);

  const m = compiled.regex.exec(pathPart);
  if (!m) return null;

  const params = {};
  for (let i = 0; i < compiled.keys.length; i++) {
    const key = compiled.keys[i];
    const raw = m[i + 1];
    if (raw === undefined) {
      params[key.name] = null;
    } else {
      try {
        params[key.name] = decodeURIComponent(raw);
      } catch {
        // Malformed percent-encoding — surface the raw value rather than
        // failing the match. Worth a UI warning in a real app, but for
        // a teaching tool we'd rather show *something*.
        params[key.name] = raw;
      }
    }
  }
  return { url, pathPart, query, params };
}

// Convenience: compile + match in one call. Useful for tests where we
// don't care about caching the compiled form.
export function testRoute(pattern, url) {
  try {
    return matchPath(compilePath(pattern), url);
  } catch (err) {
    if (err instanceof CompileError) return null;
    throw err;
  }
}
