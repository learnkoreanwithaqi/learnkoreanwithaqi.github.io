/**
 * Learn Korean: Basic to Pro  -  Google Sheet backend
 * -----------------------------------------------------------------
 * Paste this whole file into Extensions > Apps Script (replace Code.gs),
 * press Save, run  setup  once (and allow access), then Deploy > New
 * deployment > Web app (Execute as: Me, Who has access: Anyone).
 * Keep the spreadsheet PRIVATE: it holds your students' data.
 */

// ====== SETTINGS you may change ======
var OWNER_EMAIL    = "learnkoreanwithaqi@gmail.com";
var ADMIN_EMAIL    = OWNER_EMAIL; // gets upgrade requests, payments and new-student notices
var GOOGLE_CLIENT_ID = "665221900861-c0a8akibmqh1fib9ospfgip6imfdigbu.apps.googleusercontent.com";                      // PASTE the same Client ID as in config.js (required for Super Admins to use Google sign-in)
var SESSION_DAYS   = 30;
var NOTIFY_NEW_STUDENTS = false;                // true = email you for each new registration

// ====== PAYMENTS (card / GCash / Maya via PayMongo, and PayPal) ======
// 1) Prices. ONE-TIME payment, lifetime access (never expires).
//    Cards, GCash, Maya, GrabPay (PayMongo) are charged in pesos. PayPal is charged in US dollars.
//    These are only the STARTING prices. After that, change them any time on the website:
//    Users tab > Plan prices > Save. (The website's values win over these.)
var PRICES = {
  Pro: {USD: 10.99},
  Max: {USD: 14.49}
};
// Pesos are worked out from the dollar price using today's exchange rate (fetched automatically).
// FX_DEFAULT is only used if the rate service cannot be reached and you have not typed a rate on the website.
var FX_DEFAULT = 58;
// 1a) MONTHLY plans (optional). Pesos are the real price; the dollar price for PayPal is worked out from the exchange rate.
//     Change these any time on the website: Users tab > Plan prices > Monthly plans > Save.
var MONTHLY = {on: true, days: 30, Pro: {PHP: 49}, Max: {PHP: 99}};
// 1b) GCash / Maya sent straight to YOUR wallet (no PayMongo needed).
//     Fill in your account name and number. Leave a number empty to hide that method.
//     The student sends the exact peso price, types the reference number from the receipt,
//     and you approve it in the website's Users tab (Upgrade requests).
var MANUAL = {
  gcash: {name: "", number: ""},
  maya:  {name: "", number: ""}
};
// 2) The public address of your website (where students come back after paying).
// Payment methods shown on PayMongo's page. Google Pay appears with cards once PayMongo enables it on your account.
var PAYMONGO_METHODS = ["card", "gcash", "paymaya", "grab_pay"];
var SITE_URL = "https://jayrtabunan.github.io/learn-korean/";
// 3) Secret keys are NOT written here. Add them in Apps Script:
//    Project Settings (gear) > Script properties > Add script property:
//      PAYMONGO_SECRET   = sk_live_...   (PayMongo dashboard > Developers > API keys)
//      PAYPAL_CLIENT_ID  = ...           (PayPal Developer > Apps & Credentials)
//      PAYPAL_SECRET     = ...
//      PAYPAL_ENV        = live          (or sandbox while testing)
//    A method with no key is simply hidden from students.
// =====================================

var HEAD = {
  Users: ["email","name","role","active","super","salt","hash","over","registered","google","last_login","plan_until"],
  Roles: ["role","policy_json"],
  Requests: ["id","time","email","name","from_role","plan","status","decided_by","decided_at","note"],
  Settings: ["key","value"],
  Payments: ["ref","time","email","plan","months","provider","amount","currency","status","provider_ref","paid_at"],
  Progress: ["email","data","updated","pid"],
  Shares: ["token","email","created","active"]
};
var RANK = {Basic:0, Pro:1, Max:2};
var SEED_USERS = [
 {
  "email": "jayrtabunan24@gmail.com",
  "name": "Jayr Tabunan",
  "role": "Max",
  "salt": "ZpgmsdcLhmFEIkJfpZquXQ==",
  "hash": "8w/k58Qh0EeFWilY6wBfcYczapYbIuqdsxUa1VHIha8="
 },
 {
  "email": "tachiie24@gmail.com",
  "name": "Tachiie",
  "role": "Max",
  "salt": "76rF1Jstvnbe3Gm+HK2qvg==",
  "hash": "esr6Qu8SUVA6Mkfkw5zEJ16KYT1zJL0+FVk6UjP57gU="
 }
];
var SEED_ROLES = {
 "Basic": {
  "tabs": [
   "l",
   "v",
   "c"
  ],
  "lessons": "1",
  "fc_levels": "0",
  "fc_cats": "0-19",
  "conv": "1-15",
  "conv_eps": false,
  "q": "",
  "n": "",
  "m": "",
  "u": ""
 },
 "Pro": {
  "tabs": [
   "l",
   "v",
   "c",
   "s1",
   "s2",
   "q",
   "n",
   "m",
   "u",
   "mr"
  ],
  "lessons": "all",
  "fc_levels": "0-8",
  "fc_cats": "all",
  "conv": "1-50",
  "conv_eps": false,
  "q": "1-480",
  "n": "1-480",
  "m": "1-30",
  "u": "1-30"
 },
 "Max": {
  "tabs": [
   "l",
   "v",
   "c",
   "s1",
   "s2",
   "q",
   "n",
   "m",
   "u",
   "mr",
   "sib",
   "sk"
  ],
  "lessons": "all",
  "fc_levels": "all",
  "fc_cats": "all",
  "conv": "all",
  "conv_eps": true,
  "q": "all",
  "n": "all",
  "m": "all",
  "u": "all"
 }
};

// ---------- entry points ----------
function doGet() { return out({ok:true, service:"Learn Korean sheet backend", time:new Date().toISOString()}); }

