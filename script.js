/* Pendaftaran Reuni Akbar — data unik, transfer manual + detail transfer, unduh bukti.
   Logika tampilan saja. Keputusan akhir (data unik, validasi, nomor peserta) ada di Code.gs (Apps Script). */
(function () {
  'use strict';
  var C = window.REUNI_CONFIG || {};
  var STORE_KEY = 'reuni_kode';
  var tMulai = Date.now();
  var state = { tutup: '', kode: null, total: 0, lastStatus: null, poll: null, checking: false, rec: null, urlBukti: null };
  var BASE_HINT = 'Termasuk pasangan dan anak yang ikut.';
  var BANKS = ['BJB', 'BRI', 'BCA', 'Mandiri', 'BNI', 'DANA', 'OVO', 'GoPay', 'Lainnya'];
  var UNTUK = ['Iuran Reuni', 'Kaos', 'Snack/Konsumsi', 'Lainnya'];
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
  function store(k) { try { if (k) localStorage.setItem(STORE_KEY, k); else localStorage.removeItem(STORE_KEY); } catch (e) {} }
  function restore() { try { return localStorage.getItem(STORE_KEY); } catch (e) { return null; } }
  function waPanitia(teks) {
    var wa = String(C.kontakPanitiaWA || '').replace(/\D/g, '');
    if (!wa) return '';
    if (wa.charAt(0) === '0') wa = '62' + wa.slice(1);
    return 'https://wa.me/' + wa + '?text=' + encodeURIComponent(teks);
  }

  // ---------- gaya tambahan (tanpa mengubah index.html) ----------
  var st = document.createElement('style');
  st.textContent = [
    'html{font-size:17px}',
    'input,select,textarea{font-size:1rem;padding:13px 14px}',
    '.check input{width:24px;height:24px;flex:none;margin-top:2px}',
    'button.primary{padding:17px;font-size:1.15rem}',
    '.btn{padding:14px 20px;font-size:1rem}',
    '.pay-msg{min-height:1.4em;margin:10px 0;font-weight:600;color:var(--g7)}.pay-msg.err{color:var(--err)}',
    '.success .tick.wait{background:#fff6e0;color:var(--gold)}',
    '.success .acts{margin-top:8px}.success button.btn{font:inherit;font-size:1rem;cursor:pointer;border:1.5px solid var(--g7)}',
    '.nomor{font-size:2rem}.toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%);background:var(--g9);color:#fff;',
    'padding:12px 20px;border-radius:14px;width:max-content;max-width:90vw;text-align:center;font-weight:700;box-shadow:0 8px 24px rgba(0,0,0,.25);z-index:50;animation:tin .3s ease-out}',
    '@keyframes tin{from{opacity:0;transform:translate(-50%,12px)}to{opacity:1;transform:translate(-50%,0)}}',
    '.cek{text-align:center;margin:0 0 14px;font-size:.95rem}.cek a{color:var(--g7);font-weight:600}',
    '.rek{text-align:left;background:var(--g1);border:1px solid var(--line);border-radius:12px;padding:12px 14px;margin:12px 0}.rekrow{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;padding:4px 0}',
    '.rekrow span{min-width:110px;color:var(--mut);font-size:.9rem}.btn.mini{padding:6px 12px;margin:0;font-size:.9rem}.up{text-align:left;margin:14px 0}.up input[type=file]{padding:9px}',
    '.up h3{margin:6px 0 12px;color:var(--g9)}.up .alert{position:static}',
    '.note{background:#fff6e0;border:1px solid #f0d9a0;color:#5f4300;border-radius:12px;padding:12px 14px;margin:0 0 18px;font-size:.95rem}.note a{color:#5f4300;font-weight:700}',
    '.avail{font-size:.92rem;font-weight:600;margin-top:5px}.avail:empty{display:none}.avail.chk{color:var(--mut);font-weight:400}.avail.ok{color:var(--g7)}.avail.dup{color:var(--err)}',
    '.avail a{color:var(--err);text-decoration:underline;font-weight:700}',
    '.dup input{border-color:var(--err)}',
    '.alert p{margin:6px 0}.alert .btn{margin:6px 0 0;text-decoration:none;color:#fff}',
    '.warnbox{display:none;background:#fff6e0;border:1px solid #f0d9a0;color:#6b4a00;border-radius:10px;padding:9px 12px;margin-top:6px;font-size:.92rem;font-weight:600}',
    '.bukti-img{display:none;max-width:100%;margin-top:10px;border:1px solid var(--line);border-radius:8px}'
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
    for (var y = C.tahunLulusAkhir || 2026; y >= (C.tahunLulusAwal || 2005); y--) {
      var o = document.createElement('option'); o.value = y; o.textContent = y; sel.appendChild(o);
    }
    $('tglLahir').max = today();
    updateTotal();
    tambahPetunjuk();
    var p = document.createElement('p'); p.className = 'cek';
    p.innerHTML = 'Sudah mendaftar? <a href="#" id="linkCek">Cek status dengan kode pendaftaran</a>';
    $('batas').parentNode.insertBefore(p, $('batas'));
    $('linkCek').addEventListener('click', function (e) {
      e.preventDefault();
      var k = (prompt('Masukkan kode pendaftaran Anda:') || '').trim().toUpperCase();
      if (k) muatKode(k, true);
    });
    var k = $('kaos'), tk = document.createElement('option'); tk.textContent = 'Tanpa kaos'; k.appendChild(tk);
    apiGet({ action: 'count' }).then(function (r) {
      if (!r || !r.ok) return;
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
  function tampilTutup() { // pendaftaran baru ditutup (batas tanggal atau kuota penuh); cek status tetap bisa dipakai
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
    sisipHint('wa', 'Contoh: 081234567890. Boleh memakai spasi atau tanda hubung.');
    sisipHint('email', 'Gunakan email yang aktif. Konfirmasi dikirim ke email ini.');
    ['wa', 'email', 'medsos'].forEach(function (id) {
      var d = document.createElement('div'); d.className = 'avail'; d.id = 'av_' + id; d.setAttribute('aria-live', 'polite');
      $(id).insertAdjacentElement('afterend', d);
    });
  }
  function updateTotal() {
    var n = parseInt($('jumlah').value, 10) || 1;
    var hint = $('jumlah').parentNode.querySelector('.hint');
    if (hint) hint.textContent = BASE_HINT + ' Total kontribusi: ' + rupiah(n * (C.biayaPerPeserta || 150000));
  }

  // ---------- validasi ----------
  var FIELDS = ['nama', 'panggilan', 'angkatan', 'tempatLahir', 'tglLahir', 'alamat', 'wa', 'email', 'medsos', 'profesi', 'jumlah', 'kaos', 'harapan'];
  function normWA(v) { // sama dengan Code.gs: 08xxx, 628xxx, +628xxx, spasi/strip -> 628xxx
    var d = String(v).replace(/\D/g, '');
    if (d.indexOf('00') === 0) d = d.slice(2);
    if (d.indexOf('620') === 0) d = '62' + d.slice(3);
    if (d.indexOf('62') !== 0) { if (d.charAt(0) === '0') d = '62' + d.slice(1); else if (d.charAt(0) === '8') d = '62' + d; }
    return /^628\d{8,12}$/.test(d) ? d : '';
  }
  function mark(el, ok) { var f = el.closest('.field'); if (f) f.classList.toggle('invalid', !ok); }
  var LABEL_NAMA = {
    wa: 'No. HP (WhatsApp)', tglLahir: 'Tanggal lahir', setuju: 'Persetujuan penggunaan data',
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

  // ---------- cek ketersediaan No HP / email / sosmed (saat kolom selesai diisi) ----------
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

  // ---------- kirim pendaftaran ----------
  function collect() {
    var d = { action: 'daftar', website: ($('form').elements['website'] || {}).value || '' };
    FIELDS.forEach(function (id) { d[id] = $(id).value.trim(); });
    d.wa = normWA(d.wa);
    d.lama = Date.now() - tMulai;
    d.panitia = $('panitia').checked; d.sponsor = $('sponsor').checked;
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
    p2.textContent = 'Sudah pernah mendaftar? Klik "Cek status dengan kode pendaftaran" di bawah formulir. Salah ketik atau mau mengubah data? Hubungi panitia.';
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
    var btn = $('kirim'); btn.disabled = true; btn.textContent = 'Menyimpan…';
    apiPost(collect()).then(function (r) {
      if (!r.ok) { var er = new Error(r.error || 'Gagal menyimpan data.'); er.field = r.field; er.errors = r.errors; throw er; }
      state.kode = r.kode; state.lastStatus = r.status; store(r.kode);
      showPending(r);
    }).catch(function (e) {
      if (e.errors) showDup(e.errors);
      else if (e.field && $(e.field)) { mark($(e.field), false); showProblems([e.field], e.message); goTo(e.field); }
      else showError(e.message);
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
      '<div class="field"><label for="pgNominal">Nominal yang ditransfer (Rp) <span class="req">*</span></label><input id="pgNominal" inputmode="numeric" autocomplete="off" placeholder="Contoh: 150000">' +
      '<div class="hint" id="pgNomFmt"></div><div class="warnbox" id="pgWarn" role="status"></div><div class="err">Isi nominal berupa angka, minimal Rp1.000.</div></div>' +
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
    if (n > 0 && n !== state.total) {
      w.textContent = 'Perhatian: nominal ini berbeda dengan total yang seharusnya (' + rupiah(state.total) + '). Pastikan sudah sesuai dengan bukti transfer Anda. Anda tetap bisa mengirim.';
      w.style.display = 'block';
    } else w.style.display = 'none';
  }
  function untukDipilih() {
    return [].slice.call(document.querySelectorAll('#pgUntuk input[name="untuk"]:checked')).map(function (c) { return c.value; });
  }
  function isiBayar(r) { // isi ulang bila bukti sebelumnya ditolak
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
    d.nominal = parseNominal($('pgNominal').value); cek('pgNominal', d.nominal >= 1000);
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
  function buatBukti(r) { // gambar bukti dibuat di browser, tanpa membebani server
    var W = 1080, P = 64, F = 'system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif', lunas = r.status === 'LUNAS';
    var big = document.createElement('canvas'); big.width = W; big.height = 2800;
    var x = big.getContext('2d'), y;
    x.fillStyle = '#fff'; x.fillRect(0, 0, W, 2800);
    x.fillStyle = '#0f3d2e'; x.fillRect(0, 0, W, 196); x.fillStyle = '#c8962e'; x.fillRect(0, 196, W, 8);
    x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.fillStyle = '#f3d68b'; x.font = '600 26px ' + F; x.fillText(String(C.sekolah || '').toUpperCase(), W / 2, 52);
    x.fillStyle = '#fff'; x.font = '800 54px ' + F; x.fillText('BUKTI PENDAFTARAN', W / 2, 122);
    var judul = C.namaAcara || 'Reuni Akbar Alumni', fs = 28;
    x.fillStyle = '#e7f4ee';
    do { x.font = '500 ' + fs + 'px ' + F; fs--; } while (x.measureText(judul).width > W - 2 * P && fs > 16);
    x.fillText(judul, W / 2, 170);

    // status
    var bg = lunas ? '#e7f4ee' : '#fdecea', fg = lunas ? '#0f3d2e' : '#b3261e';
    x.fillStyle = bg; rr(x, P, 236, W - 2 * P, 128, 18); x.fill();
    x.lineWidth = 4; x.strokeStyle = lunas ? '#2f8f6b' : '#b3261e'; x.stroke();
    x.fillStyle = fg; x.font = '800 42px ' + F;
    x.fillText(lunas ? 'LUNAS · TERVERIFIKASI' : (r.status === 'DITOLAK' ? 'BUKTI DITOLAK PANITIA' : 'MENUNGGU VERIFIKASI'), W / 2, 296);
    x.font = '600 26px ' + F;
    x.fillText(lunas ? 'Pembayaran sudah diperiksa dan disetujui panitia.' : 'BUKAN bukti lunas. Menunggu pemeriksaan panitia.', W / 2, 340);

    // kode / nomor peserta
    y = 408;
    x.fillStyle = '#5d6f67'; x.font = '600 24px ' + F; x.fillText('Kode pendaftaran', W / 2, y);
    x.fillStyle = '#0f3d2e'; x.font = '800 62px ui-monospace,Menlo,Consolas,monospace'; x.fillText(String(r.kode || ''), W / 2, y + 66);
    y += 96;
    if (lunas && r.nomor) {
      x.fillStyle = '#5d6f67'; x.font = '600 24px ' + F; x.fillText('Nomor peserta', W / 2, y + 30);
      x.fillStyle = '#0f3d2e'; x.font = '800 62px ui-monospace,Menlo,Consolas,monospace'; x.fillText(String(r.nomor), W / 2, y + 96);
      y += 126;
    }
    y += 24;
    x.textAlign = 'left';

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

    // catatan
    y += 24;
    x.fillStyle = lunas ? '#e7f4ee' : '#fdecea';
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

    var H = Math.min(Math.round(y), 2800), out = document.createElement('canvas'); out.width = W; out.height = H;
    var o = out.getContext('2d'); o.drawImage(big, 0, 0, W, H, 0, 0, W, H);
    if (!lunas) { // tanda air agar tidak disalahgunakan sebagai bukti lunas
      o.save(); o.textAlign = 'center'; o.fillStyle = 'rgba(179,38,30,0.08)'; o.font = '800 96px ' + F;
      for (var yy = 460; yy < H; yy += 380) { o.save(); o.translate(W / 2, yy); o.rotate(-0.45); o.fillText('BELUM LUNAS', 0, 0); o.restore(); }
      o.restore();
    }
    o.strokeStyle = '#d5e3dc'; o.lineWidth = 2; o.strokeRect(1, 1, W - 2, H - 2);
    return out;
  }
  function unduhBukti(r) {
    var c;
    try { c = buatBukti(r); } catch (e) { toast('Gagal membuat gambar bukti. Coba lagi.'); return; }
    c.toBlob(function (blob) {
      if (!blob) { toast('Gagal membuat gambar bukti. Coba lagi.'); return; }
      if (state.urlBukti) URL.revokeObjectURL(state.urlBukti);
      var url = state.urlBukti = URL.createObjectURL(blob), img = $('buktiImg');
      if (img) { img.src = url; img.style.display = 'block'; $('buktiWrap').style.display = 'block'; }
      var a = document.createElement('a'); a.href = url; a.download = 'Bukti-Reuni-' + r.kode + '.png';
      document.body.appendChild(a); a.click(); a.remove();
      toast('Bukti diunduh. Cek folder Unduhan atau Galeri.');
    }, 'image/png');
  }

  // ----- status: menunggu bayar / verifikasi / ditolak -----
  function showPending(r) {
    state.total = r.total; state.rec = r;
    var verif = r.status === 'MENUNGGU VERIFIKASI', tolak = r.status === 'DITOLAK';
    var judul = verif ? 'Bukti transfer diterima' : (tolak ? 'Bukti belum dapat diterima' : 'Satu langkah lagi: transfer');
    var isi = verif
      ? '<p>Terima kasih, <strong>' + esc(r.nama) + '</strong>. Panitia sedang memeriksa bukti transfer Anda. Nomor peserta terbit setelah disetujui. Halaman ini otomatis terbarui, dan Anda juga bisa menutupnya lalu kembali dengan kode di bawah.</p>' +
        '<p class="pay-msg err" style="color:var(--err)">Ini BUKAN bukti lunas. Anda resmi terdaftar setelah panitia menyetujui.</p>' + ringkasBayarHtml(r)
      : '<p>Terima kasih, <strong>' + esc(r.nama) + '</strong>. Data Anda sudah tersimpan. Transfer <strong>' + rupiah(r.total) + '</strong> (' + esc(r.jumlah) + ' peserta) ke rekening berikut, lalu isi data transfer dan unggah foto bukti transfernya.</p>' +
        (tolak ? '<p class="pay-msg err">' + esc(r.catatan || 'Bukti tidak sesuai. Silakan unggah ulang.') + '</p>' : '') +
        rekeningHtml(r.total);
    panel('<div class="tick wait">' + (verif ? '🕒' : '⏳') + '</div><h2 style="margin:0">' + judul + '</h2>' + isi +
      '<p>Kode pendaftaran Anda:</p><div class="kode">' + esc(r.kode) + '</div>' + (verif ? tombolBuktiHtml(r) : formBayarHtml()) +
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
      '<p class="hint">Kode pendaftaran: ' + esc(r.kode) + '. Tunjukkan nomor peserta saat registrasi di hari acara. Konfirmasi juga dikirim ke email Anda.</p>' +
      '<div class="acts">' + acts + '</div>' +
      '<div id="buktiWrap" style="display:none;text-align:left"><p class="hint">Jika gambar tidak otomatis tersimpan, tekan dan tahan gambar di bawah ini, lalu pilih "Simpan gambar".</p>' +
      '<img id="buktiImg" class="bukti-img" alt="Bukti pendaftaran reuni"></div>');
    pasangBukti(r);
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
    stopPolling(); store(null); state.kode = null; state.rec = null;
    $('form').reset(); updateTotal(); hideAlert();
    ['wa', 'email', 'medsos'].forEach(function (id) { setAvail(id, ''); });
    cekCache = {}; tMulai = Date.now();
    $('success').style.display = 'none'; $('success').innerHTML = '';
    $('form').style.display = ''; $('counter').style.display = '';
    tampilTutup();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  $('success').addEventListener('input', function (e) { // hapus tanda merah saat kolom diperbaiki
    var f = e.target.closest('.field'); if (f) f.classList.remove('invalid');
  });

  // ---------- unggah bukti transfer ----------
  function perkecil(file) { // kecilkan foto di browser (maks 1400 px, JPEG) agar cepat dan di bawah 2 MB
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var s = Math.min(1, 1400 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        var cx = c.getContext('2d'); cx.fillStyle = '#fff'; cx.fillRect(0, 0, c.width, c.height);
        cx.drawImage(img, 0, 0, c.width, c.height);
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
    var b = $('btnUp'); hideAlert('payAlert'); setMsg('');
    var v = bacaBayar();
    if (v.bad.length) { showProblems(v.bad, v.bad.length + ' isian perlu dilengkapi atau diperbaiki. Klik untuk menuju kolomnya:', 'payAlert'); goTo(v.bad[0]); return; }
    if (v.d.nominal !== state.total &&
      !confirm('Nominal yang Anda isi (' + rupiah(v.d.nominal) + ') berbeda dengan total yang seharusnya (' + rupiah(state.total) + ').\n\nTetap kirim?')) return;
    b.disabled = true; b.textContent = 'Mengirim…'; setMsg('Mengirim bukti transfer…');
    perkecil(v.file).then(function (img) {
      var d = v.d;
      return apiPost({ action: 'upload', kode: state.kode, mime: 'image/jpeg', data: img.split(',')[1],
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
      if (id && $(id)) { mark($(id), false); showProblems([id], e.message, 'payAlert'); goTo(id); } else setMsg(e.message, true);
    });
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
