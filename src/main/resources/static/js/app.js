/* Trang khách (index.html). Cần nạp common.js trước file này. */

let currentFlights = [];
let selectedFlight = null;
let passengerCount = 0;
let currentBookingForPayment = null;

// ===== Điều hướng giữa các trang =====
function showPage(pageId) {
  document.querySelectorAll('.page').forEach(p => p.classList.add('hidden'));
  $(pageId).classList.remove('hidden');
  document.querySelectorAll('[data-page]').forEach(b =>
    b.classList.toggle('active', b.dataset.page === pageId));
  $('sidebar').classList.remove('open');

  if (pageId === 'accountPage') loadAccountInfo();
  if (pageId === 'myBookingsPage') loadMyBookings();
}
document.querySelectorAll('[data-page]').forEach(b =>
  b.addEventListener('click', () => showPage(b.dataset.page)));

function gateHtml(text) {
  return `<div class="gate"><p>${esc(text)}</p><button class="btn" onclick="openAuth('login')">Đăng nhập</button></div>`;
}

// ===== Đăng nhập / đăng ký =====
function openAuth(tab) {
  switchAuth(tab);
  openModal('authModal');
}

function switchAuth(tab) {
  const isLogin = tab === 'login';
  $('loginForm').classList.toggle('hidden', !isLogin);
  $('registerForm').classList.toggle('hidden', isLogin);
  $('tabLogin').classList.toggle('active', isLogin);
  $('tabRegister').classList.toggle('active', !isLogin);
}

// Lưu phiên rồi chuyển trang: admin vào thẳng trang quản trị, khách ở lại trang chủ
function onAuthSuccess(data) {
  Auth.save(data);
  if (data.role === 'ADMIN') {
    location.href = 'admin.html';
    return;
  }
  closeModalById('authModal');
  renderAuth();
  toast('Xin chào ' + (data.fullName || data.email), 'success');
}

async function login() {
  try {
    const data = await api('/auth/login', {
      method: 'POST', auth: false,
      body: { email: $('loginEmail').value.trim(), password: $('loginPassword').value }
    });
    onAuthSuccess(data);
  } catch (e) {
    toast(e.status === 401 || e.status === 403 ? 'Sai email hoặc mật khẩu' : e.message, 'error');
  }
}

async function register() {
  try {
    const data = await api('/auth/register', {
      method: 'POST', auth: false,
      body: {
        fullName: $('regFullName').value.trim(),
        email: $('regEmail').value.trim(),
        password: $('regPassword').value,
        phone: $('regPhone').value.trim()
      }
    });
    onAuthSuccess(data);
  } catch (e) {
    toast('Đăng ký thất bại: ' + e.message, 'error');
  }
}

function logout() {
  Auth.clear();
  renderAuth();
  showPage('searchPage');
}

// Khi menu thu gọn, khối đăng nhập bị ẩn nên bấm vào chip trên cùng để đăng nhập / xem tài khoản
function topChipClick() {
  if (Auth.token) showPage('accountPage'); else openAuth('login');
}

function renderAuth() {
  const logged = !!Auth.token;
  $('sideGuest').classList.toggle('hidden', logged);
  $('sideUser').classList.toggle('hidden', !logged);
  $('adminLink').classList.toggle('hidden', !(logged && Auth.role === 'ADMIN'));
  $('topChip').textContent = logged ? 'Xin chào, ' + (Auth.name || Auth.email) : 'Xin chào, khách';
  if (logged) {
    $('sideUserName').textContent = Auth.name || Auth.email;
    $('sideUserEmail').textContent = Auth.email;
  }
}

// ===== Tìm chuyến bay =====
// Hiện tên thành phố dưới mỗi ô mã sân bay (HAN → Hà Nội, Việt Nam)
function updateCityChips() {
  document.querySelectorAll('input.ap').forEach(inp => {
    const chip = inp.closest('.field').querySelector('.city-chip');
    const city = airportCity(inp.value);
    chip.innerHTML = city ? `<span>${esc(city)}, Việt Nam</span>` : '';
  });
}

function swapAirports(fromId, toId) {
  const a = $(fromId), b = $(toId);
  [a.value, b.value] = [b.value, a.value];
  updateCityChips();
}

