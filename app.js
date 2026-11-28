/* Shared helpers - same approach as the lecturer's examples:
   fetch() (AJAX) -> JSON, user info kept in sessionStorage["userSession"]. */
const AJAXURL = (location.protocol === "file:" ? "http://web.fc.utm.my/ttms/" : "/ttms/") + "web_man_webservice_json.cgi";

// Build a TSMS request URL. "/" in sesi (2026/2027) is left as-is, like in the lecturer's examples.
function ttmsUrl(params) {
  return AJAXURL + "?" + Object.keys(params).map(k => k + "=" + encodeURIComponent(params[k]).replace(/%2F/g, "/")).join("&");
}

// GET + JSON. Responses (except login) are cached in sessionStorage so switching pages/semesters is fast.
async function ttms(params, useCache = true) {
  const url = ttmsUrl(params);
  if (useCache) { try { const c = sessionStorage.getItem("c:" + url); if (c) return JSON.parse(c); } catch (e) {} }
  let res;
  try { res = await fetch(url); }
  catch (e) { throw new Error("Cannot reach the TSMS server. Check your network/VPN, or run 'node server.js' and open http://localhost:3000"); }
  if (!res.ok) throw new Error("TSMS server error (" + res.status + ")");
  const text = (await res.text()).trim();
  // TTMS answers with an EMPTY body when it rejects a login / has no data -> treat as "no rows"
  let json = [];
  if (text) { try { json = JSON.parse(text); } catch (e) { throw new Error("Unexpected response from TSMS: " + text.slice(0, 100)); } }
  if (useCache && text) { try { sessionStorage.setItem("c:" + url, JSON.stringify(json)); } catch (e) {} }
  return json;
}

// Role comes from the login response ("description"), the user never picks it.
function roleOf(u) {
  const d = String(u.description || "").toLowerCase();
  if (/admin|pentadbir/.test(d)) return "admin";
  if (/pelajar|student/.test(d) || /^[a-z]\d{2}[a-z]{2}\d{4}$/i.test(u.login_name || "")) return "student";
  return "lecturer";
}

function getUser() { try { return JSON.parse(sessionStorage.getItem("userSession")); } catch (e) { return null; } }
function clearSession() { sessionStorage.clear(); }

// hari: 1=Sunday, 2=Monday ... 7=Saturday (from the lecturer's note: "hari":2 => Monday)
const DAYS = ["", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
// masa: slot number, masa 4 => 10am-11am (so slot n starts at n+6 o'clock)
const slotStart = m => Number(m) + 6;
const hourLabel = h => (h % 12 || 12) + (h < 12 || h === 24 ? "am" : "pm");

// Merge consecutive slots of the same subject/section/day/room: SCSJ4383 (Monday, MPK3, 10am-12pm)
function buildSchedule(slots) {
  const groups = {};
  slots.forEach(s => {
    const room = s.ruang && typeof s.ruang === "object" ? (s.ruang.nama_ruang_singkatan || s.ruang.kod_ruang || "") : (s.ruang || "");
    const key = [s.kod_subjek, s.seksyen, s.hari, room].join("|");
    (groups[key] = groups[key] || { kod: s.kod_subjek, seksyen: s.seksyen, hari: Number(s.hari), room, masa: [] }).masa.push(Number(s.masa));
  });
  const out = [];
  Object.values(groups).forEach(g => {
    g.masa.sort((a, b) => a - b);
    let start = g.masa[0], prev = start;
    const push = (a, b) => out.push({ kod: g.kod, seksyen: g.seksyen, hari: g.hari, day: DAYS[g.hari] || "?", room: g.room,
      start: slotStart(a), end: slotStart(b) + 1, time: hourLabel(slotStart(a)) + "-" + hourLabel(slotStart(b) + 1) });
    for (let i = 1; i < g.masa.length; i++) { if (g.masa[i] !== prev + 1) { push(start, prev); start = g.masa[i]; } prev = g.masa[i]; }
    push(start, prev);
  });
  return out.sort((a, b) => a.hari - b.hari || a.start - b.start);
}

// Google Charts API (column chart). rows = [["label", value], ...]
let chartsPromise;
function loadCharts() {
  if (!chartsPromise) chartsPromise = new Promise((res, rej) => {
    const s = document.createElement("script"); s.src = "https://www.gstatic.com/charts/loader.js";
    s.onload = () => { google.charts.load("current", { packages: ["corechart"] }); google.charts.setOnLoadCallback(res); };
    s.onerror = () => rej(new Error("Google Charts could not load")); document.head.appendChild(s);
  });
  return chartsPromise;
}
async function drawColumnChart(el, head, rows) {
  try {
    await loadCharts();
    const t = google.visualization.arrayToDataTable([head, ...rows]);
    new google.visualization.ColumnChart(el).draw(t, { colors: ["#7b1e3a"], legend: "none", chartArea: { width: "85%", height: "70%" }, vAxis: { minValue: 0 } });
  } catch (e) { el.innerHTML = '<div class="empty">' + e.message + "</div>"; }
}
