// Course list on top, daily / weekly timetable and clash detection below
export default {
  inheritAttrs: false,
  props: ['user', 'subjects', 'schedule'],
  emits: ['go'],
  data() {
    const today = new Date().getDay() + 1;
    return { mode: 'daily', weekOffset: 0, selectedDay: today >= 2 && today <= 6 ? today : 2,
             days: [2,3,4,5,6].map(no => ({ no, name: DAYS[no] })) };
  },
  computed: {
      dailyClasses() { return this.schedule.filter(c => c.hari === this.selectedDay); },
      clashes() {
        const out = [], list = this.schedule;
        list.forEach((a, i) => list.slice(i + 1).forEach(b => { if (a.hari === b.hari && a.start < b.end && b.start < a.end) out.push({ a, b }); }));
        return out;
      },
      weekStart() {
        const d = new Date();
        d.setDate(d.getDate() - ((d.getDay() + 6) % 7) + this.weekOffset * 7);
        d.setHours(0, 0, 0, 0);
        return d;
      },
      weekEnd() { const d = new Date(this.weekStart); d.setDate(d.getDate() + 4); return d; },
  },
  methods: {
    nameOf(kod) { const s = this.subjects.find(x => x.kod_subjek === kod); return s ? s.nama_subjek : ''; },
      dayName(no) { return DAYS[no] || ''; },
      formatDate(d) { return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); },
      dateForDay(no) { const d = new Date(this.weekStart); d.setDate(d.getDate() + no - 2); return d; },
      formatDayDate(no) { return this.dateForDay(no).getDate(); },
      classesForDay(no) { return this.schedule.filter(c => c.hari === no); },
      isClash(c) { return this.clashes.some(x => x.a === c || x.b === c); },
  },
  template: `
  <div>
      <div class="panel gap">
        <div class="eyebrow">This semester</div><h3>Courses</h3>
        <div v-if="!subjects.length" class="empty">No courses found for this semester.</div>
        <div class="cls" v-for="s in subjects">
          <b>{{ s.kod_subjek }}<span v-if="s.seksyen"> &middot; SEC {{ s.seksyen }}</span></b>{{ s.nama_subjek }}
        </div>
      </div>

      <!-- DAILY / WEEKLY CONTROLS -->
      <div class="tm-controls">

        <div class="tm-toggle">

          <button
            :class="{active: mode === 'daily'}"
            @click="mode='daily'">
            Daily
          </button>

          <button
            :class="{active: mode === 'weekly'}"
            @click="mode='weekly'">
            Weekly
          </button>

        </div>

        <div class="tm-nav">

          <button @click="weekOffset--">&lsaquo;</button>

          <div class="tm-week">
            {{ formatDate(weekStart) }} – {{ formatDate(weekEnd) }}
          </div>

          <button @click="weekOffset++">&rsaquo;</button>

        </div>

      </div>

      <!-- LECTURER READ ONLY NOTICE -->
      <div class="tm-notice" v-if="user.role === 'lecturer'">

        <b>◉ Read-only timetable access</b>

        You can view your daily and weekly teaching schedule.
        Creating, editing and deleting timetable records are
        not available for lecturer accounts.

      </div>

      <!-- DAY SELECTOR -->
      <div class="tm-days" v-if="mode === 'daily'">

        <button
          class="tm-day"
          v-for="d in days"
          :key="d.no"
          :class="{active: selectedDay === d.no}"
          @click="selectedDay=d.no">

          <small>{{ d.name.slice(0,3).toUpperCase() }}</small>
          <strong>{{ formatDayDate(d.no) }}</strong>

        </button>

      </div>

      <!-- DAILY VIEW -->
      <div v-if="mode === 'daily'" class="tm-panel">

        <h3>{{ dayName(selectedDay) }}</h3>

        <div class="tm-subtitle">
          {{ dailyClasses.length }} scheduled classes
        </div>

        <div v-if="!dailyClasses.length" class="tm-empty">
          No classes scheduled for this day.
        </div>

        <div
          class="tm-class"
          v-for="(c,i) in dailyClasses"
          :key="i"
          :class="{clash: isClash(c)}">

          <div>
            <span class="tm-course">{{ c.kod }}</span>
            <span class="tm-section">SEC {{ c.seksyen }}</span>
            <span v-if="isClash(c)"> ⚠️</span>
          </div>

          <h4>{{ nameOf(c.kod) || c.kod }}</h4>

          <div class="tm-info">
            <span>◷ {{ c.time }}</span>
            <span>⌖ {{ c.room || 'Room not specified' }}</span>
          </div>

        </div>

      </div>

      <!-- WEEKLY VIEW -->
      <div v-if="mode === 'weekly'" class="tm-weekly">

        <div
          class="tm-weekday"
          v-for="d in days"
          :key="d.no">

          <h3>{{ d.name }}</h3>

          <div class="tm-date">
            {{ formatDate(dateForDay(d.no)) }}
          </div>

          <div
            v-if="classesForDay(d.no).length === 0"
            class="tm-subtitle">
            No classes
          </div>

          <div
            class="tm-class"
            v-for="(c,i) in classesForDay(d.no)"
            :key="i"
            :class="{clash: isClash(c)}">

            <div>
              <span class="tm-course">{{ c.kod }}</span>
              <span class="tm-section">SEC {{ c.seksyen }}</span>
            </div>

            <h4>{{ nameOf(c.kod) || c.kod }}</h4>

            <div class="tm-info">
              <div>◷ {{ c.time }}</div>
              <div>⌖ {{ c.room || 'Room not specified' }}</div>
            </div>

            <small v-if="isClash(c)" style="color:#b32635">
              ⚠ Clash detected
            </small>

          </div>

        </div>

      </div>

      <!-- CLASH DETECTION -->
      <div class="tm-clash">

        <h3>⚠ CLASH DETECTION</h3>

        <div v-if="!clashes.length">
          <p>No timetable clashes detected.</p>
          <small>Your scheduled classes do not overlap.</small>
        </div>

        <div v-else>
          <p v-for="(cl,i) in clashes" :key="i">

            <b>{{ dayName(cl.a.hari) }}:</b>
            {{ cl.a.kod }} and {{ cl.b.kod }}

            <br>

            <small>
              {{ cl.a.time }} / {{ cl.b.time }}
            </small>

          </p>
        </div>

      </div>

      <button class="btn-main alt" @click="$emit('go', 'other-user')">View another user's timetable</button>
  </div>`
};
