// ====== PENGATURAN ACARA — ubah bagian ini saja ======
// Angka tahun angkatan, biaya, dan minimal bayar juga DIKIRIM OLEH SERVER (Code.gs).
// Bila nilainya berbeda dengan di sini, yang dipakai halaman adalah nilai dari server.
window.REUNI_CONFIG = {
  namaAcara: "Reuni Akbar Alumni SMA Unggulan Al-Mizan (Semua Angkatan)",
  sekolah: "SMA Islam Al-Mizan Jatiwangi",
  tanggal: "Sabtu, 27 Maret 2027",   // CONTOH SEMENTARA, ganti sesuai keputusan panitia
  waktu: "08.00 WIB – selesai",          // CONTOH SEMENTARA
  tempat: "Aula SMA Islam Al-Mizan, Jatiwangi", // CONTOH SEMENTARA
  batasDaftar: "Sabtu, 27 Februari 2027",       // CONTOH SEMENTARA (kosongkan bila tidak ada)
  tahunLulusAwal: 2005,                  // SAMAKAN dengan TAHUN_AWAL di Code.gs
  tahunLulusAkhir: new Date().getFullYear(), // Code.gs memakai tahun berjalan juga
  kontakPanitiaNama: "Panitia Reuni",
  kontakPanitiaWA: "082321662862",       // format 628xxxxxxxxxx atau 08xxxxxxxxxx; kosong = tombol konfirmasi tidak tampil
  linkGrupWA: "https://chat.whatsapp.com/JSxljECYyxNBn0fXovFc4v", // kosong = tombol tidak tampil
  biayaInfo: "Kontribusi Rp150.000 per peserta",
  biayaPerPeserta: 150000,               // SAMAKAN dengan BIAYA_PER_PESERTA di Code.gs
  minimalBayar: 150000,                  // SAMAKAN dengan MIN_BAYAR di Code.gs (nominal transfer paling sedikit)
  maksFileMB: 2,                         // batas ukuran tiap dokumen yang diunggah
  // ====== PEMBAYARAN: TRANSFER MANUAL ======
  rekening: {
    bank: "Bank BJB (BPD Jabar Banten)",
    cabang: "Cabang Ligung",
    nomor: "0007178247101",
    atasNama: "SMA ISLAM AL-MIZAN"       // PERIKSA: samakan persis dengan nama di buku rekening
  },
  // URL Web App Google Apps Script
  apiUrl: "https://script.google.com/macros/s/AKfycbze8uwcThkux-iSYzHquX9dXGodA6jNBpXd2qkLTq4F_FLgYI6bL9MDYMY0kGxE-wAB/exec"
};
