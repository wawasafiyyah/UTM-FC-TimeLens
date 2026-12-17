// Shared by every page: menu, header, bottom nav and TTMS data. Load after Vue and app.js.
if (!(getUser() || {}).session_id) location.href = 'login.html';

// ADD / EDIT MENU ITEMS HERE: id is also the file name (slots -> slots.html)
function menuFor(role) {
  const t = (id, label, icon) => ({ id, label, icon });
  const home = t('home', 'Home', 'fa-home'), tt = t('timetable', 'Timetable', 'fa-calendar'), me = t('profile', 'Profile', 'fa-user');
  if (role === 'admin') return [home, t('rooms', 'Rooms', 'fa-building'), t('timeslot', 'Time Slot', 'fa-clock-o'), t('workload', 'Workload', 'fa-bar-chart'), me];
  if (role === 'lecturer') return [home, tt, t('workload', 'Workload', 'fa-bar-chart'), me];
  return [home, tt, t('slots', 'Free Slots', 'fa-clock-o'), t('analytics', 'Analytics', 'fa-bar-chart'), me];
}

const AppLayout = {
  props: ['active'],
  data() { return { user: getUser() || {}, sidebar: false }; },
  computed: {
    tabs() { return menuFor(this.user.role); },
    roleLabel() { return { student: 'STUDENT', lecturer: 'LECTURER', admin: 'ADMINISTRATOR' }[this.user.role] || ''; },
    initials() { return String(this.user.full_name || '').replace(/^(DR\.?|PROF\.?|ENCIK|PUAN)\s+/i, '').split(/\s+/).map(w => w[0]).join('').slice(0, 2); }
  },
  methods: { logout() { clearSession(); location.href = 'login.html'; } },
  template: `
  <nav class="sb" :class="{open: sidebar}">
    <div class="sb-head">
      <span class="sb-x" @click="sidebar=false">&times;</span>
      <div class="eyebrow" style="color:#f0cfd9">{{ roleLabel }}</div>
      <div class="sb-name">{{ user.full_name }}</div>
    </div>
    <a v-for="t in tabs" :key="t.id" :href="t.id + '.html'" :class="{on: active==t.id}">{{ t.label }}</a>
    <a @click="logout()">Logout</a>
  </nav>
  <div class="sb-backdrop" v-if="sidebar" @click="sidebar=false"></div>
  <div class="shell">
    <header class="hdr">
      <button class="burger" @click="sidebar=true" aria-label="Menu">&#9776;</button>
      <div class="brand">UTM FC<small>{{ roleLabel }}</small></div>
      <div class="uname">{{ user.full_name }}</div>
      <div class="avatar">{{ initials }}</div>
    </header>
    <slot></slot>
    <footer class="ft">&copy; Faculty of Computing, UTM</footer>
  </div>
  <nav class="bn">
    <a v-for="t in tabs" :key="t.id" :href="t.id + '.html'" :class="{on: active==t.id}"><i class="fa" :class="t.icon"></i>{{ t.label }}</a>
  </nav>`
};

// Session first, then semester
const SemPicker = {
  props: ['sems', 'idx'],
  emits: ['pick'],
  computed: {
    sesi() { return (this.sems[this.idx] || {}).sesi; },
    sessions() { return [...new Set(this.sems.map(s => s.sesi))]; },
    options() {
      return this.sems.map((s, i) => ({ i, sesi: s.sesi, semester: s.semester }))
        .filter(o => o.sesi === this.sesi).sort((a, b) => a.semester - b.semester);
    }
  },
  template: `
  <div class="pick">
    <select :value="sesi" @change="$emit('pick', sems.findIndex(s => s.sesi === $event.target.value))" aria-label="Session">
      <option v-for="x in sessions" :key="x" :value="x">{{ x }}</option>
    </select>
    <select :value="idx" @change="$emit('pick', Number($event.target.value))" aria-label="Semester">
      <option v-for="o in options" :key="o.i" :value="o.i">Semester {{ o.semester }}</option>
    </select>
  </div>`
};

