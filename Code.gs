/**
 * Missionary Meal Sign-up — Google Apps Script backend (role-aware)
 * -----------------------------------------------------------------
 * Free read/write API on top of a Google Sheet, with three roles:
 *   public     — sees availability + names only (no contacts). No code.
 *   missionary — also sees phone/email + notes. Needs MISSIONARY_CODE.
 *   admin      — everything, plus edit/delete/reassign + day notes. Needs ADMIN_CODE.
 *
 * The codes below are the ONLY security. They live only here (on Google's
 * servers) and are never shipped to the public website. Change them to your
 * own secret words, then redeploy (Deploy > Manage deployments > edit >
 * Version: New version > Deploy) so the same URL keeps working.
 */

var MISSIONARY_CODE = 'CHANGE_ME_MISSIONARY';   // give this to missionaries
var ADMIN_CODE      = 'CHANGE_ME_ADMIN';        // keep this to yourself

var SIGNUPS = 'Signups';
var NOTES   = 'Notes';
var SIGNUP_HEADERS = ['date', 'meal', 'name', 'contact', 'notes', 'editKey', 'timestamp'];
var NOTE_HEADERS   = ['date', 'text'];

/* ---------- helpers ---------- */
function sheet_(name, headers) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.appendRow(headers); }
  if (sh.getLastRow() === 0) sh.appendRow(headers);
  sh.getRange('A:A').setNumberFormat('@'); // keep dates as text
  return sh;
}
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
// Normalize a date cell to "YYYY-MM-DD" whether stored as text or Date.
function dstr_(v) {
  if (v instanceof Date) {
    return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return String(v);
}
function roleOf_(code) {
  if (code && code === ADMIN_CODE) return 'admin';
  if (code && code === MISSIONARY_CODE) return 'missionary';
  return 'public';
}

/* ---------- GET: read calendar (role decides how much detail) ---------- */
function doGet(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var code = (e && e.parameter && e.parameter.code) ? e.parameter.code : '';
    var role = roleOf_(code);
    var priv = (role === 'missionary' || role === 'admin');

    var sh = sheet_(SIGNUPS, SIGNUP_HEADERS);
    var values = sh.getDataRange().getValues();
    var signups = [];
    for (var i = 1; i < values.length; i++) {
      var row = values[i];
      if (!row[0]) continue;
      var item = { date: dstr_(row[0]), meal: String(row[1]), name: String(row[2]) };
      if (priv) {                    // contacts only for missionary/admin
        item.contact = String(row[3] || '');
        item.notes = String(row[4] || '');
      }
      signups.push(item);
    }

    var noteSheet = sheet_(NOTES, NOTE_HEADERS);
    var nvals = noteSheet.getDataRange().getValues();
    var notes = [];
    for (var j = 1; j < nvals.length; j++) {
      if (!nvals[j][0]) continue;
      notes.push({ date: dstr_(nvals[j][0]), text: String(nvals[j][1] || '') });
    }

    return json_({ ok: true, role: role, signups: signups, notes: notes });
  } finally {
    lock.releaseLock();
  }
}

/* ---------- POST: all writes ---------- */
function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var d = JSON.parse(e.postData.contents);
    var action = d.action;
    var role = roleOf_(d.code);
    var sh = sheet_(SIGNUPS, SIGNUP_HEADERS);
    var values = sh.getDataRange().getValues();

    function findRow(date, meal) {
      for (var i = 1; i < values.length; i++) {
        if (dstr_(values[i][0]) === date && String(values[i][1]) === meal) return i + 1;
      }
      return -1;
    }

    /* --- public: sign up for an open slot --- */
    if (action === 'signup') {
      if (!d.date || !d.meal || !d.name) return json_({ ok: false, error: 'Missing date, meal, or name.' });
      if (findRow(d.date, d.meal) !== -1) return json_({ ok: false, error: 'That meal was just taken.' });
      var editKey = Utilities.getUuid();
      sh.appendRow([d.date, d.meal, d.name, d.contact || '', d.notes || '', editKey, new Date()]);
      return json_({ ok: true, editKey: editKey });
    }

    /* --- public: cancel your own signup (proven by editKey) --- */
    if (action === 'cancel') {
      for (var j = 1; j < values.length; j++) {
        if (dstr_(values[j][0]) === d.date && String(values[j][1]) === d.meal &&
            String(values[j][5]) === d.editKey) {
          sh.deleteRow(j + 1); return json_({ ok: true });
        }
      }
      return json_({ ok: false, error: 'Could not cancel (wrong device?).' });
    }

    /* --- everything below requires the admin code --- */
    if (action === 'adminDelete' || action === 'adminEdit' || action === 'adminAdd' ||
        action === 'setNote' || action === 'deleteNote') {
      if (role !== 'admin') return json_({ ok: false, error: 'Not authorized.' });

      if (action === 'adminDelete') {
        var r = findRow(d.date, d.meal);
        if (r === -1) return json_({ ok: false, error: 'No signup there.' });
        sh.deleteRow(r); return json_({ ok: true });
      }

      if (action === 'adminEdit') {   // change name/contact/notes on an existing slot
        var r2 = findRow(d.date, d.meal);
        if (r2 === -1) return json_({ ok: false, error: 'No signup there.' });
        if (d.name !== undefined)    sh.getRange(r2, 3).setValue(d.name);
        if (d.contact !== undefined) sh.getRange(r2, 4).setValue(d.contact);
        if (d.notes !== undefined)   sh.getRange(r2, 5).setValue(d.notes);
        return json_({ ok: true });
      }

      if (action === 'adminAdd') {    // admin signs someone up on an open slot
        if (findRow(d.date, d.meal) !== -1) return json_({ ok: false, error: 'Slot already taken.' });
        var k = Utilities.getUuid();
        sh.appendRow([d.date, d.meal, d.name || '(reserved)', d.contact || '', d.notes || '', k, new Date()]);
        return json_({ ok: true });
      }

      if (action === 'setNote') {     // add/replace a day note
        var ns = sheet_(NOTES, NOTE_HEADERS);
        var nv = ns.getDataRange().getValues();
        for (var m = 1; m < nv.length; m++) {
          if (dstr_(nv[m][0]) === d.date) {
            if (!d.text) { ns.deleteRow(m + 1); return json_({ ok: true }); }
            ns.getRange(m + 1, 2).setValue(d.text); return json_({ ok: true });
          }
        }
        if (d.text) ns.appendRow([d.date, d.text]);
        return json_({ ok: true });
      }

      if (action === 'deleteNote') {
        var ns2 = sheet_(NOTES, NOTE_HEADERS);
        var nv2 = ns2.getDataRange().getValues();
        for (var p = 1; p < nv2.length; p++) {
          if (dstr_(nv2[p][0]) === d.date) { ns2.deleteRow(p + 1); return json_({ ok: true }); }
        }
        return json_({ ok: true });
      }
    }

    return json_({ ok: false, error: 'Unknown action.' });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}
