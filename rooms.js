
const DAYS = [
  { no: 1, name: 'Sunday' },
  { no: 2, name: 'Monday' },
  { no: 3, name: 'Tuesday' },
  { no: 4, name: 'Wednesday' },
  { no: 5, name: 'Thursday' }
];

const AJAXURL =
  (location.protocol === 'file:'
    ? 'http://web.fc.utm.my/ttms/'
    : '/ttms/') + 'web_man_webservice_json.cgi';

// Cache venue data by semester
const VENUE_CACHE = new Map();

function getHour(slot) {
  return Number(slot) + 6;
}

function formatHour(hour) {
  const h = hour % 12 || 12;
  return h + (hour < 12 || hour === 24 ? 'am' : 'pm');
}

function getRoomName(room) {
  if (!room) return '';

  if (typeof room === 'object') {
    return room.nama_ruang_singkatan ||
      room.kod_ruang ||
      room.nama_ruang ||
      '';
  }

  return String(room);
}

function getSections(subject) {
  const list = subject.seksyen_list || [];

  if (Array.isArray(list) && list.length > 0) {
    return list.map(item => {
      if (typeof item === 'object') {
        return String(
          item.seksyen ??
          item.kod_seksyen ??
          item.section ??
          ''
        );
      }

      return String(item);
    }).filter(Boolean);
  }

  const total = Number(subject.bil_seksyen || 0);

  return Array.from(
    { length: total },
    (_, index) => String(index + 1)
  );
}

function buildVenueSchedule(slots, subjects) {
  const groups = {};

  slots.forEach(slot => {
    const room = getRoomName(slot.ruang);
    if (!room) return;

    const key = [
      slot.kod_subjek,
      slot.seksyen,
      slot.hari,
      room
    ].join('|');

    if (!groups[key]) {
      groups[key] = {
        kod: slot.kod_subjek,
        seksyen: slot.seksyen,
        hari: Number(slot.hari),
        room,
        masa: []
      };
    }

    groups[key].masa.push(Number(slot.masa));
  });

  const subjectMap = new Map(
    subjects.map(subject => [
      subject.kod_subjek,
      subject.nama_subjek
    ])
  );

  const result = [];

  Object.values(groups).forEach(group => {
    const times = [...new Set(group.masa)]
      .sort((a, b) => a - b);

    if (!times.length) return;

    let start = times[0];
    let previous = start;

    const addEntry = (first, last) => {
      const startHour = getHour(first);
      const endHour = getHour(last) + 1;

      result.push({
        code: group.kod,
        name: subjectMap.get(group.kod) || '',
        section: group.seksyen,
        day: group.hari,
        room: group.room,
        start: startHour,
        end: endHour,
        time: formatHour(startHour) + '-' +
          formatHour(endHour)
      });
    };

    for (let i = 1; i < times.length; i++) {
      if (times[i] !== previous + 1) {
        addEntry(start, previous);
        start = times[i];
      }

      previous = times[i];
    }

    addEntry(start, previous);
  });

  return result.sort(
    (a, b) => a.day - b.day || a.start - b.start
  );
}