// ===== 5 tab trong thẻ tìm chuyến =====
const TAB_TITLES = { buy: 'Chuyến bay', status: 'Trạng thái chuyến bay', schedule: 'Lịch bay' };

function showSearchTab(tab) {
  document.querySelectorAll('.search-tab').forEach(b => b.classList.toggle('active', b.dataset.stab === tab));
  document.querySelectorAll('.spanel').forEach(p => p.classList.toggle('hidden', p.id !== 'sp-' + tab));
  showPage('searchPage');
  // Kết quả của tab trước không còn phù hợp
  $('resultTitle').textContent = TAB_TITLES[tab] || 'Chuyến bay';
  $('flightList').innerHTML = '';
  $('flightSub').textContent = {
    buy: 'Nhập mã sân bay 3 chữ (VD: HAN, SGN, DAD, PQC) và ngày bay.',
    manage: 'Nhập mã đặt chỗ và họ hành khách để xem hoặc thanh toán vé.',
    checkin: 'Nhập mã đặt chỗ và họ hành khách để làm thủ tục.',
    status: 'Tra cứu chuyến bay theo số hiệu hoặc đường bay.',
    schedule: 'Chọn điểm đi và điểm đến để xem lịch bay.'
  }[tab];
  // Tab Quản lý / Làm thủ tục hiện kết quả trong cửa sổ vé nên không cần khung kết quả
  $('searchPage').classList.toggle('hidden', tab === 'manage' || tab === 'checkin');
}

async function searchFlights() {
  const from = $('searchFrom').value.trim().toUpperCase();
  const to = $('searchTo').value.trim().toUpperCase();
  const date = $('searchDate').value;

  if (!from || !to || !date) {
    toast('Vui lòng nhập điểm đi, điểm đến và ngày bay', 'error');
    return;
  }
  if (from === to) {
    toast('Điểm đi và điểm đến không được trùng nhau', 'error');
    return;
  }

  showPage('searchPage');
  $('resultTitle').textContent = 'Chuyến bay';
  $('flightList').innerHTML = '<div class="empty">Đang tìm chuyến bay...</div>';
  try {
    currentFlights = await api('/flights/search', {
      method: 'POST', auth: false,
      body: { departureAirport: from, arrivalAirport: to, departureDate: date }
    });
    $('flightSub').textContent = `${from} → ${to} · ${fmtDate(date)} · ${currentFlights.length} chuyến`;
    renderFlights(currentFlights);
  } catch (e) {
    $('flightList').innerHTML = `<div class="empty">${esc(e.message)}</div>`;
  }
}

const canBook = f => (f.status === 'SCHEDULED' || f.status === 'DELAYED') && f.availableSeatsEconomy > 0;

function renderFlights(flights, showStatus) {
  if (flights.length === 0) {
    $('flightList').innerHTML = '<div class="empty">Không tìm thấy chuyến bay phù hợp. Hãy thử ngày hoặc tuyến khác.</div>';
    return;
  }
  $('flightList').innerHTML = flights.map((f, idx) => `
    <div class="flight-card">
      <div class="flight-main">
        <div class="flight-airline"><b>${esc(f.flightCode)}</b> · ${esc(f.airline)}</div>
        <div class="flight-route">
          <div class="flight-point"><span class="code">${esc(f.departureAirport)}</span><span class="time">${fmtTime(f.departureTime)}</span></div>
          <div class="flight-line"><span>✈</span></div>
          <div class="flight-point"><span class="code">${esc(f.arrivalAirport)}</span><span class="time">${fmtTime(f.arrivalTime)}</span></div>
        </div>
        <div class="flight-meta">${showStatus ? statusBadge(f.status, FLIGHT_STATUS) + ' · ' : ''}${fmtDate(f.departureTime)} · Còn ${f.availableSeatsEconomy} ghế Economy${f.availableSeatsBusiness > 0 ? ' · ' + f.availableSeatsBusiness + ' ghế Business' : ''}${f.status === 'DELAYED' && !showStatus ? ' · <b style="color:#b45309">Chuyến bay hoãn</b>' : ''}</div>
      </div>
      <div class="flight-side">
        <div class="flight-price"><small>Từ</small>${money(f.priceEconomy)}</div>
        ${canBook(f) ? `<button class="btn gold" onclick="openBookingModal(${idx})">Đặt vé</button>` : '<span class="muted" style="font-size:.85rem">Không còn bán</span>'}
      </div>
    </div>
  `).join('');
}