function doPost(e) {
  // Private lesson files are read-only: they skip the lock so many can load at once.
  try {
    var pre = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (pre && pre.a === "asset") { ensureFast(); return out(assetGet(pre)); }
  } catch (err0) { return out({ok:false, err:"Server busy or error. Please try again."}); }
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(25000);
    var req = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    ensureFast();
    var fn = ROUTES[req.a];
    if (!fn) return out({ok:false, err:"Unknown request."});
    return out(fn(req));
  } catch (err) {
    return out({ok:false, err:"Server busy or error. Please try again."});
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

// Merge two progress blobs: lesson ticks (newest change wins), study seconds (largest wins), goal (newest wins).
function pmerge(a, b) {
  a = a || {}; b = b || {};
  var A = a.lp || {}, B = b.lp || {}, KA = a.kp || {}, KB = b.kp || {}, o = {lp:{d:{}}, kp:{d:{}, t:{}, g:10}}, k, x, y;
  [A.d, B.d].forEach(function (m) { for (k in (m || {})) { x = +m[k] || 0; y = +o.lp.d[k] || 0; if (Math.abs(x) > Math.abs(y)) o.lp.d[k] = x; } });
  var at = +A.lt || 0, bt = +B.lt || 0, s = bt > at ? B : A, s2 = bt > at ? A : B;
  if (typeof s.last === "number") { o.lp.last = s.last; o.lp.lt = Math.max(at, bt); } else if (typeof s2.last === "number") { o.lp.last = s2.last; o.lp.lt = Math.max(at, bt); }
  [KA.d, KB.d].forEach(function (m) { for (k in (m || {})) o.kp.d[k] = Math.max(+o.kp.d[k] || 0, +m[k] || 0); });
  [KA.t, KB.t].forEach(function (m) { for (k in (m || {})) o.kp.t[k] = Math.max(+o.kp.t[k] || 0, +m[k] || 0); });
  var ga = +KA.gt || 0, gb = +KB.gt || 0, gg = gb > ga ? KB : KA;
  o.kp.g = +gg.g || +KA.g || +KB.g || 10; o.kp.gt = Math.max(ga, gb);
  // mock-test score summaries: union by test type + time; "clear all" (mc) hides everything older
  var MA = a.ms || {}, MB = b.ms || {}, mc = Math.max(+MA.mc || 0, +MB.mc || 0), mm = {};
  [MA.l || [], MB.l || []].forEach(function (L) { L.forEach(function (x) { if (x && x.d > mc) mm[x.t + "|" + x.d] = {t:String(x.t).slice(0, 3), n:+x.n || 0, d:+x.d, sc:+x.sc || 0, v:String(x.v || "A").slice(0, 2)}; }); });
  o.ms = {mc:mc, l:Object.keys(mm).map(function (k) { return mm[k]; }).sort(function (p, q) { return p.d - q.d; }).slice(-200)};
  var RA = a.rm || {}, RB = b.rm || {};
  o.rm = (+RB.at || 0) > (+RA.at || 0) ? RB : RA;
  o.rs = String(a.rs || "") > String(b.rs || "") ? a.rs : (b.rs || a.rs || "");
  return o;
}

// ---------- admin dashboard numbers (Users tab) ----------
function adminStats() {
  var D = 864e5, n = Date.now(), us = readUsers(), st = {users:{total:0, active:0, supers:0, Basic:0, Pro:0, Max:0, new7:0, new30:0, login7:0, login30:0}, study:{today:0, week:0, avgMin:0, rows:0}, money:{USD:{all:0, d30:0, n:0}, PHP:{all:0, d30:0, n:0}}, pending:0, fx:0};
  us.forEach(function (u) {
    st.users.total++; if (u.active) st.users.active++;
    if (u["super"]) { st.users.supers++; } else { st.users[u.role] = (st.users[u.role] || 0) + 1; }
    var reg = Date.parse(u.registered) || 0, ll = Date.parse(u.last_login) || 0;
    if (reg && n - reg < 7 * D) st.users.new7++; if (reg && n - reg < 30 * D) st.users.new30++;
    if (ll && n - ll < 7 * D) st.users.login7++; if (ll && n - ll < 30 * D) st.users.login30++;
  });
  try {
    var pv = sheet("Progress").getDataRange().getValues(), tz = Session.getScriptTimeZone(), today = Utilities.formatDate(new Date(), tz, "yyyy-MM-dd"), wk = {}, k, i, tot = 0;
    for (k = 0; k < 7; k++) wk[Utilities.formatDate(new Date(n - k * D), tz, "yyyy-MM-dd")] = 1;
    for (i = 1; i < pv.length; i++) {
      var d = {}; try { d = JSON.parse(String(pv[i][1] || "{}")); } catch (e) {}
      var days = (d.kp && d.kp.d) || {}, w = 0, td = 0;
      Object.keys(days).forEach(function (x) { if (wk[x] && days[x] >= 60) { w++; tot += days[x]; } if (x === today && days[x] >= 60) td = 1; });
      st.study.rows++; if (td) st.study.today++; if (w) st.study.week++;
    }
    st.study.avgMin = st.study.week ? Math.round(tot / 60 / st.study.week) : 0;
  } catch (e) {}
  try {
    var pm = sheet("Payments").getDataRange().getValues();
    for (var j = 1; j < pm.length; j++) {
      if (pm[j][8] !== "paid") continue;
      var cur = String(pm[j][7]) === "USD" ? "USD" : "PHP", amt = +pm[j][6] || 0, at = Date.parse(pm[j][10]) || Date.parse(pm[j][1]) || 0;
      st.money[cur].all += amt; st.money[cur].n++; if (n - at < 30 * D) st.money[cur].d30 += amt;
    }
    var rq = sheet("Requests").getDataRange().getValues();
    for (var q = 1; q < rq.length; q++) {
      if (rq[q][6] === "pending") st.pending++;
      if (rq[q][6] !== "approved") continue;
      var mm = /PHP\s*([\d,.]+)/.exec(String(rq[q][9] || ""));
      if (!mm) continue;
      var pa = parseFloat(mm[1].replace(/,/g, "")) || 0, da = Date.parse(rq[q][8]) || 0;
      st.money.PHP.all += pa; st.money.PHP.n++; if (n - da < 30 * D) st.money.PHP.d30 += pa;
    }
  } catch (e) {}
  try { st.fx = +getPrices().fx.rate || 0; } catch (e) {}
  ["USD", "PHP"].forEach(function (c) { st.money[c].all = Math.round(st.money[c].all * 100) / 100; st.money[c].d30 = Math.round(st.money[c].d30 * 100) / 100; });
  return st;
}

// ---------- daily study reminder emails ----------
// Run setupReminders ONCE from the editor (it creates an hourly timer). After that, sendReminders runs by itself.
// Run ONCE from the Apps Script editor (select makeOwner, press Run): makes OWNER_EMAIL a Super Admin (Max).
// Best: first sign up on the site with that email (or sign in with Google), then run this.
// Existing admins (e.g. jayrtabunan24@gmail.com) are NOT removed. Change them in the Users tab if wanted.
function makeOwner() {
  ensure();
  var em = OWNER_EMAIL.toLowerCase(), u = findUser(em);
  if (u) { u["super"] = true; u.role = "Max"; u.active = true; u.over = ""; writeUser(u); return "Updated: " + em + " is now a Super Admin."; }
  appendUser({email:em, name:"Learn Korean with AQI", role:"Max", active:true, "super":true, salt:randB64(16), hash:randB64(32), over:"", registered:now(), google:false, last_login:""});
  return "Created: " + em + " as Super Admin. Sign in with Google, or use Sign Up first and run makeOwner again.";
}

// Run ONCE from the Apps Script editor (select removeOldOwner, press Run).
// Deletes the old account learnwithaqi@learnkorean.app (and its saved progress/share link).
// It refuses to run unless learnkoreanwithaqi@gmail.com already exists as an active Super Admin.
function removeOldOwner() {
  ensure();
  var old = "learnwithaqi@learnkorean.app", nu = findUser(OWNER_EMAIL.toLowerCase());
  if (!nu || !nu["super"] || !nu.active) return "Stopped: first run makeOwner so " + OWNER_EMAIL + " is an active Super Admin.";
  var u = findUser(old);
  if (!u) return "Nothing to remove: " + old + " is not in the Users sheet.";
  sheet("Users").deleteRow(u.row);
  ["Progress", "Shares"].forEach(function (n) {
    var s = sheet(n), v = s.getDataRange().getValues();
    for (var i = v.length - 1; i >= 1; i--) if (String(v[i][n === "Progress" ? 0 : 1]).toLowerCase() === old) s.deleteRow(i + 1);
  });
  return "Removed " + old;
}

function setupReminders() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === "sendReminders") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("sendReminders").timeBased().everyHours(1).create();
  Logger.log("Done. Reminder emails will be checked every hour.");
}
function sendReminders() {
  var lock = LockService.getScriptLock();
  try { lock.waitLock(25000); } catch (e) { return; }
  try {
    var ps = sheet("Progress"), v = ps.getDataRange().getValues(), sent = 0, left = MailApp.getRemainingDailyQuota();
    for (var i = 1; i < v.length; i++) {
      if (left - sent <= 3) break;
      var d; try { d = JSON.parse(String(v[i][1] || "{}")); } catch (e) { continue; }
      var rm = d.rm; if (!rm || !rm.on) continue;
      var u = findUser(v[i][0]); if (!u || !u.active) continue;
      var loc = new Date(Date.now() - (+rm.off || 0) * 60000), hour = loc.getUTCHours(), day = loc.toISOString().slice(0, 10);
      if (hour !== (+rm.h) || d.rs === day) continue;
      var days = (d.kp && d.kp.d) || {};
      if ((days[day] || 0) >= 60) { d.rs = day; ps.getRange(i + 1, 2).setValue(JSON.stringify(d)); continue; }
      var streak = 0, t = Date.parse(day + "T00:00:00Z") - 864e5;
      while (streak < 400 && (days[new Date(t).toISOString().slice(0, 10)] || 0) >= 60) { streak++; t -= 864e5; }
      var first = String(u.name || "").split(" ")[0] || "there";
      var body = "Hi " + first + ",\n\n" + (streak ? "You are on a " + streak + "-day study streak. Study today to keep it going!" : "A few minutes of Korean today keeps you moving toward your goal.") + "\n\nOpen the site and study for just 1 minute:\n" + SITE_URL + "\n\nTo stop these emails, open Home and turn off \"Daily reminder\".\n\nLearn Korean with AQI";
      try { MailApp.sendEmail(u.email, streak ? "Keep your " + streak + "-day streak alive 🔥" : "Time for your Korean practice 🇰🇷", body); sent++; } catch (e) { continue; }
      d.rs = day; ps.getRange(i + 1, 2).setValue(JSON.stringify(d));
    }
  } finally { try { lock.releaseLock(); } catch (x) {} }
}

