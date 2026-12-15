const API_BASE = '/api';
let authToken = localStorage.getItem('token'); // lưu tạm token để không phải login lại mỗi lần F5
let currentUserEmail = localStorage.getItem('userEmail');
let currentFlights = [];
let selectedFlight = null;
let passengerCount = 1;

// Đọc message lỗi từ backend (GlobalExceptionHandler trả về {"message": "..."})
async function readError(res) {
  try {
    const data = await res.json();
    return data.message || 'Lỗi không xác định';
  } catch (e) {
    return 'Lỗi ' + res.status;
  }
}

// ===== INIT =====
updateAuthStatus();

function updateAuthStatus() {
  const el = document.getElementById('authStatus');
  if (authToken) {
    el.innerHTML = `Xin chào <b>${currentUserEmail}</b> <button onclick="logout()">Đăng xuất</button>`;
    document.getElementById('authSection').classList.add('hidden');
  } else {
    el.innerHTML = '';
    document.getElementById('authSection').classList.remove('hidden');
  }
}

function showTab(tab) {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
  event.target.classList.add('active');
  document.getElementById(tab + 'Tab').classList.add('active');
}

// ===== AUTH =====
async function register() {
  const body = {
    fullName: document.getElementById('regFullName').value,
    email: document.getElementById('regEmail').value,
    password: document.getElementById('regPassword').value,
    phone: document.getElementById('regPhone').value
  };

  try {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

    if (!res.ok) {
      alert('Đăng ký thất bại: ' + await readError(res));
      return;
    }

    const data = await res.json();
    saveAuth(data);
  } catch (e) {
    alert('Lỗi kết nối: ' + e.message);
  }
}

async function login() {
  const body = {
    email: document.getElementById('loginEmail').value,
    password: document.getElementById('loginPassword').value
  };

  try {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });

    if (!res.ok) {
      alert('Đăng nhập thất bại: sai email hoặc mật khẩu');
      return;
    }

    const data = await res.json();
    saveAuth(data);
  } catch (e) {
    alert('Lỗi kết nối: ' + e.message);
  }
}

function saveAuth(data) {
  authToken = data.token;
  currentUserEmail = data.email;
  localStorage.setItem('token', authToken);
  localStorage.setItem('userEmail', currentUserEmail);
  localStorage.setItem('userRole', data.role); // thêm dòng này
  updateAuthStatus();
}

function updateAuthStatus() {
  const el = document.getElementById('authStatus');
  const role = localStorage.getItem('userRole');

  if (authToken) {
    el.innerHTML = `Xin chào <b>${currentUserEmail}</b> <button onclick="logout()">Đăng xuất</button>`;
    document.getElementById('authSection').classList.add('hidden');
    document.getElementById('adminNavBtn').style.display = (role === 'ADMIN') ? 'block' : 'none';
  } else {
    el.innerHTML = '';
    document.getElementById('authSection').classList.remove('hidden');
    document.getElementById('adminNavBtn').style.display = 'none';
  }
}

function logout() {
  authToken = null;
  currentUserEmail = null;
  localStorage.removeItem('token');
  localStorage.removeItem('userEmail');
  localStorage.removeItem('userRole'); // thêm dòng này
  updateAuthStatus();
}

function logout() {
  authToken = null;
  currentUserEmail = null;
  localStorage.removeItem('token');
  localStorage.removeItem('userEmail');
  updateAuthStatus();
}