// ===== Đặt vé =====
function openBookingModal(idx) {
  if (!Auth.token) {
    toast('Vui lòng đăng nhập trước khi đặt vé', 'error');
    openAuth('login');
    return;
  }
  selectedFlight = currentFlights[idx];
  const f = selectedFlight;
  $('bookingFlightInfo').innerHTML = `
    <b>${esc(f.flightCode)}</b> · ${esc(f.airline)}<br>
    ${esc(f.departureAirport)} → ${esc(f.arrivalAirport)} · ${fmtDateTime(f.departureTime)}<br>
    <small>Economy ${money(f.priceEconomy)}${f.priceBusiness ? ' · Business ' + money(f.priceBusiness) : ''}</small>`;

  passengerCount = 0;
  $('passengerForms').innerHTML = '';
  addPassengerForm();
  openModal('bookingModal');
}

function addPassengerForm() {
  const idx = ++passengerCount;
  const hasBiz = selectedFlight && selectedFlight.availableSeatsBusiness > 0 && selectedFlight.priceBusiness > 0;
  const div = document.createElement('div');
  div.className = 'passenger-form';
  div.innerHTML = `
    <div class="p-title"><span>Hành khách ${idx}</span>${idx > 1 ? '<button type="button" class="p-remove">Xóa</button>' : ''}</div>
    <input type="text" placeholder="Họ tên (như trên giấy tờ)" class="p-name">
    <div class="row2">
      <input type="text" placeholder="CMND/CCCD" class="p-idnumber">
      <input type="date" class="p-dob" title="Ngày sinh">
    </div>
    <select class="p-class">
      <option value="ECONOMY">Economy</option>
      ${hasBiz ? '<option value="BUSINESS">Business</option>' : ''}
    </select>`;
  div.querySelector('.p-class').addEventListener('change', updateBookingTotal);
  const rm = div.querySelector('.p-remove');
  if (rm) rm.addEventListener('click', () => { div.remove(); updateBookingTotal(); });
  $('passengerForms').appendChild(div);
  updateBookingTotal();
}

function updateBookingTotal() {
  if (!selectedFlight) return;
  let total = 0;
  document.querySelectorAll('.passenger-form .p-class').forEach(s => {
    total += s.value === 'BUSINESS' ? selectedFlight.priceBusiness : selectedFlight.priceEconomy;
  });
  $('bookingTotal').textContent = money(total);
}

async function submitBooking() {
  const passengers = Array.from(document.querySelectorAll('.passenger-form')).map(f => ({
    fullName: f.querySelector('.p-name').value.trim(),
    idNumber: f.querySelector('.p-idnumber').value.trim(),
    dateOfBirth: f.querySelector('.p-dob').value || null,
    seatClass: f.querySelector('.p-class').value
  }));

  if (passengers.some(p => !p.fullName)) {
    toast('Vui lòng nhập đủ tên hành khách', 'error');
    return;
  }

  const btn = $('submitBookingBtn');
  btn.disabled = true;
  try {
    const booking = await api('/bookings', {
      method: 'POST',
      body: { flightId: selectedFlight.id, passengers }
    });
    closeModalById('bookingModal');
    renderTicket(booking);
    openModal('ticketModal');
    searchFlights(); // cập nhật số ghế còn lại
  } catch (e) {
    toast('Đặt vé thất bại: ' + e.message, 'error');
  } finally {
    btn.disabled = false;
  }
}

