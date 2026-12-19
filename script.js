/* Pendaftaran Reuni Akbar — pembayaran transfer manual + unggah bukti.
   Logika tampilan saja. Nomor peserta DIBUAT oleh Code.gs (Apps Script) setelah panitia menyetujui bukti transfer. */
(function () {
  'use strict';
  var C = window.REUNI_CONFIG || {};
  var STORE_KEY = 'reuni_kode';
  var state = { kode: null, total: 0, lastStatus: null, poll: null, checking: false };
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
    '.cek{text-align:center;margin:0 0 14px;font-size:.92rem}.cek a{color:var(--g7);font-weight:600}' +
    '.rek{text-align:left;background:var(--g1);border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin:12px 0}.rekrow{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;padding:4px 0}' +
    '.rekrow span{min-width:96px;color:var(--mut);font-size:.88rem}.btn.mini{padding:4px 10px;margin:0;font-size:.82rem}.up{text-align:left;margin:14px 0}.up input[type=file]{padding:9px}';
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
      state.kode = r.kode; state.lastStatus = r.status; store(r.kode);
      showPending(r);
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
  function rekeningHtml(total) {
    var R = C.rekening || {};
    return '<div class="rek">' +
      '<div class="rekrow"><span>Bank</span><b>' + esc(R.bank || '') + (R.cabang ? ' <small>(' + esc(R.cabang) + ')</small>' : '') + '</b></div>' +
      '<div class="rekrow"><span>No. rekening</span><b id="rekNo">' + esc(R.nomor || '') + '</b> <button class="btn alt mini" type="button" id="salinRek">Salin</button></div>' +
      '<div class="rekrow"><span>Atas nama</span><b>' + esc(R.atasNama || '') + '</b></div>' +
      '<div class="rekrow"><span>Nominal</span><b id="rekNom">' + rupiah(total) + '</b> <button class="btn alt mini" type="button" id="salinNom">Salin</button></div></div>';
  }
  function pasangSalin() {
    var a = $('salinRek'), n = $('salinNom');
    function salin(t, label) { (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { toast(label + ' disalin'); }, function () { toast('Salin manual: ' + t); }); }
    if (a) a.addEventListener('click', function () { salin(String((C.rekening || {}).nomor || ''), 'Nomor rekening'); });
    if (n) n.addEventListener('click', function () { salin(String(state.total || ''), 'Nominal'); });
  }
  function showPending(r) {
    state.total = r.total;
    var verif = r.status === 'MENUNGGU VERIFIKASI', tolak = r.status === 'DITOLAK';
    var judul = verif ? 'Bukti transfer diterima' : (tolak ? 'Bukti belum dapat diterima' : 'Satu langkah lagi: transfer');
    var isi = verif
      ? '<p>Terima kasih, <strong>' + esc(r.nama) + '</strong>. Panitia sedang memeriksa bukti transfer Anda. Nomor peserta terbit setelah disetujui. Halaman ini otomatis terbarui, dan Anda juga bisa menutupnya lalu kembali dengan kode di bawah.</p>'
      : '<p>Terima kasih, <strong>' + esc(r.nama) + '</strong>. Data Anda sudah tersimpan. Transfer <strong>' + rupiah(r.total) + '</strong> (' + esc(r.jumlah) + ' peserta) ke rekening berikut, lalu unggah foto bukti transfernya.</p>' +
        (tolak ? '<p class="pay-msg err">' + esc(r.catatan || 'Bukti tidak sesuai. Silakan unggah ulang.') + '</p>' : '') +
        rekeningHtml(r.total);
    var upload = verif ? '' :
      '<div class="up"><label for="bukti">Foto bukti transfer (JPG/PNG)</label><input type="file" id="bukti" accept="image/*">' +
      '<img id="prev" alt="" style="display:none;max-width:100%;max-height:260px;margin-top:8px;border-radius:8px;border:1px solid var(--line)">' +
      '<button class="primary" id="btnUp" type="button" style="margin-top:10px">Kirim bukti transfer</button></div>';
    panel('<div class="tick wait">' + (verif ? '🕒' : '⏳') + '</div><h2 style="margin:0">' + judul + '</h2>' + isi +
      '<p>Kode pendaftaran Anda:</p><div class="kode">' + esc(r.kode) + '</div>' + upload +
      '<div class="pay-msg" id="payMsg" role="status" aria-live="polite"></div>' +
      '<p class="hint">Simpan kode di atas. Untuk melihat status, buka kembali halaman ini lalu klik "Cek status".</p>' +
      '<div class="acts"><button class="btn alt" id="btnCek" type="button">Cek status</button>' +
      '<button class="btn alt" id="btnBaru" type="button">Daftarkan orang lain</button></div>');
    pasangSalin();
    if ($('bukti')) {
      $('bukti').addEventListener('change', function () {
        var f = this.files && this.files[0], p = $('prev');
        if (f && /^image\//.test(f.type)) { p.src = URL.createObjectURL(f); p.style.display = 'block'; } else p.style.display = 'none';
      });
      $('btnUp').addEventListener('click', kirimBukti);
    }
    $('btnCek').addEventListener('click', function () { setMsg('Memeriksa status…'); checkStatus(false); });
    $('btnBaru').addEventListener('click', resetAll);
    if (verif) startPolling();
  }
  function showPaid(r) {
    stopPolling();
    var wa = String(C.kontakPanitiaWA || '').replace(/\D/g, '');
    if (wa) wa = wa.charAt(0) === '0' ? '62' + wa.slice(1) : wa;
    var teks = "Assalamu'alaikum, saya " + r.nama + (r.angkatan ? ' (angkatan ' + r.angkatan + ')' : '') + ', nomor peserta ' + r.nomor + '. Pembayaran reuni sudah terverifikasi.';
    var acts = '<button class="btn" id="btnSalin" type="button">Salin nomor peserta</button>';
    if (wa) acts += '<a class="btn alt" target="_blank" rel="noopener" href="https://wa.me/' + wa + '?text=' + encodeURIComponent(teks) + '">Hubungi ' + esc(C.kontakPanitiaNama || 'panitia') + '</a>';
    if (/^https?:\/\//i.test(C.linkGrupWA || '')) acts += '<a class="btn alt" target="_blank" rel="noopener" href="' + esc(C.linkGrupWA) + '">Gabung grup WhatsApp alumni</a>';
    acts += '<button class="btn alt" id="btnBaru" type="button">Daftarkan orang lain</button>';
    panel('<div class="tick">✓</div><h2 style="margin:0">Pembayaran terverifikasi</h2>' +
      '<p>Terima kasih, <strong>' + esc(r.nama) + '</strong>. Kontribusi ' + rupiah(r.total) + ' (' + esc(r.jumlah) + ' peserta) sudah kami terima.</p>' +
      '<p>Nomor peserta Anda:</p><div class="kode nomor" id="sNomor">' + esc(r.nomor) + '</div>' +
      '<p class="hint">Kode pendaftaran: ' + esc(r.kode) + '. Tunjukkan nomor peserta saat registrasi di hari acara. Konfirmasi juga dikirim ke email Anda.</p>' +
      '<div class="acts">' + acts + '</div>');
    $('btnBaru').addEventListener('click', resetAll);
    $('btnSalin').addEventListener('click', function () {
      var n = r.nomor;
      (navigator.clipboard ? navigator.clipboard.writeText(n) : Promise.reject()).then(function () { toast('Nomor peserta disalin'); }, function () { toast('Salin manual: ' + n); });
    });
    toast('✓ Pembayaran terverifikasi. Nomor peserta: ' + r.nomor);
  }
  function toast(t) {
    var d = document.createElement('div'); d.className = 'toast'; d.setAttribute('role', 'status'); d.textContent = t;
    document.body.appendChild(d); setTimeout(function () { d.remove(); }, 5000);
  }
  function resetAll() {
    stopPolling(); store(null); state.kode = null;
    $('form').reset(); updateTotal();
    $('success').style.display = 'none'; $('success').innerHTML = '';
    $('form').style.display = ''; $('counter').style.display = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ---------- unggah bukti transfer ----------
  function perkecil(file) { // kecilkan foto di browser (maks 1400 px, JPEG) agar cepat dan di bawah 2 MB
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var s = Math.min(1, 1400 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        var q = 0.82, d = c.toDataURL('image/jpeg', q);
        while (d.length > 2.4 * 1024 * 1024 && q > 0.4) { q -= 0.1; d = c.toDataURL('image/jpeg', q); }
        res(d);
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('Foto tidak dapat dibaca. Pilih foto JPG atau PNG.')); };
      img.src = url;
    });
  }
  function kirimBukti() {
    var f = $('bukti').files && $('bukti').files[0], b = $('btnUp');
    if (!f) { setMsg('Pilih foto bukti transfer terlebih dahulu.', true); return; }
    if (!/^image\//.test(f.type)) { setMsg('File harus berupa foto.', true); return; }
    b.disabled = true; b.textContent = 'Mengirim…'; setMsg('Mengirim bukti transfer…');
    perkecil(f).then(function (d) {
      return apiPost({ action: 'upload', kode: state.kode, mime: 'image/jpeg', data: d.split(',')[1] });
    }).then(function (r) {
      if (!r.ok) throw new Error(r.error || 'Gagal mengirim bukti.');
      if (r.status === 'LUNAS') { showPaid(r); return; }
      toast('Bukti transfer terkirim');
      showPending(r);
    }).catch(function (e) { b.disabled = false; b.textContent = 'Kirim bukti transfer'; setMsg(e.message, true); });
  }

  // ---------- pemeriksaan status ----------
  function startPolling() {
    stopPolling(); var n = 0;
    state.poll = setInterval(function () {
      if (++n > 240) { stopPolling(); return; }
      checkStatus(true);
    }, 15000);
  }
  function stopPolling() { if (state.poll) { clearInterval(state.poll); state.poll = null; } }
  function checkStatus(silent) {
    if (state.checking || !state.kode) return Promise.resolve();
    state.checking = true;
    return apiGet({ action: 'status', kode: state.kode }).then(function (r) {
      if (!r.ok) throw new Error(r.error || 'Gagal memeriksa status.');
      if (r.status === 'LUNAS') { showPaid(r); return; }
      if (r.status === 'DITOLAK' || (r.status === 'MENUNGGU BAYAR' && state.lastStatus === 'MENUNGGU VERIFIKASI')) { state.lastStatus = r.status; showPending(r); return; }
      state.lastStatus = r.status;
      if (!silent) setMsg(r.status === 'MENUNGGU VERIFIKASI' ? 'Bukti Anda masih diperiksa panitia. Mohon tunggu.' : 'Bukti transfer belum diunggah.');
    }).catch(function (e) { if (!silent) setMsg(e.message, true); })
      .then(function () { state.checking = false; });
  }
  function muatKode(kode, tampilkanError) {
    return apiGet({ action: 'status', kode: kode }).then(function (r) {
      if (!r.ok) { if (tampilkanError) alert(r.error || 'Kode tidak ditemukan.'); store(null); return; }
      state.kode = kode; state.lastStatus = r.status; store(kode);
      if (r.status === 'LUNAS') showPaid(r); else showPending(r);
    }).catch(function (e) { if (tampilkanError) alert(e.message); });
  }

  initPage();
  var saved = restore();
  if (saved) muatKode(saved, false);
})();
