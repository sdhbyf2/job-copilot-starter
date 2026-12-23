/**
 * Local JobAgent Chrome Extension (Manifest V3) — https://github.com/sdhbyf2/local-jobagent
 * @author @sdhbyf2
 * @license MIT
 */
const API_URL = "http://127.0.0.1:4456/api/add-job";

const $ = (id) => document.getElementById(id);

function setStatus(msg, cls = "") {
  const el = $("status");
  el.textContent = msg;
  el.className = cls;
}

async function prefillFromActiveTab() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) return;
    $("url").value = tab.url && /^https?:\/\//i.test(tab.url) ? tab.url : "";
    const host = (() => {
      try { return new URL(tab.url).hostname.replace(/^www\./, ""); } catch { return ""; }
    })();
    $("portal").value = host || "Browser";
    const rawTitle = String(tab.title || "").trim();
    const parts = rawTitle.split(/\s+[|\-–—]\s+/);
    $("title").value = (parts[0] || rawTitle).slice(0, 120);
    $("company").value = (parts.length > 2 ? parts[1] : (parts[1] || host)).slice(0, 80);

    if (tab.id && /^https?:\/\//i.test(tab.url || "")) {
      const [{ result } = {}] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          const sel = String(window.getSelection?.() || "").trim();
          const h1 = document.querySelector("h1")?.innerText?.trim() || "";
          const mail = document.querySelector('a[href^="mailto:"]')?.getAttribute("href")?.replace(/^mailto:/i, "").split("?")[0] || "";
          return { sel: sel.slice(0, 3500), h1: h1.slice(0, 120), mail: mail.trim() };
        },
      }).catch(() => [{}]);
      if (result?.h1 && result.h1.length >= 3) $("title").value = result.h1;
      if (result?.sel) $("desc").value = result.sel;
      if (result?.mail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(result.mail)) $("email").value = result.mail;
    }
  } catch (err) {
    setStatus("Fill in the fields manually (" + (err?.message || "tab access skipped") + ").");
  }
}

$("f").addEventListener("submit", async (e) => {
  e.preventDefault();
  const btn = $("save");
  btn.disabled = true;
  btn.textContent = "Saving...";
  setStatus("");
  try {
    const res = await fetch(API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: $("title").value.trim(),
        company: $("company").value.trim(),
        portal: $("portal").value.trim() || "Extension",
        location: $("location").value.trim(),
        contactEmail: $("email").value.trim(),
        applyUrl: $("url").value.trim(),
        description: $("desc").value.trim(),
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    setStatus(`Saved! Match score: ${data.job?.matchScore ?? "?"}%`, "ok");
    btn.textContent = "Saved to Ready Queue";
  } catch (err) {
    setStatus("Start Local JobAgent on 127.0.0.1:4456 first (" + (err?.message || "error") + ").", "err");
    btn.disabled = false;
    btn.textContent = "Save to Ready Queue";
  }
});

prefillFromActiveTab();