function out(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

// Run this ONCE from the editor to create the tabs and allow permissions.
function setup() {
  ensure();
  MailApp.getRemainingDailyQuota();
  UrlFetchApp.fetch("https://www.google.com", {muteHttpExceptions:true});
  Logger.log("Ready. Now Deploy > New deployment > Web app.");
}

// Run this from the editor (pick  checkPayments  and press Run) to see why PayPal / PayMongo is not working.
function checkPayments() {
  var p = props(), L = [];
  L.push("SITE_URL: " + SITE_URL);
  L.push("PAYPAL_CLIENT_ID: " + (p.PAYPAL_CLIENT_ID ? "found (" + p.PAYPAL_CLIENT_ID.length + " characters)" : "MISSING - add it in Project Settings > Script properties"));
  L.push("PAYPAL_SECRET: " + (p.PAYPAL_SECRET ? "found (" + p.PAYPAL_SECRET.length + " characters)" : "MISSING - add it in Project Settings > Script properties"));
  L.push("PAYPAL_ENV: " + (p.PAYPAL_ENV || "(not set, so 'live' is used)") + "   <- must be 'sandbox' for sandbox keys, 'live' for live keys");
  if (p.PAYPAL_CLIENT_ID && p.PAYPAL_SECRET) {
    var res = UrlFetchApp.fetch(paypalBase(p) + "/v1/oauth2/token", {method:"post", muteHttpExceptions:true,
      headers:{Authorization:"Basic " + Utilities.base64Encode(p.PAYPAL_CLIENT_ID + ":" + p.PAYPAL_SECRET)}, payload:{grant_type:"client_credentials"}});
    var j = safeJson(res);
    L.push("PayPal login test (" + paypalBase(p) + "): " + (res.getResponseCode() === 200 ? "OK - keys work" : "FAILED (" + res.getResponseCode() + ") " + (j.error_description || j.error || res.getContentText().slice(0, 120)) + "  <- usually the keys do not match the PAYPAL_ENV (sandbox vs live), or have a typo / extra space"));
  }
  L.push("PAYMONGO_SECRET: " + (p.PAYMONGO_SECRET ? "found" : "not set (PayMongo button stays hidden)"));
  L.push("GCash number set: " + !!String(MANUAL.gcash.number || "").trim() + " | Maya number set: " + !!String(MANUAL.maya.number || "").trim());
  Logger.log(L.join("\n"));
}

// ---------- sheet helpers ----------
function ss() { return SpreadsheetApp.getActiveSpreadsheet(); }

function sheet(name) {
  var s = ss().getSheetByName(name);
  if (!s) { s = ss().insertSheet(name); }
  if (s.getLastRow() === 0) {
    s.getRange(1,1,1,HEAD[name].length).setValues([HEAD[name]]).setFontWeight("bold").setBackground("#dbe9f7");
    s.setFrozenRows(1);
  }
  return s;
}

// Fast check: the sheets only need to be checked once every 6 hours, not on every request.
function ensureFast() {
  var c = CacheService.getScriptCache();
  if (c.get("ens_ok")) return;
  ensure(); c.put("ens_ok", "1", 21600);
}
function ensure() {
  var u = sheet("Users"), r = sheet("Roles");
  sheet("Requests"); sheet("Payments"); sheet("Settings"); sheet("Shares");
  var rq = sheet("Requests"); if (!rq.getRange(1, 10).getValue()) rq.getRange(1, 10).setValue("note").setFontWeight("bold").setBackground("#dbe9f7");
  if (!u.getRange(1, 12).getValue()) u.getRange(1, 12).setValue("plan_until").setFontWeight("bold").setBackground("#dbe9f7");
  u.getRange("F:G").setNumberFormat("@");
  if (u.getLastRow() < 2) {
    SEED_USERS.forEach(function (s) {
      appendUser({email:s.email, name:s.name, role:"Max", active:true, "super":true, salt:s.salt, hash:stored(s.salt, s.hash), over:"", registered:now(), google:false, last_login:""});
    });
  }
  if (r.getLastRow() < 2) {
    Object.keys(SEED_ROLES).forEach(function (k) { r.appendRow([k, JSON.stringify(SEED_ROLES[k])]); });
  }
}

function now() { return new Date().toISOString(); }
function T(v) { return v === true || String(v).toUpperCase() === "TRUE"; }

function readUsers() {
  var s = sheet("Users"), v = s.getDataRange().getValues(), h = v[0], res = [];
  for (var i = 1; i < v.length; i++) {
    if (!v[i][0]) continue;
    var o = {row:i+1};
    for (var j = 0; j < h.length; j++) o[h[j]] = v[i][j];
    o.email = String(o.email).toLowerCase().trim();
    o.active = T(o.active); o["super"] = T(o["super"]); o.google = T(o.google);
    if (o.registered instanceof Date) o.registered = o.registered.toISOString();
    if (o.last_login instanceof Date) o.last_login = o.last_login.toISOString();
    if (o.plan_until instanceof Date) o.plan_until = o.plan_until.toISOString();
    o.plan_until = o.plan_until ? String(o.plan_until) : "";
    o.salt = String(o.salt || ""); o.hash = String(o.hash || "");
    o.role = RANK.hasOwnProperty(o.role) ? o.role : "Basic";
    res.push(o);
  }
  return res;
}
function findUser(email) {
  email = String(email || "").toLowerCase().trim();
  var all = readUsers();
  for (var i = 0; i < all.length; i++) if (all[i].email === email) return all[i];
  return null;
}
function rowOf(u) {
  return HEAD.Users.map(function (k) { var v = u[k]; return v === undefined || v === null ? "" : v; });
}
function appendUser(u) {
  var s = sheet("Users"), w = Math.max(s.getLastColumn(), HEAD.Users.length), h = s.getRange(1, 1, 1, w).getValues()[0], row = [];
  for (var j = 0; j < w; j++) { var k = String(h[j] || ""), v = k ? u[k] : ""; row.push(v === undefined || v === null ? "" : v); }
  s.appendRow(row);
}
// Writes each field under its own header, so it stays correct even if the columns were moved.
function writeUser(u) {
  var s = sheet("Users"), w = Math.max(s.getLastColumn(), HEAD.Users.length), h = s.getRange(1, 1, 1, w).getValues()[0];
  var row = s.getRange(u.row, 1, 1, w).getValues()[0];
  for (var j = 0; j < w; j++) { var k = String(h[j] || ""); if (k && HEAD.Users.indexOf(k) > -1) { var v = u[k]; row[j] = v === undefined || v === null ? "" : v; } }
  s.getRange(u.row, 1, 1, w).setValues([row]);
}

function readRoles() {
  var v = sheet("Roles").getDataRange().getValues(), o = {};
  for (var i = 1; i < v.length; i++) { try { o[v[i][0]] = JSON.parse(v[i][1]); } catch (e) {} }
  Object.keys(SEED_ROLES).forEach(function (k) { if (!o[k]) o[k] = SEED_ROLES[k]; });
  return o;
}
function writeRoles(roles) {
  var s = sheet("Roles"), v = s.getDataRange().getValues();
  Object.keys(roles).forEach(function (k) {
    if (!RANK.hasOwnProperty(k)) return;
    var done = false;
    for (var i = 1; i < v.length; i++) if (v[i][0] === k) { s.getRange(i+1, 2).setValue(JSON.stringify(roles[k])); done = true; break; }
    if (!done) s.appendRow([k, JSON.stringify(roles[k])]);
  });
}

// ---------- crypto / tokens ----------
function secret() {
  var p = PropertiesService.getScriptProperties(), s = p.getProperty("SECRET");
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); p.setProperty("SECRET", s); }
  return s;
}
function b64u(bytes) { return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, ""); }
function hmac(str) { return b64u(Utilities.computeHmacSha256Signature(str, secret())); }
function digest(str) { return b64u(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, str + secret())); }
function fakeSalt(email) { return Utilities.base64Encode(Utilities.computeHmacSha256Signature("salt:" + email, secret()).slice(0, 16)); }
function randB64(n) { var b = []; while (b.length < n) b = b.concat(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, Utilities.getUuid() + Math.random())); return Utilities.base64Encode(b.slice(0, n)); }
function tag(u) { return String(u.hash).slice(0, 20); }

// ====== PASSWORD STORAGE (security) ======
// The website sends a one-way hash of the password. The Sheet stores that hash AGAIN, mixed with a secret
// "pepper" that lives only in Script properties (never in the Sheet). So even if someone sees the Sheet,
// the stored value cannot be used to sign in. Old rows are upgraded by running  securityHarden  once.
function pepper() {
  var P = PropertiesService.getScriptProperties(), v = P.getProperty("PW_PEPPER");
  if (!v) { v = randB64(32); P.setProperty("PW_PEPPER", v); }
  return v;
}
function stored(salt, ch) { return "v2:" + b64u(Utilities.computeHmacSha256Signature(String(salt) + "|" + String(ch), pepper())); }
function isStored(h) { return String(h || "").indexOf("v2:") === 0; }
function pwOk(u, ch) {
  if (!u || !ch || !u.hash) return false;
  return isStored(u.hash) ? String(u.hash) === stored(u.salt, ch) : String(u.hash) === String(ch);
}

function makeToken(u) {
  var p = b64u(Utilities.newBlob(JSON.stringify({e:u.email, h:tag(u), x:Date.now() + SESSION_DAYS*864e5})).getBytes());
  return p + "." + hmac(p);
}
function authUser(t) {
  try {
    var parts = String(t || "").split(".");
    if (parts.length !== 2 || hmac(parts[0]) !== parts[1]) return null;
    var pay = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0])).getDataAsString());
    if (!pay.x || Date.now() > pay.x) return null;
    var u = findUser(pay.e);
    if (!u || !u.active || tag(u) !== pay.h) return null;
    return expire(u);
  } catch (e) { return null; }
}
function expire(u) {
  if (u.role !== "Basic" && !u["super"] && u.plan_until) {
    var t = Date.parse(u.plan_until);
    if (t && t < Date.now()) { u.role = "Basic"; u.plan_until = ""; writeUser(u); }
  }
  return u;
}
function pub(u) {
  var over = null; try { over = u.over ? JSON.parse(u.over) : null; } catch (e) {}
  return {email:u.email, name:u.name, role:u.role, active:u.active, "super":u["super"], over:over, reg:u.registered ? Date.parse(u.registered) || 0 : 0, google:u.google, until:u.plan_until ? Date.parse(u.plan_until) || 0 : 0};
}
function session(u) { return {ok:true, token:makeToken(u), user:pub(u), roles:readRoles(), tag:tag(u)}; }
function bad(m, auth) { var o = {ok:false, err:m}; if (auth) o.auth = true; return o; }

// ---------- rate limiting ----------
function hit(key, max, seconds) {
  var c = CacheService.getScriptCache(), n = parseInt(c.get(key) || "0", 10);
  if (n >= max) return false;
  c.put(key, String(n + 1), seconds);
  return true;
}

function isEmail(e) { return /^[^\s@]{1,64}@[^\s@]+\.[a-z]{2,}$/.test(e) && e.length <= 120; }
function okSaltHash(s, h) { return typeof s === "string" && typeof h === "string" && s.length >= 20 && s.length <= 30 && h.length >= 40 && h.length <= 60; }