// ===== SEARCH FLIGHTS =====
async function searchFlights() {
  const from = document.getElementById('searchFrom').value.toUpperCase();
  const to = document.getElementById('searchTo').value.toUpperCase();
  const date = document.getElementById('searchDate').value;

  try {
    const res = await fetch(`${API_BASE}/flights/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        departureAirport: from,
        arrivalAirport: to,
        departureDate: date
      })
    });

    const flights = await res.json();
    currentFlights = flights;
    renderFlights(flights);
  } catch (e) {
    alert('Lỗi tìm kiếm: ' + e.message);
  }
}

function renderFlights(flights) {
  const container = document.getElementById('flightList');

  if (flights.length === 0) {
    container.innerHTML = '<p>Không tìm thấy chuyến bay nào.</p>';
    return;
  }

    const fmtTime = t => new Date(t).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
  container.innerHTML = flights.map((f, idx) => `
    <div class="flight-card">
      <div class="flight-main">
        <div class="flight-airline"><b>${f.flightCode}</b> · ${f.airline}</div>
        <div class="flight-route">
          <div class="flight-point"><span class="code">${f.departureAirport}</span><span class="time">${fmtTime(f.departureTime)}</span></div>
          <div class="flight-line"><span>✈</span></div>
          <div class="flight-point"><span class="code">${f.arrivalAirport}</span><span class="time">${fmtTime(f.arrivalTime)}</span></div>
        </div>
        <div class="flight-meta">${new Date(f.departureTime).toLocaleDateString('vi-VN')} · Còn ${f.availableSeatsEconomy} ghế Economy</div>
      </div>
      <div class="flight-side">
        <div class="flight-price">${f.priceEconomy.toLocaleString('vi-VN')}đ</div>
        <button onclick="openBookingModal(${idx})">Đặt vé</button>
      </div>
    </div>
  `).join('');
}

// ===== BOOKING =====
function openBookingModal(idx) {
  if (!authToken) {
    alert('Vui lòng đăng nhập trước khi đặt vé');
    return;
  }

  selectedFlight = currentFlights[idx];
  document.getElementById('bookingFlightInfo').innerHTML = `
    <p><b>${selectedFlight.flightCode}</b>: ${selectedFlight.departureAirport} → ${selectedFlight.arrivalAirport}</p>
  `;

  passengerCount = 1;
  document.getElementById('passengerForms').innerHTML = '';
  addPassengerForm();

  document.getElementById('bookingModal').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('bookingModal').classList.add('hidden');
}

function addPassengerForm() {
  const container = document.getElementById('passengerForms');
  const idx = passengerCount++;

  const div = document.createElement('div');
  div.className = 'passenger-form';
  div.innerHTML = `
    <input type="text" placeholder="Họ tên hành khách ${idx}" class="p-name">
    <input type="text" placeholder="CCCD (12 số)" class="p-idnumber" maxlength="12" inputmode="numeric" oninput="this.value=this.value.replace(/\D/g,'')">
    <input type="date" class="p-dob">
    <select class="p-class">
      <option value="ECONOMY">Economy</option>
      <option value="BUSINESS">Business</option>
    </select>
  `;
  container.appendChild(div);
}

async function submitBooking() {
  const forms = document.querySelectorAll('.passenger-form');
  const passengers = Array.from(forms).map(f => ({
    fullName: f.querySelector('.p-name').value.trim(),
    idNumber: f.querySelector('.p-idnumber').value.trim(),
    dateOfBirth: f.querySelector('.p-dob').value,
    seatClass: f.querySelector('.p-class').value
  }));

  for (let i = 0; i < passengers.length; i++) {
    const p = passengers[i];
    const n = i + 1;
    if (!p.fullName) {
      alert(`Hành khách ${n}: vui lòng nhập họ tên`);
      return;
    }
    if (!/^\d{12}$/.test(p.idNumber)) {
      alert(`Hành khách ${n}: CCCD phải gồm đúng 12 chữ số`);
      return;
    }
    if (!p.dateOfBirth) {
      alert(`Hành khách ${n}: vui lòng chọn ngày sinh`);
      return;
    }
    if (new Date(p.dateOfBirth) > new Date()) {
      alert(`Hành khách ${n}: ngày sinh không hợp lệ`);
      return;
    }
  }

  try {
    const res = await fetch(`${API_BASE}/bookings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + authToken
      },
      body: JSON.stringify({
        flightId: selectedFlight.id,
        passengers
      })
    });

    if (!res.ok) {
      alert('Đặt vé thất bại: ' + await readError(res));
      return;
    }

    const booking = await res.json();
    closeModal();

