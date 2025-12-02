/* DentApoint - Simple front-end demo using localStorage
   - Roles: patient (registered) and admin (predefined)
   - Data models saved in localStorage:
      users: [{id,name,email,phone,password,role}]
      services: [{id,name,duration}]
      dentists: [{id,name}]
      appointments: [{id,userId,serviceId,dentistId,date,time,status,notes,createdAt}]
   - Status: Pending, Approved, Completed, Cancelled
*/

// --------- Utilities ----------
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const todayISO = () => new Date().toISOString().slice(0, 10);

// Local storage helpers
const storage = {
  get(key) { return JSON.parse(localStorage.getItem(key) || 'null'); },
  set(key, val) { localStorage.setItem(key, JSON.stringify(val)); }
};

// Initialize default data if missing
function initDefaults() {
  if (!storage.get('users')) {
    // default admin
    storage.set('users', [
      { id: uid(), name: 'Administrator', email: 'admin@clinic', phone: '', password: 'admin123', role: 'admin' }
    ]);
  }
  if (!storage.get('services')) {
    storage.set('services', [
      { id: uid(), name: 'Cleaning (Tooth scaling)', duration: 30 },
      { id: uid(), name: 'Filling', duration: 45 },
      { id: uid(), name: 'Extraction', duration: 30 },
      { id: uid(), name: 'Check-up', duration: 15 }
    ]);
  }
  if (!storage.get('dentists')) {
    storage.set('dentists', [
      { id: uid(), name: 'Dr. Maria Santos' },
      { id: uid(), name: 'Dr. John Reyes' }
    ]);
  }
  if (!storage.get('appointments')) {
    storage.set('appointments', []);
  }
}
initDefaults();

// --------- Router / UI helpers ----------
const sections = {
  home: $('#home'),
  register: $('#register'),
  login: $('#login'),
  'admin-login': $('#admin-login'),
  'patient-dashboard': $('#patient-dashboard'),
  booking: $('#booking'),
  'admin-dashboard': $('#admin-dashboard'),
};

function show(sectionId) {
  Object.values(sections).forEach(s => s.classList.add('hidden'));
  sections[sectionId].classList.remove('hidden');
  // footer visibility
  $('#footer').classList.toggle('hidden', sectionId === 'home' || sectionId === 'register' || sectionId === 'login' || sectionId === 'admin-login');
  renderNav();
}

function renderNav() {
  const nav = $('#nav-links');
  const currentUser = getCurrentUser();
  if (!currentUser) {
    nav.innerHTML = `<a href="#" id="nav-home">Home</a>`;
    $('#nav-home').onclick = (e) => { e.preventDefault(); show('home') };
  } else if (currentUser.role === 'patient') {
    nav.innerHTML = `<a href="#" id="nav-dashboard">Dashboard</a> <a href="#" id="nav-logout">Logout</a>`;
    $('#nav-dashboard').onclick = (e) => { e.preventDefault(); show('patient-dashboard'); refreshPatientDashboard(); };
    $('#nav-logout').onclick = (e) => { e.preventDefault(); logout(); };
  } else if (currentUser.role === 'admin') {
    nav.innerHTML = `<a href="#" id="nav-admin">Admin</a> <a href="#" id="nav-logout">Logout</a>`;
    $('#nav-admin').onclick = (e) => { e.preventDefault(); show('admin-dashboard'); refreshAdminDashboard(); };
    $('#nav-logout').onclick = (e) => { e.preventDefault(); logout(); };
  }
}

// --------- Auth helpers ----------
function getCurrentUser() {
  return storage.get('currentUser');
}
function setCurrentUser(user) {
  storage.set('currentUser', user);
  renderNav();
}
function logout() {
  storage.set('currentUser', null);
  show('home');
}

// --------- Registration & Login ----------
$('#btn-show-register').onclick = () => show('register');
$('#btn-show-login').onclick = () => show('login');
$('#btn-show-admin-login').onclick = () => show('admin-login');

$('#btn-register-back').onclick = () => show('home');
$('#btn-login-back').onclick = () => show('home');
$('#btn-admin-back').onclick = () => show('home');

