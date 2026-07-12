/**
 * Missionary Meal Sign-up — Google Apps Script backend
 * ----------------------------------------------------
 * Acts as a free read/write API on top of a Google Sheet.
 *
 * Sheet columns (row 1 headers, created automatically):
 *   date | meal | name | contact | notes | editKey | timestamp
 *
 * Deploy: Extensions > Apps Script, paste this, then
 *   Deploy > New deployment > Web app
 *   Execute as: Me   |   Who has access: Anyone
 * Copy the /exec URL into the website's CONFIG.API_URL.
 */

var SHEET_NAME = 'Signups';
var HEADERS = ['date', 'meal', 'name', 'contact', 'notes', 'editKey', 'timestamp'];

function getSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow(HEADERS);
  }
  if (sheet.getLastRow() === 0) sheet.appendRow(HEADERS);
  // Keep the date column as plain text so Sheets doesn't convert "2026-07-13"
  // into a Date value (which would break lookups and the duplicate guard).
  sheet.getRange('A:A').setNumberFormat('@');
  return sheet;
}

// Normalize a date cell to a "YYYY-MM-DD" string whether it's stored as text
// or was auto-converted by Sheets into a Date object.
function dstr_(v) {
  if (v instanceof Date) {
    return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return String(v);
}

function json_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/** GET: return every signup as an array of objects. */
function doGet() {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var sheet = getSheet_();
    var values = sheet.getDataRange().getValues();
    var out = [];
    for (var i = 1; i < values.length; i++) {
      var row = values[i];
      if (!row[0]) continue;
      out.push({
        date: dstr_(row[0]),
        meal: String(row[1]),
        name: String(row[2]),
        // contact and notes are intentionally NOT returned to the public
        // so personal info is not exposed on the page. Only "taken + by whom".
        hasContact: row[3] ? true : false
      });
    }
    return json_({ ok: true, signups: out });
  } finally {
    lock.releaseLock();
  }
}

/** POST: body is JSON text. action = "signup" | "cancel". */
function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var data = JSON.parse(e.postData.contents);
    var sheet = getSheet_();
    var values = sheet.getDataRange().getValues();

    if (data.action === 'signup') {
      if (!data.date || !data.meal || !data.name) {
        return json_({ ok: false, error: 'Missing date, meal, or name.' });
      }
      // Reject if this date+meal slot is already taken.
      for (var i = 1; i < values.length; i++) {
        if (dstr_(values[i][0]) === data.date && String(values[i][1]) === data.meal) {
          return json_({ ok: false, error: 'That meal was just taken by someone else.' });
        }
      }
      var editKey = Utilities.getUuid();
      sheet.appendRow([
        data.date,
        data.meal,
        data.name,
        data.contact || '',
        data.notes || '',
        editKey,
        new Date()
      ]);
      return json_({ ok: true, editKey: editKey });
    }

    if (data.action === 'cancel') {
      for (var j = 1; j < values.length; j++) {
        if (dstr_(values[j][0]) === data.date &&
            String(values[j][1]) === data.meal &&
            String(values[j][5]) === data.editKey) {
          sheet.deleteRow(j + 1);
          return json_({ ok: true });
        }
      }
      return json_({ ok: false, error: 'Could not cancel: no matching signup (wrong device?).' });
    }

    return json_({ ok: false, error: 'Unknown action.' });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
