// Student Analytics (UC007) - pie chart (hours per subject) + column chart (hours per day)
// schedule rows: { kod, seksyen, hari, room, start, end, time }   hari: 2 = Monday ... 6 = Friday
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const COLORS = ['#7a1a3a', '#c0577a', '#e0a3b5', '#b8860b', '#4a6fa5', '#6b8e6b', '#8a6d9e', '#999999'];

export default {
  inheritAttrs: false,
  props: ['user', 'subjects', 'schedule', 'cur'],
  computed: {
    hasData() { return this.schedule.length > 0; },
    perSubject() {
      const m = {};
      this.schedule.forEach(c => { m[c.kod] = (m[c.kod] || 0) + (c.end - c.start); });
      return Object.entries(m);
    },
    perDay() {
      const h = [0, 0, 0, 0, 0];
      this.schedule.forEach(c => { if (c.hari >= 2 && c.hari <= 6) h[c.hari - 2] += c.end - c.start; });
      return h;
    },
    total() { return this.perDay.reduce((a, b) => a + b, 0); },
    busiest() {
      const max = Math.max(...this.perDay);
      return max > 0 ? DAY_NAMES[this.perDay.indexOf(max)] : '-';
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
      if (!this.hasData) return;
      await loadCharts();            // from app.js
      await this.$nextTick();
      if (!this.$refs.pie || !this.$refs.col) return;

      const pieData = google.visualization.arrayToDataTable([['Subject', 'Hours'], ...this.perSubject]);
      new google.visualization.PieChart(this.$refs.pie).draw(pieData, {
        title: 'Hours per subject',
        colors: COLORS,
        legend: { position: 'bottom' },
        pieSliceText: 'value',
        chartArea: { width: '90%', height: '70%' }
      });

      const colData = google.visualization.arrayToDataTable([
        ['Day', 'Hours', { role: 'annotation' }],
        ...DAY_NAMES.map((d, i) => [d, this.perDay[i], this.perDay[i] + ' h'])
      ]);
      new google.visualization.ColumnChart(this.$refs.col).draw(colData, {
        title: 'Class hours per day',
        colors: ['#7a1a3a'],
        legend: { position: 'none' },
        vAxis: { title: 'Hours', minValue: 0, format: '0' },
        hAxis: { title: 'Day' },
        chartArea: { width: '85%', height: '65%' }
      });
    }
  },
  template: `
    <div class="panel gap">
      <p class="empty" v-if="!hasData">No classes found for this semester.</p>
      <div v-show="hasData">
        <p>Hours spent on each subject. Total: <b>{{ total }}</b> hours per week &middot; Busiest day: <b>{{ busiest }}</b></p>
        <div ref="pie" style="width:100%;height:340px"></div>
        <div ref="col" style="width:100%;height:340px"></div>
      </div>
    </div>`
};