$('#form-register').onsubmit = (e) => {
  e.preventDefault();
  const name = $('#reg-name').value.trim();
  const email = $('#reg-email').value.trim().toLowerCase();
  const phone = $('#reg-phone').value.trim();
  const password = $('#reg-password').value;
  if (!name || !email || !password) { alert('Please fill required fields'); return; }

  const users = storage.get('users') || [];
  if (users.find(u => u.email === email)) { alert('Email already registered. Please login.'); return; }

  const newUser = { id: uid(), name, email, phone, password, role: 'patient' };
  users.push(newUser);
  storage.set('users', users);
  setCurrentUser(newUser);
  alert('Registration successful. You are logged in.');
  $('#reg-name').value = ''; $('#reg-email').value = ''; $('#reg-phone').value = ''; $('#reg-password').value = '';
  show('patient-dashboard');
  refreshPatientDashboard();
};

$('#form-login').onsubmit = (e) => {
  e.preventDefault();
  const email = $('#login-email').value.trim().toLowerCase();
  const pwd = $('#login-password').value;
  const users = storage.get('users') || [];
  const u = users.find(x => x.email === email && x.password === pwd && x.role === 'patient');
  if (!u) { alert('Invalid credentials or not a patient.'); return; }
  setCurrentUser(u);
  $('#login-email').value = ''; $('#login-password').value = '';
  show('patient-dashboard');
  refreshPatientDashboard();
};

$('#form-admin-login').onsubmit = (e) => {
  e.preventDefault();
  const email = $('#admin-email').value.trim().toLowerCase();
  const pwd = $('#admin-password').value;
  const users = storage.get('users') || [];
  const u = users.find(x => x.email === email && x.password === pwd && x.role === 'admin');
  if (!u) { alert('Invalid admin credentials.'); return; }
  setCurrentUser(u);
  show('admin-dashboard');
  refreshAdminDashboard();
};

// Logout buttons
$('#btn-logout').onclick = logout;
$('#btn-admin-logout').onclick = logout;

// --------- Patient Dashboard and Booking UI ----------
function refreshPatientDashboard() {
  const user = getCurrentUser();
  if (!user || user.role !== 'patient') return;
  $('#patient-name').textContent = user.name.split(' ')[0];
  const appts = storage.get('appointments') || [];
  const services = storage.get('services') || [];
  const dentists = storage.get('dentists') || [];

  // upcoming: future or approved upcoming
  const upcoming = appts.filter(a => a.userId === user.id && a.status !== 'Cancelled')
    .sort((a, b) => a.date + b.time > b.date + a.time ? 1 : -1);
  const upList = $('#upcoming-list'); upList.innerHTML = '';
  const histList = $('#history-list'); histList.innerHTML = '';

  upcoming.forEach(a => {
    const svc = services.find(s => s.id === a.serviceId)?.name || 'Service';
    const den = dentists.find(d => d.id === a.dentistId)?.name || 'Dentist';
    const li = document.createElement('li');
    li.innerHTML = `<div>
        <strong>${svc}</strong><div class="muted">${den} • ${a.date} ${a.time}</div>
      </div>
      <div>
        <small class="muted">${a.status}</small>
        ${a.status === 'Pending' ? `<button class="btn small" onclick="cancelAppointment('${a.id}')">Cancel</button>` : ''}
      </div>`;
    upList.appendChild(li);
  });

  // history: appointments marked Completed OR past date
  const past = appts.filter(a => a.userId === user.id && (a.status === 'Completed' || (a.date < todayISO() && a.status !== 'Cancelled')))
    .sort((a, b) => b.date + b.time.localeCompare(a.date + a.time));
  past.forEach(a => {
    const svc = services.find(s => s.id === a.serviceId)?.name || 'Service';
    const den = dentists.find(d => d.id === a.dentistId)?.name || 'Dentist';
    const li = document.createElement('li');
    li.innerHTML = `<div>
        <strong>${svc}</strong><div class="muted">${den} • ${a.date} ${a.time}</div>
      </div>
      <div><small class="muted">${a.status}</small></div>`;
    histList.appendChild(li);
  });
}

window.cancelAppointment = function (id) {
  if (!confirm('Cancel this appointment?')) return;
  const appts = storage.get('appointments') || [];
  const idx = appts.findIndex(a => a.id === id);
  if (idx === -1) return alert('Not found');
  appts[idx].status = 'Cancelled';
  storage.set('appointments', appts);
  alert('Appointment cancelled.');
  refreshPatientDashboard();
};

// show booking form
$('#btn-open-book').onclick = () => {
  populateBookingForm();
  show('booking');
};