// ---------- student actions ----------
var ROUTES = {
  salt: function (r) {
    var u = findUser(r.email);
    return {ok:true, salt: u && u.salt ? u.salt : fakeSalt(String(r.email || "").toLowerCase())};
  },

  login: function (r) {
    var em = String(r.email || "").toLowerCase().trim();
    if (!hit("f:" + em, 8, 600)) return bad("Too many attempts. Please wait 10 minutes and try again.");
    var u = findUser(em);
    if (!u || !r.hash || !pwOk(u, r.hash)) return bad("Incorrect email or password.");
    if (!u.active) return bad("This account is turned off. Please contact the administrator.");
    if (!isStored(u.hash)) u.hash = stored(u.salt, r.hash);
    expire(u); u.last_login = now(); writeUser(u);
    return session(u);
  },

  register: function (r) {
    var em = String(r.email || "").toLowerCase().trim(), nm = String(r.name || "").trim().slice(0, 60);
    if (!nm) return bad("Please enter your name.");
    if (!isEmail(em)) return bad("Please enter a valid email address.");
    if (!okSaltHash(r.salt, r.hash)) return bad("Could not create the account.");
    if (findUser(em)) return bad("This email is already registered. Please sign in.");
    if (!hit("reg", 60, 3600)) return bad("Too many sign-ups right now. Please try again later.");
    var u = {email:em, name:nm, role:"Basic", active:true, "super":false, salt:r.salt, hash:stored(r.salt, r.hash), over:"", registered:now(), google:false, last_login:now()};
    appendUser(u);
    if (NOTIFY_NEW_STUDENTS) { try { MailApp.sendEmail(ADMIN_EMAIL, "New Learn Korean student", nm + " (" + em + ") registered."); } catch (e) {} }
    return session(findUser(em));
  },

  google: function (r) {
    var at = String(r.at || "");
    if (!at) return bad("Google sign-in failed.");
    var info, res = UrlFetchApp.fetch("https://www.googleapis.com/oauth2/v3/userinfo", {headers:{Authorization:"Bearer " + at}, muteHttpExceptions:true});
    if (res.getResponseCode() !== 200) return bad("Google sign-in failed. Please try again.");
    info = JSON.parse(res.getContentText());
    if (GOOGLE_CLIENT_ID) {
      var ti = UrlFetchApp.fetch("https://oauth2.googleapis.com/tokeninfo?access_token=" + encodeURIComponent(at), {muteHttpExceptions:true});
      var t = ti.getResponseCode() === 200 ? JSON.parse(ti.getContentText()) : {};
      if (t.aud !== GOOGLE_CLIENT_ID && t.azp !== GOOGLE_CLIENT_ID) return bad("Google sign-in failed.");
    }
    var em = String(info.email || "").toLowerCase();
    if (!(info.email_verified === true || info.email_verified === "true") || !isEmail(em)) return bad("Your Google account email is not verified.");
    var u = findUser(em);
    if (u && u["super"] && !GOOGLE_CLIENT_ID) return bad("Super Admin accounts must sign in with email and password.");
    if (u && !u.active) return bad("This account is turned off. Please contact the administrator.");
    var created = false;
    if (!u) {
      appendUser({email:em, name:String(info.name || em.split("@")[0]).slice(0, 60), role:"Basic", active:true, "super":false, salt:randB64(16), hash:randB64(32), over:"", registered:now(), google:true, last_login:now()});
      u = findUser(em);
      created = true;
    } else { u.last_login = now(); writeUser(u); }
    var res2 = session(u); res2.created = created; return res2;
  },

  me: function (r) {
    var u = authUser(r.t);
    if (!u) return bad("Please sign in again.", true);
    return {ok:true, user:pub(u), roles:readRoles(), tag:tag(u)};
  },

  // ---------- study progress sync (lesson ticks + study time) ----------
  psave: function (r) {
    var u = authUser(r.t);
    if (!u) return bad("Please sign in again.", true);
    var inc = null; try { inc = JSON.parse(String(r.data || "{}")); } catch (e) {}
    if (!inc || typeof inc !== "object") return bad("Bad data.");
    if (!hit("ps:" + u.email, 60, 600)) return bad("Too many saves. Please wait a moment.");
    var ps = sheet("Progress"), v = ps.getDataRange().getValues(), row = 0, old = {}, spid = "";
    if (!ps.getRange(1, 4).getValue()) ps.getRange(1, 4).setValue("pid").setFontWeight("bold");
    for (var i = 1; i < v.length; i++) if (String(v[i][0]).toLowerCase() === u.email) { row = i + 1; spid = String(v[i][3] || ""); try { old = JSON.parse(String(v[i][1] || "{}")); } catch (e2) {} break; }
    var cpid = String(r.pid || "").slice(0, 40), empty = !old || Object.keys(old).length === 0;
    // The device synced before (it has a pid) but the sheet row was deleted, emptied or replaced:
    // the admin reset this student's progress. Do NOT merge the device's data back; tell the device to reset.
    var reset = !!cpid && (!row || empty || spid !== cpid);
    var m, pid;
    if (reset) { m = (row && !empty) ? old : {}; pid = (row && !empty && spid) ? spid : Utilities.getUuid().replace(/-/g, "").slice(0, 16); }
    else { m = pmerge(old, inc); pid = spid || cpid || Utilities.getUuid().replace(/-/g, "").slice(0, 16); }
    var txt = JSON.stringify(m);
    if (txt.length > 45000 && m.kp && m.kp.d) { var ks = Object.keys(m.kp.d).sort(); while (txt.length > 45000 && ks.length) { delete m.kp.d[ks.shift()]; txt = JSON.stringify(m); } }
    if (row) ps.getRange(row, 2, 1, 3).setValues([[txt, now(), pid]]); else ps.appendRow([u.email, txt, now(), pid]);
    return {ok:true, data:m, pid:pid, reset:reset};
  },

  // ---------- parent / teacher read-only link ----------
  pshare: function (r) {
    var u = authUser(r.t);
    if (!u) return bad("Please sign in again.", true);
    var sh = sheet("Shares"), v = sh.getDataRange().getValues(), row = 0, i;
    for (i = 1; i < v.length; i++) if (String(v[i][0]) && String(v[i][1]).toLowerCase() === u.email) { row = i + 1; break; }
    var cur = row && String(v[row - 1][3]) === "true" ? String(v[row - 1][0]) : "";
    if (r.op === "get") return {ok:true, token:cur};
    if (!hit("psh:" + u.email, 20, 3600)) return bad("Too many changes. Please try again later.");
    if (r.op === "stop") { if (row) sh.getRange(row, 4).setValue("false"); return {ok:true, token:""}; }
    if (r.op === "new") {
      var tk = randB64(18).replace(/\+/g, "A").replace(/\//g, "B").replace(/=/g, "");
      if (row) sh.getRange(row, 1, 1, 4).setValues([[tk, u.email, now(), "true"]]); else sh.appendRow([tk, u.email, now(), "true"]);
      return {ok:true, token:tk};
    }
    return bad("Unknown option.");
  },

  pview: function (r) {
    var tk = String(r.k || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 40);
    if (tk.length < 16) return bad("This link is not valid.");
    if (!hit("pvg", 900, 600)) return bad("Please try again in a few minutes.");
    var sh = sheet("Shares").getDataRange().getValues(), em = "", i;
    for (i = 1; i < sh.length; i++) if (String(sh[i][0]) === tk && String(sh[i][3]) === "true") { em = String(sh[i][1]).toLowerCase(); break; }
    if (!em) { hit("pvbad", 40, 600); return bad("This link is not valid or sharing was stopped."); }
    var u = findUser(em); if (!u) return bad("This link is not valid or sharing was stopped.");
    var pv = sheet("Progress").getDataRange().getValues(), d = {}, upd = "";
    for (i = 1; i < pv.length; i++) if (String(pv[i][0]).toLowerCase() === em) { try { d = JSON.parse(String(pv[i][1] || "{}")); } catch (e) {} upd = String(pv[i][2] || ""); break; }
    var tz = Session.getScriptTimeZone(), DAY = 864e5, nowT = Date.now(), done = 0, k;
    var lpd = (d.lp && d.lp.d) || {}; for (k in lpd) if (lpd[k] > 0 && +k < 400) done++;
    var days = (d.kp && d.kp.d) || {}, week = [], tot30 = 0, dayKeys = Object.keys(days).sort(), last = "";
    for (k = 6; k >= 0; k--) { var dk = Utilities.formatDate(new Date(nowT - k * DAY), tz, "yyyy-MM-dd"); week.push({d:dk, m:Math.round((+days[dk] || 0) / 60)}); }
    for (k = 0; k < 30; k++) tot30 += +days[Utilities.formatDate(new Date(nowT - k * DAY), tz, "yyyy-MM-dd")] || 0;
    var good = dayKeys.filter(function (x) { return days[x] >= 60; }); if (good.length) last = good[good.length - 1];
    var streak = 0;
    if (last) {
      var t0 = Date.parse(last + "T00:00:00Z"), today = Date.parse(Utilities.formatDate(new Date(nowT), tz, "yyyy-MM-dd") + "T00:00:00Z");
      if (today - t0 <= DAY) { while (days[new Date(t0 - streak * DAY).toISOString().slice(0, 10)] >= 60) streak++; }
    }
    var ms = ((d.ms && d.ms.l) || []).slice(-8).reverse().map(function (x) { return {t:String(x.t || "").slice(0, 3), n:+x.n || 0, d:+x.d || 0, sc:+x.sc || 0}; });
    return {ok:true, name:String(u.name || "Student").split(/\s+/)[0].slice(0, 30), plan:u["super"] ? "Max" : u.role, done:done, streak:streak, last:last, week:week, min30:Math.round(tot30 / 60), goal:(d.kp && +d.kp.g) || 0, mocks:ms, updated:upd};
  },

  // ---------- automatic payments ----------
  plans: function (r) {
    var p = props();
    var man = {};
    Object.keys(MANUAL).forEach(function (k) { if (String(MANUAL[k].number || "").trim()) man[k] = {name:MANUAL[k].name, number:MANUAL[k].number}; });
    return {ok:true, roles:readRoles(), prices:getPrices(), paymongo:!!p.PAYMONGO_SECRET, paypal:!!(p.PAYPAL_CLIENT_ID && p.PAYPAL_SECRET), manual:man};
  },

  checkout: function (r) {
    var u = authUser(r.t);
    if (!u) return bad("Please sign in again.", true);
    if (u["super"]) return bad("Super admins already have every module.");
    var plan = String(r.plan || ""), prov = String(r.provider || "");
    var PR = getPrices();
    if (plan !== "Pro" && plan !== "Max") return bad("Please choose a plan.");
    var monthly = String(r.term || "") === "month", mdays = PR.month.days;
    var chk = termCheck(u, plan, monthly, PR); if (chk) return bad(chk);
    if (!hit("co:" + u.email, 12, 3600)) return bad("Too many attempts. Please wait a while.");
    sweepPayments(u.email);
    var cur = prov === "paypal" ? "USD" : "PHP", amount = (monthly ? PR.month[plan] : PR[plan])[cur], ref = Utilities.getUuid().replace(/-/g, "").slice(0, 16), p = props();
    var label = "Learn Korean " + plan + (monthly ? " - " + mdays + " days" : " - lifetime access"), url, pref;
    var back = SITE_URL + (SITE_URL.indexOf("?") > -1 ? "&" : "?") + "paid=" + ref;
    if (prov === "paymongo") {
      if (!p.PAYMONGO_SECRET) return bad("Card and e-wallet payment is not switched on yet.");
      var res = UrlFetchApp.fetch("https://api.paymongo.com/v1/checkout_sessions", {method:"post", contentType:"application/json", muteHttpExceptions:true,
        headers:{Authorization:"Basic " + Utilities.base64Encode(p.PAYMONGO_SECRET + ":")},
        payload:JSON.stringify({data:{attributes:{
          send_email_receipt:true, show_description:true, show_line_items:true, description:label, reference_number:ref,
          line_items:[{currency:"PHP", amount:Math.round(amount * 100), name:label, quantity:1}],
          payment_method_types:PAYMONGO_METHODS,
          success_url:back, cancel_url:SITE_URL + (SITE_URL.indexOf("?") > -1 ? "&" : "?") + "cancel=1",
          metadata:{ref:ref, email:u.email}}}})});
      var j = safeJson(res);
      if (res.getResponseCode() >= 300 || !j.data) return bad("Could not start the payment. Please try again.");
      url = j.data.attributes.checkout_url; pref = j.data.id;
    } else if (prov === "paypal") {
      var tk = paypalToken(p);
      if (!tk) return bad("PayPal is not switched on yet.");
      var res2 = UrlFetchApp.fetch(paypalBase(p) + "/v2/checkout/orders", {method:"post", contentType:"application/json", muteHttpExceptions:true,
        headers:{Authorization:"Bearer " + tk},
        payload:JSON.stringify({intent:"CAPTURE",
          purchase_units:[{reference_id:ref, custom_id:ref, description:label, amount:{currency_code:"USD", value:Number(amount).toFixed(2)}}],
          application_context:{brand_name:"Learn Korean with AQI", user_action:"PAY_NOW", shipping_preference:"NO_SHIPPING", return_url:back, cancel_url:SITE_URL + (SITE_URL.indexOf("?") > -1 ? "&" : "?") + "cancel=1"}})});
      var j2 = safeJson(res2);
      if (res2.getResponseCode() >= 300 || !j2.id) {
        var why = (j2.details && j2.details[0] && (j2.details[0].issue || j2.details[0].description)) || j2.name || ("HTTP " + res2.getResponseCode());
        Logger.log("PayPal order failed: " + res2.getContentText());
        return bad("Could not start the PayPal payment (" + String(why).slice(0, 80) + ").");
      }
      var lk = (j2.links || []).filter(function (l) { return l.rel === "payer-action" || l.rel === "approve"; })[0];
      if (!lk) return bad("Could not start the PayPal payment. Please try again.");
      url = lk.href; pref = j2.id;
    } else return bad("Please choose how you want to pay.");
    sheet("Payments").appendRow([ref, now(), u.email, plan, monthly ? "month:" + mdays : "lifetime", prov, amount, cur, "created", pref, ""]);
    return {ok:true, url:url, ref:ref, amount:amount, cur:cur};
  },

  confirm: function (r) {
    var u = authUser(r.t);
    if (!u) return bad("Please sign in again.", true);
    var ref = String(r.ref || ""), ps = sheet("Payments"), v = ps.getDataRange().getValues(), row = 0;
    for (var i = 1; i < v.length; i++) if (String(v[i][0]) === ref && String(v[i][2]).toLowerCase() === u.email) { row = i + 1; break; }
    if (!row) return bad("We could not find that payment.");
    var d = ps.getRange(row, 1, 1, 11).getValues()[0], term = String(d[4] || ""), plan = d[3], prov = d[5], amount = +d[6], cur = String(d[7]), status = d[8], pref = d[9], p = props();
    if (status === "paid") return payOk(u, plan, true);
    var paid = false, pending = false;
    if (prov === "paymongo") {
      var res = UrlFetchApp.fetch("https://api.paymongo.com/v1/checkout_sessions/" + encodeURIComponent(pref), {muteHttpExceptions:true,
        headers:{Authorization:"Basic " + Utilities.base64Encode(p.PAYMONGO_SECRET + ":")}});
      var j = safeJson(res), a = j.data && j.data.attributes;
      if (!a) return bad("We could not check the payment yet. Please try again in a moment.");
      var pays = a.payments || [];
      for (var k = 0; k < pays.length; k++) {
        var pa = pays[k].attributes || {};
        if (pa.status === "paid" && Math.round(+pa.amount) >= Math.round(amount * 100) && String(pa.currency || "PHP") === "PHP") paid = true;
      }
      if (!paid && a.payment_intent && a.payment_intent.attributes && a.payment_intent.attributes.status === "succeeded") {
        var am = +a.payment_intent.attributes.amount; if (!am || am >= Math.round(amount * 100)) paid = true;
      }
      if (!paid) pending = true;
    } else if (prov === "paypal") {
      var tk = paypalToken(p);
      if (!tk) return bad("PayPal could not be reached. Please try again.");
      var base = paypalBase(p), h = {Authorization:"Bearer " + tk};
      var o = safeJson(UrlFetchApp.fetch(base + "/v2/checkout/orders/" + encodeURIComponent(pref), {muteHttpExceptions:true, headers:h}));
      if (o.status === "APPROVED") {
        var cap = UrlFetchApp.fetch(base + "/v2/checkout/orders/" + encodeURIComponent(pref) + "/capture", {method:"post", contentType:"application/json", payload:"{}", muteHttpExceptions:true, headers:h});
        o = safeJson(cap);
        if (o.status !== "COMPLETED") o = safeJson(UrlFetchApp.fetch(base + "/v2/checkout/orders/" + encodeURIComponent(pref), {muteHttpExceptions:true, headers:h}));
      }
      if (o.status === "COMPLETED") {
        var pu = (o.purchase_units || [])[0] || {}, c = ((pu.payments || {}).captures || [])[0] || {}, cv = c.amount || {};
        if (c.status === "COMPLETED" && cv.currency_code === "USD" && +cv.value >= amount - 0.001 && String(pu.reference_id || pu.custom_id || "") === ref) paid = true;
      } else if (o.status === "CREATED" || o.status === "APPROVED" || o.status === "PAYER_ACTION_REQUIRED") pending = true;
    }
    if (!paid) {
      if (pending) return {ok:true, status:"pending"};
      return bad("The payment was not completed.");
    }
    var fresh = findUser(u.email);
    fresh.role = RANK[plan] >= RANK[fresh.role] ? plan : fresh.role;
    var tm = /^month:(\d+)$/.exec(term);
    if (tm) {   // monthly: add the days after any time the student still has on the same plan
      var t0 = Date.parse(fresh.plan_until) || 0, baseT = (fresh.role === plan && t0 > Date.now()) ? t0 : Date.now();
      fresh.plan_until = new Date(baseT + (+tm[1]) * 864e5).toISOString();
    } else fresh.plan_until = "";   // lifetime: no end date
    ps.getRange(row, 9).setValue("paid"); ps.getRange(row, 11).setValue(now());
    try {
      MailApp.sendEmail(fresh.email, "Payment received: Learn Korean " + plan,
        "Hello " + fresh.name + ",\n\nThank you! Your payment of " + amount + " " + cur + " was received and your plan is now " + plan + (tm ? " for " + tm[1] + " days (until " + fresh.plan_until.slice(0, 10) + ")." : " for life.") + "\nRefresh the website if you do not see your new modules yet.\n\nLearn Korean with AQI");
      MailApp.sendEmail(ADMIN_EMAIL, "New payment: " + fresh.name + " bought " + plan, fresh.name + " (" + fresh.email + ") paid " + amount + " " + cur + " by " + prov + " for " + plan + (tm ? " (" + tm[1] + " days)" : " (lifetime)") + ". Reference " + ref + ".");
    } catch (e) {}
    return payOk(fresh, plan, false);
  },

  manualpay: function (r) {
    var u = authUser(r.t);
    if (!u) return bad("Please sign in again.", true);
    if (u["super"]) return bad("Super admins already have every module.");
    var plan = String(r.plan || ""), m = String(r.method || ""), refno = String(r.refno || "").trim().replace(/\s+/g, " ").slice(0, 40);
    if ((plan !== "Pro" && plan !== "Max") || !MANUAL[m] || !String(MANUAL[m].number || "").trim()) return bad("That payment method is not available.");
    var PRm = getPrices(), monthly = String(r.term || "") === "month", chk = termCheck(u, plan, monthly, PRm); if (chk) return bad(chk);
    if (!/^[A-Za-z0-9 \-]{6,40}$/.test(refno)) return bad("Enter the reference number from your payment receipt (6 or more letters and numbers).");
    if (!hit("mp:" + u.email, 6, 3600)) return bad("Too many attempts. Please wait a while.");
    var rs = sheet("Requests"), v = rs.getDataRange().getValues(), key = (m + " ref " + refno).toLowerCase();
    for (var i = 1; i < v.length; i++) {
      if (String(v[i][2]).toLowerCase() === u.email && v[i][6] === "pending") return {ok:true, pending:true};
      if (String(v[i][9] || "").toLowerCase().indexOf(key) === 0 && v[i][6] !== "declined") return bad("That reference number was already submitted.");
    }
    var amt = (monthly ? PRm.month[plan] : PRm[plan]).PHP, note = m.toUpperCase() + " ref " + refno + " - PHP " + amt + (monthly ? " - monthly " + PRm.month.days + "d" : "");
    rs.appendRow([Utilities.getUuid().slice(0, 8), now(), u.email, u.name, u.role, plan, "pending", "", "", note]);
    try {
      MailApp.sendEmail(ADMIN_EMAIL, "Payment to check: " + u.name + " paid for " + plan,
        u.name + " (" + u.email + ") says they paid PHP " + amt + " by " + m.toUpperCase() + " for " + plan + (monthly ? " (" + PRm.month.days + " days)" : " (lifetime)") + ".\nReference number: " + refno + "\n\nCheck it in your " + m.toUpperCase() + " app. If it matches, press Approve in the website's Users tab (Upgrade requests).");
    } catch (e) {}
    return {ok:true};
  },

  cancelpay: function (r) {
    var u = authUser(r.t);
    if (!u) return bad("Please sign in again.", true);
    var ref = String(r.ref || ""), ps = sheet("Payments"), v = ps.getDataRange().getValues(), p = props();
    for (var i = 1; i < v.length; i++) {
      if (String(v[i][0]) !== ref || String(v[i][2]).toLowerCase() !== u.email) continue;
      if (v[i][8] === "created") {
        ps.getRange(i + 1, 9).setValue("cancelled");
        if (v[i][5] === "paymongo" && p.PAYMONGO_SECRET) {
          try { UrlFetchApp.fetch("https://api.paymongo.com/v1/checkout_sessions/" + encodeURIComponent(v[i][9]) + "/expire", {method:"post", muteHttpExceptions:true, headers:{Authorization:"Basic " + Utilities.base64Encode(p.PAYMONGO_SECRET + ":")}}); } catch (e) {}
        }
      }
      return {ok:true, status:String(v[i][8] === "paid" ? "paid" : "cancelled")};
    }
    return {ok:true, status:"cancelled"};
  },

  setPrices: function (r) {
    var a = authUser(r.t); if (!a || !a["super"]) return bad("Not allowed.", !a);
    var cur = getPrices(), o = {};
    ["Pro", "Max"].forEach(function (pl) {
      var n = Number(r.prices && r.prices[pl] && r.prices[pl].USD);
      o[pl] = {USD:(n > 0 && n < 100000) ? Math.round(n * 100) / 100 : cur[pl].USD};
    });
    function put(key, val) {
      var ss2 = sheet("Settings"), v = ss2.getDataRange().getValues(), row = 0;
      for (var i = 1; i < v.length; i++) if (v[i][0] === key) { row = i + 1; break; }
      if (row) ss2.getRange(row, 2).setValue(val); else ss2.appendRow([key, val]);
    }
    put("prices", JSON.stringify(o));
    if (r.monthly) {
      var cm = getPrices().month, mm = {on: r.monthly.on === true || r.monthly.on === "true", days: cm.days, Pro: {PHP: cm.Pro.PHP}, Max: {PHP: cm.Max.PHP}};
      var d2 = Math.round(Number(r.monthly.days)); if (d2 >= 1 && d2 <= 366) mm.days = d2;
      ["Pro", "Max"].forEach(function (pl) { var n = Number(r.monthly[pl] && r.monthly[pl].PHP); if (n >= 1 && n < 1000000) mm[pl].PHP = Math.round(n * 100) / 100; });
      put("monthly", JSON.stringify(mm));
    }
    var fx = Number(r.fx) || 0;
    put("fx", (fx >= 20 && fx <= 200) ? fx : "");
    CacheService.getScriptCache().remove("fxphp");
    return {ok:true, prices:getPrices()};
  },

  forgot: function (r) {
    var em = String(r.email || "").toLowerCase().trim();
    if (!hit("rf:" + em, 3, 600)) return bad("Please wait a few minutes before asking again.");
    var u = findUser(em);
    if (u && u.active) {
      var code = String(Math.floor(100000 + Math.random() * 900000));
      CacheService.getScriptCache().put("r:" + em, digest(em + code), 900);
      CacheService.getScriptCache().remove("ra:" + em);
      try {
        MailApp.sendEmail({to: em, subject: "Your Learn Korean password reset code",
          body: "Hello " + u.name + ",\n\nYour password reset code is:\n\n    " + code + "\n\nIt works for 15 minutes. Open the website, press Forgot password?, enter this code and choose a new password.\n\nIf you did not ask for this, you can ignore this email.\n\nLearn Korean with AQI"});
      } catch (e) {}
    }
    return {ok:true};
  },

  reset: function (r) {
    var em = String(r.email || "").toLowerCase().trim(), cache = CacheService.getScriptCache();
    if (!okSaltHash(r.salt, r.hash)) return bad("Could not set the password.");
    if (!hit("ra:" + em, 6, 900)) return bad("Too many tries. Please ask for a new code.");
    var want = cache.get("r:" + em);
    if (!want || want !== digest(em + String(r.code || "").trim())) return bad("That code is not correct or has expired.");
    var u = findUser(em);
    if (!u || !u.active) return bad("This account is not available.");
    u.salt = r.salt; u.hash = stored(r.salt, r.hash); u.last_login = now(); writeUser(u);
    cache.remove("r:" + em);
    return session(u);
  },

  upgrade: function (r) {
    var u = authUser(r.t);
    if (!u) return bad("Please sign in again.", true);
    var plan = r.plan;
    if (!RANK.hasOwnProperty(plan) || RANK[plan] <= RANK[u.role]) return bad("Choose a plan higher than your current one.");
    var rs = sheet("Requests"), v = rs.getDataRange().getValues();
    for (var i = 1; i < v.length; i++) if (String(v[i][2]).toLowerCase() === u.email && v[i][6] === "pending") return {ok:true, pending:true};
    if (!hit("up:" + u.email, 5, 3600)) return bad("Please wait before sending another request.");
    rs.appendRow([Utilities.getUuid().slice(0, 8), now(), u.email, u.name, u.role, plan, "pending", "", ""]);
    try {
      MailApp.sendEmail(ADMIN_EMAIL, "Upgrade request: " + u.name + " wants " + plan,
        u.name + " (" + u.email + ") asked to upgrade from " + u.role + " to " + plan + ".\n\nApprove it in the website's Users tab (Upgrade requests), or change the role in the Users sheet.");
    } catch (e) {}
    return {ok:true};
  },

  // ---------- admin actions (super admins only) ----------
  users: function (r) {
    var a = authUser(r.t); if (!a || !a["super"]) return bad("Not allowed.", !a);
    return {ok:true, users:readUsers().map(function (u) { var p = pub(u); p.tag = tag(u); return p; }), roles:readRoles(), requests:pending(), prices:getPrices(), stats:adminStats()};
  },

  adminSet: function (r) {
    var a = authUser(r.t); if (!a || !a["super"]) return bad("Not allowed.", !a);
    var all = readUsers(), changed = 0;
    function byEmail(e) { e = String(e || "").toLowerCase(); for (var i = 0; i < all.length; i++) if (all[i].email === e) return all[i]; return null; }
    (r.users || []).forEach(function (x) {
      var em = String(x.email || "").toLowerCase().trim(); if (!em) return;
      var u = byEmail(x.old || em), isNew = false;
      if (!u) {
        if (!okSaltHash(x.salt, x.hash)) return;
        u = {email:em, name:"", role:"Basic", active:true, "super":false, salt:x.salt, hash:stored(x.salt, x.hash), over:"", registered:now(), google:false, last_login:""};
        isNew = true;
      }
      if (x.old && em !== x.old.toLowerCase() && byEmail(em)) return;
      u.email = em;
      u.name = String(x.name || "").slice(0, 60);
      var wasRole = u.role;
      if (RANK.hasOwnProperty(x.role)) u.role = x.role;
      if (!isNew && u.role !== wasRole && x.until === undefined) u.plan_until = "";
      u.active = x.active !== false;
      u["super"] = !!x["super"];
      u.over = x.over ? JSON.stringify(x.over) : "";
      if (x.until !== undefined) u.plan_until = x.until ? new Date(+x.until).toISOString() : "";
      if (okSaltHash(x.salt, x.hash)) { u.salt = x.salt; u.hash = stored(x.salt, x.hash); }
      if (u["super"]) { u.role = "Max"; u.active = true; u.over = ""; }
      if (isNew) { appendUser(u); all.push(u); u.row = sheet("Users").getLastRow(); } else { writeUser(u); }
      changed++;
    });
    if (r.roles) writeRoles(r.roles);
    return {ok:true, changed:changed};
  },

  del: function (r) {
    var a = authUser(r.t); if (!a || !a["super"]) return bad("Not allowed.", !a);
    var em = String(r.email || "").toLowerCase(), u = findUser(em);
    if (!u) return {ok:true};
    if (u.email === a.email) return bad("You cannot delete the account you are signed in with.");
    if (u["super"] && readUsers().filter(function (x) { return x["super"] && x.active; }).length <= 1) return bad("You cannot delete the last super admin.");
    sheet("Users").deleteRow(u.row);
    return {ok:true};
  },

  decide: function (r) {
    var a = authUser(r.t); if (!a || !a["super"]) return bad("Not allowed.", !a);
    var rs = sheet("Requests"), v = rs.getDataRange().getValues();
    for (var i = 1; i < v.length; i++) {
      if (String(v[i][0]) !== String(r.id) || v[i][6] !== "pending") continue;
      var approve = !!r.approve, u = findUser(v[i][2]);
      if (approve && u && !u["super"]) {
        var plan = String(v[i][5]);
        if (RANK.hasOwnProperty(plan)) {
          var mm = /monthly (\d+)d/.exec(String(v[i][9] || ""));
          if (mm) { var t0 = Date.parse(u.plan_until) || 0, bs = (u.role === plan && t0 > Date.now()) ? t0 : Date.now(); u.plan_until = new Date(bs + (+mm[1]) * 864e5).toISOString(); }
          else u.plan_until = "";
          u.role = plan; writeUser(u);
        }
      }
      rs.getRange(i + 1, 7, 1, 3).setValues([[approve ? "approved" : "declined", a.email, now()]]);
      if (u) {
        try {
          MailApp.sendEmail(u.email, approve ? "Your Learn Korean plan is now " + v[i][5] : "About your Learn Korean upgrade request",
            approve ? "Hello " + u.name + ",\n\nYour upgrade to " + v[i][5] + " is approved. Refresh the website to see your new modules.\n\nLearn Korean with AQI"
                    : "Hello " + u.name + ",\n\nYour upgrade request was not approved this time. Please contact the administrator for details.\n\nLearn Korean with AQI");
        } catch (e) {}
      }
      return {ok:true};
    }
    return bad("That request was not found.");
  }
};

function fxInfo() {
  var man = 0;
  try {
    var v = sheet("Settings").getDataRange().getValues();
    for (var i = 1; i < v.length; i++) if (v[i][0] === "fx") man = Number(v[i][1]) || 0;
  } catch (e) {}
  if (man >= 20 && man <= 200) return {rate:man, manual:true};
  var cache = CacheService.getScriptCache(), c = Number(cache.get("fxphp"));
  if (c >= 20 && c <= 200) return {rate:c, manual:false};
  try {
    var res = UrlFetchApp.fetch("https://open.er-api.com/v6/latest/USD", {muteHttpExceptions:true});
    var n = Number(safeJson(res).rates && safeJson(res).rates.PHP);
    if (n >= 20 && n <= 200) { cache.put("fxphp", String(n), 21600); try { PropertiesService.getScriptProperties().setProperty("FX_LAST", String(n)); } catch (e2) {} return {rate:n, manual:false}; }
  } catch (e) {}
  var last = Number(PropertiesService.getScriptProperties().getProperty("FX_LAST"));
  return {rate:(last >= 20 && last <= 200) ? last : FX_DEFAULT, manual:false};
}
function getPrices() {
  var out = JSON.parse(JSON.stringify(PRICES)), fx = fxInfo();
  try {
    var v = sheet("Settings").getDataRange().getValues();
    for (var i = 1; i < v.length; i++) if (v[i][0] === "prices") {
      var o = JSON.parse(v[i][1]);
      ["Pro", "Max"].forEach(function (pl) { var n = Number(o && o[pl] && o[pl].USD); if (n > 0 && n < 100000) out[pl].USD = n; });
    }
  } catch (e) {}
  ["Pro", "Max"].forEach(function (pl) { out[pl].PHP = Math.ceil(out[pl].USD * fx.rate); });
  var mo = JSON.parse(JSON.stringify(MONTHLY));
  try {
    var v2 = sheet("Settings").getDataRange().getValues();
    for (var j = 1; j < v2.length; j++) if (v2[j][0] === "monthly") {
      var m2 = JSON.parse(v2[j][1]);
      if (m2 && typeof m2.on === "boolean") mo.on = m2.on;
      var dd = Math.round(Number(m2 && m2.days)); if (dd >= 1 && dd <= 366) mo.days = dd;
      ["Pro", "Max"].forEach(function (pl) { var n = Number(m2 && m2[pl] && m2[pl].PHP); if (n >= 1 && n < 1000000) mo[pl].PHP = Math.round(n * 100) / 100; });
    }
  } catch (e3) {}
  ["Pro", "Max"].forEach(function (pl) { mo[pl].USD = Math.max(0.01, Math.round(mo[pl].PHP / fx.rate * 100) / 100); mo[pl].days = mo.days; });
  out.month = mo;
  out.fx = fx;
  return out;
}
// Payments that were started but never finished: mark them expired so nothing piles up.
function sweepPayments(email) {
  var ps = sheet("Payments"), v = ps.getDataRange().getValues(), p = props(), lim = Date.now() - 45 * 60000;
  for (var i = 1; i < v.length; i++) {
    if (v[i][8] !== "created") continue;
    var t = Date.parse(v[i][1]) || 0, mine = email && String(v[i][2]).toLowerCase() === email;
    if (t < lim || mine) {
      ps.getRange(i + 1, 9).setValue(t < lim ? "expired" : "cancelled");
      if (v[i][5] === "paymongo" && p.PAYMONGO_SECRET) {
        try { UrlFetchApp.fetch("https://api.paymongo.com/v1/checkout_sessions/" + encodeURIComponent(v[i][9]) + "/expire", {method:"post", muteHttpExceptions:true, headers:{Authorization:"Basic " + Utilities.base64Encode(p.PAYMONGO_SECRET + ":")}}); } catch (e) {}
      }
    }
  }
}

function props() { return PropertiesService.getScriptProperties().getProperties(); }
function safeJson(res) { try { return JSON.parse(res.getContentText()); } catch (e) { return {}; } }
function paypalBase(p) { return String(p.PAYPAL_ENV || "live").toLowerCase() === "sandbox" ? "https://api-m.sandbox.paypal.com" : "https://api-m.paypal.com"; }
// Safe to run from the editor: checks your PayPal and PayMongo keys. Read the result in the Execution log.
function testPayments() {
  var p = props();
  Logger.log("PayPal keys: " + (p.PAYPAL_CLIENT_ID && p.PAYPAL_SECRET ? "found" : "MISSING") + " (mode: " + (p.PAYPAL_ENV || "live") + ")");
  if (p.PAYPAL_CLIENT_ID && p.PAYPAL_SECRET) Logger.log("PayPal login: " + (paypalToken(p) ? "OK" : "FAILED - check the keys and that PAYPAL_ENV matches (live or sandbox)"));
  Logger.log("PayMongo key: " + (p.PAYMONGO_SECRET ? "found" : "not set (card/GCash/Maya via PayMongo stays hidden)"));
}
function paypalToken(p) {
  p = p || props();
  if (!p.PAYPAL_CLIENT_ID || !p.PAYPAL_SECRET) return "";
  var res = UrlFetchApp.fetch(paypalBase(p) + "/v1/oauth2/token", {method:"post", muteHttpExceptions:true,
    headers:{Authorization:"Basic " + Utilities.base64Encode(p.PAYPAL_CLIENT_ID + ":" + p.PAYPAL_SECRET)}, payload:{grant_type:"client_credentials"}});
  return res.getResponseCode() === 200 ? (safeJson(res).access_token || "") : "";
}
// Returns an error text when this student cannot buy this plan/term right now, else "".
function termCheck(u, plan, monthly, PR) {
  if (monthly) {
    if (!PR.month || !PR.month.on) return "Monthly plans are not available right now.";
    if (RANK[plan] < RANK[u.role]) return "You already have this plan.";
    if (u.role !== "Basic" && !u.plan_until) return "You already have a lifetime plan. Choose the lifetime " + plan + " to upgrade.";
    return "";
  }
  if (RANK[plan] < RANK[u.role] || (RANK[plan] === RANK[u.role] && !u.plan_until)) return "You already have this plan.";
  return "";
}
function payOk(u, plan, again) { return {ok:true, status:"paid", again:!!again, plan:plan, user:pub(u), roles:readRoles(), tag:tag(u)}; }

function pending() {
  var v = sheet("Requests").getDataRange().getValues(), o = [];
  for (var i = 1; i < v.length; i++) if (v[i][6] === "pending") o.push({id:String(v[i][0]), time:v[i][1], email:v[i][2], name:v[i][3], from:v[i][4], plan:v[i][5], note:String(v[i][9] || "")});
  return o;
}

// Run this from the editor if PayPal will not start a payment. It shows PayPal's exact answer in View > Logs.
function testPayPal() {
  var p = props(), tk = paypalToken(p);
  if (!tk) { Logger.log("PayPal login FAILED. Check PAYPAL_CLIENT_ID, PAYPAL_SECRET and PAYPAL_ENV (live or sandbox)."); return; }
  var res = UrlFetchApp.fetch(paypalBase(p) + "/v2/checkout/orders", {method:"post", contentType:"application/json", muteHttpExceptions:true,
    headers:{Authorization:"Bearer " + tk},
    payload:JSON.stringify({intent:"CAPTURE", purchase_units:[{amount:{currency_code:"USD", value:"1.00"}}]})});
  Logger.log("PayPal answered HTTP " + res.getResponseCode() + ": " + res.getContentText());
  Logger.log("Prices now: " + JSON.stringify(getPrices()));
}


// ====== SECURITY: run  securityHarden  ONCE after updating, and  securityCheck  any time ======
// securityHarden: re-protects every saved password in the Users tab (see PASSWORD STORAGE above).
// Everyone stays able to sign in with the same password; devices will just ask to sign in again once.
function securityHarden() {
  var all = readUsers(), n = 0;
  all.forEach(function (u) {
    if (u.hash && !isStored(u.hash) && u.salt) { u.hash = stored(u.salt, u.hash); writeUser(u); n++; }
  });
  Logger.log("Protected " + n + " password(s). " + securityCheck());
  return n;
}
// securityCheck: tells you whether the spreadsheet is private. Returns a message and, if it is NOT private, emails you.
function securityCheck() {
  var f = DriveApp.getFileById(ss().getId()), acc = f.getSharingAccess(), bad = [];
  if (acc !== DriveApp.Access.PRIVATE) bad.push("Anyone with the link / the public can open this Sheet (sharing: " + acc + ").");
  var others = f.getEditors().concat(f.getViewers()).map(function (x) { return x.getEmail(); })
    .filter(function (e) { return e && e.toLowerCase() !== OWNER_EMAIL.toLowerCase(); });
  if (others.length) bad.push("Shared with: " + others.join(", ") + ".");
  var msg = bad.length ? "NOT PRIVATE. " + bad.join(" ") + " Open the Sheet > Share and set General access to Restricted; remove anyone who should not see student data."
                       : "OK: the Sheet is private (only you).";
  if (bad.length) { try { MailApp.sendEmail(ADMIN_EMAIL, "Learn Korean: your student Sheet is not private", msg); } catch (e) {} }
  return msg;
}

// ====== WEEKLY BACKUP TO GOOGLE DRIVE ======
// Run  setupWeeklyBackup  ONCE (allow access). Every Sunday at 5 pm a dated copy of the whole Sheet is saved
// in the Drive folder below, and the oldest copies are deleted so only the newest BACKUP_KEEP are kept.
// Google starts timed jobs inside the chosen hour, so the copy lands between 5:00 and 6:00 pm.
var BACKUP_FOLDER = "Learn Korean Backups";
var BACKUP_KEEP   = 12;                 // how many weekly copies to keep (12 = about 3 months)
var BACKUP_TZ     = "Asia/Manila";
function backupFolder() {
  var it = DriveApp.getFoldersByName(BACKUP_FOLDER);
  var f = it.hasNext() ? it.next() : DriveApp.createFolder(BACKUP_FOLDER);
  try { f.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE); } catch (e) {}
  return f;
}
function backupNow() {
  var src = DriveApp.getFileById(ss().getId()), dir = backupFolder();
  var name = "Learn Korean backup " + Utilities.formatDate(new Date(), BACKUP_TZ, "yyyy-MM-dd HHmm");
  var copy = src.makeCopy(name, dir);
  var files = [], it = dir.getFiles();
  while (it.hasNext()) files.push(it.next());
  files.sort(function (a, b) { return b.getDateCreated() - a.getDateCreated(); });
  for (var i = BACKUP_KEEP; i < files.length; i++) files[i].setTrashed(true);
  Logger.log("Backup saved: " + copy.getUrl());
  return copy.getUrl();
}
function weeklyBackup() {
  try { backupNow(); securityCheck(); }
  catch (err) {
    try { MailApp.sendEmail(ADMIN_EMAIL, "Learn Korean: weekly backup FAILED", "The Sunday backup did not run: " + err + "\n\nOpen Apps Script and run backupNow to see the error."); } catch (e) {}
    throw err;
  }
}
function setupWeeklyBackup() {
  ScriptApp.getProjectTriggers().forEach(function (t) { if (t.getHandlerFunction() === "weeklyBackup") ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger("weeklyBackup").timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(17).nearMinute(0).inTimezone(BACKUP_TZ).create();
  var url = backupNow();
  Logger.log("Weekly backup is ON (Sundays, 5 pm Manila time). First copy: " + url);
  return url;
}


// =====================================================================
// PRIVATE FILES (paid lessons, question pictures, mock tests, videos)
// They live in a private Google Drive folder, not on GitHub. The website asks for one
// file at a time with the user's sign-in token; this checks the user's plan first.
// Setup: run  setupPrivateFiles  once from the editor, then upload the files into the
// folder it prints (all files from "private-upload.zip", no subfolders).
// =====================================================================
function setupPrivateFiles() {
  var P = PropertiesService.getScriptProperties(), id = P.getProperty("ASSET_FOLDER"), f = null;
  if (id) { try { f = DriveApp.getFolderById(id); } catch (e) { f = null; } }
  if (!f) { f = DriveApp.createFolder("Learn Korean private files (do not share)"); P.setProperty("ASSET_FOLDER", f.getId()); }
  Logger.log("Upload the private files into this folder: " + f.getUrl());
  return f.getUrl();
}
function rolesCached() {
  var c = CacheService.getScriptCache(), v = c.get("roles_json");
  if (v) { try { return JSON.parse(v); } catch (e) {} }
  var r = readRoles(); try { c.put("roles_json", JSON.stringify(r), 60); } catch (e) {}
  return r;
}
function polFor(u) {
  var roles = rolesCached(), r = JSON.parse(JSON.stringify(roles[u.role] || roles.Basic || {}));
  var over = null; try { over = u.over ? JSON.parse(u.over) : null; } catch (e) {}
  if (over) for (var k in over) r[k] = over[k];
  r.tabs = r.tabs || [];
  return r;
}
function inRng(str, n) {
  str = String(str == null ? "" : str).replace(/\s+/g, "");
  if (str === "all") return true;
  if (!str) return false;
  return str.split(",").some(function (p) {
    var m = p.match(/^(\d+)(?:-(\d+))?$/); if (!m) return false;
    var a = +m[1], b = m[2] ? +m[2] : a; return n >= a && n <= b;
  });
}
function rngMax(str, cap) { var m = 0; for (var n = 1; n <= cap; n++) if (inRng(str, n)) m = n; return m; }
function assetAllowed(u, k) {
  if (u["super"]) return true;
  var p = polFor(u), tab = function (t) { return p.tabs.indexOf(t) > -1; }, m;
  if ((m = k.match(/^L(\d\d)-\d\d\.(jpg|png|webp)$/))) return tab("l") && inRng(p.lessons, +m[1]);
  if ((m = k.match(/^la\/L(\d\d)\.mp3$/))) return tab("l") && inRng(p.lessons, +m[1]);
  if ((m = k.match(/^v\/lesson-(\d\d)\.mp4$/))) return !!p.video && inRng(p.lessons, +m[1]);
  if ((m = k.match(/^p\/p(\d\d)\.txt$/))) return tab("q") && (+m[1]) * 40 + 1 <= rngMax(p.q, 960);
  if ((m = k.match(/^l\/p(\d\d)\.txt$/))) return tab("n") && (+m[1]) * 40 + 1 <= rngMax(p.n, 960);
  if (k === "m/cbt.json") return tab("m") || tab("mr");
  if (k === "m/ubt.json") return tab("u") || tab("mr");
  if (k === "m/sc.json") return tab("n");
  return false;
}
function assetGet(r) {
  var u = authUser(r.t);
  if (!u) return bad("Please sign in again.", true);
  if (!hit("as:" + u.email, 900, 600)) return bad("Too many requests. Please wait a few minutes.");
  var k = String(r.k || "");
  if (!/^[A-Za-z0-9_.\/-]{3,80}$/.test(k) || k.indexOf("..") > -1) return bad("Unknown file.");
  if (!assetAllowed(u, k)) return {ok:false, err:"Your plan does not include this.", deny:true};
  var fid = PropertiesService.getScriptProperties().getProperty("ASSET_FOLDER");
  if (!fid) return bad("Private files are not set up yet (run setupPrivateFiles).");
  var name = k.replace(/\//g, "__"), c = CacheService.getScriptCache(), id = c.get("af:" + name), f = null;
  if (id) { try { f = DriveApp.getFileById(id); } catch (e) { f = null; } }
  if (!f) {
    var it = DriveApp.getFolderById(fid).getFilesByName(name);
    if (!it.hasNext()) return {ok:false, err:"File not found: " + name, missing:true};
    f = it.next(); c.put("af:" + name, f.getId(), 21600);
  }
  var b = f.getBlob();
  return {ok:true, type:b.getContentType() || "application/octet-stream", b64:Utilities.base64Encode(b.getBytes())};
}
