/**
 * Momo Premium — Review API (Google Apps Script + Google Sheets)
 *
 * วิธีใช้: ดูไฟล์ README.md
 * 1) เปิด Google Sheet → Extensions → Apps Script → วางโค้ดนี้
 * 2) เปลี่ยน OWNER_PIN ด้านล่าง
 * 3) รันฟังก์ชัน setup() หนึ่งครั้ง (อนุญาตสิทธิ์)
 * 4) Deploy → New deployment → Web app
 *    Execute as: Me  |  Who has access: Anyone
 */

const OWNER_PIN = 'CHANGE_ME';          // ⚠️ ใส่รหัสลับของร้านใน Apps Script เท่านั้น อย่า commit รหัสจริงขึ้น GitHub
const OWNER_NAME = 'admin';  // ชื่อที่แสดงเมื่อร้านตอบกลับ

const SHEET_REVIEWS = 'Reviews';
const SHEET_REPLIES = 'Replies';
const R_HEAD = ['id', 'createdAt', 'name', 'rating', 'menu', 'comment', 'likes', 'hidden'];
const P_HEAD = ['id', 'reviewId', 'createdAt', 'name', 'comment', 'isOwner', 'hidden'];

/** รันครั้งแรกเพื่อสร้างชีตและหัวตาราง */
function setup() {
  sheet_(SHEET_REVIEWS, R_HEAD);
  sheet_(SHEET_REPLIES, P_HEAD);
}

function doGet(e) {
  try {
    const action = (e && e.parameter && e.parameter.action) || 'list';
    if (action === 'list') return json_({ ok: true, reviews: listReviews_() });
    return json_({ ok: false, error: 'unknown action' });
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    switch (body.action) {
      case 'addReview': return json_({ ok: true, review: addReview_(body) });
      case 'addReply':  return json_({ ok: true, reply: addReply_(body) });
      case 'like':      return json_({ ok: true, likes: like_(body) });
      default:          return json_({ ok: false, error: 'unknown action' });
    }
  } catch (err) {
    return json_({ ok: false, error: String(err.message || err) });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

// ------------------------------------------------------------------ actions

function listReviews_() {
  const replies = rows_(SHEET_REPLIES, P_HEAD).filter(p => !truthy_(p.hidden));
  const byReview = {};
  replies.forEach(p => {
    (byReview[p.reviewId] = byReview[p.reviewId] || []).push({
      id: String(p.id),
      createdAt: iso_(p.createdAt),
      name: String(p.name),
      comment: String(p.comment),
      isOwner: truthy_(p.isOwner)
    });
  });
  return rows_(SHEET_REVIEWS, R_HEAD)
    .filter(r => r.id && !truthy_(r.hidden))
    .map(r => ({
      id: String(r.id),
      createdAt: iso_(r.createdAt),
      name: String(r.name),
      rating: Number(r.rating) || 0,
      menu: String(r.menu || ''),
      comment: String(r.comment),
      likes: Number(r.likes) || 0,
      replies: (byReview[r.id] || []).sort((a, b) => a.createdAt < b.createdAt ? -1 : 1)
    }))
    .sort((a, b) => a.createdAt < b.createdAt ? 1 : -1);
}

function addReview_(b) {
  const rating = Math.round(Number(b.rating));
  if (!(rating >= 1 && rating <= 5)) throw new Error('คะแนนต้องอยู่ระหว่าง 1–5 ดาว');
  const name = clean_(b.name, 40);
  const comment = clean_(b.comment, 600);
  const menu = clean_(b.menu, 60);
  if (!name) throw new Error('กรุณาใส่ชื่อ');
  if (comment.length < 5) throw new Error('ข้อความสั้นเกินไป');

  const now = new Date();
  const id = 'r_' + Utilities.getUuid().replace(/-/g, '').slice(0, 10);
  sheet_(SHEET_REVIEWS, R_HEAD).appendRow([id, now, safe_(name), rating, safe_(menu), safe_(comment), 0, '']);
  return { id, createdAt: now.toISOString(), name, rating, menu, comment, likes: 0, replies: [] };
}

function addReply_(b) {
  const reviewId = String(b.reviewId || '');
  if (!findRow_(SHEET_REVIEWS, reviewId)) throw new Error('ไม่พบรีวิวนี้');
  const isOwner = !!b.ownerPin && String(b.ownerPin) === OWNER_PIN;
  if (b.ownerPin && !isOwner) throw new Error('รหัสเจ้าของร้านไม่ถูกต้อง');
  const name = isOwner ? OWNER_NAME : clean_(b.name, 40);
  const comment = clean_(b.comment, 400);
  if (!name) throw new Error('กรุณาใส่ชื่อ');
  if (comment.length < 2) throw new Error('ข้อความสั้นเกินไป');

  const now = new Date();
  const id = 'p_' + Utilities.getUuid().replace(/-/g, '').slice(0, 10);
  sheet_(SHEET_REPLIES, P_HEAD).appendRow([id, reviewId, now, safe_(name), safe_(comment), isOwner, '']);
  return { id, createdAt: now.toISOString(), name, comment, isOwner };
}

function like_(b) {
  const delta = Number(b.delta) === -1 ? -1 : 1;
  const row = findRow_(SHEET_REVIEWS, String(b.reviewId || ''));
  if (!row) throw new Error('ไม่พบรีวิวนี้');
  const sh = sheet_(SHEET_REVIEWS, R_HEAD);
  const cell = sh.getRange(row, R_HEAD.indexOf('likes') + 1);
  const next = Math.max(0, (Number(cell.getValue()) || 0) + delta);
  cell.setValue(next);
  return next;
}

// ------------------------------------------------------------------ helpers

function sheet_(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#FFE0EE');
    sh.setFrozenRows(1);
  }
  return sh;
}

function rows_(name, headers) {
  const sh = sheet_(name, headers);
  const last = sh.getLastRow();
  if (last < 2) return [];
  return sh.getRange(2, 1, last - 1, headers.length).getValues().map(v => {
    const o = {}; headers.forEach((h, i) => o[h] = v[i]); return o;
  });
}

function findRow_(name, id) {
  if (!id) return 0;
  const sh = sheet_(name, name === SHEET_REVIEWS ? R_HEAD : P_HEAD);
  const hit = sh.getRange('A:A').createTextFinder(id).matchEntireCell(true).findNext();
  return hit ? hit.getRow() : 0;
}

function clean_(s, max) {
  return String(s == null ? '' : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
}

// กันสูตรใน Google Sheets (formula injection) เช่น =IMPORTXML(...)
function safe_(s) { return /^[=+\-@]/.test(s) ? "'" + s : s; }

function truthy_(v) { return v === true || String(v).toUpperCase() === 'TRUE' || v === 1 || v === '1'; }

function iso_(v) {
  const d = v instanceof Date ? v : new Date(v);
  return isNaN(d) ? new Date(0).toISOString() : d.toISOString();
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