export default {
  inheritAttrs: false,

  props: ['user', 'subjects', 'schedule', 'cur'],

  data() {
    return {
      loading: true,
      error: '',
      semesters: [],
      selectedSemester: '',
      rooms: [],
      selectedRoom: '',
      subjectsData: [],
      scheduleData: [],
      times: []
    };
  },

  computed: {
    selectedSemesterInfo() {
      return this.semesters.find(
        s => (s.sesi + '|' + s.semester) ===
          this.selectedSemester
      );
    },

    days() {
      return DAYS.map(day => ({
        ...day,
        entries: this.scheduleData
          .filter(entry =>
            entry.room === this.selectedRoom &&
            entry.day === day.no
          )
          .sort((a, b) => a.start - b.start)
      }));
    },

    hasClasses() {
      return this.days.some(day => day.entries.length);
    }
  },

  methods: {
    async requestTTMS(params) {
      const query = new URLSearchParams(params).toString();

      const response = await fetch(AJAXURL + '?' + query);

      if (!response.ok) {
        throw new Error('Unable to connect to TTMS.');
      }

      const text = (await response.text()).trim();

      return text ? JSON.parse(text) : [];
    },

    async loadSemesters() {
      this.semesters = await this.requestTTMS({
        entity: 'sesisemester'
      });

      if (!this.semesters.length) {
        throw new Error('No semester data found.');
      }

      const saved = sessionStorage.getItem('sem');

      if (saved && this.semesters.some(
        s => s.sesi + '|' + s.semester === saved
      )) {
        this.selectedSemester = saved;
      } else {
        this.selectedSemester =
          this.semesters[0].sesi + '|' +
          this.semesters[0].semester;
      }
    },

    async loadVenueData() {
      this.loading = true;
      this.error = '';

      try {
        const selected = this.selectedSemesterInfo;

        if (!selected) return;

        const period = {
          sesi: selected.sesi,
          semester: selected.semester
        };

        const cacheKey =
          `${period.sesi}|${period.semester}`;

        // Use cached data if available
        if (VENUE_CACHE.has(cacheKey)) {
          const cached = VENUE_CACHE.get(cacheKey);

          this.subjectsData = cached.subjectsData;
          this.scheduleData = cached.scheduleData;
          this.rooms = cached.rooms;
          this.times = cached.times;

          if (!this.rooms.includes(this.selectedRoom)) {
            this.selectedRoom = this.rooms[0] || '';
          }

          return;
        }

        // Get all subjects
        this.subjectsData = await this.requestTTMS({
          entity: 'subjek',
          ...period
        });

        // Get every subject section
        const sections = this.subjectsData.flatMap(subject =>
          getSections(subject).map(section => ({
            kod_subjek: subject.kod_subjek,
            seksyen: section
          }))
        );

        // Request timetable in batches of 20
        const allSlots = [];
        const batchSize = 20;

        for (
          let i = 0;
          i < sections.length;
          i += batchSize
        ) {
          const batch = sections.slice(i, i + batchSize);

          const responses = await Promise.all(
            batch.map(section =>
              this.requestTTMS({
                entity: 'jadual_subjek',
                ...period,
                kod_subjek: section.kod_subjek,
                seksyen: section.seksyen
              }).catch(() => [])
            )
          );

          allSlots.push(...responses.flat());
        }

        // Process timetable
        this.scheduleData = buildVenueSchedule(
          allSlots,
          this.subjectsData
        );

        // Create unique room list
        this.rooms = [
          ...new Set(
            this.scheduleData
              .map(entry => entry.room)
              .filter(Boolean)
          )
        ].sort();

        if (!this.rooms.includes(this.selectedRoom)) {
          this.selectedRoom = this.rooms[0] || '';
        }

        // Create timetable time rows
        this.times = [
          ...new Set(
            this.scheduleData.map(entry => entry.start)
          )
        ].sort((a, b) => a - b);

        // Save data in cache
        VENUE_CACHE.set(cacheKey, {
          subjectsData: this.subjectsData,
          scheduleData: this.scheduleData,
          rooms: this.rooms,
          times: this.times
        });

      } catch (error) {
        this.error = error.message;
      } finally {
        this.loading = false;
      }
    },

    async changeSemester(event) {
      this.selectedSemester = event.target.value;

      sessionStorage.setItem(
        'sem',
        this.selectedSemester
      );

      await this.loadVenueData();
    },

    formatTime(hour) {
      return formatHour(hour);
    }
  },

  async mounted() {
    try {
      await this.loadSemesters();
      await this.loadVenueData();
    } catch (error) {
      this.error = error.message;
      this.loading = false;
    }
  },

  template: `
    <div style="display:flex; flex-direction:column; gap:24px;">

      <div>
        <div style="font-size:12px; font-weight:700; color:#8b1e3f; text-transform:uppercase; letter-spacing:1px;">
          Academic Office
        </div>

        <h2 style="font-size:26px; font-weight:800; margin:6px 0; color:#29213a;">
          Venue Timetable
        </h2>

        <p style="color:#777; font-size:14px;">
          Sunday to Thursday · Weekly teaching schedule
        </p>
      </div>

      <!-- Filters -->
      <div style="display:flex; flex-wrap:wrap; gap:16px; align-items:end;">

        <label style="display:flex; flex-direction:column; gap:8px; font-size:13px; font-weight:700; flex:1; min-width:200px;">
          Academic Session / Semester

          <select
            :value="selectedSemester"
            @change="changeSemester"
            style="padding:12px; border:1px solid #ddd; border-radius:10px; background:white; color:#29213a;"
          >
            <option
              v-for="sem in semesters"
              :key="sem.sesi + '|' + sem.semester"
              :value="sem.sesi + '|' + sem.semester"
            >
              {{ sem.sesi }} · Semester {{ sem.semester }}
            </option>
          </select>
        </label>

        <label style="display:flex; flex-direction:column; gap:8px; font-size:13px; font-weight:700; flex:1; min-width:200px;">
          Room

          <select
            v-model="selectedRoom"
            style="padding:12px; border:1px solid #ddd; border-radius:10px; background:white; color:#29213a;"
          >
            <option
              v-for="room in rooms"
              :key="room"
              :value="room"
            >
              {{ room }}
            </option>
          </select>
        </label>

      </div>

      <!-- Loading -->
      <div v-if="loading" class="panel empty gap">
        Loading venue timetable...
      </div>

      <!-- Error -->
      <div v-else-if="error" class="panel empty gap">
        {{ error }}
      </div>

      <!-- Main timetable -->
      <section
        v-else
        style="background:white; border:1px solid #e5e7eb; border-radius:16px; padding:20px;"
      >

        <h3 style="font-size:18px; font-weight:800; margin-bottom:20px; color:#29213a;">
          {{ selectedRoom || 'No venue available' }}
        </h3>

        <!-- Empty state -->
        <div
          v-if="!hasClasses"
          style="padding:40px 16px; text-align:center; border:1px dashed #ddd; border-radius:12px; color:#777;"
        >
          <div style="font-size:28px; margin-bottom:12px;">📅</div>
          No timetable data found for this room.
        </div>

        <template v-else>

          <!-- Mobile layout -->
          <div class="venue-mobile">

            <section
              v-for="day in days"
              :key="day.no"
              style="border:1px solid #e5e7eb; border-radius:12px; padding:14px; margin-bottom:14px;"
            >
              <h4 style="font-weight:800; margin-bottom:12px; color:#29213a;">
                {{ day.name }}
              </h4>

              <template v-if="day.entries.length">
                <div
                  v-for="entry in day.entries"
                  :key="entry.code + entry.section + entry.time"
                  style="background:#f5eaf0; border-left:4px solid #8b1e3f; padding:12px; margin-bottom:10px; border-radius:6px;"
                >
                  <div style="font-weight:800; color:#29213a;">
                    {{ entry.code }}
                  </div>

                  <div style="font-weight:600; font-size:13px; margin-top:4px;">
                    {{ entry.name }}
                  </div>

                  <div style="font-size:12px; margin-top:8px;">
                    Section {{ entry.section }}
                  </div>

                  <div style="font-size:12px;">
                    {{ entry.time }}
                  </div>
                </div>
              </template>

              <p
                v-else
                style="font-size:13px; color:#888;"
              >
                No scheduled classes
              </p>
            </section>

          </div>

          <!-- Desktop layout -->
          <div class="venue-desktop" style="overflow-x:auto;">

            <table style="width:100%; border-collapse:collapse; table-layout:fixed; font-size:13px;">

              <thead>
                <tr style="background:#f8f6f7;">
                  <th style="padding:14px; text-align:left; width:85px;">
                    Start
                  </th>

                  <th
                    v-for="day in days"
                    :key="day.no"
                    style="padding:14px; text-align:left;"
                  >
                    {{ day.name }}
                  </th>
                </tr>
              </thead>

              <tbody>
                <tr
                  v-for="time in times"
                  :key="time"
                  style="border-top:1px solid #eee;"
                >
                  <th style="padding:14px; text-align:left; vertical-align:top;">
                    {{ formatTime(time) }}
                  </th>

                  <td
                    v-for="day in days"
                    :key="day.no"
                    style="padding:8px; vertical-align:top;"
                  >
                    <div
                      v-for="entry in day.entries.filter(e => e.start === time)"
                      :key="entry.code + entry.section"
                      style="background:#f5eaf0; border-left:4px solid #8b1e3f; border-radius:6px; padding:10px; margin-bottom:6px; overflow-wrap:anywhere;"
                    >
                      <div style="font-weight:800; color:#29213a;">
                        {{ entry.code }}
                      </div>

                      <div style="font-weight:600; margin-top:4px;">
                        {{ entry.name }}
                      </div>

                      <div style="font-size:12px; margin-top:6px;">
                        Section {{ entry.section }}
                      </div>

                      <div style="font-size:12px;">
                        {{ entry.time }}
                      </div>
                    </div>
                  </td>
                </tr>
              </tbody>

            </table>
          </div>

        </template>
      </section>
    </div>
  `
};
