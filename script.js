/* Pendaftaran Reuni Akbar — data unik, dokumen arsip, pekerjaan, transfer manual, bukti & kartu peserta.
   Logika tampilan saja. Keputusan akhir (validasi, data unik, nomor peserta) ada di Code.gs (Apps Script). */
(function () {
  'use strict';
  var C = window.REUNI_CONFIG || {};
  var STORE_KEY = 'reuni_sesi';
  var FONT = 'system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif', MONO = 'ui-monospace,Menlo,Consolas,monospace';
  var tMulai = Date.now();
  var state = { tutup: '', kode: null, wa: '', total: 0, lastStatus: null, poll: null, checking: false, rec: null, urlBukti: null };
  var BIAYA = C.biayaPerPeserta || 150000;
  var MIN_BAYAR = C.minimalBayar || 150000;
  var MAKS_FILE = (C.maksFileMB || 2) * 1024 * 1024;
  var BASE_HINT = 'Termasuk pasangan dan anak yang ikut.';
  var BANKS = ['BJB', 'BRI', 'BCA', 'Mandiri', 'BNI', 'DANA', 'OVO', 'GoPay', 'Lainnya'];
  var UNTUK = ['Iuran Reuni', 'Kaos', 'Snack/Konsumsi', 'Lainnya'];
  var TANPA_KERJA = ['Belum Bekerja', 'Ibu Rumah Tangga'];
  var DOK = [{ j: 'foto', nm: 'Pas foto', wajib: true }, { j: 'ktp', nm: 'KTP', wajib: true }, { j: 'ijazah', nm: 'Ijazah', wajib: true }, { j: 'kk', nm: 'KK', wajib: false }];
  var FIELD_BAYAR = { namaPengirim: 'pgNama', bank: 'pgBank', bankLain: 'pgBankLain', tglTransfer: 'pgTgl', jamTransfer: 'pgJam', nominal: 'pgNominal', peruntukan: 'pgUntuk', bukti: 'bukti' };
  var LBL_DUP = { wa: 'No. HP/WhatsApp', email: 'email', medsos: 'akun media sosial' };
  var BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function rupiah(n) { return 'Rp' + Number(n || 0).toLocaleString('id-ID'); }
  function pad2(n) { return ('0' + n).slice(-2); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function tglIndo(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    return m ? parseInt(m[3], 10) + ' ' + BULAN[parseInt(m[2], 10) - 1] + ' ' + m[1] : String(s || '');
  }
  function store(k, w) { try { if (k) localStorage.setItem(STORE_KEY, JSON.stringify({ k: k, w: w })); else localStorage.removeItem(STORE_KEY); } catch (e) {} }
  function restore() { try { var o = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); return o && o.k && o.w ? o : null; } catch (e) { return null; } }
  function waPanitia(teks) {
    var wa = String(C.kontakPanitiaWA || '').replace(/\D/g, '');
    if (!wa) return '';
    if (wa.charAt(0) === '0') wa = '62' + wa.slice(1);
    return 'https://wa.me/' + wa + '?text=' + encodeURIComponent(teks);
  }

  // ---------- gaya tambahan ----------
  var st = document.createElement('style');
  st.textContent = [
    'html{font-size:17px}',
    'input,select,textarea{font-size:1rem;padding:13px 14px}',
    '.check input{width:24px;height:24px;flex:none;margin-top:2px}',
    'button.primary{padding:17px;font-size:1.15rem}',
    '.btn{padding:14px 20px;font-size:1rem}',
    '.pay-msg{min-height:1.4em;margin:10px 0;font-weight:600;color:var(--g7)}.pay-msg.err{color:var(--err)}',
    '.success .tick.wait{background:#fff6e0;color:var(--gold)}',
    '.success .acts{margin-top:8px}.success button.btn,button.btn{font:inherit;font-size:1rem;cursor:pointer;border:1.5px solid var(--g7)}',
    '.nomor{font-size:2rem}.toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:var(--g9);color:#fff;',
    'padding:12px 20px;border-radius:14px;width:max-content;max-width:90vw;text-align:center;font-weight:700;box-shadow:0 8px 24px rgba(0,0,0,.25);z-index:50;animation:tin .3s ease-out}',
    '@keyframes tin{from{opacity:0;transform:translate(-50%,12px)}to{opacity:1;transform:translate(-50%,0)}}',
    '.cek{text-align:center;margin:0 0 14px;font-size:.95rem}.cek a{color:var(--g7);font-weight:600}',
    '.rek{text-align:left;background:var(--g1);border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin:12px 0}.rekrow{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;padding:4px 0}',
    '.rekrow span{min-width:110px;color:var(--mut);font-size:.9rem}.btn.mini{padding:6px 12px;margin:6px 6px 0 0;font-size:.9rem}.up{text-align:left;margin:14px 0}.up input[type=file]{padding:9px}',
    '.up h3{margin:6px 0 12px;color:var(--g9)}.up .alert{position:static}',
    '.note{background:#fff6e0;border:1px solid #f0d9a0;color:#5f4300;border-radius:12px;padding:12px 14px;margin:0 0 18px;font-size:.95rem}.note a{color:#5f4300;font-weight:700}',
    '.avail{font-size:.92rem;font-weight:600;margin-top:5px}.avail:empty{display:none}.avail.chk{color:var(--mut);font-weight:400}.avail.ok{color:var(--g7)}.avail.dup{color:var(--err)}',
    '.avail a{color:var(--err);text-decoration:underline;font-weight:700}',
    '.dup input{border-color:var(--err)}',
    '.alert p{margin:6px 0}.alert .btn{margin:6px 0 0;text-decoration:none;color:#fff}',
    '.warnbox{display:none;background:#fff6e0;border:1px solid #f0d9a0;color:#6b4a00;border-radius:10px;padding:9px 12px;margin-top:6px;font-size:.92rem;font-weight:600}',
    '.bukti-img{display:none;max-width:100%;margin-top:10px;border:1px solid var(--line);border-radius:8px}',
    '.dok{border:1px solid var(--line);border-radius:12px;padding:12px;background:#fbfdfc;text-align:left}.dok input[type=file]{padding:9px}',
    '.dst{font-size:.9rem;font-weight:600;margin-top:6px;color:var(--g7)}.dst.bad{color:var(--err)}.dst:empty{display:none}',
    '.dok .upbtn,.dok .ganti{display:none}.pasca .dok .upbtn{display:inline-block}',
    '.dok.done input[type=file],.dok.done .crop,.pasca .dok.done .upbtn{display:none!important}.pasca .dok.done .ganti{display:inline-block}',
    '.crop{margin-top:10px}.crop canvas{display:block;width:100%;max-width:300px;aspect-ratio:3/4;border:2px solid var(--g5);border-radius:10px;touch-action:none;cursor:grab;background:#eee}',
    '.crop input[type=range]{padding:0;border:0}',
    '#dokSlot{text-align:left;margin:16px 0}#dokSlot h3{color:var(--g9);margin:0 0 6px}'
  ].join('');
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
  function isiTahun(awal, akhir) {
    var sel = $('angkatan'), cur = sel.value;
    while (sel.options.length > 1) sel.remove(1);
    for (var y = akhir; y >= awal; y--) { var o = document.createElement('option'); o.value = y; o.textContent = y; sel.appendChild(o); }
    if (cur) sel.value = cur;
  }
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
    isiTahun(C.tahunLulusAwal || 1990, C.tahunLulusAkhir || new Date().getFullYear());
    $('tglLahir').max = today();
    $('tahunMulai').max = $('tahunSelesai').max = new Date().getFullYear();
    updateTotal();
    tambahPetunjuk();
    aturKerja();
    var p = document.createElement('p'); p.className = 'cek';
    p.innerHTML = 'Sudah mendaftar? <a href="#" id="linkCek">Cek status &amp; ambil kartu peserta</a>';
    $('batas').parentNode.insertBefore(p, $('batas'));
    $('linkCek').addEventListener('click', function (e) {
      e.preventDefault(); var c = $('cekCard'); c.style.display = 'block'; c.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    var k = $('kaos'), tk = document.createElement('option'); tk.textContent = 'Tanpa kaos'; k.appendChild(tk);
    apiGet({ action: 'count' }).then(function (r) {
      if (!r || !r.ok) return;
      // sinkron dengan server: tahun angkatan, biaya, minimal bayar
      if (r.tahunAwal && r.tahunAkhir) isiTahun(r.tahunAwal, r.tahunAkhir);
      if (r.biaya) BIAYA = r.biaya;
      if (r.minBayar) MIN_BAYAR = r.minBayar;
      updateTotal();
      var t = r.count > 0 ? r.count + ' alumni sudah mendaftar' : '';
      if (r.sisa != null && r.sisa > 0 && r.sisa <= 50) t += (t ? '. ' : '') + 'Sisa kuota tinggal ' + r.sisa + ' peserta';
      $('counter').textContent = t;
      tandaiKaos(r.kaosHabis || []);
      if (r.tutup) { state.tutup = r.alasan || 'Pendaftaran sudah ditutup.'; tampilTutup(); }
    }).catch(function () {});
  }
  function tandaiKaos(habis) {
    [].forEach.call($('kaos').options, function (o) {
      if (o.value && habis.indexOf(o.value) > -1) { o.disabled = true; o.textContent = o.value + ' (habis)'; if ($('kaos').value === o.value) $('kaos').value = ''; }
    });
  }
  function tampilTutup() {
    if (!state.tutup || $('success').style.display === 'block') return;
    $('form').style.display = 'none';
    var c = $('counter'); c.style.display = ''; c.style.color = 'var(--err)'; c.textContent = state.tutup + ' ';
    var l = waPanitia("Assalamu'alaikum, saya mau bertanya soal pendaftaran Reuni Akbar.");
    if (l) { var a = document.createElement('a'); a.href = l; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Hubungi panitia'; c.appendChild(a); }
  }
  function sisipHint(id, teks) {
    var f = $(id).closest('.field'), h = f.querySelector('.hint');
    if (!h) { h = document.createElement('div'); h.className = 'hint'; f.insertBefore(h, f.querySelector('.err')); }
    h.textContent = teks;
  }
  function tambahPetunjuk() {
    var note = document.createElement('div'); note.className = 'note';
    note.innerHTML = '<b>Satu orang, satu pendaftaran.</b> No. HP, email, dan akun media sosial yang Anda isi harus belum pernah dipakai pendaftar lain. Salah ketik atau ingin mengubah data? Hubungi panitia lewat WhatsApp.';
    var l = waPanitia("Assalamu'alaikum, saya mau bertanya soal pendaftaran Reuni Akbar.");
    if (l) { var a = document.createElement('a'); a.href = l; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Hubungi panitia'; note.appendChild(document.createTextNode(' ')); note.appendChild(a); }
    var form = $('form'); form.insertBefore(note, form.querySelector('fieldset'));
    $('medsos').placeholder = 'Contoh: @namaanda';
    sisipHint('medsos', 'Tulis nama pengguna (username), misalnya @namaanda, atau tempel tautan profil. Boleh lebih dari satu, pisahkan dengan koma.');
    sisipHint('kaos', 'Untuk Anda sendiri. Pilih "Tanpa kaos" bila tidak memerlukan. Butuh kaos untuk keluarga? Tulis di kolom harapan atau hubungi panitia.');
    sisipHint('wa', 'Contoh: 081234567890. Boleh memakai spasi atau tanda hubung. Nomor ini dipakai lagi saat cek status dan ambil kartu.');
    sisipHint('email', 'Gunakan email yang aktif. Konfirmasi dikirim ke email ini.');
    ['wa', 'email', 'medsos'].forEach(function (id) {
      var d = document.createElement('div'); d.className = 'avail'; d.id = 'av_' + id; d.setAttribute('aria-live', 'polite');
      $(id).insertAdjacentElement('afterend', d);
    });
  }
  function updateTotal() {
    var n = parseInt($('jumlah').value, 10) || 1;
    var hint = $('jumlah').parentNode.querySelector('.hint');
    if (hint) hint.textContent = BASE_HINT + ' Total kontribusi: ' + rupiah(n * BIAYA);
  }

  // ---------- pekerjaan ----------
  function profesiTanpaKerja() { return TANPA_KERJA.indexOf($('profesi').value) > -1; }
  function aturKerja() {
    var p = $('profesi').value, tanpa = profesiTanpaKerja(), ms = $('masihKerja').checked, ts = $('tahunSelesai');
    $('profesiLainWrap').style.display = p === 'Lainnya' ? '' : 'none';
    [].forEach.call(document.querySelectorAll('.rq'), function (e) { e.style.display = tanpa ? 'none' : ''; });
    ts.disabled = ms;
    if (ms) { ts.type = 'text'; ts.value = 'Hingga kini'; }
    else if (ts.type === 'text') { ts.type = 'number'; ts.value = ''; }
    $('kerjaHint').textContent = tanpa ? 'Untuk profesi ini, instansi, alamat kerja, dan tahun boleh dikosongkan.' : '';
  }
  function validasiKerja(bad) {
    var th = new Date().getFullYear(), tanpa = profesiTanpaKerja(), masih = $('masihKerja').checked;
    function cek(id, ok, msg) { mark($(id), ok, msg); if (!ok) bad.push(id); }
    if ($('profesi').value === 'Lainnya') cek('profesiLain', !!$('profesiLain').value.trim()); else mark($('profesiLain'), true);
    if (!tanpa) { cek('instansi', !!$('instansi').value.trim()); cek('alamatKerja', !!$('alamatKerja').value.trim()); }
    else { mark($('instansi'), true); mark($('alamatKerja'), true); }
    var m = $('tahunMulai').value.trim(), s = masih ? '' : $('tahunSelesai').value.trim();
    var mn = m ? parseInt(m, 10) : NaN, sn = s ? parseInt(s, 10) : NaN;
    var okM = m ? (mn >= 1950 && mn <= th) : tanpa;
    cek('tahunMulai', okM, !m ? 'Tahun mulai wajib diisi.' : (mn > th ? 'Tahun mulai tidak boleh di masa depan.' : 'Isi tahun mulai yang valid (1950 sampai ' + th + ').'));
    if (masih) { mark($('tahunSelesai'), true); return; }
    var okS = s ? (sn >= 1950 && sn <= th && (isNaN(mn) || sn >= mn)) : (tanpa && !m);
    cek('tahunSelesai', okS, !s ? 'Tahun selesai wajib diisi, atau centang "masih bekerja".' : (sn > th ? 'Tahun selesai tidak boleh di masa depan.' : (!isNaN(mn) && sn < mn ? 'Tahun mulai tidak boleh lebih besar dari tahun selesai.' : 'Isi tahun selesai yang valid.')));
  }

  // ---------- dokumen arsip ----------
  var crop = { img: null, z: 1, x: 0, y: 0, base: 1 }, drag = null;
  function setDst(j, t, bad) { var e = $('st_' + j); if (e) { e.textContent = t || ''; e.className = 'dst' + (bad ? ' bad' : ''); } }
  function cropClamp() {
    if (!crop.img) return;
    var s = crop.base * crop.z, mx = Math.max(0, (crop.img.width * s - 300) / 2), my = Math.max(0, (crop.img.height * s - 400) / 2);
    crop.x = Math.max(-mx, Math.min(mx, crop.x)); crop.y = Math.max(-my, Math.min(my, crop.y));
  }
  function cropDraw(cv, k) { // k = pengali resolusi (1 = pratinjau 300x400, 2 = hasil 600x800)
    var x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height);
    if (!crop.img) return;
    cropClamp();
    var s = crop.base * crop.z * k, w = crop.img.width * s, h = crop.img.height * s;
    x.drawImage(crop.img, cv.width / 2 + crop.x * k - w / 2, cv.height / 2 + crop.y * k - h / 2, w, h);
  }
  function pasangDokumen() {
    var cv = $('cropCv');
    cv.addEventListener('pointerdown', function (e) { drag = { px: e.clientX, py: e.clientY, ox: crop.x, oy: crop.y }; try { cv.setPointerCapture(e.pointerId); } catch (x) {} });
    cv.addEventListener('pointermove', function (e) {
      if (!drag) return; var r = 300 / cv.clientWidth;
      crop.x = drag.ox + (e.clientX - drag.px) * r; crop.y = drag.oy + (e.clientY - drag.py) * r; cropDraw(cv, 1);
    });
    ['pointerup', 'pointercancel'].forEach(function (n) { cv.addEventListener(n, function () { drag = null; }); });
    $('cropZoom').addEventListener('input', function () { crop.z = parseFloat(this.value) || 1; cropDraw(cv, 1); });
    $('f_foto').addEventListener('change', function () {
      var f = this.files && this.files[0], inp = this; crop.img = null; $('cropBox').style.display = 'none'; setDst('foto', '');
      if (!f) return;
      if (!/^image\/(jpeg|png)$/.test(f.type)) { setDst('foto', 'Pas foto harus berformat JPG atau PNG.', true); inp.value = ''; return; }
      var u = URL.createObjectURL(f), im = new Image();
      im.onload = function () {
        crop.img = im; crop.base = Math.max(300 / im.width, 400 / im.height); crop.z = 1; crop.x = 0; crop.y = 0; $('cropZoom').value = 1;
        $('cropBox').style.display = 'block'; cropDraw(cv, 1); URL.revokeObjectURL(u); mark(inp, true);
      };
      im.onerror = function () { URL.revokeObjectURL(u); setDst('foto', 'Foto tidak dapat dibaca. Pilih file lain.', true); inp.value = ''; };
      im.src = u;
    });
    ['ktp', 'ijazah', 'kk'].forEach(function (j) {
      $('f_' + j).addEventListener('change', function () {
        var f = this.files && this.files[0]; setDst(j, '');
        if (!f) return;
        if (!/^(image\/(jpeg|png)|application\/pdf)$/.test(f.type)) { setDst(j, 'Format harus JPG, PNG, atau PDF.', true); this.value = ''; return; }
        if (f.type === 'application/pdf' && f.size > MAKS_FILE) { setDst(j, 'PDF lebih dari ' + (C.maksFileMB || 2) + ' MB. Perkecil dulu atau pakai foto JPG.', true); this.value = ''; return; }
        mark(this, true);
      });
    });
    $('dokBlock').addEventListener('click', function (e) {
      var u = e.target.closest('[data-up]'), g = e.target.closest('[data-ganti]');
      if (u) unggahDok(u.getAttribute('data-up'));
      if (g) { var j = g.getAttribute('data-ganti'); document.querySelector('.dok[data-j="' + j + '"]').classList.remove('done'); setDst(j, 'Pilih file pengganti, lalu tekan Unggah.'); }
    });
  }
  function siapDok(j) { // -> Promise {mime, data(base64)}
    if (j === 'foto') {
      if (!crop.img) return Promise.reject(new Error('Pilih pas foto dulu.'));
      var cv = document.createElement('canvas'); cv.width = 600; cv.height = 800; cropDraw(cv, 2);
      return Promise.resolve({ mime: 'image/jpeg', data: cv.toDataURL('image/jpeg', 0.9).split(',')[1] });
    }
    var f = $('f_' + j).files && $('f_' + j).files[0];
    if (!f) return Promise.reject(new Error('Pilih file dulu.'));
    if (f.type === 'application/pdf') {
      if (f.size > MAKS_FILE) return Promise.reject(new Error('PDF lebih dari ' + (C.maksFileMB || 2) + ' MB.'));
      return new Promise(function (res, rej) {
        var fr = new FileReader(); fr.onload = function () { res({ mime: 'application/pdf', data: String(fr.result).split(',')[1] }); };
        fr.onerror = function () { rej(new Error('File tidak dapat dibaca.')); }; fr.readAsDataURL(f);
      });
    }
    return perkecil(f, 1600).then(function (d) { return { mime: 'image/jpeg', data: d.split(',')[1] }; });
  }
  function setDokUI(dok) {
    DOK.forEach(function (d) {
      var el = document.querySelector('.dok[data-j="' + d.j + '"]'), ada = !!(dok && dok[d.j]);
      if (!el) return;
      el.classList.toggle('done', ada);
      if (ada && !$('st_' + d.j).textContent) setDst(d.j, 'Sudah diunggah ✓');
    });
  }
  function unggahDok(j) {
    if (!state.kode) return Promise.resolve(false);
    setDst(j, 'Mengunggah…');
    return siapDok(j).then(function (f) {
      return apiPost({ action: 'dokumen', kode: state.kode, wa: state.wa, jenis: j, mime: f.mime, data: f.data });
    }).then(function (r) {
      if (!r.ok) throw new Error(r.error || 'Gagal mengunggah.');
      setDst(j, 'Berhasil diunggah ✓'); setDokUI(r.dok); return true;
    }).catch(function (e) {
      setDst(j, 'Gagal: ' + e.message + ' Tekan "Unggah" untuk mencoba lagi.', true); return false;
    });
  }
  function unggahSemua() { // pendaftaran sudah tersimpan; kegagalan satu file tidak membatalkan apa pun
    var gagal = [], p = Promise.resolve();
    DOK.forEach(function (d) {
      var ada = d.j === 'foto' ? !!crop.img : !!($('f_' + d.j).files && $('f_' + d.j).files[0]);
      if (!ada) return;
      p = p.then(function () { return unggahDok(d.j); }).then(function (ok) { if (!ok) gagal.push(d.nm); });
    });
    return p.then(function () { return gagal; });
  }
  function slotDok(dok) {
    var s = $('dokSlot'), b = $('dokBlock'); if (!s || !b) return;
    s.appendChild(b); b.classList.add('pasca'); setDokUI(dok);
  }

  // ---------- validasi ----------
  var FIELDS = ['nama', 'panggilan', 'angkatan', 'tempatLahir', 'tglLahir', 'alamat', 'wa', 'email', 'medsos', 'profesi', 'jumlah', 'kaos', 'harapan'];
  function normWA(v) { // sama dengan Code.gs
    var d = String(v).replace(/\D/g, '');
    if (d.indexOf('00') === 0) d = d.slice(2);
    if (d.indexOf('620') === 0) d = '62' + d.slice(3);
    if (d.indexOf('62') !== 0) { if (d.charAt(0) === '0') d = '62' + d.slice(1); else if (d.charAt(0) === '8') d = '62' + d; }
    return /^628\d{8,12}$/.test(d) ? d : '';
  }
  function mark(el, ok, msg) {
    var f = el.closest('.field'); if (!f) return;
    f.classList.toggle('invalid', !ok);
    if (!ok && msg) { var e = f.querySelector('.err'); if (e) e.textContent = msg; }
  }
  var LABEL_NAMA = {
    wa: 'No. HP (WhatsApp)', tglLahir: 'Tanggal lahir', setuju: 'Persetujuan penggunaan data', profesi: 'Profesi',
    f_foto: 'Pas foto', f_ktp: 'KTP', f_ijazah: 'Ijazah', profesiLain: 'Profesi (isian)', instansi: 'Instansi / tempat bekerja',
    pgNama: 'Nama pengirim', pgBank: 'Bank / e-wallet pengirim', pgBankLain: 'Nama bank / e-wallet', pgTgl: 'Tanggal transfer',
    pgJam: 'Jam transfer', pgNominal: 'Nominal yang ditransfer', pgUntuk: 'Peruntukan pembayaran', bukti: 'Foto bukti transfer'
  };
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
    validasiKerja(bad);
    DOK.forEach(function (d) {
      if (!d.wajib) return;
      var el = $('f_' + d.j), ok = d.j === 'foto' ? !!crop.img : !!(el.files && el.files[0]);
      mark(el, ok); if (!ok) bad.push('f_' + d.j);
    });
    var s = $('setuju').checked;
    $('setujuErr').style.display = s ? 'none' : 'block';
    if (!s) bad.push('setuju');
    return bad;
  }
  function hideAlert(id) { var a = $(id || 'alert'); if (a) { a.style.display = 'none'; a.innerHTML = ''; } }
  function goTo(id) {
    var el = $(id); if (!el) return;
    var box = el.closest('.field') || el.closest('.check') || el;
    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
    box.classList.remove('flash'); void box.offsetWidth; box.classList.add('flash');
    setTimeout(function () { try { el.focus({ preventScroll: true }); } catch (x) { el.focus(); } }, 350);
  }
  function showProblems(ids, intro, alertId) {
    var a = $(alertId || 'alert'); a.innerHTML = '';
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

  // ---------- cek ketersediaan No HP / email / sosmed ----------
  var cekCache = {}, cekSeq = {};
  function linkDup(field) {
    var nama = ($('nama').value || '').trim(), ang = $('angkatan').value;
    return waPanitia("Assalamu'alaikum, saya mau mendaftar Reuni Akbar tetapi " + LBL_DUP[field] + ' saya (' + $(field).value.trim() + ') dinyatakan sudah terdaftar.' +
      (nama ? ' Nama saya ' + nama + (ang ? ' (angkatan ' + ang + ')' : '') + '.' : '') + ' Mohon bantuan untuk memeriksa atau mengubah data. Terima kasih.');
  }
  function setAvail(id, kind, msg) {
    var el = $('av_' + id); if (!el) return;
    el.className = 'avail' + (kind ? ' ' + kind : ''); el.textContent = msg || '';
    $(id).closest('.field').classList.toggle('dup', kind === 'dup');
    if (kind === 'dup') {
      var l = linkDup(id);
      if (l) { var a = document.createElement('a'); a.href = l; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Hubungi panitia lewat WhatsApp'; el.appendChild(document.createElement('br')); el.appendChild(a); }
    }
  }
  function tampilCek(id, r) {
    if (r.tersedia) {
      setAvail(id, 'ok', id === 'medsos' && r.baku && r.baku.length ? 'Belum terdaftar. Terbaca sebagai: ' + r.baku.map(function (h) { return '@' + h; }).join(', ') : 'Belum terdaftar. Silakan lanjut.');
    } else setAvail(id, 'dup', r.pesan || 'Data ini sudah terdaftar. Silakan hubungi panitia.');
  }
  $('form').addEventListener('focusout', function (e) {
    var id = e.target && e.target.id;
    if (id !== 'wa' && id !== 'email' && id !== 'medsos') return;
    var v = e.target.value.trim(); if (!v) return;
    if (id === 'wa' && !normWA(v)) return;
    if (id === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return;
    var key = id + '|' + v, seq = (cekSeq[id] = (cekSeq[id] || 0) + 1);
    if (cekCache[key]) { tampilCek(id, cekCache[key]); return; }
    setAvail(id, 'chk', 'Memeriksa…');
    apiGet({ action: 'cek', field: id, value: v }).then(function (r) {
      if (seq !== cekSeq[id]) return;
      if (!r || !r.ok || r.lewati) { setAvail(id, ''); return; }
      cekCache[key] = r; tampilCek(id, r);
    }).catch(function () { if (seq === cekSeq[id]) setAvail(id, ''); });
  });
  $('form').addEventListener('input', function (e) {
    var f = e.target.closest('.field'); if (f) f.classList.remove('invalid');
    var id = e.target.id;
    if (id === 'wa' || id === 'email' || id === 'medsos') { cekSeq[id] = (cekSeq[id] || 0) + 1; setAvail(id, ''); }
    if (id === 'jumlah') updateTotal();
    if (id === 'setuju') $('setujuErr').style.display = 'none';
  });
  $('form').addEventListener('change', function (e) {
    if (e.target.id === 'profesi' || e.target.id === 'masihKerja') aturKerja();
  });

  // ---------- kirim pendaftaran ----------
  function collect() {
    var d = { action: 'daftar', website: ($('form').elements['website'] || {}).value || '' };
    FIELDS.forEach(function (id) { d[id] = $(id).value.trim(); });
    d.wa = normWA(d.wa);
    d.lama = Date.now() - tMulai;
    d.panitia = $('panitia').checked; d.sponsor = $('sponsor').checked;
    d.profesiLain = $('profesiLain').value.trim(); d.instansi = $('instansi').value.trim(); d.alamatKerja = $('alamatKerja').value.trim();
    d.tahunMulai = $('tahunMulai').value.trim(); d.masihKerja = $('masihKerja').checked;
    d.tahunSelesai = d.masihKerja ? '' : $('tahunSelesai').value.trim();
    return d;
  }
  function showDup(errors) {
    var a = $('alert'); a.innerHTML = '';
    var t = document.createElement('div'); t.className = 'alert-title'; t.textContent = 'Pendaftaran belum bisa diproses'; a.appendChild(t);
    var first = null;
    ['wa', 'email', 'medsos'].forEach(function (f) {
      if (!errors[f]) return;
      first = first || f;
      var p = document.createElement('p'); p.textContent = '• ' + errors[f]; a.appendChild(p);
      setAvail(f, 'dup', errors[f]);
    });
    var p2 = document.createElement('p');
    p2.textContent = 'Sudah pernah mendaftar? Klik "Cek status & ambil kartu peserta" di bawah formulir. Salah ketik atau mau mengubah data? Hubungi panitia.';
    a.appendChild(p2);
    var l = first ? linkDup(first) : waPanitia("Assalamu'alaikum, saya mau bertanya soal pendaftaran Reuni Akbar.");
    if (l) { var b = document.createElement('a'); b.className = 'btn'; b.href = l; b.target = '_blank'; b.rel = 'noopener'; b.textContent = 'Hubungi panitia lewat WhatsApp'; a.appendChild(b); }
    a.style.display = 'block';
    if (first) goTo(first);
  }
  $('form').addEventListener('submit', function (ev) {
    ev.preventDefault(); hideAlert();
    var bad = validate();
    if (bad.length) { showProblems(bad, bad.length + ' isian perlu dilengkapi atau diperbaiki. Klik untuk menuju kolomnya:'); goTo(bad[0]); return; }
    var btn = $('kirim'), d = collect(); btn.disabled = true; btn.textContent = 'Menyimpan…';
    apiPost(d).then(function (r) {
      if (!r.ok) { var er = new Error(r.error || 'Gagal menyimpan data.'); er.field = r.field; er.errors = r.errors; throw er; }
      state.kode = r.kode; state.wa = d.wa; state.lastStatus = r.status; store(r.kode, d.wa);
      showPending(r);
      setMsg('Pendaftaran tersimpan. Mengunggah dokumen…');
      return unggahSemua().then(function (gagal) {
        if (gagal.length) setMsg('Pendaftaran Anda sudah tersimpan, tetapi file ini belum terunggah: ' + gagal.join(', ') + '. Tekan tombol "Unggah" pada bagian Dokumen untuk mengulang.', true);
        else setMsg('');
      });
    }).catch(function (e) {
      if (e.errors) showDup(e.errors);
      else if (e.field && $(e.field)) { mark($(e.field), false, e.message); showProblems([e.field], e.message); goTo(e.field); }
      else showError(e.message);
    })
      .then(function () { btn.disabled = false; btn.textContent = 'Daftar Sekarang'; });
  });

  // ---------- tampilan hasil ----------
  function panel(html) {
    var b = $('dokBlock'); // selamatkan blok dokumen sebelum isi panel diganti
    if (b && $('dokFs')) { $('dokFs').appendChild(b); b.classList.remove('pasca'); }
    $('form').style.display = 'none'; $('counter').style.display = 'none'; $('cekCard').style.display = 'none';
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

  // ----- formulir detail transfer -----
  function formBayarHtml() {
    var opt = BANKS.map(function (b) { return '<option>' + esc(b) + '</option>'; }).join('');
    var cb = UNTUK.map(function (u) { return '<label class="check"><input type="checkbox" name="untuk" value="' + esc(u) + '"> <span>' + esc(u) + '</span></label>'; }).join('');
    return '<div class="up" id="bayarForm"><h3>Data transfer Anda</h3><div class="alert" id="payAlert" role="alert"></div>' +
      '<div class="field"><label for="bukti">Foto bukti transfer (JPG/PNG) <span class="req">*</span></label><input type="file" id="bukti" accept="image/*">' +
      '<img id="prev" alt="" style="display:none;max-width:100%;max-height:260px;margin-top:8px;border-radius:8px;border:1px solid var(--line)"><div class="err">Pilih foto bukti transfer.</div></div>' +
      '<div class="field"><label for="pgNama">Nama pengirim <span class="req">*</span></label><input id="pgNama" maxlength="80" autocomplete="off">' +
      '<div class="hint">Sesuai nama di rekening atau e-wallet yang dipakai mengirim. Boleh berbeda dengan nama peserta.</div><div class="err">Nama pengirim wajib diisi.</div></div>' +
      '<div class="field"><label for="pgBank">Bank / e-wallet pengirim <span class="req">*</span></label><select id="pgBank"><option value="">Pilih</option>' + opt + '</select><div class="err">Pilih bank atau e-wallet pengirim.</div></div>' +
      '<div class="field" id="pgBankLainWrap" style="display:none"><label for="pgBankLain">Tulis nama bank / e-wallet <span class="req">*</span></label><input id="pgBankLain" maxlength="40"><div class="err">Tulis nama bank atau e-wallet pengirim.</div></div>' +
      '<div class="row"><div class="field"><label for="pgTgl">Tanggal transfer <span class="req">*</span></label><input id="pgTgl" type="date" min="2020-01-01" max="' + today() + '"><div class="err">Isi tanggal transfer yang benar. Tidak boleh tanggal yang belum terjadi.</div></div>' +
      '<div class="field"><label for="pgJam">Jam transfer (perkiraan) <span class="req">*</span></label><input id="pgJam" type="time"><div class="hint">Contoh: 14:30</div><div class="err">Isi jam transfer, contoh 14:30.</div></div></div>' +
      '<div class="field"><label for="pgNominal">Nominal yang ditransfer (Rp) <span class="req">*</span></label><input id="pgNominal" inputmode="numeric" autocomplete="off" placeholder="Contoh: ' + MIN_BAYAR + '">' +
      '<div class="hint" id="pgNomFmt"></div><div class="warnbox" id="pgWarn" role="status"></div><div class="err">Nominal berupa angka, minimal ' + rupiah(MIN_BAYAR) + '.</div></div>' +
      '<div class="field" id="pgUntuk"><label>Peruntukan pembayaran (boleh pilih lebih dari satu) <span class="req">*</span></label>' + cb + '<div class="err">Pilih minimal satu peruntukan.</div></div>' +
      '<div class="field"><label for="pgCatatan">Catatan tambahan (tidak wajib)</label><textarea id="pgCatatan" rows="2" maxlength="200"></textarea></div>' +
      '<button class="primary" id="btnUp" type="button" style="margin-top:6px">Kirim bukti transfer</button></div>';
  }
  function toggleBankLain() { $('pgBankLainWrap').style.display = $('pgBank').value === 'Lainnya' ? '' : 'none'; }
  function parseNominal(s) {
    s = String(s || '').toLowerCase().replace(/rp\.?/g, '').replace(/\s/g, '').replace(/,\d{1,2}$/, '').replace(/\D/g, '');
    return s ? parseInt(s, 10) : NaN;
  }
  function normJam(v) {
    var m = /^(\d{1,2})[:.](\d{2})$/.exec(String(v || '').trim().replace(/\s*wib$/i, ''));
    if (!m || +m[1] > 23 || +m[2] > 59) return '';
    return pad2(+m[1]) + ':' + m[2];
  }
  function updNominal() {
    var n = parseNominal($('pgNominal').value), f = $('pgNomFmt'), w = $('pgWarn');
    f.textContent = n > 0 ? 'Terbaca: ' + rupiah(n) : '';
    if (n > 0 && n < MIN_BAYAR) {
      w.textContent = 'Nominal minimal ' + rupiah(MIN_BAYAR) + '. Bukti dengan nominal di bawah itu tidak bisa dikirim.'; w.style.display = 'block';
    } else if (n > 0 && n !== state.total) {
      w.textContent = 'Perhatian: nominal ini berbeda dengan total yang seharusnya (' + rupiah(state.total) + '). Pastikan sudah sesuai dengan bukti transfer Anda. Anda tetap bisa mengirim.';
      w.style.display = 'block';
    } else w.style.display = 'none';
  }
  function untukDipilih() {
    return [].slice.call(document.querySelectorAll('#pgUntuk input[name="untuk"]:checked')).map(function (c) { return c.value; });
  }
  function isiBayar(r) {
    if (!r.namaPengirim && !r.bank) return;
    $('pgNama').value = r.namaPengirim || '';
    var b = String(r.bank || '');
    if (BANKS.indexOf(b) > -1) $('pgBank').value = b;
    else if (/^Lainnya:/.test(b)) { $('pgBank').value = 'Lainnya'; $('pgBankLain').value = b.replace(/^Lainnya:\s*/, ''); }
    toggleBankLain();
    $('pgTgl').value = r.tglTransfer || ''; $('pgJam').value = r.jamTransfer || ''; $('pgNominal').value = r.nominal || '';
    var u = String(r.untuk || '').split(/\s*,\s*/);
    [].forEach.call(document.querySelectorAll('#pgUntuk input[name="untuk"]'), function (c) { c.checked = u.indexOf(c.value) > -1; });
    $('pgCatatan').value = r.catatanPeserta || '';
    updNominal();
  }
  function bacaBayar() {
    var bad = [], d = {};
    function cek(id, ok) { mark($(id), ok); if (!ok) bad.push(id); }
    var f = $('bukti').files && $('bukti').files[0];
    cek('bukti', !!f && /^image\//.test(f.type));
    d.namaPengirim = $('pgNama').value.trim(); cek('pgNama', !!d.namaPengirim);
    d.bank = $('pgBank').value; cek('pgBank', BANKS.indexOf(d.bank) > -1);
    d.bankLain = $('pgBankLain').value.trim();
    if (d.bank === 'Lainnya') cek('pgBankLain', !!d.bankLain); else mark($('pgBankLain'), true);
    d.tglTransfer = $('pgTgl').value;
    cek('pgTgl', /^\d{4}-\d{2}-\d{2}$/.test(d.tglTransfer) && d.tglTransfer <= today() && d.tglTransfer >= '2020-01-01');
    d.jamTransfer = normJam($('pgJam').value); cek('pgJam', !!d.jamTransfer);
    d.nominal = parseNominal($('pgNominal').value); cek('pgNominal', d.nominal >= MIN_BAYAR);
    d.peruntukan = untukDipilih(); cek('pgUntuk', d.peruntukan.length > 0);
    d.catatan = $('pgCatatan').value.trim();
    return { bad: bad, d: d, file: f };
  }

  // ----- ringkasan, bukti, WhatsApp -----
  function ringkasBayarHtml(r) {
    if (!r.nominal) return '';
    return '<div class="rek">' +
      '<div class="rekrow"><span>Nominal</span><b>' + rupiah(r.nominal) + '</b></div>' +
      '<div class="rekrow"><span>Tanggal, jam</span><b>' + esc(tglIndo(r.tglTransfer)) + ', ' + esc(r.jamTransfer) + '</b></div>' +
      '<div class="rekrow"><span>Dari</span><b>' + esc(r.bank) + ' a.n. ' + esc(r.namaPengirim) + '</b></div>' +
      '<div class="rekrow"><span>Peruntukan</span><b>' + esc(r.untuk) + '</b></div></div>';
  }
  function statusTeks(r) { return r.status === 'LUNAS' ? 'LUNAS (terverifikasi)' : (r.status === 'DITOLAK' ? 'Bukti ditolak' : 'Menunggu verifikasi panitia'); }
  function pesanWA(r) {
    var t = "Assalamu'alaikum Panitia Reuni, saya mengirim data pendaftaran:\n\n" +
      'Nama: ' + r.nama + '\nAngkatan: ' + r.angkatan + '\nKode pendaftaran: ' + r.kode + (r.nomor ? '\nNomor peserta: ' + r.nomor : '') +
      '\nJumlah peserta: ' + r.jumlah + '\nTotal seharusnya: ' + rupiah(r.total);
    if (r.nominal) {
      t += '\nNominal ditransfer: ' + rupiah(r.nominal) + '\nTanggal/jam transfer: ' + tglIndo(r.tglTransfer) + ', ' + r.jamTransfer +
        '\nBank/e-wallet pengirim: ' + r.bank + ' a.n. ' + r.namaPengirim + '\nPeruntukan: ' + r.untuk;
    }
    return t + '\nStatus: ' + statusTeks(r) + '\n\nMohon dicek. Gambar bukti pendaftaran saya lampirkan di chat ini. Terima kasih.';
  }
  function tombolBuktiHtml(r) {
    var l = waPanitia(pesanWA(r));
    return '<div class="acts"><button class="btn" id="btnBukti" type="button">Unduh Bukti</button>' +
      (l ? '<a class="btn alt" target="_blank" rel="noopener" href="' + esc(l) + '">Kirim ke WA Panitia</a>' : '') + '</div>' +
      '<p class="hint">Setelah WhatsApp terbuka, lampirkan juga gambar bukti yang sudah diunduh.</p>' +
      '<div id="buktiWrap" style="display:none;text-align:left"><p class="hint">Jika gambar tidak otomatis tersimpan, tekan dan tahan gambar di bawah ini, lalu pilih "Simpan gambar".</p>' +
      '<img id="buktiImg" class="bukti-img" alt="Bukti pendaftaran reuni"></div>';
  }
  function pasangBukti(r) {
    var b = $('btnBukti'); if (b) b.addEventListener('click', function () { unduhBukti(r); });
  }
  function rr(x, px, py, w, h, rad) {
    x.beginPath(); x.moveTo(px + rad, py); x.arcTo(px + w, py, px + w, py + h, rad); x.arcTo(px + w, py + h, px, py + h, rad);
    x.arcTo(px, py + h, px, py, rad); x.arcTo(px, py, px + w, py, rad); x.closePath();
  }
  function bungkus(x, text, maxW) {
    var words = String(text == null ? '' : text).split(/\s+/), lines = [], cur = '';
    words.forEach(function (w) {
      while (x.measureText(w).width > maxW && w.length > 1) {
        var i = w.length; while (i > 1 && x.measureText(w.slice(0, i)).width > maxW) i--;
        if (cur) { lines.push(cur); cur = ''; }
        lines.push(w.slice(0, i)); w = w.slice(i);
      }
      var t = cur ? cur + ' ' + w : w;
      if (cur && x.measureText(t).width > maxW) { lines.push(cur); cur = w; } else cur = t;
    });
    if (cur) lines.push(cur);
    return lines.length ? lines : [''];
  }
  function tulis(x, t, px, py, maxW, lh) { var ls = bungkus(x, t, maxW); ls.forEach(function (l, i) { x.fillText(l, px, py + i * lh); }); return py + ls.length * lh; }
  function muatGambar(src) {
    return new Promise(function (res) {
      if (!src) return res(null);
      var i = new Image(); i.onload = function () { res(i); }; i.onerror = function () { res(null); }; i.src = src;
    });
  }
  // Kepala dokumen: gambar kop.png (sama dengan halaman pendaftaran). Bila gagal dimuat, dipakai kepala teks.
  function kepala(x, W, kop, maxH) {
    var h;
    if (kop && kop.width) {
      var s = Math.min((W - 40) / kop.width, maxH / kop.height), w = kop.width * s;
      h = Math.round(kop.height * s) + 20; x.fillStyle = '#fff'; x.fillRect(0, 0, W, h); x.drawImage(kop, (W - w) / 2, 10, w, kop.height * s);
    } else {
      h = Math.round(maxH * 0.8); x.fillStyle = '#0f3d2e'; x.fillRect(0, 0, W, h);
      x.fillStyle = '#fff'; x.textAlign = 'center'; x.font = '700 ' + Math.round(h * 0.26) + 'px ' + FONT; x.fillText(C.sekolah || '', W / 2, h * 0.6);
    }
    x.fillStyle = '#c8962e'; x.fillRect(0, h, W, 8);
    return h + 8;
  }
  function buatBukti(r) { // gambar bukti dibuat di browser; kepala diambil dari kop.png
    return muatGambar('kop.png').then(function (kop) {
      var W = 1080, P = 64, F = FONT, lunas = r.status === 'LUNAS', y;
      var big = document.createElement('canvas'); big.width = W; big.height = 3000;
      var x = big.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0, 0, W, 3000); x.textBaseline = 'alphabetic';
      y = kepala(x, W, kop, 260);
      x.textAlign = 'center'; x.fillStyle = '#0f3d2e'; x.font = '800 50px ' + F; y += 66; x.fillText('BUKTI PENDAFTARAN', W / 2, y);
      var judul = C.namaAcara || 'Reuni Akbar Alumni', fs = 28; x.fillStyle = '#5d6f67';
      do { x.font = '500 ' + fs + 'px ' + F; fs--; } while (x.measureText(judul).width > W - 2 * P && fs > 16);
      y += 40; x.fillText(judul, W / 2, y); y += 32;

      var bg = lunas ? '#e7f4ee' : '#fdecea', fg = lunas ? '#0f3d2e' : '#b3261e';
      x.fillStyle = bg; rr(x, P, y, W - 2 * P, 128, 18); x.fill();
      x.lineWidth = 4; x.strokeStyle = lunas ? '#2f8f6b' : '#b3261e'; x.stroke();
      x.fillStyle = fg; x.font = '800 42px ' + F;
      x.fillText(lunas ? 'LUNAS · TERVERIFIKASI' : (r.status === 'DITOLAK' ? 'BUKTI DITOLAK PANITIA' : 'MENUNGGU VERIFIKASI'), W / 2, y + 60);
      x.font = '600 26px ' + F;
      x.fillText(lunas ? 'Pembayaran sudah diperiksa dan disetujui panitia.' : 'BUKAN bukti lunas. Menunggu pemeriksaan panitia.', W / 2, y + 104);
      y += 128 + 56;

      x.fillStyle = '#5d6f67'; x.font = '600 24px ' + F; x.fillText('Kode pendaftaran', W / 2, y);
      x.fillStyle = '#0f3d2e'; x.font = '800 62px ' + MONO; x.fillText(String(r.kode || ''), W / 2, y + 66);
      y += 96;
      if (lunas && r.nomor) {
        x.fillStyle = '#5d6f67'; x.font = '600 24px ' + F; x.fillText('Nomor peserta', W / 2, y + 30);
        x.fillStyle = '#0f3d2e'; x.font = '800 62px ' + MONO; x.fillText(String(r.nomor), W / 2, y + 96);
        y += 126;
      }
      y += 24; x.textAlign = 'left';

      function judulBagian(t) {
        y += 20; x.fillStyle = '#1b5e46'; x.font = '800 27px ' + F; x.fillText(t.toUpperCase(), P, y);
        y += 12; x.fillStyle = '#e7f4ee'; x.fillRect(P, y, W - 2 * P, 4); y += 34;
      }
      function baris(label, val) {
        if (val == null || val === '') return;
        x.font = '700 30px ' + F; var ls = bungkus(x, val, W - 2 * P - 330);
        x.fillStyle = '#5d6f67'; x.font = '500 26px ' + F; x.fillText(label, P, y);
        x.fillStyle = '#1d2b26'; x.font = '700 30px ' + F;
        ls.forEach(function (l, i) { x.fillText(l, P + 330, y + i * 40); });
        y += ls.length * 40 + 14;
      }
      judulBagian('Data peserta');
      baris('Nama lengkap', r.nama); baris('Angkatan', r.angkatan); baris('Jumlah peserta', r.jumlah ? r.jumlah + ' orang' : '');
      baris('Total seharusnya', rupiah(r.total));
      if (r.nominal) {
        judulBagian('Data transfer');
        baris('Nominal transfer', rupiah(r.nominal)); baris('Tanggal transfer', tglIndo(r.tglTransfer));
        baris('Jam transfer', r.jamTransfer ? r.jamTransfer + ' WIB (perkiraan)' : ''); baris('Bank / e-wallet', r.bank);
        baris('Nama pengirim', r.namaPengirim); baris('Peruntukan', r.untuk);
      }
      judulBagian('Acara');
      baris('Acara', C.namaAcara); baris('Waktu', [C.tanggal, C.waktu].filter(Boolean).join(', ')); baris('Tempat', C.tempat);

      y += 24; x.fillStyle = lunas ? '#e7f4ee' : '#fdecea';
      var cat = lunas ? 'Tunjukkan nomor peserta ini saat registrasi di hari acara.'
        : 'PERHATIAN: dokumen ini hanya tanda terima pendaftaran dan data transfer. BUKAN bukti lunas. Pendaftaran dianggap sah setelah pembayaran diperiksa panitia dan nomor peserta terbit.';
      x.font = (lunas ? '600' : '700') + ' 26px ' + F;
      var cl = bungkus(x, cat, W - 2 * P - 40), ch = cl.length * 36 + 36;
      rr(x, P, y, W - 2 * P, ch, 14); x.fill();
      x.fillStyle = lunas ? '#0f3d2e' : '#b3261e';
      cl.forEach(function (l, i) { x.fillText(l, P + 20, y + 44 + i * 36); });
      y += ch + 34;
      x.fillStyle = '#5d6f67'; x.font = '500 22px ' + F;
      x.fillText('Dibuat dari halaman pendaftaran pada ' + new Date().toLocaleString('id-ID') + '.', P, y);
      if (C.kontakPanitiaWA) { y += 34; x.fillText('Panitia: ' + (C.kontakPanitiaNama || '') + ' · WA ' + C.kontakPanitiaWA, P, y); }
      y += 44;

      var H = Math.min(Math.round(y), 3000), out = document.createElement('canvas'); out.width = W; out.height = H;
      var o = out.getContext('2d'); o.drawImage(big, 0, 0, W, H, 0, 0, W, H);
      if (!lunas) {
        o.save(); o.textAlign = 'center'; o.fillStyle = 'rgba(179,38,30,0.08)'; o.font = '800 96px ' + F;
        for (var yy = 520; yy < H; yy += 380) { o.save(); o.translate(W / 2, yy); o.rotate(-0.45); o.fillText('BELUM LUNAS', 0, 0); o.restore(); }
        o.restore();
      }
      o.strokeStyle = '#d5e3dc'; o.lineWidth = 2; o.strokeRect(1, 1, W - 2, H - 2);
      return out;
    });
  }
  function simpanBlob(blob, nama) {
    if (state.urlBukti) URL.revokeObjectURL(state.urlBukti);
    var url = state.urlBukti = URL.createObjectURL(blob);
    var a = document.createElement('a'); a.href = url; a.download = nama;
    document.body.appendChild(a); a.click(); a.remove();
    return url;
  }
  function unduhBukti(r) {
    buatBukti(r).then(function (c) {
      c.toBlob(function (blob) {
        if (!blob) { toast('Gagal membuat gambar bukti. Coba lagi.'); return; }
        var url = simpanBlob(blob, 'Bukti-Reuni-' + r.kode + '.png'), img = $('buktiImg');
        if (img) { img.src = url; img.style.display = 'block'; $('buktiWrap').style.display = 'block'; }
        toast('Bukti diunduh. Cek folder Unduhan atau Galeri.');
      }, 'image/png');
    }).catch(function () { toast('Gagal membuat gambar bukti. Coba lagi.'); });
  }

  // ----- Kartu Peserta (hanya untuk status LUNAS) -----
  function gambarQR(x, teks, px, py, size) {
    x.fillStyle = '#fff'; x.fillRect(px, py, size, size);
    if (typeof qrcode !== 'function') { x.fillStyle = '#5d6f67'; x.font = '600 16px ' + FONT; x.textAlign = 'center'; x.fillText('QR belum termuat', px + size / 2, py + size / 2); return; }
    var q = qrcode(0, 'M'); q.addData(teks); q.make();
    var n = q.getModuleCount(), cell = Math.floor(size / (n + 8)), off = Math.floor((size - cell * n) / 2);
    x.fillStyle = '#000';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) x.fillRect(px + off + c * cell, py + off + r * cell, cell, cell);
  }
  function frameFoto(x, foto, px, py, w, h) {
    x.fillStyle = '#e9efec'; x.fillRect(px, py, w, h);
    if (foto) x.drawImage(foto, px, py, w, h);
    else { x.fillStyle = '#5d6f67'; x.font = '700 26px ' + FONT; x.textAlign = 'center'; x.fillText('FOTO', px + w / 2, py + h / 2); }
    x.lineWidth = 4; x.strokeStyle = '#1b5e46'; x.strokeRect(px, py, w, h);
  }
  function fitTeks(x, t, maxW, px, weight, awal) { var s = awal; do { x.font = weight + ' ' + s + 'px ' + FONT; s--; } while (x.measureText(t).width > maxW && s > 12); return x.font; }
  function buatKartu(r, besar) {
    return Promise.all([muatGambar('kop.png'), muatGambar(r.fotoData)]).then(function (a) {
      var kop = a[0], foto = a[1], W = besar ? 1240 : 1011, H = besar ? 1748 : 638;
      var cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      var x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.textBaseline = 'alphabetic';
      var y = kepala(x, W, kop, besar ? 230 : 120) + (besar ? 36 : 22);
      var qrTeks = (C.apiUrl || '') + '?v=' + encodeURIComponent(r.vtoken || r.kode);
      var pk = [r.profesi, r.instansi].filter(Boolean).join(' · ');
      var fh = besar ? 12 : 12, ft = besar ? 150 : 84;
      if (!besar) {
        var fw = 190, fht = 253, qs = 180, tx = 30 + fw + 30, tw = W - tx - 30 - qs - 20, ty = y + 38;
        frameFoto(x, foto, 30, y, fw, fht);
        x.textAlign = 'left'; x.fillStyle = '#0f3d2e'; x.font = '800 34px ' + FONT; ty = tulis(x, String(r.nama || '').toUpperCase(), tx, ty, tw, 40);
        x.fillStyle = '#5d6f67'; x.font = '600 24px ' + FONT; x.fillText('Angkatan ' + r.angkatan, tx, ty + 2); ty += 46;
        x.fillStyle = '#0f3d2e'; x.font = '800 38px ' + MONO; x.fillText(String(r.nomor || ''), tx, ty); ty += 36;
        x.fillStyle = '#1d2b26'; x.font = '600 22px ' + FONT; tulis(x, pk, tx, ty, tw, 28);
        gambarQR(x, qrTeks, W - 30 - qs, y, qs);
        x.fillStyle = '#5d6f67'; x.font = '600 16px ' + FONT; x.textAlign = 'center'; x.fillText('Scan untuk verifikasi', W - 30 - qs / 2, y + qs + 22);
      } else {
        var bw = 420, bh = 560, qb = 300;
        frameFoto(x, foto, (W - bw) / 2, y, bw, bh); y += bh + 70;
        x.textAlign = 'center'; x.fillStyle = '#0f3d2e'; x.font = '800 56px ' + FONT; y = tulis(x, String(r.nama || '').toUpperCase(), W / 2, y, W - 120, 64);
        x.fillStyle = '#5d6f67'; x.font = '600 34px ' + FONT; x.fillText('Angkatan ' + r.angkatan, W / 2, y + 2); y += 76;
        x.fillStyle = '#0f3d2e'; x.font = '800 74px ' + MONO; x.fillText(String(r.nomor || ''), W / 2, y); y += 52;
        x.fillStyle = '#1d2b26'; x.font = '600 32px ' + FONT; y = tulis(x, pk, W / 2, y, W - 140, 40) + 16;
        gambarQR(x, qrTeks, (W - qb) / 2, y, qb);
        x.fillStyle = '#5d6f67'; x.font = '600 24px ' + FONT; x.textAlign = 'center'; x.fillText('Scan untuk verifikasi peserta', W / 2, y + qb + 30);
      }
      x.fillStyle = '#0f3d2e'; x.fillRect(0, H - ft, W, ft); x.fillStyle = '#c8962e'; x.fillRect(0, H - ft, W, 6);
      x.textAlign = 'center'; x.fillStyle = '#fff';
      x.font = fitTeks(x, C.namaAcara || '', W - 60, 0, '800', besar ? 34 : 24); x.fillText(C.namaAcara || '', W / 2, H - ft + (besar ? 62 : 38));
      var wkt = [C.tanggal, C.tempat].filter(Boolean).join(' · ');
      x.fillStyle = '#f3d68b'; x.font = fitTeks(x, wkt, W - 60, 0, '600', besar ? 28 : 20); x.fillText(wkt, W / 2, H - ft + (besar ? 108 : 68));
      x.strokeStyle = '#d5e3dc'; x.lineWidth = 2; x.strokeRect(1, 1, W - 2, H - 2);
      return cv;
    });
  }
  function unduhKartu(r, besar, fmt) {
    var win = null, w = besar ? 105 : 85.6, h = besar ? 148 : 54;
    if (fmt === 'print') win = window.open('', '_blank');
    buatKartu(r, besar).then(function (cv) {
      var nama = 'Kartu-Reuni-' + r.nomor + (besar ? '-A6' : '-KTP');
      if (fmt === 'png') {
        cv.toBlob(function (b) { if (b) { simpanBlob(b, nama + '.png'); toast('Kartu diunduh.'); } }, 'image/png');
      } else if (fmt === 'pdf') {
        if (!window.jspdf) { toast('Pustaka PDF belum termuat. Periksa internet lalu coba lagi.'); return; }
        var pdf = new window.jspdf.jsPDF({ orientation: besar ? 'p' : 'l', unit: 'mm', format: [w, h] });
        pdf.addImage(cv.toDataURL('image/png'), 'PNG', 0, 0, w, h); pdf.save(nama + '.pdf');
      } else if (win) {
        win.document.write('<!doctype html><title>' + nama + '</title><style>@page{size:' + w + 'mm ' + h + 'mm;margin:0}html,body{margin:0}img{display:block;width:' + w + 'mm;height:' + h + 'mm}</style><img src="' + cv.toDataURL('image/png') + '" onload="setTimeout(function(){print()},250)">');
        win.document.close();
      } else {
        toast('Pop-up diblokir. Izinkan pop-up atau pakai Download PNG/PDF.');
      }
    }).catch(function () { if (win) win.close(); toast('Gagal membuat kartu. Coba lagi.'); });
  }
  function grupKartu(b, label) {
    return '<p class="hint" style="margin:14px 0 0"><b>' + label + '</b></p><div class="acts">' +
      '<button class="btn" type="button" data-k="' + b + '" data-f="png">Download PNG</button>' +
      '<button class="btn" type="button" data-k="' + b + '" data-f="pdf">Download PDF</button>' +
      '<button class="btn alt" type="button" data-k="' + b + '" data-f="print">Cetak</button></div>';
  }

  // ----- status: menunggu bayar / verifikasi / ditolak -----
  function showPending(r) {
    state.total = r.total; state.rec = r;
    var verif = r.status === 'MENUNGGU VERIFIKASI', tolak = r.status === 'DITOLAK';
    var judul = verif ? 'Bukti transfer diterima' : (tolak ? 'Bukti belum dapat diterima' : 'Satu langkah lagi: transfer');
    var isi = verif
      ? '<p>Terima kasih, <strong>' + esc(r.nama) + '</strong>. Panitia sedang memeriksa bukti transfer Anda. Nomor peserta dan Kartu Peserta terbit setelah disetujui. Halaman ini otomatis terbarui, dan Anda juga bisa menutupnya lalu kembali lewat "Cek status &amp; ambil kartu".</p>' +
        '<p class="pay-msg err" style="color:var(--err)">Ini BUKAN bukti lunas. Anda resmi terdaftar setelah panitia menyetujui.</p>' + ringkasBayarHtml(r)
      : '<p>Terima kasih, <strong>' + esc(r.nama) + '</strong>. Data Anda sudah tersimpan. Transfer <strong>' + rupiah(r.total) + '</strong> (' + esc(r.jumlah) + ' peserta, minimal ' + rupiah(MIN_BAYAR) + ') ke rekening berikut, lalu isi data transfer dan unggah foto bukti transfernya.</p>' +
        (tolak ? '<p class="pay-msg err">' + esc(r.catatan || 'Bukti tidak sesuai. Silakan unggah ulang.') + '</p>' : '') +
        rekeningHtml(r.total);
    panel('<div class="tick wait">' + (verif ? '🕒' : '⏳') + '</div><h2 style="margin:0">' + judul + '</h2>' + isi +
      '<p>Kode pendaftaran Anda:</p><div class="kode">' + esc(r.kode) + '</div>' +
      '<div id="dokSlot"><h3>Dokumen arsip sekolah</h3><p class="hint">Pas foto, KTP, dan ijazah wajib ada agar pendaftaran bisa disetujui. KK tidak wajib.</p></div>' +
      (verif ? tombolBuktiHtml(r) : formBayarHtml()) +
      '<div class="pay-msg" id="payMsg" role="status" aria-live="polite"></div>' +
      '<p class="hint">Simpan kode di atas. Untuk melihat status, buka kembali halaman ini lalu klik "Cek status &amp; ambil kartu" (butuh No. HP yang sama dengan saat mendaftar).</p>' +
      '<div class="acts"><button class="btn alt" id="btnCek" type="button">Cek status</button>' +
      '<button class="btn alt" id="btnBaru" type="button">Daftarkan orang lain</button></div>');
    slotDok(r.dok);
    pasangSalin();
    if ($('bukti')) {
      $('bukti').addEventListener('change', function () {
        var f = this.files && this.files[0], p = $('prev');
        if (f && /^image\//.test(f.type)) { p.src = URL.createObjectURL(f); p.style.display = 'block'; } else p.style.display = 'none';
      });
      $('pgBank').addEventListener('change', toggleBankLain);
      $('pgNominal').addEventListener('input', updNominal);
      $('btnUp').addEventListener('click', kirimBukti);
      isiBayar(r);
    }
    pasangBukti(r);
    $('btnCek').addEventListener('click', function () { setMsg('Memeriksa status…'); checkStatus(false); });
    $('btnBaru').addEventListener('click', resetAll);
    if (verif) startPolling();
  }
  function showPaid(r) {
    stopPolling(); state.rec = r;
    var wa = String(C.kontakPanitiaWA || '').replace(/\D/g, '');
    if (wa) wa = wa.charAt(0) === '0' ? '62' + wa.slice(1) : wa;
    var teks = "Assalamu'alaikum, saya " + r.nama + (r.angkatan ? ' (angkatan ' + r.angkatan + ')' : '') + ', nomor peserta ' + r.nomor + '. Pembayaran reuni sudah terverifikasi.';
    var acts = '<button class="btn" id="btnBukti" type="button">Unduh Bukti</button><button class="btn" id="btnSalin" type="button">Salin nomor peserta</button>';
    if (wa) acts += '<a class="btn alt" target="_blank" rel="noopener" href="https://wa.me/' + wa + '?text=' + encodeURIComponent(teks) + '">Hubungi ' + esc(C.kontakPanitiaNama || 'panitia') + '</a>';
    if (/^https?:\/\//i.test(C.linkGrupWA || '')) acts += '<a class="btn alt" target="_blank" rel="noopener" href="' + esc(C.linkGrupWA) + '">Gabung grup WhatsApp alumni</a>';
    acts += '<button class="btn alt" id="btnBaru" type="button">Daftarkan orang lain</button>';
    panel('<div class="tick">✓</div><h2 style="margin:0">Pembayaran terverifikasi</h2>' +
      '<p>Terima kasih, <strong>' + esc(r.nama) + '</strong>. Kontribusi ' + rupiah(r.total) + ' (' + esc(r.jumlah) + ' peserta) sudah kami terima.</p>' +
      '<p>Nomor peserta Anda:</p><div class="kode nomor" id="sNomor">' + esc(r.nomor) + '</div>' +
      '<p class="hint">Kode pendaftaran: ' + esc(r.kode) + '. Tunjukkan Kartu Peserta (ada QR code) saat registrasi di hari acara. Konfirmasi juga dikirim ke email Anda.</p>' +
      '<h3 style="color:var(--g9);margin:18px 0 0">Kartu Peserta</h3>' +
      grupKartu('kecil', 'Ukuran KTP (85,6 × 54 mm), untuk holder') + grupKartu('besar', 'Ukuran A6 (105 × 148 mm), untuk cetak sendiri') +
      '<hr style="border:0;border-top:1px solid var(--line);margin:18px 0 6px">' +
      '<div class="acts">' + acts + '</div>' +
      '<div id="buktiWrap" style="display:none;text-align:left"><p class="hint">Jika gambar tidak otomatis tersimpan, tekan dan tahan gambar di bawah ini, lalu pilih "Simpan gambar".</p>' +
      '<img id="buktiImg" class="bukti-img" alt="Bukti pendaftaran reuni"></div>');
    pasangBukti(r);
    $('btnBaru').addEventListener('click', resetAll);
    $('success').querySelectorAll('[data-k]').forEach(function (b) {
      b.addEventListener('click', function () { unduhKartu(state.rec, b.getAttribute('data-k') === 'besar', b.getAttribute('data-f')); });
    });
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
    stopPolling(); store(null); state.kode = null; state.wa = ''; state.rec = null;
    var b = $('dokBlock'); if (b) { $('dokFs').appendChild(b); b.classList.remove('pasca'); }
    $('form').reset(); crop.img = null; $('cropBox').style.display = 'none';
    DOK.forEach(function (d) { setDst(d.j, ''); }); setDokUI({});
    updateTotal(); aturKerja(); hideAlert();
    ['wa', 'email', 'medsos'].forEach(function (id) { setAvail(id, ''); });
    cekCache = {}; tMulai = Date.now();
    $('success').style.display = 'none'; $('success').innerHTML = '';
    $('form').style.display = ''; $('counter').style.display = '';
    tampilTutup();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  $('success').addEventListener('input', function (e) {
    var f = e.target.closest('.field'); if (f) f.classList.remove('invalid');
  });

  // ---------- unggah bukti transfer ----------
  function perkecil(file, maks) { // kecilkan foto di browser (JPEG) agar cepat dan di bawah 2 MB
    maks = maks || 1400;
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var s = Math.min(1, maks / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        var cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height);
        cx.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        var q = 0.85, d = c.toDataURL('image/jpeg', q);
        while (d.length > 2.4 * 1024 * 1024 && q > 0.4) { q -= 0.1; d = c.toDataURL('image/jpeg', q); }
        res(d);
      };
      img.onerror = function () { URL.revokeObjectURL(url); rej(new Error('Foto tidak dapat dibaca. Pilih foto JPG atau PNG.')); };
      img.src = url;
    });
  }
  function kirimBukti() {
    var b = $('btnUp'); hideAlert('payAlert'); setMsg('');
    var v = bacaBayar();
    if (v.bad.length) { showProblems(v.bad, v.bad.length + ' isian perlu dilengkapi atau diperbaiki. Klik untuk menuju kolomnya:', 'payAlert'); goTo(v.bad[0]); return; }
    if (v.d.nominal !== state.total &&
      !confirm('Nominal yang Anda isi (' + rupiah(v.d.nominal) + ') berbeda dengan total yang seharusnya (' + rupiah(state.total) + ').\n\nTetap kirim?')) return;
    b.disabled = true; b.textContent = 'Mengirim…'; setMsg('Mengirim bukti transfer…');
    perkecil(v.file).then(function (img) {
      var d = v.d;
      return apiPost({ action: 'upload', kode: state.kode, wa: state.wa, mime: 'image/jpeg', data: img.split(',')[1],
        namaPengirim: d.namaPengirim, bank: d.bank, bankLain: d.bankLain, tglTransfer: d.tglTransfer, jamTransfer: d.jamTransfer,
        nominal: d.nominal, peruntukan: d.peruntukan, catatan: d.catatan });
    }).then(function (r) {
      if (!r.ok) { var er = new Error(r.error || 'Gagal mengirim bukti.'); er.field = r.field; throw er; }
      if (r.status === 'LUNAS') { showPaid(r); return; }
      toast('Bukti transfer terkirim');
      showPending(r);
    }).catch(function (e) {
      b.disabled = false; b.textContent = 'Kirim bukti transfer'; setMsg('');
      var id = e.field && FIELD_BAYAR[e.field];
      if (id && $(id)) { mark($(id), false, e.message); showProblems([id], e.message, 'payAlert'); goTo(id); } else setMsg(e.message, true);
    });
  }

  // ---------- pemeriksaan status (wajib No. HP + kode) ----------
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
    return apiPost({ action: 'status', kode: state.kode, wa: state.wa, kartu: true }).then(function (r) {
      if (!r.ok) throw new Error(r.error || 'Gagal memeriksa status.');
      if (r.status === 'LUNAS') { showPaid(r); return; }
      if (r.status === 'DITOLAK' || (r.status === 'MENUNGGU BAYAR' && state.lastStatus === 'MENUNGGU VERIFIKASI')) { state.lastStatus = r.status; showPending(r); return; }
      state.lastStatus = r.status; setDokUI(r.dok);
      if (!silent) setMsg(r.status === 'MENUNGGU VERIFIKASI' ? 'Bukti Anda masih diperiksa panitia. Mohon tunggu.' : 'Bukti transfer belum diunggah.');
    }).catch(function (e) { if (!silent) setMsg(e.message, true); })
      .then(function () { state.checking = false; });
  }
  function muatKode(kode, wa, onErr) {
    return apiPost({ action: 'status', kode: kode, wa: wa, kartu: true }).then(function (r) {
      if (!r.ok) { if (onErr) onErr(r.error || 'Kode atau No. HP tidak cocok.'); else store(null); return; }
      state.kode = kode; state.wa = wa; state.lastStatus = r.status; store(kode, wa);
      if (r.status === 'LUNAS') showPaid(r); else showPending(r);
    }).catch(function (e) { if (onErr) onErr(e.message); });
  }
  $('cekForm').addEventListener('submit', function (ev) {
    ev.preventDefault();
    var a = $('cekAlert'), wa = normWA($('cekWa').value), k = $('cekKode').value.trim().toUpperCase();
    a.style.display = 'none';
    function gagal(m) { a.textContent = m; a.style.display = 'block'; }
    if (!wa || !/^[A-Z0-9]{8}$/.test(k)) { gagal('Isi No. HP yang valid dan kode pendaftaran (8 huruf/angka).'); return; }
    var b = $('cekBtn'); b.disabled = true; b.textContent = 'Memeriksa…';
    muatKode(k, wa, gagal).then(function () { b.disabled = false; b.textContent = 'Cek status'; });
  });

  initPage();
  pasangDokumen();
  var saved = restore();
  if (saved) muatKode(saved.k, saved.w, null);
})();