// Semester list + the user's subjects and timetable. Use in a page with: mixins: [semesterData]
const semesterData = {
  data() {
    return { user: getUser() || {}, loading: true, error: '', sems: [], curIdx: 0, currentKey: '',
             allRows: [], subjects: [], schedule: [], DAYS };
  },
  computed: {
    cur() { return this.sems[this.curIdx] || { sesi: '', semester: '' }; },
    isCurrent() { return this.cur.sesi + '|' + this.cur.semester === this.currentKey; }
  },
  methods: {
    nameOf(kod) { const s = this.subjects.find(x => x.kod_subjek === kod); return s ? s.nama_subjek : ''; },
    inSem(r) { return (!r.sesi || r.sesi == this.cur.sesi) && (!r.semester || r.semester == this.cur.semester); },
    // remembered so every page shows the same semester
    pick(i) { this.curIdx = i; sessionStorage.setItem('sem', this.cur.sesi + '|' + this.cur.semester); this.load(); },
    // Demo lecturer login is not the staff number TTMS uses, so look it up by exact name
    async staffNo(list) {
      const saved = sessionStorage.getItem('staffNo');
      if (saved) return saved;
      const name = String(this.user.full_name || '').trim().toUpperCase();
      try {
        const a = await (await fetch('/ttms/auth-admin.php?session_id=' + this.user.session_id)).json();
        for (const s of list.slice(0, 12)) {
          const all = await ttms({ entity: 'pensyarah', sesi: s.sesi, semester: s.semester, session_id: a[0].session_id }, false);
          const me = all.find(x => String(x.nama).trim().toUpperCase() === name);
          if (me) { sessionStorage.setItem('staffNo', me.no_pekerja); return me.no_pekerja; }
        }
      } catch (e) { console.warn('Staff number lookup failed:', e.message); }
      return this.user.login_name;
    },
    async load() {
      this.loading = true; this.error = '';
      try {
        if (!this.sems.length) {
          const list = await ttms({ entity: 'sesisemester' });   // newest first
          if (!list.length) throw new Error('No session-semester data returned by TSMS.');
          this.currentKey = list[0].sesi + '|' + list[0].semester;
          let sems = list;
          if (this.user.role !== 'admin') {
            this.allRows = await ttms(this.user.role === 'student'
              ? { entity: 'pelajar_subjek', no_matrik: this.user.login_name }
              : { entity: 'pensyarah_subjek', no_pekerja: await this.staffNo(list) });
            const have = new Set(this.allRows.map(r => r.sesi + '|' + r.semester));
            sems = list.filter(s => have.has(s.sesi + '|' + s.semester));
            if (!sems.length && this.allRows.length) sems = list;
            if (!sems.length) throw new Error('No registered/assigned subjects were found for this account in any semester.');
          }
          this.sems = sems;
          this.curIdx = Math.max(0, sems.findIndex(s => s.sesi + '|' + s.semester === sessionStorage.getItem('sem')));
        }
        const p = { sesi: this.cur.sesi, semester: this.cur.semester };
        if (this.user.role === 'admin') this.subjects = await ttms({ entity: 'subjek', ...p });
        else {
          this.subjects = this.allRows.filter(this.inSem);
          const secs = Object.values(Object.fromEntries(this.subjects.map(s => [s.kod_subjek + '|' + s.seksyen, s])));
          const res = await Promise.all(secs.map(s =>
            ttms({ entity: 'jadual_subjek', ...p, kod_subjek: s.kod_subjek, seksyen: s.seksyen }).catch(() => [])));
          this.schedule = buildSchedule(res.flat());
        }
      } catch (e) { this.error = e.message; }
      this.loading = false;
      if (this.afterLoad) this.$nextTick(this.afterLoad);
    }
  },
  mounted() { this.load(); }
};

// Creates the Vue app with the shared components registered
function startPage(options) {
  const app = Vue.createApp(options);
  app.component('app-layout', AppLayout);
  app.component('sem-picker', SemPicker);
  app.mount('#app');
  return app;
}
