// Lecturer Workload (UC008) - teaching hours per week, courses, sections + column chart

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const NORMAL = '#7a1a3a', BUSIEST = '#d4a017';   // busiest day is highlighted in gold

export default {
  inheritAttrs: false,
  props: ['user', 'subjects', 'schedule', 'cur'],
  computed: {
    isLecturer() { return this.user.role === 'lecturer'; },
    hasData() { return this.schedule.length > 0; },
    // number of different courses (subject codes)
    courseCount() { return new Set(this.subjects.map(s => s.kod_subjek)).size; },
    // number of different sections (subject code + section)
    sections() {
      const m = {};
      this.subjects.forEach(s => m[s.kod_subjek + '|' + s.seksyen] = s);
      return Object.values(m);
    },
    sectionCount() { return this.sections.length; },
    perDay() {
      const h = [0, 0, 0, 0, 0];
      this.schedule.forEach(c => { if (c.hari >= 2 && c.hari <= 6) h[c.hari - 2] += c.end - c.start; });
      return h;
    },
    totalHours() { return this.perDay.reduce((a, b) => a + b, 0); },
    busiestIdx() {
      const max = Math.max(...this.perDay);
      return max > 0 ? this.perDay.indexOf(max) : -1;
    },
    busiest() { return this.busiestIdx >= 0 ? DAY_NAMES[this.busiestIdx] : '-'; },
    // teaching hours per section, for the detail list
    perSection() {
      return this.sections.map(s => {
        const hours = this.schedule
          .filter(c => c.kod === s.kod_subjek && String(c.seksyen) === String(s.seksyen))
          .reduce((a, c) => a + (c.end - c.start), 0);
        return { kod: s.kod_subjek, name: s.nama_subjek, seksyen: s.seksyen, hours };
      }).sort((a, b) => a.kod.localeCompare(b.kod) || String(a.seksyen).localeCompare(String(b.seksyen)));
    }
  },
  watch: {
    schedule() { this.draw(); }
  },
  mounted() {
    this.draw();
    this.onResize = () => { clearTimeout(this.rt); this.rt = setTimeout(this.draw, 200); };
    window.addEventListener('resize', this.onResize);
  },
  beforeUnmount() {
    window.removeEventListener('resize', this.onResize);
  },
  methods: {
    async draw() {
      if (!this.isLecturer || !this.hasData) return;
      await loadCharts();            // from app.js
      await this.$nextTick();
      if (!this.$refs.col) return;
      const rows = DAY_NAMES.map((d, i) => [d, this.perDay[i], i === this.busiestIdx ? BUSIEST : NORMAL, this.perDay[i] + ' h']);
      const data = google.visualization.arrayToDataTable([
        ['Day', 'Hours', { role: 'style' }, { role: 'annotation' }], ...rows
      ]);
      new google.visualization.ColumnChart(this.$refs.col).draw(data, {
        title: 'Teaching hours per day',
        legend: { position: 'none' },
        vAxis: { title: 'Hours', minValue: 0, format: '0' },
        hAxis: { title: 'Day' },
        chartArea: { width: '85%', height: '65%' }
      });
    }
  },
  template: `
    <div>
      <div class="panel empty gap" v-if="!isLecturer">Lecturer workload comparison for admin (UC010) - coming soon.</div>
      <div v-else>
        <div class="grid" style="margin-top:0">
          <div class="tile hl"><div class="eyebrow">Teaching hours</div><div class="num">{{ totalHours }}</div><small>Per week</small></div>
          <div class="tile"><div class="eyebrow">Courses</div><div class="num">{{ courseCount }}</div><small>This semester</small></div>
          <div class="tile"><div class="eyebrow">Sections</div><div class="num">{{ sectionCount }}</div><small>This semester</small></div>
          <div class="tile next"><div class="eyebrow">Busiest day</div><div class="num">{{ busiest }}</div><small>Most teaching hours</small></div>
        </div>
        <p class="empty" v-if="!hasData">No teaching timetable found for this semester.</p>
        <div v-else>
          <div class="panel gap">
            <div class="eyebrow">Analytics</div><h3>Teaching hours per day</h3>
            <div ref="col" style="width:100%;height:320px"></div>
          </div>
          <div class="panel">
            <div class="eyebrow">Details</div><h3>Courses and sections</h3>
            <div class="cls" v-for="s in perSection" :key="s.kod + s.seksyen">
              <b>{{ s.kod }} &middot; SEC {{ s.seksyen }}</b>{{ s.name }}<br><span>{{ s.hours }} hours per week</span>
            </div>
          </div>
        </div>
      </div>
    </div>`
};
