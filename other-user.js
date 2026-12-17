// Another User's Timetable - to be developed
export default {
  inheritAttrs: false,
  props: ['user', 'subjects', 'schedule', 'cur'],
  emits: ['go'],
  template: `
  <div class="panel empty gap">
    Coming soon.
    <button class="btn-main" @click="$emit('go', 'timetable')">Back</button>
  </div>`
};
