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


/* ==================================================
   TIMETABLE PAGE - VUE APPLICATION
================================================== */

// Only run this application on timetable.html
const timetableRoot = document.getElementById('timetableApp');

if (timetableRoot && window.Vue) {

  const timetableApp = Vue.createApp({

    data() {
      return {
        user: getUser() || {},
        sidebar: false,
        loading: true,
        error: '',

        sems: [],
        curIdx: 0,
        allRows: [],
        subjects: [],
        schedule: [],

        mode: 'daily',
        selectedDay: new Date().getDay() + 1,
        weekOffset: 0,

        days: [
          {no:2, name:'Monday'},
          {no:3, name:'Tuesday'},
          {no:4, name:'Wednesday'},
          {no:5, name:'Thursday'},
          {no:6, name:'Friday'}
        ]
      };
    },

    computed: {

      roleLabel() {
        return {
          student: 'STUDENT',
          lecturer: 'LECTURER'
        }[this.user.role] || '';
      },

      initials() {
        return String(this.user.full_name || '')
          .split(/\s+/)
          .map(w => w[0])
          .join('')
          .slice(0,2);
      },

      cur() {
        return this.sems[this.curIdx] || {
          sesi:'',
          semester:''
        };
      },

      dailyClasses() {
        return this.schedule.filter(c =>
          c.hari === this.selectedDay
        );
      },

      clashes() {

        const result = [];

        for (let i = 0; i < this.schedule.length; i++) {

          for (let j = i + 1; j < this.schedule.length; j++) {

            const a = this.schedule[i];
            const b = this.schedule[j];

            if (
              a.hari === b.hari &&
              a.start < b.end &&
              b.start < a.end
            ) {
              result.push({a,b});
            }

          }

        }

        return result;
      },

      weekStart() {

        const d = new Date();
        const day = d.getDay();

        d.setDate(
          d.getDate() - ((day + 6) % 7) +
          (this.weekOffset * 7)
        );

        d.setHours(0,0,0,0);

        return d;
      },

      weekEnd() {

        const d = new Date(this.weekStart);

        d.setDate(d.getDate() + 4);

        return d;
      }

    },

    methods: {

      logout() {
        clearSession();
        location.href = 'login.html';
      },

      dayName(no) {
        return DAYS[no] || '';
      },

      nameOf(kod) {

        const s = this.subjects.find(x =>
          x.kod_subjek === kod
        );

        return s ? s.nama_subjek : '';
      },

      formatDate(date) {

        return date.toLocaleDateString('en-GB', {
          day:'numeric',
          month:'short'
        });

      },

      dateForDay(no) {

        const d = new Date(this.weekStart);

        d.setDate(d.getDate() + no - 2);

        return d;
      },

      formatDayDate(no) {
        return this.dateForDay(no).getDate();
      },

      classesForDay(no) {

        return this.schedule.filter(c =>
          c.hari === no
        );

      },

      isClash(c) {

        return this.clashes.some(cl =>
          cl.a === c || cl.b === c
        );

      },

      inSem(r) {

        return (!r.sesi || r.sesi == this.cur.sesi) &&
               (!r.semester || r.semester == this.cur.semester);

      },

      async loadSchedule() {

        this.loading = true;
        this.error = '';

        try {

          const p = {
            sesi: this.cur.sesi,
            semester: this.cur.semester
          };

          // Filter subjects for selected semester
          this.subjects = this.allRows.filter(r => this.inSem(r));

          const sections = {};

          this.subjects.forEach(s => {

            sections[s.kod_subjek + '|' + s.seksyen] = s;

          });

          const secs = Object.values(sections);

          const res = await Promise.all(

            secs.map(s =>

              ttms({
                entity:'jadual_subjek',
                ...p,
                kod_subjek:s.kod_subjek,
                seksyen:s.seksyen
              }).catch(() => [])

            )

          );

          this.schedule = buildSchedule(res.flat());

        } catch(e) {

          this.error = e.message;

        }

        this.loading = false;

      },

      async load() {

        this.loading = true;
        this.error = '';

        try {

          if (!this.user || !this.user.session_id) {
            location.href = 'login.html';
            return;
          }

          // Get available semesters
          const list = await ttms({
            entity:'sesisemester'
          });

          if (!list.length) {
            throw new Error('No semester data found.');
          }

          // Get student's or lecturer's subjects
          const rows = await ttms(

            this.user.role === 'student'

              ? {
                  entity:'pelajar_subjek',
                  no_matrik:this.user.login_name
                }

              : {
                  entity:'pensyarah_subjek',
                  no_pekerja:this.user.login_name
                }

          );

          this.allRows = rows;

          const have = new Set(
            rows.map(r => r.sesi + '|' + r.semester)
          );

          this.sems = list.filter(s =>
            have.has(s.sesi + '|' + s.semester)
          );

          if (!this.sems.length && rows.length) {
            this.sems = list;
          }

          if (!this.sems.length) {
            throw new Error(
              'No registered or assigned subjects found.'
            );
          }

          await this.loadSchedule();

        } catch(e) {

          this.error = e.message;
          this.loading = false;

        }

      }

    },

    mounted() {

      if (!this.user || !this.user.session_id) {
        location.href = 'login.html';
        return;
      }

      if (this.user.role === 'admin') {
        location.href = 'home.html';
        return;
      }

      if (this.selectedDay > 6 || this.selectedDay < 2) {
        this.selectedDay = 2;
      }

      this.load();

    }

  });

  timetableApp.mount('#timetableApp');

}