// ===== Vé =====
function renderTicket(b) {
  const cls = b.status === 'CONFIRMED' || b.status === 'COMPLETED' ? 'confirmed'
            : (b.status === 'CANCELLED' ? '' : 'pending');

  const passengersHtml = (b.passengers || []).map(p => `
    <div class="passenger-row">
      <span>${esc(p.fullName)}</span>
      <span>${p.seatClass === 'BUSINESS' ? 'Business' : 'Economy'}${p.seatNumber ? ' · Ghế ' + esc(p.seatNumber) : ''}${p.checkedIn ? ' · <span class="done">✓ Đã làm thủ tục</span>' : ''}</span>
    </div>`).join('');

  let note = '';
  if (b.status === 'PENDING' && b.expiresAt) {
    note = `<div class="ticket-expire">⏰ Giữ chỗ đến ${fmtDateTime(b.expiresAt)} — vui lòng thanh toán trước thời hạn</div>`;
  } else if (b.status === 'AWAITING_CONFIRMATION') {
    note = '<div class="ticket-expire info">⏳ Đang xử lý — chờ admin xác nhận thanh toán</div>';
  }

  const actions = b.status === 'PENDING' && !Auth.token ? `
    <div class="ticket-actions"><button class="btn block" onclick="closeModalById('ticketModal');openAuth('login')">Đăng nhập để thanh toán</button></div>`
    : b.status === 'PENDING' ? `
    <div class="ticket-actions">
      <button class="btn green block" onclick="openPaymentModal('${esc(b.bookingCode)}')">💳 Chọn phương thức thanh toán</button>
    </div>` : '';

  $('ticketContainer').innerHTML = `
    <div class="ticket">
      <div class="ticket-header">
        <h2>✈ Vé máy bay</h2>
        <span class="ticket-status ${cls}">${esc(BOOKING_STATUS[b.status] || b.status)}</span>
      </div>
      <div class="ticket-code-box">
        <div class="label">Mã đặt chỗ</div>
        <div class="code">${esc(b.bookingCode)}</div>
      </div>
      <div class="ticket-section">
        <div class="ticket-section-title">Thông tin chuyến bay</div>
        <div class="ticket-row"><span class="label">Số hiệu</span><span class="value">${esc(b.flightCode)}</span></div>
        <div class="ticket-row"><span class="label">Hành trình</span><span class="value">${esc(b.departureAirport)} → ${esc(b.arrivalAirport)}</span></div>
        ${b.departureTime ? `<div class="ticket-row"><span class="label">Khởi hành</span><span class="value">${fmtDateTime(b.departureTime)}</span></div>` : ''}
        ${b.paymentMethod ? `<div class="ticket-row"><span class="label">Thanh toán</span><span class="value">${esc(PAYMENT_METHOD[b.paymentMethod] || b.paymentMethod)}</span></div>` : ''}
      </div>
      <div class="ticket-section">
        <div class="ticket-section-title">Hành khách</div>
        ${passengersHtml}
      </div>
      ${note}
      <div class="ticket-total"><span>Tổng tiền</span><span class="amount">${money(b.totalPrice)}</span></div>
      ${actions}
    </div>`;
}

async function loadAccountInfo() {
  if (!Auth.token) { $('accountInfo').innerHTML = gateHtml('Vui lòng đăng nhập để xem thông tin tài khoản.'); return; }
  try {
    const u = await api('/auth/me');
    $('accountInfo').innerHTML = `
      <div class="account-row"><span class="label">Họ tên</span><span class="value">${esc(u.fullName)}</span></div>
      <div class="account-row"><span class="label">Email</span><span class="value">${esc(u.email)}</span></div>
      <div class="account-row"><span class="label">Số điện thoại</span><span class="value">${esc(u.phone || 'Chưa cập nhật')}</span></div>
      <div class="account-row"><span class="label">Vai trò</span><span class="value">${u.role === 'ADMIN' ? 'Quản trị viên' : 'Khách hàng'}</span></div>`;
  } catch (e) {
    $('accountInfo').innerHTML = `<div class="empty">${esc(e.message)}</div>`;
  }
}

