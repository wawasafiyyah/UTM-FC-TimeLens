// Free Slot Finder (UC006) - calculated from the loaded timetable
// schedule rows (from buildSchedule in app.js): { kod, seksyen, hari, room, start, end, time }
// hari: 2 = Monday ... 6 = Friday ; start/end = hour of the day (e.g. 10, 12)
const DAY_NAMES = { 2: 'Monday', 3: 'Tuesday', 4: 'Wednesday', 5: 'Thursday', 6: 'Friday' };
const DAY_START = 8;   // 8am
const DAY_END = 18;    // 6pm

const hourLabel = h => (h % 12 || 12) + (h < 12 || h === 24 ? 'am' : 'pm');

export default {
  inheritAttrs: false,
  props: ['user', 'subjects', 'schedule', 'cur'],
  computed: {
    days() {
      return [2, 3, 4, 5, 6].map(no => {
        const list = this.schedule
          .filter(c => c.hari === no)
          .sort((a, b) => a.start - b.start);
        const slots = [];
        let last = DAY_START;
        for (const c of list) {
          if (c.start > last) slots.push({ from: last, to: c.start });
          last = Math.max(last, c.end);   // also handles overlapping classes
        }
        if (last < DAY_END) slots.push({ from: last, to: DAY_END });
        return { no, name: DAY_NAMES[no], classes: list.length, slots };
      });
    }
  },
  methods: {
    label(h) { return hourLabel(h); }
  },
  template: `
    <div>
      <p class="empty" v-if="!schedule.length">No classes found for this semester.</p>
      <div v-else>
        <div class="panel gap" v-for="d in days" :key="d.no">
          <div class="eyebrow">{{ d.classes }} {{ d.classes === 1 ? 'class' : 'classes' }}</div>
          <h3>{{ d.name }}</h3>
          <p class="empty" v-if="!d.slots.length">No free slots</p>
          <div class="cls" v-for="s in d.slots" :key="s.from">
            <b>{{ label(s.from) }} - {{ label(s.to) }}</b>
            <span>{{ s.to - s.from }} hour{{ s.to - s.from === 1 ? '' : 's' }} free</span>
          </div>
        </div>
      </div>
    </div>`
};