// populate booking selects
function populateBookingForm() {
  const services = storage.get('services') || [];
  const dentists = storage.get('dentists') || [];
  const serviceSel = $('#book-service'); serviceSel.innerHTML = '';
  services.forEach(s => { const opt = document.createElement('option'); opt.value = s.id; opt.textContent = s.name; serviceSel.appendChild(opt); });

  const denSel = $('#book-dentist'); denSel.innerHTML = '';
  dentists.forEach(d => { const opt = document.createElement('option'); opt.value = d.id; opt.textContent = d.name; denSel.appendChild(opt); });

  // default date to tomorrow or today allowed
  $('#book-date').value = todayISO();
  updateTimeSlots();
}

$('#book-date').onchange = updateTimeSlots;
$('#book-dentist').onchange = updateTimeSlots;

function generateTimeOptions() {
  // simple clinic times: 09:00 - 16:00 every 30 min
  const times = [];
  for (let h = 9; h <= 16; h++) {
    times.push(`${String(h).padStart(2, '0')}:00`);
    if (h !== 16) times.push(`${String(h).padStart(2, '0')}:30`);
  }
  return times;
}

function updateTimeSlots() {
  const timeSel = $('#book-time'); timeSel.innerHTML = '';
  const times = generateTimeOptions();
  // remove slots already booked for selected dentist on selected date
  const date = $('#book-date').value;
  const dentistId = $('#book-dentist').value;
  const appts = storage.get('appointments') || [];
  const taken = appts.filter(a => a.dentistId === dentistId && a.date === date && a.status !== 'Cancelled')
    .map(a => a.time);
  times.forEach(t => {
    const opt = document.createElement('option'); opt.value = t; opt.textContent = t;
    if (taken.includes(t)) { opt.disabled = true; opt.textContent += ' — (booked)'; }
    timeSel.appendChild(opt);
  });
}

// handle booking submit
$('#form-book').onsubmit = (e) => {
  e.preventDefault();
  const current = getCurrentUser();
  if (!current) { alert('Please login again.'); show('login'); return; }
  const serviceId = $('#book-service').value;
  const dentistId = $('#book-dentist').value;
  const date = $('#book-date').value;
  const time = $('#book-time').value;
  const notes = $('#book-notes').value.trim();
  if (!serviceId || !dentistId || !date || !time) { alert('Please complete form'); return; }
  // avoid double booking same dentist/time
  const appts = storage.get('appointments') || [];
  const conflict = appts.find(a => a.dentistId === dentistId && a.date === date && a.time === time && a.status !== 'Cancelled');
  if (conflict) { alert('Selected slot is no longer available. Please pick another time.'); updateTimeSlots(); return; }
  const newAppt = {
    id: uid(),
    userId: current.id,
    serviceId, dentistId,
    date, time,
    status: 'Pending',
    notes,
    createdAt: new Date().toISOString()
  };
  appts.push(newAppt);
  storage.set('appointments', appts);
  alert('Appointment requested. It is now Pending approval.');
  $('#book-notes').value = '';
  show('patient-dashboard');
  refreshPatientDashboard();
};

// back button from booking
$('#btn-book-back').onclick = () => show('patient-dashboard');