let myBookings = [];
async function loadMyBookings() {
  if (!Auth.token) { $('myBookingsList').innerHTML = gateHtml('Vui lòng đăng nhập để xem vé đã đặt.'); return; }
  try {
    myBookings = await api('/bookings/my');
    if (myBookings.length === 0) {
      $('myBookingsList').innerHTML = '<div class="empty">Bạn chưa đặt vé nào.</div>';
      return;
    }
    $('myBookingsList').innerHTML = myBookings.map((b, i) => `
      <div class="booking-item" onclick="viewBooking(${i})">
        <div class="booking-item-header">
          <span class="booking-code-small">${esc(b.bookingCode)}</span>
          ${statusBadge(b.status)}
        </div>
        <div>${esc(b.flightCode)}: ${esc(b.departureAirport)} → ${esc(b.arrivalAirport)}</div>
        <div style="color:var(--muted);font-size:.9rem">${b.passengers.length} hành khách · ${money(b.totalPrice)}</div>
      </div>`).join('');
  } catch (e) {
    $('myBookingsList').innerHTML = `<div class="empty">${esc(e.message)}</div>`;
  }
}

function viewBooking(i) {
  renderTicket(myBookings[i]);
  openModal('ticketModal');
}

// ----- Tab Quản lý đặt chỗ: mã đặt chỗ + họ, không cần đăng nhập -----
async function manageBooking() {
  const code = $('mgCode').value.trim().toUpperCase();
  const name = $('mgName').value.trim();
  if (!code || !name) { toast('Vui lòng nhập mã đặt chỗ và họ', 'error'); return; }
  try {
    const b = await api('/bookings/lookup', { method: 'POST', auth: false, body: { bookingCode: code, lastName: name } });
    renderTicket(b);
    openModal('ticketModal');
  } catch (e) { toast(e.message, 'error'); }
}

// ----- Tab Làm thủ tục -----
async function doCheckIn() {
  const code = $('ciCode').value.trim().toUpperCase();
  const name = $('ciName').value.trim();
  if (!code || !name) { toast('Vui lòng nhập mã đặt chỗ và họ', 'error'); return; }
  try {
    const b = await api('/bookings/checkin', { method: 'POST', auth: false, body: { bookingCode: code, lastName: name } });
    renderTicket(b);
    openModal('ticketModal');
    toast('Làm thủ tục thành công. Chúc quý khách có chuyến bay tốt đẹp!', 'success');
  } catch (e) { toast(e.message, 'error'); }
}

// ----- Tab Trạng thái chuyến bay -----
function setStatusMode() {
  const route = document.querySelector('input[name=stMode]:checked').value === 'route';
  $('stGridCode').classList.toggle('hidden', route);
  $('stGridRoute').classList.toggle('hidden', !route);
}

async function checkFlightStatus() {
  const route = document.querySelector('input[name=stMode]:checked').value === 'route';
  const date = route ? $('stDate2').value : $('stDate').value;
  const q = new URLSearchParams();
  if (route) {
    const from = $('stFrom').value.trim().toUpperCase(), to = $('stTo').value.trim().toUpperCase();
    if (!from || !to) { toast('Vui lòng nhập điểm đi và điểm đến', 'error'); return; }
    q.set('from', from); q.set('to', to);
  } else {
    const code = $('stCode').value.trim().toUpperCase();
    if (!code) { toast('Vui lòng nhập số hiệu chuyến bay', 'error'); return; }
    q.set('code', code);
  }
  if (!date) { toast('Vui lòng chọn ngày bay', 'error'); return; }
  q.set('date', date);

  showPage('searchPage');
  $('resultTitle').textContent = 'Trạng thái chuyến bay';
  $('flightList').innerHTML = '<div class="empty">Đang tra cứu...</div>';
  try {
    const list = await api('/flights/status?' + q.toString(), { auth: false });
    $('flightSub').textContent = `${fmtDate(date)} · ${list.length} chuyến`;
    $('flightList').innerHTML = list.length ? list.map(f => `
      <div class="fstatus-card">
        <div><div class="big-code">${esc(f.flightCode)}</div><div class="muted" style="font-size:.85rem">${esc(f.airline)}</div></div>
        <div class="row-info">
          <div><small>Hành trình</small><b>${esc(f.departureAirport)} → ${esc(f.arrivalAirport)}</b></div>
          <div><small>Khởi hành</small><b>${fmtTime(f.departureTime)}</b></div>
          <div><small>Đến nơi</small><b>${fmtTime(f.arrivalTime)}</b></div>
        </div>
        <div>${statusBadge(f.status, FLIGHT_STATUS)}</div>
      </div>`).join('')
      : '<div class="empty">Không có chuyến bay nào khớp với thông tin đã nhập.</div>';
  } catch (e) {
    $('flightList').innerHTML = `<div class="empty">${esc(e.message)}</div>`;
  }
}

