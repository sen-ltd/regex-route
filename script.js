import { compilePath, matchPath, CompileError } from "./route.js";

const els = {
  pattern: document.getElementById("pattern"),
  urls: document.getElementById("urls"),
  results: document.getElementById("results"),
  compileInfo: document.getElementById("compile-info"),
};

let renderTimer = null;

function escapeHtml(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[c]);
}

function render() {
  const patternText = els.pattern.value;
  const urls = els.urls.value
    .split("\n")
    .map((u) => u.trim())
    .filter((u) => u.length > 0);

  let compiled = null;
  if (!patternText) {
    els.compileInfo.className = "compile-info";
    els.compileInfo.innerHTML = "<em>パターンを入力してください</em>";
  } else {
    try {
      compiled = compilePath(patternText);
      els.compileInfo.className = "compile-info";
      els.compileInfo.innerHTML = `
        regex: <code>${escapeHtml(compiled.generated)}</code>
        · keys: ${compiled.keys
          .map((k) => `<code>:${escapeHtml(k.name)}${escapeHtml(k.modifier)}</code>`)
          .join(", ") || "<em>(none)</em>"}
      `;
    } catch (err) {
      if (err instanceof CompileError) {
        els.compileInfo.className = "compile-info error";
        els.compileInfo.textContent = `compile error: ${err.message}` +
          (err.pos != null ? ` (at position ${err.pos})` : "");
      } else {
        throw err;
      }
    }
  }

  // Build the results table.
  els.results.innerHTML = "";
  if (urls.length === 0) {
    els.results.innerHTML = `
      <tr><td colspan="3" class="note">テスト URL を 1 行 1 個で入力</td></tr>
    `;
    return;
  }
  if (!compiled) {
    for (const url of urls) {
      els.results.appendChild(buildEmptyRow(url));
    }
    return;
  }

  for (const url of urls) {
    const result = matchPath(compiled, url);
    els.results.appendChild(buildRow(url, result));
  }
}

function buildEmptyRow(url) {
  const tr = document.createElement("tr");
  tr.innerHTML = `
    <td><span class="status-chip empty">—</span></td>
    <td class="url-cell">${escapeHtml(url)}</td>
    <td class="note">パターン未確定</td>
  `;
  return tr;
}

function buildRow(url, result) {
  const tr = document.createElement("tr");
  if (!result) {
    tr.innerHTML = `
      <td><span class="status-chip no-match">no match</span></td>
      <td class="url-cell">${escapeHtml(url)}</td>
      <td class="note">パターンに一致しません</td>
    `;
    return tr;
  }

  const params = result.params;
  const paramRows = Object.entries(params)
    .map(([name, value]) => {
      const valHtml = value === null
        ? `<span class="pval null">(null)</span>`
        : `<span class="pval">${escapeHtml(value)}</span>`;
      return `<span class="pname">:${escapeHtml(name)}</span>${valHtml}`;
    })
    .join("");

  const queryNote = result.query ? `<div class="query-tag">query: ?${escapeHtml(result.query)}</div>` : "";

  tr.innerHTML = `
    <td><span class="status-chip match">match</span></td>
    <td class="url-cell">${escapeHtml(url)}${queryNote}</td>
    <td>${Object.keys(params).length === 0
      ? `<span class="note">params なし</span>`
      : `<div class="params">${paramRows}</div>`}</td>
  `;
  return tr;
}

function scheduleRender() {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(render, 80);
}

function bindSamples() {
  for (const btn of document.querySelectorAll(".sample")) {
    btn.addEventListener("click", () => {
      els.pattern.value = btn.dataset.pattern;
      render();
    });
  }
}

els.pattern.addEventListener("input", scheduleRender);
els.urls.addEventListener("input", scheduleRender);
bindSamples();
render();
