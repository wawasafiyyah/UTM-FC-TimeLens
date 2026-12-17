export default {
  name: 'Profile',
  props: ['userSession'],
  emits: ['logout'],
  template: `
  <div class="profile">
    <div class="panel pf-head">
      <div class="avatar"><i class="fa fa-user"></i></div>
      <h3>{{ userSession.full_name }}</h3>
      <span class="pf-role">{{ userSession.role }}</span>
    </div>
    <div class="panel">
      <div class="eyebrow">{{ userSession.role == 'student' ? 'Matric No.' : 'Login' }}</div>
      <p>{{ userSession.login_name }}</p>
      <div class="eyebrow">Description</div>
      <p>{{ userSession.description }}</p>
    </div>
    <button class="btn-main" @click="$emit('logout')"><i class="fa fa-sign-out"></i> Log Out</button>
  </div>`
};