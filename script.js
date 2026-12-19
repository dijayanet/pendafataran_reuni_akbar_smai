/* Pendaftaran Reuni Akbar — dengan pembayaran Midtrans Snap.
   Logika tampilan saja. Nomor peserta DIBUAT oleh Code.gs (Apps Script) setelah pembayaran terverifikasi. */
(function () {
  'use strict';
  var C = window.REUNI_CONFIG || {};
  var STORE_KEY = 'reuni_kode';
  var state = { kode: null, token: null, redirectUrl: null, poll: null, checking: false, snapLoading: null };
  var BASE_HINT = 'Termasuk pasangan dan anak yang ikut.';

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function rupiah(n) { return 'Rp' + Number(n || 0).toLocaleString('id-ID'); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function store(k) { try { if (k) localStorage.setItem(STORE_KEY, k); else localStorage.removeItem(STORE_KEY); } catch (e) {} }
  function restore() { try { return localStorage.getItem(STORE_KEY); } catch (e) { return null; } }

  // ---------- gaya tambahan (tanpa mengubah index.html) ----------
  var st = document.createElement('style');
  st.textContent =
    '.pay-msg{min-height:1.4em;margin:10px 0;font-weight:600;color:var(--g7)}.pay-msg.err{color:var(--err)}' +
    '.success .tick.wait{background:#fff6e0;color:var(--gold)}' +
    '.success .acts{margin-top:8px}.success button.btn{font:inherit;cursor:pointer;border:1.5px solid var(--g7)}' +
    '.nomor{font-size:2rem}.toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:var(--g9);color:#fff;' +
    'padding:12px 20px;border-radius:14px;width:max-content;max-width:90vw;text-align:center;font-weight:700;box-shadow:0 8px 24px rgba(0,0,0,.25);z-index:50;animation:tin .3s ease-out}' +
    '@keyframes tin{from{opacity:0;transform:translate(-50%,12px)}to{opacity:1;transform:translate(-50%,0)}}' +
    '.cek{text-align:center;margin:0 0 14px;font-size:.92rem}.cek a{color:var(--g7);font-weight:600}';
  document.head.appendChild(st);

  // ---------- API ----------
  function parse(r) {
    return r.text().then(function (t) {
      try { return JSON.parse(t); } catch (e) { throw new Error('Respons server tidak valid. Coba lagi sebentar.'); }
    });
  }
  function apiPost(payload) {
    if (!C.apiUrl) return Promise.reject(new Error('Alamat server belum diatur di config.js.'));
    return fetch(C.apiUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(payload) })
      .then(parse, function () { throw new Error('Tidak dapat terhubung ke server. Periksa koneksi internet Anda.'); });
  }
  function apiGet(params) {
    if (!C.apiUrl) return Promise.reject(new Error('Alamat server belum diatur di config.js.'));
    var q = Object.keys(params).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]); }).join('&');
    return fetch(C.apiUrl + (C.apiUrl.indexOf('?') > -1 ? '&' : '?') + q)
      .then(parse, function () { throw new Error('Tidak dapat terhubung ke server. Periksa koneksi internet Anda.'); });
  }

  // ---------- header, pilihan angkatan, total ----------
  function initPage() {
    $('sekolah').textContent = C.sekolah || '';
    $('judul').textContent = C.namaAcara || 'Reuni Akbar Alumni';
    document.title = 'Pendaftaran ' + (C.namaAcara || 'Reuni Akbar Alumni');
    $('tahun').textContent = new Date().getFullYear();
    var info = $('info'); info.innerHTML = '';
    [['📅', C.tanggal], ['🕗', C.waktu], ['📍', C.tempat]].forEach(function (x) {
      if (!x[1]) return; var s = document.createElement('span'); s.className = 'chip'; s.textContent = x[0] + ' ' + x[1]; info.appendChild(s);
    });
    if (C.batasDaftar) $('batas').textContent = 'Batas pendaftaran: ' + C.batasDaftar;
    var sel = $('angkatan');
    for (var y = C.tahunLulusAkhir || new Date().getFullYear(); y >= (C.tahunLulusAwal || 1990); y--) {
      var o = document.createElement('option'); o.value = y; o.textContent = y; sel.appendChild(o);
    }
    $('tglLahir').max = today();
    updateTotal();
    var p = document.createElement('p'); p.className = 'cek';
    p.innerHTML = 'Sudah mendaftar? <a href="#" id="linkCek">Cek status dengan kode pendaftaran</a>';
    $('batas').parentNode.insertBefore(p, $('batas'));
    $('linkCek').addEventListener('click', function (e) {
      e.preventDefault();
      var k = (prompt('Masukkan kode pendaftaran Anda:') || '').trim().toUpperCase();
      if (k) muatKode(k, true);
    });
    apiGet({ action: 'count' }).then(function (r) {
      if (r && r.ok && r.count > 0) $('counter').textContent = r.count + ' alumni sudah mendaftar';
    }).catch(function () {});
  }
  function updateTotal() {
    var n = parseInt($('jumlah').value, 10) || 1;
    var hint = $('jumlah').parentNode.querySelector('.hint');
    if (hint) hint.textContent = BASE_HINT + ' Total kontribusi: ' + rupiah(n * (C.biayaPerPeserta || 150000));
  }

  // ---------- validasi ----------
  var FIELDS = ['nama', 'panggilan', 'angkatan', 'tempatLahir', 'tglLahir', 'alamat', 'wa', 'email', 'medsos', 'profesi', 'jumlah', 'kaos', 'harapan'];
  function normWA(v) {
    var d = String(v).replace(/\D/g, '');
    if (d.indexOf('62') === 0) { /* sudah 62 */ } else if (d[0] === '0') d = '62' + d.slice(1); else if (d[0] === '8') d = '62' + d;
    return /^62\d{8,13}$/.test(d) ? d : '';
  }
  function mark(el, ok) { var f = el.closest('.field'); if (f) f.classList.toggle('invalid', !ok); }
  var LABEL_NAMA = { wa: 'No. HP (WhatsApp)', tglLahir: 'Tanggal lahir', setuju: 'Persetujuan penggunaan data' };
  function labelOf(id) {
    if (LABEL_NAMA[id]) return LABEL_NAMA[id];
    var l = document.querySelector('label[for="' + id + '"]');
    return l ? l.textContent.replace(/\*/g, '').replace(/\(.*?\)/g, '').replace(/\s+/g, ' ').trim() : id;
  }
  function validate() {
    var bad = [];
    FIELDS.forEach(function (id) {
      var el = $(id), v = (el.value || '').trim(), ok = !!v;
      if (ok && id === 'wa') ok = !!normWA(v);
      if (ok && id === 'email') ok = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
      if (ok && id === 'tglLahir') ok = v >= '1940-01-01' && v <= today();
      mark(el, ok); if (!ok) bad.push(id);
    });
    var s = $('setuju').checked;
    $('setujuErr').style.display = s ? 'none' : 'block';
    if (!s) bad.push('setuju');
    return bad;
  }
  function hideAlert() { $('alert').style.display = 'none'; $('alert').innerHTML = ''; }
  function goTo(id) {
    var el = $(id); if (!el) return;
    var box = el.closest('.field') || el.closest('.check') || el;
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    box.classList.remove('flash'); void box.offsetWidth; box.classList.add('flash');
    setTimeout(function () { try { el.focus({ preventScroll: true }); } catch (x) { el.focus(); } }, 350);
  }
  function showProblems(ids, intro) {
    var a = $('alert'); a.innerHTML = '';
    var p = document.createElement('div'); p.className = 'alert-title'; p.textContent = intro; a.appendChild(p);
    var ul = document.createElement('div'); ul.className = 'alert-list';
    ids.forEach(function (id) {
      var b = document.createElement('button'); b.type = 'button'; b.textContent = '→ ' + labelOf(id);
      b.addEventListener('click', function () { goTo(id); }); ul.appendChild(b);
    });
    a.appendChild(ul); a.style.display = 'block';
  }
  function showError(msg) {
    var a = $('alert'); a.textContent = msg; a.style.display = 'block';
    a.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  $('form').addEventListener('input', function (e) {
    var f = e.target.closest('.field'); if (f) f.classList.remove('invalid');
    if (e.target.id === 'jumlah') updateTotal();
    if (e.target.id === 'setuju') $('setujuErr').style.display = 'none';
  });

  // ---------- kirim pendaftaran ----------
  function collect() {
    var d = { action: 'daftar', website: ($('form').elements['website'] || {}).value || '' };
    FIELDS.forEach(function (id) { d[id] = $(id).value.trim(); });
    d.wa = normWA(d.wa);
    d.panitia = $('panitia').checked; d.sponsor = $('sponsor').checked;
    return d;
  }
  $('form').addEventListener('submit', function (ev) {
    ev.preventDefault(); hideAlert();
    var bad = validate();
    if (bad.length) { showProblems(bad, bad.length + ' isian perlu dilengkapi atau diperbaiki. Klik untuk menuju kolomnya:'); goTo(bad[0]); return; }
    var btn = $('kirim'); btn.disabled = true; btn.textContent = 'Menyimpan…';
    apiPost(collect()).then(function (r) {
      if (!r.ok) { var er = new Error(r.error || 'Gagal menyimpan data.'); er.field = r.field; throw er; }
      state.kode = r.kode; state.token = r.token || null; state.redirectUrl = r.redirectUrl || null; store(r.kode);
      showPending(r);
      startPay();
    }).catch(function (e) {
      if (e.field && $(e.field)) { mark($(e.field), false); showProblems([e.field], e.message); goTo(e.field); } else showError(e.message);
    })
      .then(function () { btn.disabled = false; btn.textContent = 'Daftar Sekarang'; });
  });

  // ---------- tampilan hasil ----------
  function panel(html) {
    $('form').style.display = 'none'; $('counter').style.display = 'none';
    var s = $('success'); s.innerHTML = html; s.style.display = 'block';
    s.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function setMsg(t, err) { var m = $('payMsg'); if (m) { m.textContent = t || ''; m.className = 'pay-msg' + (err ? ' err' : ''); } }
  function showPending(r) {
    panel('<div class="tick wait">⏳</div><h2 style="margin:0">Satu langkah lagi: pembayaran</h2>' +
      '<p>Terima kasih, <strong>' + esc(r.nama) + '</strong>. Data Anda sudah tersimpan. Nomor peserta terbit otomatis setelah pembayaran ' +
      '<strong>' + rupiah(r.total) + '</strong> (' + esc(r.jumlah) + ' peserta) berhasil.</p>' +
      '<p>Kode pendaftaran Anda:</p><div class="kode">' + esc(r.kode) + '</div>' +
      '<div class="pay-msg" id="payMsg" role="status" aria-live="polite"></div>' +
      '<button class="primary" id="btnBayar" type="button">Bayar Sekarang</button><div id="payAlt" class="acts"></div>' +
      '<p class="hint">Simpan kode di atas. Bila pembayaran terputus, buka kembali halaman ini dan klik "Cek status".</p>' +
      '<div class="acts"><button class="btn alt" id="btnCek" type="button">Saya sudah bayar, cek status</button>' +
      '<button class="btn alt" id="btnBaru" type="button">Daftarkan orang lain</button></div>');
    $('btnBayar').addEventListener('click', function () { startPay(); });
    $('btnCek').addEventListener('click', function () { setMsg('Memeriksa status…'); checkStatus(false); });
    $('btnBaru').addEventListener('click', resetAll);
  }
  function showPaid(r) {
    stopPolling();
    var wa = String(C.kontakPanitiaWA || '').replace(/\D/g, '');
    if (wa) wa = wa.charAt(0) === '0' ? '62' + wa.slice(1) : wa;
    var teks = "Assalamu'alaikum, saya " + r.nama + (r.angkatan ? ' (angkatan ' + r.angkatan + ')' : '') + ', nomor peserta ' + r.nomor + '. Pembayaran reuni sudah berhasil.';
    var acts = '<button class="btn" id="btnSalin" type="button">Salin nomor peserta</button>';
    if (wa) acts += '<a class="btn alt" target="_blank" rel="noopener" href="https://wa.me/' + wa + '?text=' + encodeURIComponent(teks) + '">Hubungi ' + esc(C.kontakPanitiaNama || 'panitia') + '</a>';
    if (/^https?:\/\//i.test(C.linkGrupWA || '')) acts += '<a class="btn alt" target="_blank" rel="noopener" href="' + esc(C.linkGrupWA) + '">Gabung grup WhatsApp alumni</a>';
    acts += '<button class="btn alt" id="btnBaru" type="button">Daftarkan orang lain</button>';
    panel('<div class="tick">✓</div><h2 style="margin:0">Pembayaran berhasil</h2>' +
      '<p>Terima kasih, <strong>' + esc(r.nama) + '</strong>. Kontribusi ' + rupiah(r.total) + ' (' + esc(r.jumlah) + ' peserta) sudah kami terima.</p>' +
      '<p>Nomor peserta Anda:</p><div class="kode nomor" id="sNomor">' + esc(r.nomor) + '</div>' +
      '<p class="hint">Kode pendaftaran: ' + esc(r.kode) + '. Tunjukkan nomor peserta saat registrasi di hari acara. Konfirmasi juga dikirim ke email Anda.</p>' +
      '<div class="acts">' + acts + '</div>');
    $('btnBaru').addEventListener('click', resetAll);
    $('btnSalin').addEventListener('click', function () {
      var n = r.nomor;
      (navigator.clipboard ? navigator.clipboard.writeText(n) : Promise.reject()).then(function () { toast('Nomor peserta disalin'); }, function () { toast('Salin manual: ' + n); });
    });
    toast('✓ Pembayaran berhasil. Nomor peserta: ' + r.nomor);
  }
  function toast(t) {
    var d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = t;
    document.body.appendChild(d); setTimeout(function () { d.remove(); }, 5000);
  }
  function resetAll() {
    stopPolling(); store(null); state.kode = null; state.token = null;
    $('form').reset(); updateTotal();
    $('success').style.display = 'none'; $('success').innerHTML = '';
    $('form').style.display = ''; $('counter').style.display = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ---------- pembayaran Snap ----------
  function loadSnap() {
    if (window.snap) return Promise.resolve();
    if (state.snapLoading) return state.snapLoading;
    var m = C.midtrans || {};
    if (!m.clientKey || /XXXX/.test(m.clientKey)) return Promise.reject(new Error('Pembayaran belum dikonfigurasi (Client Key Midtrans belum diisi di config.js).'));
    state.snapLoading = new Promise(function (res, rej) {
      var s = document.createElement('script');
      s.src = (m.mode === 'production' ? 'https://app.midtrans.com' : 'https://app.sandbox.midtrans.com') + '/snap/snap.js';
      s.setAttribute('data-client-key', m.clientKey);
      s.onload = res;
      s.onerror = function () { state.snapLoading = null; rej(new Error('Gagal memuat layanan pembayaran. Periksa koneksi internet lalu klik Bayar Sekarang.')); };
      document.head.appendChild(s);
    });
    return state.snapLoading;
  }
  function ambilToken() {
    if (state.token) return Promise.resolve(state.token);
    return apiPost({ action: 'bayar', kode: state.kode }).then(function (r) {
      if (!r.ok) throw new Error(r.error || 'Gagal membuat tagihan.');
      if (r.status === 'LUNAS') { var e = new Error('paid'); e.paid = r; throw e; }
      state.redirectUrl = r.redirectUrl || state.redirectUrl;
      return r.token;
    });
  }
  function showAlt() {
    var a = $('payAlt');
    if (a && state.redirectUrl) a.innerHTML = '<p class="hint">Pop-up tidak muncul? </p><a class="btn alt" target="_blank" rel="noopener" href="' + esc(state.redirectUrl) + '">Bayar lewat halaman Midtrans</a>';
  }
  function watchPopup() {
    setTimeout(function () {
      var f = document.querySelector('iframe#snap-midtrans, iframe[src*="midtrans.com"]');
      if (f && f.offsetWidth > 0 && f.offsetHeight > 0) return;
      try { console.warn('Snap: pop-up tidak terdeteksi. snap =', typeof window.snap); } catch (e) {}
      showAlt();
      setMsg('Pop-up pembayaran tidak muncul (mungkin diblokir ekstensi browser). Gunakan tombol "Bayar lewat halaman Midtrans" di bawah.', true);
    }, 3000);
  }
  function redirectMode() { return ((C.midtrans || {}).metode || 'popup') === 'redirect'; }
  function startPay() {
    var b = $('btnBayar'); if (b) b.disabled = true;
    setMsg('Membuka pembayaran…');
    if (redirectMode()) {
      return ambilToken().then(function () {
        if (!state.redirectUrl) throw new Error('Tautan pembayaran belum tersedia. Klik Bayar Sekarang sekali lagi.');
        setMsg('Mengalihkan ke halaman pembayaran Midtrans…');
        window.location.href = state.redirectUrl;
      }).catch(function (e) {
        if (b) b.disabled = false;
        if (e && e.paid) { showPaid(e.paid); return; }
        state.token = null;
        setMsg(e.message, true);
      });
    }
    return Promise.all([ambilToken(), loadSnap()]).then(function (a) {
      if (b) b.disabled = false;
      setMsg('');
      showAlt();
      watchPopup();
      window.snap.pay(a[0], {
        onSuccess: function () { setMsg('Pembayaran diterima. Memverifikasi…'); startPolling(); },
        onPending: function () { setMsg('Menunggu pembayaran Anda selesai (transfer VA / QRIS). Halaman ini otomatis terbarui.'); startPolling(); },
        onError: function () { state.token = null; setMsg('Pembayaran gagal. Klik Bayar Sekarang untuk mencoba lagi.', true); },
        onClose: function () { setMsg('Jendela pembayaran ditutup. Klik "Bayar Sekarang" bila ingin melanjutkan.'); checkStatus(true); }
      });
    }).catch(function (e) {
      if (b) b.disabled = false;
      if (e && e.paid) { showPaid(e.paid); return; }
      setMsg(e.message, true);
      showAlt();
    });
  }
  function startPolling() {
    stopPolling(); var n = 0;
    state.poll = setInterval(function () {
      if (++n > 150) { stopPolling(); setMsg('Pembayaran belum terdeteksi. Setelah membayar, klik "Saya sudah bayar, cek status".'); return; }
      checkStatus(true);
    }, 4000);
    checkStatus(true);
  }
  function stopPolling() { if (state.poll) { clearInterval(state.poll); state.poll = null; } }
  function checkStatus(silent) {
    if (state.checking || !state.kode) return Promise.resolve();
    state.checking = true;
    return apiGet({ action: 'status', kode: state.kode }).then(function (r) {
      if (!r.ok) throw new Error(r.error || 'Gagal memeriksa status.');
      if (r.status === 'LUNAS') { showPaid(r); return; }
      if (r.status === 'KADALUARSA') { state.token = null; stopPolling(); setMsg('Tagihan kedaluwarsa. Klik "Bayar Sekarang" untuk membuat tagihan baru.', true); }
      else if (r.status === 'GAGAL') { state.token = null; stopPolling(); setMsg('Pembayaran gagal atau dibatalkan. Klik "Bayar Sekarang" untuk mencoba lagi.', true); }
      else if (!silent) setMsg('Pembayaran belum terdeteksi. Bila sudah membayar, tunggu sebentar lalu cek lagi.');
    }).catch(function (e) { if (!silent) setMsg(e.message, true); })
      .then(function () { state.checking = false; });
  }
  function muatKode(kode, tampilkanError) {
    return apiGet({ action: 'status', kode: kode }).then(function (r) {
      if (!r.ok) { if (tampilkanError) alert(r.error || 'Kode tidak ditemukan.'); store(null); return; }
      state.kode = kode; store(kode);
      if (r.status === 'LUNAS') showPaid(r); else { state.token = null; showPending(r); if (/[?&](order_id|transaction_status|status_code)=/.test(location.search)) { setMsg('Memeriksa status pembayaran…'); startPolling(); } }
    }).catch(function (e) { if (tampilkanError) alert(e.message); });
  }

  initPage();
  var saved = restore();
  if (saved) muatKode(saved, false);
})();
