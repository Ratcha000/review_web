// ใส่ URL ของ Google Apps Script Web App ที่ deploy แล้ว (ลงท้ายด้วย /exec)
// ถ้าเว้นว่างไว้ เว็บจะทำงานแบบ "โหมดสาธิต" เก็บข้อมูลไว้ในเบราว์เซอร์ (localStorage)
window.APP_CONFIG = {
  API_URL: "https://script.google.com/macros/s/AKfycbyDvnFFagrDwi8jAMBk5e_Rftm9_fgHAwpRMcQ1tRnklzcwUFauA_O6znrUXBINytgp/exec",

  // รายชื่อบริการให้ลูกค้าเลือกตอนเขียนรีวิว
  MENUS: [
    "Netflix Premium",
    "Viu Premium",
    "HBO Max",
    "Disney+ Hotstar",
    "YouTube Premium",
    "Spotify Premium",
    "Prime Video",
    "บริการหลังการขาย",
    "อื่น ๆ"
  ]
};