// ----- Tab Tra cứu lịch bay -----
async function lookupSchedule() {
  const from = $('schFrom').value.trim().toUpperCase(), to = $('schTo').value.trim().toUpperCase();
  if (!from || !to) { toast('Vui lòng nhập điểm đi và điểm đến', 'error'); return; }
  if (from === to) { toast('Điểm đi và điểm đến không được trùng nhau', 'error'); return; }

  showPage('searchPage');
  $('resultTitle').textContent = 'Lịch bay';
  $('flightList').innerHTML = '<div class="empty">Đang tra cứu...</div>';
  try {
    currentFlights = await api(`/flights/schedule?from=${from}&to=${to}`, { auth: false });
    $('flightSub').textContent = `${from} → ${to} · ${currentFlights.length} chuyến sắp khởi hành`;
    renderFlights(currentFlights, true);
  } catch (e) {
    $('flightList').innerHTML = `<div class="empty">${esc(e.message)}</div>`;
  }
}

// ===== Thanh toán =====
function openPaymentModal(bookingCode) {
  currentBookingForPayment = bookingCode;
  $('paymentMethodSelect').classList.remove('hidden');
  $('qrPaymentSection').classList.add('hidden');
  openModal('paymentModal');
}

async function selectPayment(method) {
  try {
    const data = await api(`/bookings/${currentBookingForPayment}/payment-method`, {
      method: 'POST', body: { paymentMethod: method }
    });

    if (method === 'CASH') {
      closeModalById('paymentModal');
      toast('Đã ghi nhận thanh toán tiền mặt. Vui lòng đến quầy, admin sẽ duyệt vé của bạn.', 'success');
      renderTicket(data);
    } else {
      $('paymentMethodSelect').classList.add('hidden');
      $('qrPaymentSection').classList.remove('hidden');
      const qrData = `Chuyen khoan ve may bay - Ma dat cho: ${data.bookingCode} - So tien: ${data.totalPrice}`;
      $('qrCodeImg').src = 'https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=' + encodeURIComponent(qrData);
      $('qrAmount').textContent = 'Số tiền: ' + money(data.totalPrice);
    }
  } catch (e) {
    toast(e.message, 'error');
  }
}

async function confirmMarkPaid() {
  try {
    const data = await api(`/bookings/${currentBookingForPayment}/mark-paid`, { method: 'POST' });
    closeModalById('paymentModal');
    toast('Đã ghi nhận! Đơn của bạn đang chờ admin duyệt.', 'success');
    renderTicket(data);
  } catch (e) {
    toast(e.message, 'error');
  }
}

// ===== Khởi động =====
(function init() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  const iso = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  $('searchDate').value = iso;
  $('searchDate').min = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

  $('stDate').value = $('stDate2').value = iso;
  document.querySelectorAll('input.ap').forEach(i => i.addEventListener('input', updateCityChips));
  document.querySelectorAll('.search-tab').forEach(b => b.addEventListener('click', () => showSearchTab(b.dataset.stab)));
  // Mục "Mua vé" ở menu trái đưa về tab Mua vé
  document.querySelector('.side-item[data-page=searchPage]').addEventListener('click', () => showSearchTab('buy'));
  // Nhấn Enter trong ô nhập của tab nào thì chạy tìm kiếm của tab đó
  const enter = (ids, fn) => ids.forEach(id => $(id).addEventListener('keydown', e => { if (e.key === 'Enter') fn(); }));
  enter(['searchFrom', 'searchTo', 'searchDate'], searchFlights);
  enter(['mgCode', 'mgName'], manageBooking);
  enter(['ciCode', 'ciName'], doCheckIn);
  enter(['stCode', 'stDate', 'stFrom', 'stTo', 'stDate2'], checkFlightStatus);
  enter(['schFrom', 'schTo'], lookupSchedule);
  updateCityChips();
  renderAuth();
})();
