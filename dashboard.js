// Home screen (role-based)
export default {
  inheritAttrs: false,
  props: ['user', 'subjects', 'schedule', 'isCurrent'],
  data() { return { now: new Date(), DAYS }; },
  computed: {
    todayNo() { return this.now.getDay() + 1; },   // 1 = Sunday
    courseCount() { return new Set(this.subjects.map(s => s.kod_subjek)).size; },
    todayClasses() { return this.schedule.filter(c => c.hari === this.todayNo); },
      // UTM course codes end with the credit value, e.g. SECJ1013 = 3 credits
      creditHours() {
        const m = {};
        this.subjects.forEach(s => m[s.kod_subjek] = Number(String(s.kod_subjek).trim().slice(-1)) || 0);
        return Object.values(m).reduce((a, b) => a + b, 0);
      },
      nextClass() {
        if (!this.isCurrent) return null;
        const nowMin = this.now.getHours() * 60 + this.now.getMinutes(), today = this.now.getDay() + 1;
        let best = null;
        this.schedule.forEach(c => {
          let days = (c.hari - today + 7) % 7;
          if (days === 0 && c.end * 60 <= nowMin) days = 7;          // already finished today
          const mins = days * 1440 + c.start * 60 - nowMin;          // <= 0 means in progress
          if (!best || mins < best.mins) best = { mins, kod: c.kod, room: c.room };
        });
        if (!best) return null;
        const m = best.mins;
        best.wait = m <= 0 ? 'Now' : m < 60 ? m + 'm' : m < 1440 ? Math.floor(m / 60) + 'h ' + (m % 60) + 'm' : Math.floor(m / 1440) + 'd ' + Math.floor(m % 1440 / 60) + 'h';
        return best;
      },
      sectionCount() { return this.sections.length; },
      sections() { const m = {}; this.subjects.forEach(s => m[s.kod_subjek + '|' + s.seksyen] = s); return Object.values(m); },
      weeklyHours() { return this.schedule.reduce((a, c) => a + (c.end - c.start), 0); },
  },
  methods: {
    nameOf(kod) { const s = this.subjects.find(x => x.kod_subjek === kod); return s ? s.nama_subjek : ''; },
    sum(k) { return this.subjects.reduce((a, s) => a + (Number(s[k]) || 0), 0); },
      drawChart() {
        const el = this.$refs.chart;
        if (!el) return;
        if (this.user.role === 'admin') {
          const top = [...this.subjects].sort((a, b) => Number(b.bil_pelajar) - Number(a.bil_pelajar)).slice(0, 10);
          drawColumnChart(el, ['Subject', 'Students'], top.map(s => [s.kod_subjek, Number(s.bil_pelajar) || 0]));
        } else {
          const hrs = {}; this.schedule.forEach(c => hrs[c.hari] = (hrs[c.hari] || 0) + (c.end - c.start));
          drawColumnChart(el, ['Day', 'Hours'], [2, 3, 4, 5, 6].map(d => [DAYS[d].slice(0, 3), hrs[d] || 0]));
        }
      }
  },
  mounted() {
    this.drawChart();
    this.timer = setInterval(() => this.now = new Date(), 30000);
    this.onResize = () => { clearTimeout(this.rt); this.rt = setTimeout(this.drawChart, 200); };
    window.addEventListener('resize', this.onResize);
  },
  unmounted() { clearInterval(this.timer); window.removeEventListener('resize', this.onResize); },
  template: `
  <div>
      <div class="grid" v-if="user.role!='admin'">
        <div class="tile"><div class="eyebrow">Courses</div><div class="num">{{ courseCount }}</div><small>This semester</small></div>
        <div class="tile"><div class="eyebrow">Credit hours</div><div class="num">{{ creditHours }}</div><small>This semester</small></div>
        <div class="tile"><div class="eyebrow">Classes</div><div class="num">{{ schedule.length }}</div><small>Per week</small></div>
        <div class="tile next"><div class="eyebrow">Next class</div><div class="num">{{ nextClass ? nextClass.wait : '-' }}</div>
          <small v-if="nextClass">{{ nextClass.kod }} &middot; {{ nextClass.room }}</small>
          <small v-else>{{ isCurrent ? 'No class found' : 'Current semester only' }}</small></div>
      </div>
      <div class="grid" v-else>
        <div class="tile hl"><div class="eyebrow">Subjects</div><div class="num">{{ subjects.length }}</div><small>Active this semester</small></div>
        <div class="tile"><div class="eyebrow">Sections</div><div class="num">{{ sum('bil_seksyen') }}</div><small>All subjects</small></div>
        <div class="tile"><div class="eyebrow">Lecturers</div><div class="num">{{ sum('bil_pensyarah') }}</div><small>Assignments</small></div>
        <div class="tile"><div class="eyebrow">Students</div><div class="num">{{ sum('bil_pelajar') }}</div><small>Registrations</small></div>
      </div>
      <div class="cols">
      <div class="panel" v-if="user.role!='admin'">
        <div class="eyebrow">Today</div><h3>Today's classes</h3>
        <div v-if="!todayClasses.length" class="empty">No classes today{{ schedule.length ? '' : ' (no timetable data in this semester - try another semester)' }}.</div>
        <div class="cls" v-for="c in todayClasses"><b>{{ c.kod }} &middot; SEC {{ c.seksyen }}</b>{{ nameOf(c.kod) }}<br><span>{{ c.time }} &middot; {{ c.room }}</span></div>
      </div>
      <div class="panel">
        <div class="eyebrow">Analytics</div>
        <h3>{{ user.role=='admin' ? 'Students per subject (top 10)' : 'Class hours by day' }}</h3>
        <div class="chart" ref="chart"></div>
      </div>
      </div>
      <button class="btn-main" v-if="user.role=='admin'" @click="$emit('go', 'other-user')">View another user's timetable</button>
  </div>`
};