document.getElementById('bookingResultSection').classList.remove('hidden');
renderTicket(booking);

    searchFlights(); // refresh lại danh sách để cập nhật số ghế còn lại
  } catch (e) {
    alert('Lỗi đặt vé: ' + e.message);
  }
}
function renderTicket(booking) {
  const statusMap = {
    PENDING: { text: 'Đang giữ chỗ', class: 'pending' },
    AWAITING_CONFIRMATION: { text: 'Đang xử lý', class: 'pending' },
    CONFIRMED: { text: 'Đã xác nhận', class: 'confirmed' },
    CANCELLED: { text: 'Đã hủy', class: '' },
    COMPLETED: { text: 'Hoàn tất', class: 'confirmed' }
    };
  const status = statusMap[booking.status] || { text: booking.status, class: '' };

  const passengersHtml = booking.passengers.map(p => `
    <div class="passenger-row">
      <span>${p.fullName}</span>
      <span>${p.seatClass === 'ECONOMY' ? 'Economy' : 'Business'} ${p.seatNumber ? '· Ghế ' + p.seatNumber : ''}</span>
    </div>
  `).join('');

  const expireHtml = booking.status === 'PENDING'
    ? `<div class="ticket-expire">⏰ Giữ chỗ đến ${new Date(booking.expiresAt).toLocaleString('vi-VN')} — vui lòng thanh toán trước thời hạn</div>`
    : (booking.status === 'AWAITING_CONFIRMATION'
        ? `<div class="ticket-expire" style="background:#e3f2fd; color:#0d47a1;">⏳ Đang xử lý — chờ admin xác nhận thanh toán</div>`
        : '');

  // nút thanh toán chỉ hiện khi đang PENDING và mở modal chọn phương thức
  const payButtonHtml = booking.status === 'PENDING'
    ? `<div style="padding: 16px 20px;">
         <button onclick="openPaymentModal('${booking.bookingCode}')" style="width: 100%; background: #34a853; padding: 14px;">
           💳 Chọn phương thức thanh toán
         </button>
       </div>`
    : '';

  document.getElementById('ticketContainer').innerHTML = `
    <div class="ticket">
      <div class="ticket-header">
        <h2>✈️ Vé Máy Bay Online</h2>
        <span class="ticket-status ${status.class}">${status.text}</span>
      </div>

      <div class="ticket-code-box">
        <div class="label">Mã đặt chỗ</div>
        <div class="code">${booking.bookingCode}</div>
      </div>

      <div class="ticket-section">
        <div class="ticket-section-title">Thông tin chuyến bay</div>
        <div class="ticket-row">
          <span class="label">Số hiệu</span>
          <span class="value">${booking.flightCode}</span>
        </div>
        <div class="ticket-row">
          <span class="label">Hành trình</span>
          <span class="value">${booking.departureAirport} → ${booking.arrivalAirport}</span>
        </div>
      </div>

      <div class="ticket-section">
        <div class="ticket-section-title">Hành khách</div>
        ${passengersHtml}
      </div>

      ${expireHtml}

      <div class="ticket-total">
        <span>Tổng tiền</span>
        <span class="amount">${booking.totalPrice.toLocaleString('vi-VN')}đ</span>
      </div>

      ${payButtonHtml}
    </div>
  `;
}

