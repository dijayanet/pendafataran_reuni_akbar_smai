// ====== PENGATURAN ACARA — ubah bagian ini saja ======
window.REUNI_CONFIG = {
  namaAcara: "Reuni Akbar Alumni SMA Unggulan Al-Mizan (Semua Angkatan)",
  sekolah: "SMA Islam Al-Mizan Jatiwangi",
  tanggal: "Sabtu, 27 Maret 2027",   // CONTOH SEMENTARA, ganti sesuai keputusan panitia
  waktu: "08.00 WIB – selesai",          // CONTOH SEMENTARA
  tempat: "Aula SMA Islam Al-Mizan, Jatiwangi", // CONTOH SEMENTARA
  batasDaftar: "Sabtu, 27 Februari 2027",       // CONTOH SEMENTARA (kosongkan bila tidak ada)
  tahunLulusAwal: 1990,                  // angkatan tertua yang tampil di pilihan
  tahunLulusAkhir: new Date().getFullYear(),
  kontakPanitiaNama: "Panitia Reuni",
  kontakPanitiaWA: "082321662862",                   // format 628xxxxxxxxxx atau 08xxxxxxxxxx; kosong = tombol konfirmasi tidak tampil
  linkGrupWA: "https://chat.whatsapp.com/JSxljECYyxNBn0fXovFc4v",                        // isi tautan grup WhatsApp alumni (https://chat.whatsapp.com/...); kosong = tombol tidak tampil
  biayaInfo: "Kontribusi Rp150.000 per peserta",
  biayaPerPeserta: 150000,               // hanya untuk tampilan total; nominal resmi dihitung ulang di Code.gs
  // ====== PEMBAYARAN MIDTRANS (Snap pop-up) ======
  midtrans: {
    metode: "redirect",                  // "redirect" = pindah ke halaman bayar Midtrans (tanpa Client Key); "popup" = pop-up Snap (perlu Client Key)
    mode: "sandbox",                     // "sandbox" = uji coba, "production" = uang sungguhan (setelah akun Midtrans aktif)
    clientKey: "SB-Mid-client-XXXXXXXXXXXX"  // Client Key SAJA. Server Key JANGAN ditaruh di file ini
  },
  // URL Web App Google Apps Script
  apiUrl: "https://script.google.com/macros/s/AKfycbze8uwcThkux-iSYzHquX9dXGodA6jNBpXd2qkLTq4F_FLgYI6bL9MDYMY0kGxE-wAB/exec"
};