// -------- Admin functions ----------
function refreshAdminDashboard() {
  const services = storage.get('services') || [];
  const dentists = storage.get('dentists') || [];
  const appts = storage.get('appointments') || [];
  const users = storage.get('users') || [];

  // pending list
  const pending = appts.filter(a => a.status === 'Pending').sort((a, b) => a.date + b.time > b.date + b.time ? 1 : -1);
  const pendingList = $('#admin-pending-list'); pendingList.innerHTML = '';
  pending.forEach(a => {
    const user = users.find(u => u.id === a.userId) || { name: 'Unknown' };
    const svc = services.find(s => s.id === a.serviceId)?.name || 'Service';
    const den = dentists.find(d => d.id === a.dentistId)?.name || 'Dentist';
    const li = document.createElement('li');
    li.innerHTML = `<div>
        <strong>${svc}</strong>
        <div class="muted">${user.name} • ${den} • ${a.date} ${a.time}</div>
      </div>
      <div>
        <button class="btn small" onclick="approveAppt('${a.id}')">Approve</button>
        <button class="btn small btn-ghost" onclick="rejectAppt('${a.id}')">Reject</button>
      </div>`;
    pendingList.appendChild(li);
  });

  // all appointments
  const allList = $('#admin-all-list'); allList.innerHTML = '';
  appts.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)).forEach(a => {
    const user = users.find(u => u.id === a.userId) || { name: 'Unknown' };
    const svc = services.find(s => s.id === a.serviceId)?.name || 'Service';
    const den = dentists.find(d => d.id === a.dentistId)?.name || 'Dentist';
    const li = document.createElement('li');
    li.innerHTML = `<div>
        <strong>${svc}</strong><div class="muted">${user.name} • ${den} • ${a.date} ${a.time}</div>
        <div class="muted small">Status: ${a.status}</div>
      </div>
      <div>
        ${a.status === 'Approved' ? `<button class="btn small" onclick="markComplete('${a.id}')">Complete</button>` : ''}
        <button class="btn small btn-ghost" onclick="adminCancel('${a.id}')">Cancel</button>
      </div>`;
    allList.appendChild(li);
  });

  // services list
  const sl = $('#service-list'); sl.innerHTML = '';
  services.forEach(s => {
    const li = document.createElement('li');
    li.innerHTML = `<div>${s.name}</div><div><button class="btn small btn-ghost" onclick="removeService('${s.id}')">Remove</button></div>`;
    sl.appendChild(li);
  });

  // dentists list
  const dl = $('#dentist-list'); dl.innerHTML = '';
  dentists.forEach(d => {
    const li = document.createElement('li');
    li.innerHTML = `<div>${d.name}</div><div><button class="btn small btn-ghost" onclick="removeDentist('${d.id}')">Remove</button></div>`;
    dl.appendChild(li);
  });
}

// Admin actions (exposed to window so inline onclick works)
window.approveAppt = function (id) {
  const appts = storage.get('appointments') || [];
  const idx = appts.findIndex(a => a.id === id);
  if (idx === -1) return alert('Not found');
  appts[idx].status = 'Approved';
  storage.set('appointments', appts);
  alert('Appointment approved.');
  refreshAdminDashboard();
};

window.rejectAppt = function (id) {
  const appts = storage.get('appointments') || [];
  const idx = appts.findIndex(a => a.id === id);
  if (idx === -1) return alert('Not found');
  appts[idx].status = 'Cancelled';
  storage.set('appointments', appts);
  alert('Appointment rejected (cancelled).');
  refreshAdminDashboard();
};

window.markComplete = function (id) {
  const appts = storage.get('appointments') || [];
  const idx = appts.findIndex(a => a.id === id);
  if (idx === -1) return alert('Not found');
  appts[idx].status = 'Completed';
  storage.set('appointments', appts);
  alert('Marked as completed.');
  refreshAdminDashboard();
};

window.adminCancel = function (id) {
  if (!confirm('Cancel this appointment?')) return;
  const appts = storage.get('appointments') || [];
  const idx = appts.findIndex(a => a.id === id);
  if (idx === -1) return alert('Not found');
  appts[idx].status = 'Cancelled';
  storage.set('appointments', appts);
  refreshAdminDashboard();
};

// Service management
$('#btn-add-service').onclick = () => {
  const name = $('#new-service-name').value.trim();
  if (!name) return alert('Enter service name');
  const services = storage.get('services') || [];
  services.push({ id: uid(), name, duration: 30 });
  storage.set('services', services);
  $('#new-service-name').value = '';
  refreshAdminDashboard();
};
window.removeService = function (id) {
  if (!confirm('Remove this service?')) return;
  let services = storage.get('services') || [];
  services = services.filter(s => s.id !== id);
  storage.set('services', services);
  refreshAdminDashboard();
};

// Dentist management
$('#btn-add-dentist').onclick = () => {
  const name = $('#new-dentist-name').value.trim();
  if (!name) return alert('Enter dentist name');
  const dentists = storage.get('dentists') || [];
  dentists.push({ id: uid(), name });
  storage.set('dentists', dentists);
  $('#new-dentist-name').value = '';
  refreshAdminDashboard();
};
window.removeDentist = function (id) {
  if (!confirm('Remove this dentist?')) return;
  let dentists = storage.get('dentists') || [];
  dentists = dentists.filter(d => d.id !== id);
  storage.set('dentists', dentists);
  refreshAdminDashboard();
};

// initial UI
show('home');
renderNav();