function showPage(pageId) {
  document.querySelectorAll('.page').forEach(p => p.classList.add('hidden'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(pageId).classList.remove('hidden');
  event.target.classList.add('active');

  if (pageId === 'accountPage') loadAccountInfo();
  if (pageId === 'myBookingsPage') loadMyBookings();
  if (pageId === 'adminPage') loadAdminPendingBookings();
}

async function loadAccountInfo() {
  if (!authToken) {
    document.getElementById('accountInfo').innerHTML = '<p>Vui lòng đăng nhập để xem thông tin tài khoản.</p>';
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/auth/me`, {
      headers: { 'Authorization': 'Bearer ' + authToken }
    });

    if (!res.ok) {
      document.getElementById('accountInfo').innerHTML = '<p>Không thể tải thông tin. Vui lòng đăng nhập lại.</p>';
      return;
    }

    const user = await res.json();
    document.getElementById('accountInfo').innerHTML = `
      <div class="account-row"><span class="label">Họ tên</span><span class="value">${user.fullName}</span></div>
      <div class="account-row"><span class="label">Email</span><span class="value">${user.email}</span></div>
      <div class="account-row"><span class="label">Số điện thoại</span><span class="value">${user.phone || 'Chưa cập nhật'}</span></div>
      <div class="account-row"><span class="label">Vai trò</span><span class="value">${user.role === 'ADMIN' ? 'Quản trị viên' : 'Khách hàng'}</span></div>
    `;
  } catch (e) {
    document.getElementById('accountInfo').innerHTML = '<p>Lỗi kết nối: ' + e.message + '</p>';
  }
}

async function loadMyBookings() {
  if (!authToken) {
    document.getElementById('myBookingsList').innerHTML = '<p>Vui lòng đăng nhập để xem vé đã đặt.</p>';
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/bookings/my`, {
      headers: { 'Authorization': 'Bearer ' + authToken }
    });

    if (!res.ok) {
      document.getElementById('myBookingsList').innerHTML = '<p>Không thể tải danh sách vé.</p>';
      return;
    }

    const bookings = await res.json();

    if (bookings.length === 0) {
      document.getElementById('myBookingsList').innerHTML = '<p>Bạn chưa đặt vé nào.</p>';
      return;
    }

    const statusText = {
      PENDING: 'Đang giữ chỗ', AWAITING_CONFIRMATION: 'Chờ admin duyệt', CONFIRMED: 'Đã xác nhận',
      CANCELLED: 'Đã hủy', COMPLETED: 'Hoàn tất'
    };

    document.getElementById('myBookingsList').innerHTML = bookings.map(b => `
      <div class="booking-item" onclick='viewBookingDetail(${JSON.stringify(b).replace(/'/g, "&apos;")})'>
        <div class="booking-item-header">
          <span class="booking-code-small">${b.bookingCode}</span>
          <span class="status-badge ${b.status}">${statusText[b.status] || b.status}</span>
        </div>
        <div>${b.flightCode}: ${b.departureAirport} → ${b.arrivalAirport}</div>
        <div>${b.passengers.length} hành khách · ${b.totalPrice.toLocaleString('vi-VN')}đ</div>
      </div>
    `).join('');
  } catch (e) {
    document.getElementById('myBookingsList').innerHTML = '<p>Lỗi kết nối: ' + e.message + '</p>';
  }
}

function viewBookingDetail(booking) {
  showPage('searchPage'); // tạm chuyển về trang chính để hiện vé (chỗ bookingResultSection đang nằm)
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('bookingResultSection').classList.remove('hidden');
  renderTicket(booking);
  window.scrollTo({ top: document.getElementById('bookingResultSection').offsetTop, behavior: 'smooth' });
}
let currentBookingForPayment = null;

function openPaymentModal(bookingCode) {
  currentBookingForPayment = bookingCode;
  document.getElementById('paymentMethodSelect').classList.remove('hidden');
  document.getElementById('qrPaymentSection').classList.add('hidden');
  document.getElementById('paymentModal').classList.remove('hidden');
}

function closePaymentModal() {
  document.getElementById('paymentModal').classList.add('hidden');
}

async function selectPayment(method) {
  try {
    const res = await fetch(`${API_BASE}/bookings/${currentBookingForPayment}/payment-method`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + authToken
      },
      body: JSON.stringify({ paymentMethod: method })
    });

    const text = await res.text();
    const data = text ? JSON.parse(text) : null;

    if (!res.ok) {
      alert('Lỗi: ' + (data?.message || 'Không thể chọn phương thức'));
      return;
    }

    if (method === 'CASH') {
      closePaymentModal();
      alert('Đã ghi nhận thanh toán tiền mặt. Vui lòng đến quầy để hoàn tất, admin sẽ duyệt vé của bạn.');
      renderTicket(data);
    } else {
      // Hiện QR cho chuyển khoản
      document.getElementById('paymentMethodSelect').classList.add('hidden');
      document.getElementById('qrPaymentSection').classList.remove('hidden');

      const qrData = `Chuyen khoan ve may bay - Ma dat cho: ${data.bookingCode} - So tien: ${data.totalPrice}`;
      document.getElementById('qrCodeImg').src =
        `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(qrData)}`;
      document.getElementById('qrAmount').textContent =
        `Số tiền: ${data.totalPrice.toLocaleString('vi-VN')}đ`;
    }
  } catch (e) {
    alert('Lỗi kết nối: ' + e.message);
  }
}

async function confirmMarkPaid() {
  try {
    const res = await fetch(`${API_BASE}/bookings/${currentBookingForPayment}/mark-paid`, {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + authToken }
    });

    const text = await res.text();
    const data = text ? JSON.parse(text) : null;

    if (!res.ok) {
      alert('Lỗi: ' + (data?.message || 'Không thể xác nhận'));
      return;
    }

    closePaymentModal();
    alert('Đã ghi nhận! Đơn của bạn đang chờ admin duyệt.');
    renderTicket(data);
  } catch (e) {
    alert('Lỗi kết nối: ' + e.message);
  }
}

// ===== ADMIN =====
async function loadAdminPendingBookings() {
  try {
    const res = await fetch(`${API_BASE}/admin/bookings/pending`, {
      headers: { 'Authorization': 'Bearer ' + authToken }
    });

    if (!res.ok) {
      document.getElementById('adminPendingList').innerHTML = '<p>Không có quyền truy cập hoặc lỗi tải dữ liệu.</p>';
      return;
    }

    const bookings = await res.json();

    if (bookings.length === 0) {
      document.getElementById('adminPendingList').innerHTML = '<p>Không có đơn nào chờ duyệt.</p>';
      return;
    }

    const methodText = { CASH: 'Tiền mặt', BANK_TRANSFER: 'Chuyển khoản' };

    document.getElementById('adminPendingList').innerHTML = bookings.map(b => `
      <div class="admin-booking-item">
        <div><b>${b.bookingCode}</b> — ${b.flightCode} (${b.departureAirport} → ${b.arrivalAirport})</div>
        <div>Phương thức: ${methodText[b.paymentMethod] || b.paymentMethod}</div>
        <div>Số tiền: ${b.totalPrice.toLocaleString('vi-VN')}đ</div>
        <div>Hành khách: ${b.passengers.map(p => p.fullName).join(', ')}</div>
        <div class="admin-booking-actions">
          <button class="btn-approve" onclick="adminApprove('${b.bookingCode}')">✅ Duyệt</button>
          <button class="btn-reject" onclick="adminReject('${b.bookingCode}')">❌ Từ chối</button>
        </div>
      </div>
    `).join('');
  } catch (e) {
    document.getElementById('adminPendingList').innerHTML = '<p>Lỗi: ' + e.message + '</p>';
  }
}

async function adminApprove(bookingCode) {
  if (!confirm('Xác nhận duyệt booking ' + bookingCode + '?')) return;
  await adminAction(bookingCode, 'approve');
}

async function adminReject(bookingCode) {
  if (!confirm('Từ chối booking ' + bookingCode + '? Ghế sẽ được trả lại.')) return;
  await adminAction(bookingCode, 'reject');
}

async function adminAction(bookingCode, action) {
  try {
    const res = await fetch(`${API_BASE}/admin/bookings/${bookingCode}/${action}`, {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + authToken }
    });

    if (!res.ok) {
      alert('Lỗi: ' + await readError(res));
      return;
    }

    loadAdminPendingBookings(); // refresh list
  } catch (e) {
    alert('Lỗi: ' + e.message);
  }
}
