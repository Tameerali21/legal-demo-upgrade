/* ============================================================
   JORDAN — Copperline Legal Group demo chat widget
   Demo sales assistant. Zero external requests. localStorage only.
   ============================================================ */
(function(){
"use strict";

/* ---------- business config (?biz=&tagline=&city=&address=&phone=) ---------- */
var qs = new URLSearchParams(location.search);
var BIZ      = qs.get("biz")      || "Copperline Legal Group";
var TAGLINE  = qs.get("tagline")  || "Personal Injury · DUI Defense · Family Law";
var CITY     = qs.get("city")     || "Denver, CO";
var ADDRESS  = qs.get("addr") || qs.get("address")  || "1420 Wazee St, Suite 210, Denver, CO 80202";
var PHONE    = qs.get("phone")    || "(303) 555-0184";
var HOST     = "Jordan";
var LEAD_KEY = "nmc_legal_leads";
var FAST     = qs.get("fast") === "1";
var refPrefix = BIZ.replace(/^the\s+/i,"").split(/\s+/).filter(function(w){return /^[A-Za-z]/.test(w);}).slice(0,2).map(function(w){return w[0].toUpperCase();}).join("");

/* ---------- page personalization ---------- */
function setText(id, v){ var el = document.getElementById(id); if(el) el.textContent = v; }
setText("nav-biz", BIZ); setText("foot-biz", BIZ); setText("foot-city", CITY);
setText("addr-biz", BIZ);
setText("nav-city", CITY); setText("hero-city", CITY); setText("hero-tagline", TAGLINE);
setText("addr-line", ADDRESS); setText("strip-addr", ADDRESS);
setText("phone-line", PHONE); setText("strip-phone", PHONE);
/* tap-to-call binding (fleet standard, 2026-10-17): every tel: CTA follows ?phone=,
   digits-and-plus-only in the href so an injected param can't smuggle markup/JS. */
document.querySelectorAll("#call-cta, #strip-phone, #phone-line").forEach(function(el){
  el.setAttribute("href", "tel:" + String(PHONE).replace(/[^+\d]/g, ""));
});
setText("maya-name", HOST); setText("maya-avatar-letter", HOST[0]);
setText("maya-credit", BIZ + " · " + CITY);
document.title = BIZ + " — " + TAGLINE + " in " + CITY;

/* ---------- deep personalization: ?services= ?hours= ----------
   services: pipe-separated REAL service names -> rendered into the services grid (max 8).
   hours: pipe-separated "Day(s): time" pairs -> rendered into the hours table (max 6).
   Graceful fallback: the page keeps its built-in fictional content when a param is absent. */
(function () {
  var svc = qs.get("services");
  if (svc) {
    var items = svc.split("|").map(function (s) { return s.trim(); }).filter(function (s) { return s; }).slice(0, 8);
    var grid = document.querySelector("#services .menu-grid, #practice .menu-grid");
    if (grid && items.length) {
      grid.innerHTML = items.map(function (name) {
        return '<div class="menu-card"><div class="cat">Service</div><h3>' + esc(name) + '</h3>' +
          '<p>Offered at ' + esc(BIZ) + ' &mdash; ask ' + esc(HOST) + ' below for details &amp; pricing.</p></div>';
      }).join("");
    }
  }
  var hrs = qs.get("hours");
  if (hrs) {
    var rows = hrs.split("|").map(function (s) { return s.trim(); }).filter(function (s) { return s; }).slice(0, 6);
    var table = document.querySelector("table.hours");
    if (table && rows.length) {
      var chatCell = null;
      Array.prototype.forEach.call(table.rows, function (r) {
        if (/chat/i.test(r.textContent) && r.cells[1]) chatCell = r.cells[1].innerHTML;
      });
      var html = rows.map(function (r) {
        var i = r.indexOf(":");
        var day = (i > 0 ? r.slice(0, i) : r).trim();
        var time = (i > 0 ? r.slice(i + 1) : "").trim();
        return "<tr><td>" + esc(day) + "</td><td>" + esc(time) + "</td></tr>";
      }).join("");
      if (chatCell) html += "<tr><td>Chat with " + esc(HOST) + "</td><td>" + chatCell + "</td></tr>";
      table.innerHTML = html;
    }
  }
})();


/* ---------- DOM ---------- */
var bubble = document.getElementById("maya-bubble"),
    panel  = document.getElementById("maya-panel"),
    msgs   = document.getElementById("maya-msgs"),
    chipsEl= document.getElementById("maya-chips"),
    inputEl= document.getElementById("maya-input"),
    sendBtn= document.getElementById("maya-send"),
    closeBtn= document.getElementById("maya-close"),
    unreadEl= document.getElementById("maya-unread");

/* ---------- state ---------- */
var step = { flow:null, i:0, data:{} };   // current guided flow
var leads = [];
try { leads = JSON.parse(localStorage.getItem(LEAD_KEY) || "[]"); } catch(e){ leads = []; }
var hasUnread = false, opened = false;

function esc(s){ return String(s).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
function digits(s){ return String(s||"").replace(/\D/g,""); }

/* ---------- tap-to-call helper (fleet standard, ported 2026-10-17) ----------
   href is digits-and-plus-only (XSS-safe even from a hostile ?phone= param);
   the visible text reuses the normal phone escaping. */
function callLinkHtml(){
  var href = "tel:" + String(PHONE).replace(/[^+\d]/g, "");
  return '<a class="call-link" href="' + esc(href) + '">&#128222; Call ' + esc(PHONE) + '</a>';
}

/* ---------- word-start keyword matching (proven standard, 2026-10-03) ----------
   "foreclosure" must not trip the "close"→hours branch, "recall" must not trip the
   human-call branch, "anywhere" must not trip the "where" location branch.
   Prefix keywords like 'schedul'/'injur' still match 'schedule'/'injury';
   phrases keep word-start match. hasWhole() requires a word end too. */
function escRe(s){ return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
function has(t){
  var words = Array.prototype.slice.call(arguments, 1);
  return words.some(function(w){ return new RegExp("(^|[^a-z])" + escRe(w)).test(t); });
}
function hasWhole(t){
  var words = Array.prototype.slice.call(arguments, 1);
  return words.some(function(w){ return new RegExp("(^|[^a-z])" + escRe(w) + "([^a-z]|$)").test(t); });
}

/* ---------- lead persistence ---------- */
function saveLead(l){
  l.biz = BIZ; l.at = new Date().toISOString();
  leads.push(l);
  try { localStorage.setItem(LEAD_KEY, JSON.stringify(leads)); } catch(e){}
  renderInbox(); /* keep the prospect-visible inbox panel live */
}

/* ---------- captured-leads inbox preview (prospect-visible panel) ----------
   The after-hours card promises "Saved to your dashboard" — this panel makes
   that claim visible on the page. Reads localStorage only, everything escaped. */
var inboxEls = null;
function inboxDom(){
  if(!inboxEls){
    var p = document.getElementById("inbox-panel"),
        l = document.getElementById("inbox-list"),
        t = document.getElementById("inbox-toggle"),
        c = document.getElementById("inbox-count");
    if(!p || !l || !t) return null;
    inboxEls = { panel:p, list:l, toggle:t, count:c };
  }
  return inboxEls;
}
function fmtLeadTime(iso){
  try {
    var d = new Date(iso);
    if(isNaN(d.getTime())) return iso || "";
    return d.toLocaleString(undefined, { dateStyle:"medium", timeStyle:"short" });
  } catch(e){ return iso || ""; }
}
function renderInbox(){
  var dom = inboxDom();
  if(!dom) return;
  if(dom.count) dom.count.textContent = String(leads.length);
  if(!leads.length){
    dom.list.innerHTML = '<div class="inbox-empty"><b>No leads yet</b> &mdash; try the &#127769; 11:47 PM after-hours flow in the chat &mdash; the captured lead will appear right here.</div>';
    return;
  }
  dom.list.innerHTML = leads.slice().reverse().map(function(l){
    var when = l.at
      ? '<time datetime="'+esc(l.at)+'">'+esc(fmtLeadTime(l.at))+'</time>'
      : '&mdash;';
    var detail = (l.details && l.details !== "—" && l.details !== "-")
      ? '<div class="lead-detail">&ldquo;'+esc(l.details)+'&rdquo;</div>'
      : "";
    return '<div class="lead-row">' +
      '<span class="lead-name">'+esc(l.name || "—")+'</span>' +
      '<span class="lead-tag">'+esc(l.topic || "Lead")+'</span>' +
      '<span class="lead-phone">'+esc(l.phone || "—")+'</span>' +
      '<span class="lead-src">'+esc(l.source || "")+'</span>' +
      '<div class="lead-when">Captured '+when+'</div>' +
      detail +
      '</div>';
  }).join("");
}

/* ---------- rendering ---------- */
function scrollDown(){ msgs.scrollTop = msgs.scrollHeight; }
function botRow(inner, cls){
  var row = document.createElement("div"); row.className = "mrow bot";
  row.innerHTML = '<div class="mavatar">'+esc(HOST[0])+'</div><div class="bubble '+(cls||"")+'">'+inner+'</div>';
  msgs.appendChild(row); scrollDown(); return row;
}
function userRow(text){
  var row = document.createElement("div"); row.className = "mrow user";
  row.innerHTML = '<div class="bubble">'+esc(text)+'</div>';
  msgs.appendChild(row); scrollDown();
}
function typingRow(){
  var row = document.createElement("div"); row.className = "mrow bot";
  row.innerHTML = '<div class="mavatar">'+esc(HOST[0])+'</div><div class="bubble typing"><i></i><i></i><i></i></div>';
  msgs.appendChild(row); scrollDown(); return row;
}
function say(html, cb, cls){
  var t = FAST ? 0 : 320 + Math.random()*380;
  var tr = typingRow();
  setTimeout(function(){ tr.remove(); botRow(html, cls); if(cb) cb(); }, t);
}
function sayMany(parts, done, cls){
  var i = 0;
  (function next(){ if(i >= parts.length){ if(done) done(); return; } say(parts[i++], next, cls); })();
}
function setChips(list){
  chipsEl.innerHTML = "";
  (list||[]).forEach(function(c){
    var b = document.createElement("button");
    b.className = "chip"; b.textContent = c.label;
    b.onclick = function(){ userSays(c.value || c.label, c.silent); };
    chipsEl.appendChild(b);
  });
}
function setStars(cb){
  chipsEl.innerHTML = "";
  var wrap = document.createElement("div"); wrap.className = "stars-row";
  for(var i=1;i<=5;i++){
    (function(n){
      var s = document.createElement("button"); s.className = "star-btn"; s.textContent = "⭐";
      s.onmouseenter = function(){ paint(n); };
      s.onclick = function(){ setChips([]); userRow(n + " stars"); cb(n); };
      wrap.appendChild(s);
    })(i);
  }
  function paint(n){ Array.prototype.forEach.call(wrap.children, function(s,idx){ s.classList.toggle("lit", idx < n); }); }
  chipsEl.appendChild(wrap);
}
function noticeRow(html){ var row = document.createElement("div"); row.className = "mrow bot"; row.innerHTML = '<div class="mavatar">'+esc(HOST[0])+'</div><div class="notice">'+html+'</div>'; msgs.appendChild(row); scrollDown(); }
function dashcard(rows){
  var html = '<div class="dashcard"><div class="dl-head">📥 New lead — owner dashboard</div>';
  rows.forEach(function(r){ html += '<div class="dl-row"><span>'+esc(r[0])+':</span> <b>'+esc(r[1])+'</b></div>'; });
  html += '</div>';
  var row = document.createElement("div"); row.className = "mrow bot";
  row.innerHTML = '<div class="mavatar">'+esc(HOST[0])+'</div>'+html;
  msgs.appendChild(row); scrollDown();
}
function markUnread(){ if(opened) return; hasUnread = true; unreadEl.classList.remove("hidden"); }

/* ---------- panel open/close ---------- */
function openPanel(){ panel.classList.add("open"); bubble.classList.add("hidden"); opened = true; hasUnread = false; unreadEl.classList.add("hidden"); setTimeout(function(){ inputEl.focus(); }, 300); }
function closePanel(){ panel.classList.remove("open"); bubble.classList.remove("hidden"); }
bubble.addEventListener("click", openPanel);
closeBtn.addEventListener("click", closePanel);

/* ---------- content builders ---------- */
function hoursHtml(){
  return "Our office hours at <b>"+esc(BIZ)+"</b>:<br>Mon–Fri · <b>8:30 AM – 6 PM</b><br>Saturday · by appointment<br>Sunday · closed<br><br>But the hotline never closes — I'm here 24/7, and urgent matters get flagged immediately. 🚨";
}
function injuryHtml(){
  return "If you were hurt in a crash, a fall, or any accident that wasn't your fault — here's the deal: consultations are <b>free</b>, and injury cases are handled on <b>contingency</b>.<br><br>That means <b>you pay nothing unless we win</b>. No retainer, no hourly meter running. 📋<br><br>Want the free 15-minute case evaluation, or book a consultation?";
}
function duiHtml(){
  return "Arrested for DUI? Three things, right now:<br><br>1️⃣ <b>Stay calm and polite</b> — but don't answer questions about drinking without an attorney.<br>2️⃣ <b>Don't refuse</b> the chemical test without understanding your state's express-consent consequences — ask us first.<br>3️⃣ <b>Call us before you say anything else</b> — the first consultation is free, 24/7.<br><br>The clock on your license hearing starts ticking fast. Want me to flag this as urgent?";
}
function familyHtml(){
  return "Divorce, custody, child support — the hardest conversation deserves a clear plan. We lay out your options in plain English: what it costs, how long it takes, and what custody realistically looks like.<br><br>First consultation is <b>free</b>. Want to book one, or tell me what's going on?";
}
function estateHtml(){
  return "A will from <b>$750</b>, flat fee in writing — no mystery bill. Trusts and full estate plans are quoted upfront too, after a free consultation about what you actually need.<br><br>Most people are surprised how simple it is once someone explains it plainly. Want to book the free consult?";
}
function feesHtml(){
  return "Here's our fee promise, in plain English:<br><br>⚖️ <b>Consultations — always free.</b> Every practice area.<br>💰 <b>Injury cases — contingency.</b> No fee unless we win.<br>📝 <b>Wills &amp; flat-fee work — from $750</b>, quoted in writing before anything starts.<br>🚫 <b>No hourly surprises.</b> You'll never get a bill you didn't agree to.<br><br>Which area is yours — injury, DUI, family, or estate?";
}

function practiceHtml(){
  return "Here's what we handle at <b>"+esc(BIZ)+"</b>:<br><br>💥 <b>Personal Injury</b> — crashes, falls, dog bites · no fee unless we win<br>🚔 <b>DUI Defense</b> — arrested? first call free, 24/7<br>👨‍👩‍👧 <b>Family Law</b> — divorce, custody, support, in plain English<br>📜 <b>Estate Planning</b> — wills from $750, flat fees in writing<br><br>Which one is yours?";
}

/* ============================================================
   FLOW 1 — consultation booking
   ============================================================ */
var MATTERS = ["Personal injury","DUI defense","Family law","Estate planning","Something else"];
var DAYS = ["Tomorrow","Thursday","Friday","Saturday"];
var TIMES = ["9:00 AM","11:30 AM","2:00 PM","4:30 PM"];
function startBooking(prefill){
  step = { flow:"booking", i:0, data:{} };
  if(prefill){ step.data.matter = prefill; step.i = 1; askName(); return; }
  say("Of course — the consultation is free, and there's zero obligation. 👍", function(){
    say("What's it about?", function(){
      setChips(MATTERS.map(function(r){ return {label:r, value:r}; }));
    });
  });
}
function askName(){
  step.i = 1;
  say("And your name?", function(){ setChips([]); });
}
function askPhone(){
  step.i = 2;
  say("Nice to meet you, <b>"+esc(step.data.name)+"</b>. Want a text reminder before your consultation? Drop your number — or skip it.", function(){
    setChips([{label:"Skip", value:"__skip", silent:true}]);
  });
}
function askDay(){
  step.i = 3;
  say("Perfect. Which day works for the consultation?", function(){
    setChips(DAYS.map(function(d){ return {label:d, value:d}; }));
  });
}
function askTime(){
  step.i = 4;
  say("And a time on <b>"+esc(step.data.day)+"</b>?", function(){
    setChips(TIMES.map(function(t){ return {label:t, value:t}; }));
  });
}
function confirmBooking(){
  var ref = refPrefix + "-" + Math.floor(1000 + Math.random()*9000);
  step.data.ref = ref;
  sayMany([
    "✅ <b>You're booked!</b>",
    "⚖️ <b>Free consultation</b> — "+esc(step.data.matter)+"<br>📅 "+esc(step.data.day)+" at "+esc(step.data.time)+"<br>👤 "+esc(step.data.name)+"<br>🔖 Ref: <span class='ref'>"+ref+"</span>"
  ], function(){
    var extra = step.data.phone ? "We'll text <b>"+esc(step.data.phone)+"</b> a reminder before your slot. " : "";
    say(extra + "Bring anything relevant — police report, photos, paperwork. And remember: free means free. See you soon! 😊<br><br>Prefer to talk it through? " + callLinkHtml(), function(){
      setChips([{label:"Book another", value:"book another"}]);
      step = { flow:null, i:0, data:{} };
    });
  });
}
function bookingStep(text){
  var d = step.data;
  if(step.i === 0){
    var t = text.toLowerCase(), matter = null;
    if(has(t,"injur","hurt","crash","accident","slip","fall","bite")) matter = "Personal injury";
    else if(has(t,"dui","dwi","drunk","driv","arrest")) matter = "DUI defense";
    else if(has(t,"divorce","custod","family","child","support","alimony")) matter = "Family law";
    else if(has(t,"trust","estate","probate")) matter = "Estate planning";
    else if(has(t,"else","other","not sure")) matter = "Something else";
    if(!matter){ say("I can book for: <b>"+MATTERS.join("</b>, <b>")+"</b> — which one is closest?", function(){ setChips(MATTERS.map(function(r){return {label:r,value:r};})); }); return; }
    d.matter = matter; askName(); return;
  }
  if(step.i === 1){
    var nm = text.trim();
    if(!nm || nm.length > 40){ say("Just your name is fine — 2 to 40 characters 🙂"); return; }
    d.name = nm; askPhone(); return;
  }
  if(step.i === 2){
    if(text !== "__skip"){
      var dg = digits(text);
      if(dg.length < 7){ say("Hmm, that doesn't look like a real number — could you double-check it? Or tap Skip below."); return; }
      d.phone = text.trim();
    }
    askDay(); return;
  }
  if(step.i === 3){ d.day = text; askTime(); return; }
  if(step.i === 4){ d.time = text; confirmBooking(); return; }
}

/* ============================================================
   FLOW 2 — after-hours urgent intake (with urgency flag)
   ============================================================ */
function startAfterHours(){
  step = { flow:"afterhours", i:0, data:{ urgency:"Priority" } };
  noticeRow("🚨 <b>It's 11:47 PM</b> — the office is dark, but the hotline isn't.<br>I'm <b>"+esc(HOST)+"</b>, "+esc(BIZ)+"'s client coordinator, here 24/7. Arrests and accidents don't keep office hours, so neither do I.");
  setTimeout(function(){
    say("What's happening?", function(){
      setChips([
        {label:"Just arrested — DUI", value:"Just arrested — DUI"},
        {label:"Car accident tonight", value:"Car accident tonight"},
        {label:"Someone's in custody", value:"Someone's in custody"},
        {label:"Other urgent matter", value:"Other urgent matter"}
      ]);
    });
  }, FAST ? 0 : 600);
}
function afterHoursStep(text){
  var d = step.data;
  if(step.i === 0){
    d.issue = text;
    d.urgency = has(text.toLowerCase(),"arrest","dui","custody","jail") ? "HIGH — in custody / just arrested" : "Priority";
    step.i = 1;
    say(d.urgency.indexOf("HIGH") === 0
        ? "Understood — flagged as <b>HIGH urgency</b>. The on-call attorney gets paged right now. Who should they ask for?"
        : "Got it — <b>"+esc(text)+"</b>. Flagged for priority follow-up first thing. Who should we contact?",
      function(){ setChips([]); });
    return;
  }
  if(step.i === 1){
    var nm = text.trim();
    if(!nm || nm.length > 40 || /\d/.test(nm)){ say("Just the name for the page — letters are fine 🙂"); return; }
    d.name = nm; step.i = 2;
    say("Thanks, <b>"+esc(nm)+"</b>. What's the best number to reach you on right now?", function(){ setChips([]); });
    return;
  }
  if(step.i === 2){
    var dg = digits(text);
    if(dg.length < 7){ say("That doesn't look like a real number — and tonight I really need to reach you. Could you check it?"); return; }
    d.phone = text.trim(); step.i = 3;
    say("One more — in a sentence or two, what happened?", function(){ setChips([]); });
    return;
  }
  if(step.i === 3){
    d.summary = text.trim();
    saveLead({ name:d.name, phone:d.phone, issue:d.issue, urgency:d.urgency, summary:d.summary, captured:"11:47 PM (after hours)", kind:"urgent-intake",
      topic:d.issue, details:d.summary, source:"after-hours 11:47 PM" });
    sayMany([
      "✅ <b>You're on the board.</b> The on-call attorney is paged and will call <b>"+esc(d.phone)+"</b> within the hour — not in the morning, <i>now</i>. ⚖️",
    ], function(){
      dashcard([["New lead", d.name],["Phone", d.phone],["Issue", d.issue],["Urgency", d.urgency],["Captured", "11:47 PM (after hours)"]]);
      setTimeout(function(){
        say("See that card? That's what the firm wakes up to — <i>every midnight call becomes a morning consultation, not a client lost to the firm with the 24/7 line.</i> 💪", function(){
          setChips([{label:"Back to chat", value:"hi"}]);
          step = { flow:null, i:0, data:{} };
        });
      }, FAST ? 0 : 700);
    });
    return;
  }
}

/* ============================================================
   FLOW 3 — case evaluation intake
   ============================================================ */
function startEval(){
  step = { flow:"caseeval", i:0, data:{} };
  say("Love it — let's do the 2-minute intake. 📝<br>What's the matter about?", function(){
    setChips(MATTERS.map(function(r){ return {label:r, value:r}; }));
  });
}
function evalStep(text){
  var d = step.data;
  if(step.i === 0){ d.matter = text; step.i = 1;
    say("When did it happen?", function(){
      setChips(["Today / yesterday","This week","This month","Longer ago"].map(function(a){ return {label:a, value:a}; }));
    });
    return;
  }
  if(step.i === 1){ d.when = text; step.i = 2;
    say("Were you (or someone involved) injured?", function(){
      setChips(["Yes — injured","No injuries","Not sure"].map(function(a){ return {label:a, value:a}; }));
    });
    return;
  }
  if(step.i === 2){ d.injured = text; step.i = 3;
    say("In a sentence or two — what happened?", function(){ setChips([]); });
    return;
  }
  if(step.i === 3){
    d.summary = text.trim(); step.i = 4;
    say("Thanks — and your name?", function(){ setChips([]); });
    return;
  }
  if(step.i === 4){
    var nm = text.trim();
    if(!nm || nm.length > 40){ say("Just your name is fine — 2 to 40 characters 🙂"); return; }
    d.name = nm; step.i = 5;
    say("And the best number to reach you?", function(){ setChips([]); });
    return;
  }
  if(step.i === 5){
    var dg = digits(text);
    if(dg.length < 7){ say("Hmm, that doesn't look like a real number — could you double-check it?"); return; }
    d.phone = text.trim();
    saveLead({ name:d.name, phone:d.phone, matter:d.matter, when:d.when, injured:d.injured, summary:d.summary, kind:"case-eval" });
    sayMany([
      "✅ <b>Intake received.</b>",
      "⚖️ <b>"+esc(d.matter)+"</b> · "+esc(d.when)+"<br>📝 "+esc(d.summary)
    ], function(){
      say("A licensed attorney will review this — <b>usually within one business day</b> — and we'll call <b>"+esc(d.phone)+"</b> with an honest answer: do you have a case, and is it worth pursuing.<br><br>The review is free. Talk soon, "+esc(d.name)+"! 😊", function(){
        setChips([{label:"Book a consultation", value:"book"}]);
        step = { flow:null, i:0, data:{} };
      });
    });
    return;
  }
}

/* ============================================================
   FLOW 4 — review request
   ============================================================ */
function startReview(){
  step = { flow:"review", i:0, data:{} };
  say("We'd value your feedback! How many stars for "+esc(BIZ)+"?", function(){ setStars(function(n){ reviewStep(n); }); });
}
function reviewStep(n){
  if(step.i === 0){
    step.i = 1;
    step.data.rating = n;
    if(n === 5){
      say("That's wonderful — thank you! 🙏 Would you mind sharing it on Google? It helps neighbors in a tough spot find us.", function(){
        var row = document.createElement("div"); row.className = "mrow bot";
        row.innerHTML = '<div class="mavatar">'+esc(HOST[0])+'</div><div class="bubble"><a class="gbtn" href="#" onclick="return false">⭐ Leave a Google review</a></div>';
        msgs.appendChild(row); scrollDown();
        setTimeout(function(){ say("Either way — thank you for trusting "+esc(BIZ)+". We're here if you ever need us. ⚖️", function(){ step = {flow:null,i:0,data:{}}; setChips([]); }); }, FAST?0:800);
      });
      return;
    }
    say("Thank you for being honest — "+n+" stars tells us something needs fixing. What could we have done better?", function(){ setChips([]); });
    return;
  }
  if(step.i === 1){
    saveLead({ name:"(review feedback)", phone:"—", topic:"Private feedback", details:text0(), source:"review routing",
      kind:"review-feedback", rating:step.data.rating, feedback:text0(), note:"private, not posted" });
    say("Noted — and I'm sorry we fell short. 🙏 Our managing partner will <b>personally follow up</b> within one business day to make this right.<br><br>Thank you for giving us the chance to fix it.", function(){
      step = { flow:null, i:0, data:{} }; setChips([]);
    });
    return;
  }
}
function text0(){ return lastUserText; }
var lastUserText = "";

/* ---------- default greeting/fallback chips (5th = case quiz, 6th = prep quiz, 7th = fit quiz, 8th = doc quiz, 9th = second-opinion quiz, 10th = estate plan quiz, 11th = traffic-ticket quiz, 12th = injury quiz, 13th = bankruptcy quiz, 14th = immigration quiz, 15th = employment quiz, 16th = adoption quiz, 17th = separation quiz) ---------- */
function defaultChips(){
  return [{label:"Free consultation",value:"book"},{label:"Do I have a case?",value:"evaluate"},{label:"Practice areas",value:"practice areas"},{label:"🚨 Urgent help",value:"emergency"},{label:"🧲 60-sec case quiz",value:"quiz"},{label:"📋 60-sec consult-prep quiz",value:"prep quiz"},{label:"🗓 60-sec consult-fit quiz",value:"fit quiz"},{label:"📄 60-sec document-check quiz",value:"document quiz"},{label:"⚖️ 60-sec second-opinion quiz",value:"second-opinion quiz"},{label:"📜 60-sec estate plan quiz",value:"estate quiz"},{label:"🚗 60-sec traffic-ticket quiz",value:"traffic quiz"},{label:"🤕 60-sec injury quiz",value:"injury quiz"},{label:"💳 60-sec bankruptcy quiz",value:"bankruptcy quiz"},{label:"🛂 60-sec immigration quiz",value:"immigration quiz"},{label:"💼 60-sec employment quiz",value:"employment quiz"},{label:"👶 60-sec adoption quiz",value:"adoption quiz"},{label:"🏠 60-sec separation quiz",value:"separation quiz"}];
}

/* ============================================================
   FLOW 5 — 60-sec case-match quiz (fleet lead-capture pilot, 2026-10-22)
   HONESTY (hard rule): Jordan NEVER invents case outcomes, win odds, fees, or
   attorney guarantees — the quiz promises a personalized consultation PLAN for
   the visitor's matter, never fabricated specifics.
   ============================================================ */
var QUIZ_TIMELINES = ["ASAP — it's urgent","This week","Within a month","Just researching"];
function canonChoice(t, options){
  var tl = t.toLowerCase();
  for(var i=0;i<options.length;i++){ if(tl === options[i].toLowerCase()) return options[i]; }
  return t.trim().slice(0,60); /* free text accepted, length-capped */
}
function startQuiz(){
  step = { flow:"casequiz", i:0, data:{} };
  say("⚖️ <b>The 60-second case quiz!</b><br><br>Three quick questions and I'll build your <b>case profile</b> — then a licensed attorney puts together a <b>personalized consultation plan</b> for your matter. No spam, no guesswork.<br><br><b>First: what's the matter about?</b>", function(){
    setChips(MATTERS.map(function(r){ return {label:r, value:r}; }));
  });
}
function quizStep(text){
  var t = text.trim(), d = step.data;
  if(step.i === 0){
    d.matter = canonChoice(t, MATTERS); step.i = 1;
    say("Got it — <b>"+esc(d.matter)+"</b>. ⚖️<br><br><b>How soon</b> do you need help?", function(){
      setChips(QUIZ_TIMELINES.map(function(x){ return {label:x, value:x}; }));
    });
    return;
  }
  if(step.i === 1){
    d.timeline = canonChoice(t, QUIZ_TIMELINES); step.i = 2;
    say("Noted. ⚖️<br><br><b>What's your name</b> for the case profile?", function(){ setChips([]); });
    return;
  }
  if(step.i === 2){
    var nm = t;
    if(nm.length < 2 || nm.length > 40){ say("And your <b>name</b> for the case profile?"); return; }
    d.name = nm; step.i = 3;
    say("Thanks, <b>"+esc(nm)+"</b>! And the best <b>number</b> to send your consultation plan to?", function(){ setChips([]); });
    return;
  }
  if(step.i === 3){
    if(digits(t).length < 7){ say("Hmm, that doesn't look like a complete number — mind double-checking it? <i>(digits only is fine)</i>"); return; }
    d.phone = t;
    finishQuiz();
    return;
  }
}
function finishQuiz(){
  var d = step.data;
  saveLead({ name:d.name, phone:d.phone, topic:"Case-match quiz — qualified lead",
    details:"Matter "+d.matter+" · Timeline "+d.timeline, source:"case quiz", kind:"case-quiz" });
  step = { flow:null, i:0, data:{} };
  sayMany([
    "✅ <b>Quiz complete!</b> ⚖️<br><br>Here's your <b>case profile</b>:",
    "⚖️ <b>Matter:</b> "+esc(d.matter)+"<br>🕐 <b>Timeline:</b> "+esc(d.timeline),
    "A licensed attorney will put together a <b>personalized consultation plan</b> for your matter and call <b>"+esc(d.phone)+"</b> — built around your situation, not a generic intake.<br><br>That's the whole point — <b>every visitor becomes a consultation</b>, not a missed customer. Anything else I can help with? 🤔"
  ], function(){ setChips(defaultChips()); });
}

/* ============================================================
   FLOW 6 — 60-sec consult-prep quiz (fleet second-quiz port, 2026-10-27)
   Mirrors FLOW 5 (real-estate seller quiz 2026-10-25, hotel event quiz
   2026-10-26). TRIGGER ORDERING (the real-estate 'buy'/'buyer' hijack
   class, 2026-10-20): the prep trigger sits BEFORE the case-quiz trigger in
   route() and requires the 'prep' word ('prep quiz' / 'consult prep' /
   'consult-prep') — so 'prep quiz' can never land in the case quiz, while
   bare 'quiz' (no 'prep') still starts the case quiz, and bare 'prep' alone
   triggers nothing.
   HONESTY (hard rule, same as FLOW 5): Jordan NEVER invents fees (beyond
   existing site copy), case outcomes, win odds, or guarantees — the card
   promises a personalized consultation plan built around the visitor's
   priority, plus what to bring, nothing more.
   ============================================================ */
var PREP_PRIORS = ["Never talked to a lawyer","Talked before — second opinion","Already have a lawyer"];
var PREP_PRIORITIES = ["Fastest response","Clear fee in writing","No fee unless we win","Private & discreet"];
function startPrepQuiz(){
  step = { flow:"prepquiz", i:0, data:{} };
  say("📋 <b>The 60-second consult-prep quiz!</b><br><br>Three quick questions and I'll build your <b>consult-prep profile</b> — then a licensed attorney puts together a <b>personalized consultation plan</b> built around what matters most to you. No spam, no guesswork.<br><br><b>First: have you talked to a lawyer before?</b>", function(){
    setChips(PREP_PRIORS.map(function(r){ return {label:r, value:r}; }));
  });
}
function prepQuizStep(text){
  var t = text.trim(), d = step.data;
  if(step.i === 0){
    d.prior = canonChoice(t, PREP_PRIORS); step.i = 1;
    say("Got it — <b>"+esc(d.prior)+"</b>. 📋<br><br><b>What matters most</b> to you in a consultation?", function(){
      setChips(PREP_PRIORITIES.map(function(x){ return {label:x, value:x}; }));
    });
    return;
  }
  if(step.i === 1){
    d.priority = canonChoice(t, PREP_PRIORITIES); step.i = 2;
    say("Noted. 📋<br><br><b>What's your name</b> for the consult-prep profile?", function(){ setChips([]); });
    return;
  }
  if(step.i === 2){
    var nm = t;
    if(nm.length < 2 || nm.length > 40){ say("And your <b>name</b> for the consult-prep profile?"); return; }
    d.name = nm; step.i = 3;
    say("Thanks, <b>"+esc(nm)+"</b>! And the best <b>number</b> to send your consultation plan to?", function(){ setChips([]); });
    return;
  }
  if(step.i === 3){
    if(digits(t).length < 7){ say("Hmm, that doesn't look like a complete number — mind double-checking it? <i>(digits only is fine)</i>"); return; }
    d.phone = t;
    finishPrepQuiz();
    return;
  }
}
function finishPrepQuiz(){
  var d = step.data;
  saveLead({ name:d.name, phone:d.phone, topic:"Consult-prep quiz — qualified lead",
    details:"Prior "+d.prior+" · Priority "+d.priority, source:"consult-prep quiz", kind:"prep-quiz" });
  step = { flow:null, i:0, data:{} };
  sayMany([
    "✅ <b>Quiz complete!</b> 📋<br><br>Here's your <b>consult-prep profile</b>:",
    "📋 <b>Prior:</b> "+esc(d.prior)+"<br>🎯 <b>Priority:</b> "+esc(d.priority),
    "A licensed attorney will put together a <b>personalized consultation plan</b> built around your priority — and tell you what to bring to the consultation — when they call <b>"+esc(d.phone)+"</b>.<br><br>That's the whole point — <b>every visitor becomes a consultation</b>, not a missed customer. Anything else I can help with? 🤔"
  ], function(){ setChips(defaultChips()); });
}

/* ============================================================
   FLOW 7 — 60-sec consult-fit quiz (fleet third-quiz port, 2026-11-02)
   Mirrors FLOW 6 and the gym schedule-fit quiz (2026-11-01): preferred
   consultation FORMAT + preferred TIME, not another intake — the visitor
   picks how and when they want to talk, Jordan confirms the actual slot
   on the call. TRIGGER ORDERING (the real-estate 'buy'/'buyer' hijack
   class, 2026-10-20): the fit trigger sits BEFORE both the prep-quiz and
   case-quiz triggers in route() and requires the 'fit' word ('fit quiz' /
   'consult fit' / 'consult-fit') — so 'fit quiz' can never land in the
   case quiz via the 'quiz' word-start match, while bare 'quiz' still
   starts the case quiz, bare 'prep quiz' still starts the prep quiz, and
   bare 'fit' alone triggers nothing.
   HONESTY (hard rule, same as FLOWS 5–6): Jordan NEVER invents
   availability, slots held, prices, case outcomes, win odds, or
   guarantees — the card promises a consultation confirmed in the
   visitor's preferred format and time, with the actual slot confirmed
   on the attorney's call, nothing more.
   ============================================================ */
var FIT_FORMATS = ["Phone call","Video call","In person","No preference"];
var FIT_TIMES = ["Morning","Afternoon","Evening","Weekend"];
function startFitQuiz(){
  step = { flow:"fitquiz", i:0, data:{} };
  say("🗓 <b>The 60-second consult-fit quiz!</b><br><br>Three quick questions and I'll build your <b>consult-fit profile</b> — then a licensed attorney confirms your consultation in the format and at the time that suit you best. No spam, no guesswork.<br><br><b>First: how would you like your consultation?</b>", function(){
    setChips(FIT_FORMATS.map(function(r){ return {label:r, value:r}; }));
  });
}
function fitQuizStep(text){
  var t = text.trim(), d = step.data;
  if(step.i === 0){
    d.format = canonChoice(t, FIT_FORMATS); step.i = 1;
    say("Got it — <b>"+esc(d.format)+"</b>. 🗓<br><br><b>What time</b> suits you best?", function(){
      setChips(FIT_TIMES.map(function(x){ return {label:x, value:x}; }));
    });
    return;
  }
  if(step.i === 1){
    d.time = canonChoice(t, FIT_TIMES); step.i = 2;
    say("Noted. 🗓<br><br><b>What's your name</b> for the consult-fit profile?", function(){ setChips([]); });
    return;
  }
  if(step.i === 2){
    var nm = t;
    if(nm.length < 2 || nm.length > 40){ say("And your <b>name</b> for the consult-fit profile?"); return; }
    d.name = nm; step.i = 3;
    say("Thanks, <b>"+esc(nm)+"</b>! And the best <b>number</b> to confirm your consultation on?", function(){ setChips([]); });
    return;
  }
  if(step.i === 3){
    if(digits(t).length < 7){ say("Hmm, that doesn't look like a complete number — mind double-checking it? <i>(digits only is fine)</i>"); return; }
    d.phone = t;
    finishFitQuiz();
    return;
  }
}
function finishFitQuiz(){
  var d = step.data;
  saveLead({ name:d.name, phone:d.phone, topic:"Consult-fit quiz — qualified lead",
    details:"Format "+d.format+" · Time "+d.time, source:"consult-fit quiz", kind:"fit-quiz" });
  step = { flow:null, i:0, data:{} };
  sayMany([
    "✅ <b>Quiz complete!</b> 🗓<br><br>Here's your <b>consult-fit profile</b>:",
    "🗓 <b>Format:</b> "+esc(d.format)+"<br>🕐 <b>Time:</b> "+esc(d.time),
    "A licensed attorney will confirm your consultation in your preferred format and time when they call <b>"+esc(d.phone)+"</b> — the actual slot is confirmed on that call, never held or promised here.<br><br>That's the whole point — <b>every visitor becomes a consultation</b>, not a missed customer. Anything else I can help with? 🤔"
  ], function(){ setChips(defaultChips()); });
}

/* ============================================================
   FLOW 8 — 60-sec document-check quiz (fleet fourth-quiz port, 2026-11-07)
   Mirrors FLOW 7 and the salon color quiz (2026-11-07): which documents
   the visitor ALREADY has + how soon they need the review — not another
   intake, Jordan builds a document checklist from what's ready. TRIGGER
   ORDERING (the real-estate 'buy'/'buyer' hijack class, 2026-10-20):
   the doc trigger sits FIRST in route(), before the fit, prep, and
   case-quiz triggers, and requires the 'document quiz' / 'doc quiz' /
   'document-check' words — 'document quiz' contains the word-start
   keyword 'quiz', so the case trigger would hijack it otherwise, while
   bare 'quiz' still starts the case quiz, 'prep quiz'/'fit quiz' still
   start theirs, and bare 'document' alone triggers nothing (it falls
   through to the existing estate/fallback branches as today — a plain
   "my will document" text must NOT start the quiz).
   HONESTY (hard rule, same as FLOWS 5–7): Jordan NEVER invents case
   outcomes, win odds, fees, guarantees, availability, or deadlines —
   the card promises only a document review + a personalized document
   checklist of what's still needed, confirmed on the attorney's call,
   with the actual review happening on that call and nothing pre-judged
   here.
   ============================================================ */
var DOC_DOCS = ["Police / incident report","Medical records or bills","Contract or agreement","Photos or messages"];
var DOC_TIMINGS = ["Before a deadline","This week","Within a month","No rush yet"];
function startDocQuiz(){
  step = { flow:"docquiz", i:0, data:{} };
  say("📄 <b>The 60-second document-check quiz!</b><br><br>Three quick questions and I'll build your <b>document-check profile</b> — then a licensed attorney reviews the documents you already have and builds a <b>personalized document checklist</b> of what's still needed. No spam, no guesswork.<br><br><b>First: which documents do you already have ready?</b>", function(){
    setChips(DOC_DOCS.map(function(r){ return {label:r, value:r}; }));
  });
}
function docQuizStep(text){
  var t = text.trim(), d = step.data;
  if(step.i === 0){
    d.docs = canonChoice(t, DOC_DOCS); step.i = 1;
    say("Got it — <b>"+esc(d.docs)+"</b>. 📄<br><br><b>How soon</b> do you need the review?", function(){
      setChips(DOC_TIMINGS.map(function(x){ return {label:x, value:x}; }));
    });
    return;
  }
  if(step.i === 1){
    d.timing = canonChoice(t, DOC_TIMINGS); step.i = 2;
    say("Noted. 📄<br><br><b>What's your name</b> for the document-check profile?", function(){ setChips([]); });
    return;
  }
  if(step.i === 2){
    var nm = t;
    if(nm.length < 2 || nm.length > 40){ say("And your <b>name</b> for the document-check profile?"); return; }
    d.name = nm; step.i = 3;
    say("Thanks, <b>"+esc(nm)+"</b>! And the best <b>number</b> to send your document checklist to?", function(){ setChips([]); });
    return;
  }
  if(step.i === 3){
    if(digits(t).length < 7){ say("Hmm, that doesn't look like a complete number — mind double-checking it? <i>(digits only is fine)</i>"); return; }
    d.phone = t;
    finishDocQuiz();
    return;
  }
}
function finishDocQuiz(){
  var d = step.data;
  saveLead({ name:d.name, phone:d.phone, topic:"Document-check quiz — qualified lead",
    details:"Documents "+d.docs+" · Timing "+d.timing, source:"document quiz", kind:"doc-quiz" });
  step = { flow:null, i:0, data:{} };
  sayMany([
    "✅ <b>Quiz complete!</b> 📄<br><br>Here's your <b>document-check profile</b>:",
    "📄 <b>Documents:</b> "+esc(d.docs)+"<br>🕐 <b>Timing:</b> "+esc(d.timing),
    "A licensed attorney will review the documents you already have, build a <b>personalized document checklist</b> of what's still needed, and confirm it when they call <b>"+esc(d.phone)+"</b> — the actual review happens on that call, nothing is pre-judged here.<br><br>That's the whole point — <b>every visitor becomes a consultation</b>, not a missed customer. Anything else I can help with? 🤔"
  ], function(){ setChips(defaultChips()); });
}

/* ============================================================
   FLOW 9 — 60-sec second-opinion quiz (fleet fifth-quiz port, 2026-11-12)
   Mirrors FLOW 8 and the salon treatment quiz (2026-11-12): for visitors
   who ALREADY talked to another lawyer — what happened with them + what
   matters most now. TRIGGER ORDERING (the real-estate 'buy'/'buyer'
   hijack class, 2026-10-20): the second-opinion trigger sits FIRST in
   route(), before the doc, fit, prep, and case-quiz triggers, and
   requires the 'second-opinion quiz' / 'second opinion quiz' words —
   'second-opinion quiz' contains the word-start keyword 'quiz', so the
   case trigger would hijack it otherwise, while bare 'quiz' still starts
   the case quiz, 'prep quiz'/'fit quiz'/'document quiz' still start
   theirs, and bare 'second opinion' / 'another lawyer' / 'other lawyer'
   alone trigger nothing (they fall through to the fallback / human
   branches as today — a plain "I want a second opinion" text must NOT
   start the quiz). ROUTER AUDIT 2026-11-12: no earlier router branch
   matches 'second', 'opinion', 'second-opinion', 'second opinion',
   'another lawyer' or 'other lawyer' as a quiz trigger — the only
   'second opinion' text in the file is the PREP_PRIORS chip label
   ("Talked before — second opinion"), which lives inside the prep-quiz
   flow dispatch, not the router; 'another lawyer'/'other lawyer' hit
   the existing human branch ('lawyer' keyword) as today.
   HONESTY (hard rule, same as FLOWS 5–8): Jordan NEVER invents case
   outcomes, win odds, fees, guarantees, availability, or deadlines —
   the card promises only a personalized second-opinion consultation
   plan + an attorney review of what the visitor already has, confirmed
   on the attorney's call, with nothing pre-judged here.
   ============================================================ */
var SO_SITUATIONS = ["Still waiting to hear back","Unhappy with the advice","Want a second pair of eyes","Just exploring options"];
var SO_PRIORITIES = ["Faster response","Clearer fees","Stronger strategy","Honest second opinion"];
function startSecondOpinionQuiz(){
  step = { flow:"secondopinionquiz", i:0, data:{} };
  say("⚖️ <b>The 60-second second-opinion quiz!</b><br><br>Three quick questions and I'll build your <b>second-opinion profile</b> — then a licensed attorney puts together a <b>personalized second-opinion consultation plan</b> and reviews what you already have. No spam, no guesswork.<br><br><b>First: what's the situation with your previous lawyer?</b>", function(){
    setChips(SO_SITUATIONS.map(function(r){ return {label:r, value:r}; }));
  });
}
function secondOpinionQuizStep(text){
  var t = text.trim(), d = step.data;
  if(step.i === 0){
    d.situation = canonChoice(t, SO_SITUATIONS); step.i = 1;
    say("Got it — <b>"+esc(d.situation)+"</b>. ⚖️<br><br><b>What matters most</b> to you now?", function(){
      setChips(SO_PRIORITIES.map(function(x){ return {label:x, value:x}; }));
    });
    return;
  }
  if(step.i === 1){
    d.priority = canonChoice(t, SO_PRIORITIES); step.i = 2;
    say("Noted. ⚖️<br><br><b>What's your name</b> for the second-opinion profile?", function(){ setChips([]); });
    return;
  }
  if(step.i === 2){
    var nm = t;
    if(nm.length < 2 || nm.length > 40){ say("And your <b>name</b> for the second-opinion profile?"); return; }
    d.name = nm; step.i = 3;
    say("Thanks, <b>"+esc(nm)+"</b>! And the best <b>number</b> to send your second-opinion plan to?", function(){ setChips([]); });
    return;
  }
  if(step.i === 3){
    if(digits(t).length < 7){ say("Hmm, that doesn't look like a complete number — mind double-checking it? <i>(digits only is fine)</i>"); return; }
    d.phone = t;
    finishSecondOpinionQuiz();
    return;
  }
}
function finishSecondOpinionQuiz(){
  var d = step.data;
  saveLead({ name:d.name, phone:d.phone, topic:"Second-opinion quiz — qualified lead",
    details:"Situation "+d.situation+" · Priority "+d.priority, source:"second-opinion quiz", kind:"secondopinion-quiz" });
  step = { flow:null, i:0, data:{} };
  sayMany([
    "✅ <b>Quiz complete!</b> ⚖️<br><br>Here's your <b>second-opinion profile</b>:",
    "⚖️ <b>Situation:</b> "+esc(d.situation)+"<br>🎯 <b>Priority:</b> "+esc(d.priority),
    "A licensed attorney will put together a <b>personalized second-opinion consultation plan</b> and review what you already have, and confirm it when they call <b>"+esc(d.phone)+"</b> — the actual review happens on that call, nothing is pre-judged here.<br><br>That's the whole point — <b>every visitor becomes a consultation</b>, not a missed customer. Anything else I can help with? 🤔"
  ], function(){ setChips(defaultChips()); });
}

/* ============================================================
   FLOW 10 — 60-sec estate plan quiz (fleet sixth-quiz port, 2026-11-18)
   Mirrors FLOW 9 and the salon treatment quiz (2026-11-12): what the
   visitor needs (will / trust / power of attorney / probate) + when
   they want it done — not another intake, Jordan builds an
   estate-planning checklist from the answers. TRIGGER ORDERING (the
   real-estate 'buy'/'buyer' hijack class, 2026-10-20): the estate
   trigger sits FIRST in route(), before the second-opinion, doc, fit,
   prep, and case-quiz triggers, and requires the 'estate quiz' /
   'estate plan quiz' words — 'estate quiz' contains the word-start
   keyword 'quiz', so the case trigger would hijack it otherwise, AND
   it contains 'estate', so the estate info branch would hijack it too,
   while bare 'quiz' still starts the case quiz, 'prep quiz'/'fit
   quiz'/'document quiz'/'second-opinion quiz' still start theirs, and
   bare 'estate' / 'estate planning' / 'probate' / 'trust' / 'wills'
   still reach the estate info answer (a plain "my will document" text
   must NOT start the quiz, and bare 'will' alone still falls through
   to the graceful fallback as today).
   HONESTY (hard rule, same as FLOWS 5–9): Jordan NEVER invents case
   outcomes, win odds, fees, guarantees, availability, or deadlines —
   the card promises only a personalized estate-planning checklist +
   an attorney review of what the visitor already has, with an exact
   written quote given AT THE CONSULTATION, confirmed on the
   attorney's call, with nothing pre-judged here.
   ============================================================ */
var ESTATE_NEEDS = ["A will","A trust","Power of attorney","Probate help"];
var ESTATE_TIMELINES = ["This month","Next few months","Just exploring"];
function startEstateQuiz(){
  step = { flow:"estatequiz", i:0, data:{} };
  say("📜 <b>The 60-second estate plan quiz!</b><br><br>Three quick questions and I'll build your <b>estate-plan profile</b> — then a licensed attorney puts together a <b>personalized estate-planning checklist</b> and reviews what you already have. No spam, no guesswork.<br><br><b>First: what do you need?</b>", function(){
    setChips(ESTATE_NEEDS.map(function(r){ return {label:r, value:r}; }));
  });
}
function estateQuizStep(text){
  var t = text.trim(), d = step.data;
  if(step.i === 0){
    d.need = canonChoice(t, ESTATE_NEEDS); step.i = 1;
    say("Got it — <b>"+esc(d.need)+"</b>. 📜<br><br><b>When</b> would you like this done?", function(){
      setChips(ESTATE_TIMELINES.map(function(x){ return {label:x, value:x}; }));
    });
    return;
  }
  if(step.i === 1){
    d.timeline = canonChoice(t, ESTATE_TIMELINES); step.i = 2;
    say("Noted. 📜<br><br><b>What's your name</b> for the estate-plan profile?", function(){ setChips([]); });
    return;
  }
  if(step.i === 2){
    var nm = t;
    if(nm.length < 2 || nm.length > 40){ say("And your <b>name</b> for the estate-plan profile?"); return; }
    d.name = nm; step.i = 3;
    say("Thanks, <b>"+esc(nm)+"</b>! And the best <b>number</b> to send your estate-planning checklist to?", function(){ setChips([]); });
    return;
  }
  if(step.i === 3){
    if(digits(t).length < 7){ say("Hmm, that doesn't look like a complete number — mind double-checking it? <i>(digits only is fine)</i>"); return; }
    d.phone = t;
    finishEstateQuiz();
    return;
  }
}
function finishEstateQuiz(){
  var d = step.data;
  saveLead({ name:d.name, phone:d.phone, topic:"Estate-plan quiz — qualified lead",
    details:"Need "+d.need+" · Timeline "+d.timeline, source:"estate quiz", kind:"estate-quiz" });
  step = { flow:null, i:0, data:{} };
  sayMany([
    "✅ <b>Quiz complete!</b> 📜<br><br>Here's your <b>estate-plan profile</b>:",
    "📜 <b>Need:</b> "+esc(d.need)+"<br>🕐 <b>Timeline:</b> "+esc(d.timeline),
    "A licensed attorney will put together a <b>personalized estate-planning checklist</b> and review what you already have — and give you an exact written quote at the consultation — when they call <b>"+esc(d.phone)+"</b>. The actual review happens on that call, nothing is pre-judged here.<br><br>That's the whole point — <b>every visitor becomes a consultation</b>, not a missed customer. Anything else I can help with? 🤔"
  ], function(){ setChips(defaultChips()); });
}

/* ============================================================
   FLOW 11 — 60-sec traffic-ticket quiz (fleet seventh-quiz port, 2026-11-30)
   Mirrors FLOW 10 and the gym goal quiz (2026-11-23): what kind of
   ticket the visitor got + when their court date is — not another
   intake, Jordan builds a traffic-ticket plan from the answers.
   TRIGGER ORDERING (the real-estate 'buy'/'buyer' hijack class,
   2026-10-20): the traffic trigger sits FIRST in route(), before the
   estate, second-opinion, doc, fit, prep, and case-quiz triggers —
   'traffic quiz' contains the word-start keyword 'quiz', so the case
   trigger would hijack it otherwise, while bare 'quiz' still starts
   the case quiz, 'prep quiz'/'fit quiz'/'document quiz'/
   'second-opinion quiz'/'estate quiz' still start theirs, and bare
   'traffic' / 'ticket' / 'speeding ticket' / 'i got a ticket' alone
   trigger nothing (they fall through to the graceful fallback as
   today — a plain "I got a speeding ticket" text must NOT start the
   quiz). ROUTER AUDIT 2026-11-30: 'traffic'/'ticket' appear nowhere
   else in the file — no router keyword matches them, and the DUI
   branch ('dui'/'dwi'/'drunk'/'driving under') shares no substring
   with them; Q1/Q2 chips contain zero router keywords.
   HONESTY (hard rule, same as FLOWS 5–10): Jordan NEVER invents fines,
   points, case outcomes, win odds, fees, guarantees, availability,
   or deadlines — the card promises only a personalized traffic-ticket
   plan + an attorney review of the ticket, with an exact written
   quote given AT THE CONSULTATION, confirmed on the attorney's call,
   with nothing pre-judged here.
   ============================================================ */
var TRAFFIC_TICKETS = ["Speeding ticket","Red-light / camera ticket","Expired plates / registration","Suspended license"];
var TRAFFIC_TIMELINES = ["Court date this week","Court date this month","No court date yet","Just exploring"];
function startTrafficQuiz(){
  step = { flow:"trafficquiz", i:0, data:{} };
  say("🚗 <b>The 60-second traffic-ticket quiz!</b><br><br>Three quick questions and I'll build your <b>traffic-ticket profile</b> — then a licensed attorney puts together a <b>personalized traffic-ticket plan</b> and reviews your ticket. No spam, no guesswork.<br><br><b>First: what kind of ticket did you get?</b>", function(){
    setChips(TRAFFIC_TICKETS.map(function(r){ return {label:r, value:r}; }));
  });
}
function trafficQuizStep(text){
  var t = text.trim(), d = step.data;
  if(step.i === 0){
    d.ticket = canonChoice(t, TRAFFIC_TICKETS); step.i = 1;
    say("Got it — <b>"+esc(d.ticket)+"</b>. 🚗<br><br><b>When</b> is your court date?", function(){
      setChips(TRAFFIC_TIMELINES.map(function(x){ return {label:x, value:x}; }));
    });
    return;
  }
  if(step.i === 1){
    d.timeline = canonChoice(t, TRAFFIC_TIMELINES); step.i = 2;
    say("Noted. 🚗<br><br><b>What's your name</b> for the traffic-ticket profile?", function(){ setChips([]); });
    return;
  }
  if(step.i === 2){
    var nm = t;
    if(nm.length < 2 || nm.length > 40){ say("And your <b>name</b> for the traffic-ticket profile?"); return; }
    d.name = nm; step.i = 3;
    say("Thanks, <b>"+esc(nm)+"</b>! And the best <b>number</b> to send your traffic-ticket plan to?", function(){ setChips([]); });
    return;
  }
  if(step.i === 3){
    if(digits(t).length < 7){ say("Hmm, that doesn't look like a complete number — mind double-checking it? <i>(digits only is fine)</i>"); return; }
    d.phone = t;
    finishTrafficQuiz();
    return;
  }
}
function finishTrafficQuiz(){
  var d = step.data;
  saveLead({ name:d.name, phone:d.phone, topic:"Traffic-ticket quiz — qualified lead",
    details:"Ticket "+d.ticket+" · Timeline "+d.timeline, source:"traffic quiz", kind:"traffic-quiz" });
  step = { flow:null, i:0, data:{} };
  sayMany([
    "✅ <b>Quiz complete!</b> 🚗<br><br>Here's your <b>traffic-ticket profile</b>:",
    "🚗 <b>Ticket:</b> "+esc(d.ticket)+"<br>🕐 <b>Timeline:</b> "+esc(d.timeline),
    "A licensed attorney will put together a <b>personalized traffic-ticket plan</b> and review your ticket — and give you an exact written quote at the consultation — when they call <b>"+esc(d.phone)+"</b>. The actual review happens on that call, nothing is pre-judged here.<br><br>That's the whole point — <b>every visitor becomes a consultation</b>, not a missed customer. Anything else I can help with? 🤔"
  ], function(){ setChips(defaultChips()); });
}

/* ============================================================
   FLOW 12 — 60-sec injury quiz (fleet eighth-quiz port, 2026-12-06)
   Mirrors FLOW 11 and the gym goal quiz (2026-11-23): what happened
   + what medical care the visitor already got — not another intake,
   Jordan builds an injury plan from the answers. Personal injury is
   the firm's headline practice area and no dedicated injury quiz
   existed yet — same relationship as the estate port vs the case
   quiz's estate option.
   TRIGGER ORDERING (the real-estate 'buy'/'buyer' hijack class,
   2026-10-20): the injury trigger sits FIRST in route(), before the
   traffic, estate, second-opinion, doc, fit, prep, and case-quiz
   triggers — 'injury quiz' contains the word-start keyword 'quiz', so
   the case trigger would hijack it otherwise, AND it contains
   'injur', so the injury info branch below would hijack it too, while
   bare 'quiz' still starts the case quiz, 'prep quiz'/'fit quiz'/
   'document quiz'/'second-opinion quiz'/'estate quiz'/'traffic quiz'
   still start theirs, and bare 'injury' / 'hurt' / 'crash' /
   'accident' / 'slip' / 'fall' / 'dog bite' / 'i was hurt in a car
   crash' still reach the injury info answer, and bare 'personal
   injury' (the practice-area chip value) still reaches injury info.
   ROUTER AUDIT 2026-12-06 (verified in code, node has() simulation):
   'injury'/'hurt'/'crash'/'accident'/'slip'/'fall'/'dog bite' match
   only the injury info branch below (and the booking matter matcher,
   flow-internal); no earlier router branch matches them, the injury
   trigger matches 'injury quiz' and 'personal injury quiz' but NOT
   bare 'injury'/'personal injury', and the Q1 chip labels probed
   standalone reach injury info while the Q2 labels reach the graceful
   fallback — 'urgent' is NOT a router keyword ('emergency' is), so
   "ER / urgent care visit" triggers nothing.
   HONESTY (hard rule, same as FLOWS 5–11): Jordan NEVER invents
   settlement amounts, case outcomes, fees, availability, or
   deadlines — the card promises only a personalized injury plan +
   an attorney review of the injury, with an exact written quote
   given AT THE CONSULTATION, confirmed on the attorney's call,
   with nothing pre-judged here.
   ============================================================ */
var INJURY_INCIDENTS = ["Car crash","Slip & fall","Dog bite","Hurt at work"];
var INJURY_CARE = ["ER / urgent care visit","Saw my own doctor","Not yet — planning to","Not sure yet"];
function startInjuryQuiz(){
  step = { flow:"injuryquiz", i:0, data:{} };
  say("🤕 <b>The 60-second injury quiz!</b><br><br>Three quick questions and I'll build your <b>injury profile</b> — then a licensed attorney puts together a <b>personalized injury plan</b> and reviews your injury. No spam, no guesswork.<br><br><b>First: what happened?</b>", function(){
    setChips(INJURY_INCIDENTS.map(function(r){ return {label:r, value:r}; }));
  });
}
function injuryQuizStep(text){
  var t = text.trim(), d = step.data;
  if(step.i === 0){
    d.incident = canonChoice(t, INJURY_INCIDENTS); step.i = 1;
    say("Got it — <b>"+esc(d.incident)+"</b>. 🤕<br><br><b>What medical care</b> have you had so far?", function(){
      setChips(INJURY_CARE.map(function(x){ return {label:x, value:x}; }));
    });
    return;
  }
  if(step.i === 1){
    d.care = canonChoice(t, INJURY_CARE); step.i = 2;
    say("Noted. 🤕<br><br><b>What's your name</b> for the injury profile?", function(){ setChips([]); });
    return;
  }
  if(step.i === 2){
    var nm = t;
    if(nm.length < 2 || nm.length > 40){ say("And your <b>name</b> for the injury profile?"); return; }
    d.name = nm; step.i = 3;
    say("Thanks, <b>"+esc(nm)+"</b>! And the best <b>number</b> to send your injury plan to?", function(){ setChips([]); });
    return;
  }
  if(step.i === 3){
    if(digits(t).length < 7){ say("Hmm, that doesn't look like a complete number — mind double-checking it? <i>(digits only is fine)</i>"); return; }
    d.phone = t;
    finishInjuryQuiz();
    return;
  }
}
function finishInjuryQuiz(){
  var d = step.data;
  saveLead({ name:d.name, phone:d.phone, topic:"Injury quiz — qualified lead",
    details:"Injury "+d.incident+" · Care "+d.care, source:"injury quiz", kind:"injury-quiz" });
  step = { flow:null, i:0, data:{} };
  sayMany([
    "✅ <b>Quiz complete!</b> 🤕<br><br>Here's your <b>injury profile</b>:",
    "🤕 <b>What happened:</b> "+esc(d.incident)+"<br>🏥 <b>Medical care:</b> "+esc(d.care),
    "A licensed attorney will put together a <b>personalized injury plan</b> and review your injury — and give you an exact written quote at the consultation — when they call <b>"+esc(d.phone)+"</b>. The actual review happens on that call, nothing is pre-judged here.<br><br>That's the whole point — <b>every visitor becomes a consultation</b>, not a missed customer. Anything else I can help with? 🤔"
  ], function(){ setChips(defaultChips()); });
}

/* ============================================================
   FLOW 13 — 60-sec bankruptcy quiz (fleet ninth-quiz port, 2026-12-11)
   Mirrors FLOW 12 and the gym goal quiz (2026-11-23): what kind of
   debt pressure the visitor is under + how soon they want a plan —
   not another intake, Jordan builds a bankruptcy plan from the
   answers.
   TRIGGER ORDERING (the real-estate 'buy'/'buyer' hijack class,
   2026-10-20): the bankruptcy trigger sits FIRST in route(), before
   the injury, traffic, estate, second-opinion, doc, fit, prep, and
   case-quiz triggers — 'bankruptcy quiz' contains the word-start
   keyword 'quiz', so the case trigger would hijack it otherwise,
   while bare 'quiz' still starts the case quiz, 'prep quiz'/'fit
   quiz'/'document quiz'/'second-opinion quiz'/'estate quiz'/
   'traffic quiz'/'injury quiz' still start theirs, and bare
   'bankruptcy' / 'debt' / 'garnishment' alone trigger nothing
   (they fall through to the graceful fallback as today — a plain
   "I am drowning in debt" text must NOT start the quiz).
   ROUTER AUDIT 2026-12-11 (candidates audited, verified in code):
   'custody quiz' REJECTED — 'in custody' is an emergency-branch
   keyword, 'custod' is a family-branch + booking-matcher keyword,
   and "Someone's in custody" is an after-hours chip (criminal vs
   child-custody blur). 'divorce quiz' REJECTED — 'divorce' is a
   family-branch + booking-matcher keyword and family law is already
   a case-quiz/booking matter. 'dui quiz' REJECTED — 'dui' drives
   the after-hours + DUI-info branches and DUI defense is a booking
   matter. 'probate quiz' REJECTED — 'probate' is an estate-branch
   keyword, a booking-matcher keyword, and already an estate-quiz
   Q1 chip ("Probate help"). 'bankruptcy'/'immigration'/
   'employment'/'landlord' all appear NOWHERE else in the file;
   bankruptcy chosen as the cleanest high-intent consumer topic.
   No router keyword matches 'bankruptcy'/'debt'/'garnishment',
   the trigger requires the 'bankruptcy quiz' words (NOT bare
   'bankruptcy'), and the Q1/Q2 chip labels probed standalone reach
   the graceful fallback — zero router keywords in any chip.
   HONESTY (hard rule, same as FLOWS 5–12): Jordan NEVER invents
   discharge outcomes, debts erased, fees, availability, or
   deadlines — the card promises only a personalized bankruptcy
   plan + an attorney review of the visitor's debt picture, with
   an exact written quote given AT THE CONSULTATION, confirmed on
   the attorney's call, with nothing pre-judged here.
   ============================================================ */
var BANKRUPTCY_PRESSURES = ["Credit cards maxed out","Wages being garnished","Behind on house payments","Lawsuit filed against me"];
var BANKRUPTCY_TIMELINES = ["Pressure is building now","This month","Next few months","Just exploring"];
function startBankruptcyQuiz(){
  step = { flow:"bankruptcyquiz", i:0, data:{} };
  say("💳 <b>The 60-second bankruptcy quiz!</b><br><br>Three quick questions and I'll build your <b>bankruptcy profile</b> — then a licensed attorney puts together a <b>personalized bankruptcy plan</b> and reviews your debt picture. No spam, no guesswork.<br><br><b>First: what kind of debt pressure are you under?</b>", function(){
    setChips(BANKRUPTCY_PRESSURES.map(function(r){ return {label:r, value:r}; }));
  });
}
function bankruptcyQuizStep(text){
  var t = text.trim(), d = step.data;
  if(step.i === 0){
    d.pressure = canonChoice(t, BANKRUPTCY_PRESSURES); step.i = 1;
    say("Got it — <b>"+esc(d.pressure)+"</b>. 💳<br><br><b>How soon</b> do you want a plan?", function(){
      setChips(BANKRUPTCY_TIMELINES.map(function(x){ return {label:x, value:x}; }));
    });
    return;
  }
  if(step.i === 1){
    d.timeline = canonChoice(t, BANKRUPTCY_TIMELINES); step.i = 2;
    say("Noted. 💳<br><br><b>What's your name</b> for the bankruptcy profile?", function(){ setChips([]); });
    return;
  }
  if(step.i === 2){
    var nm = t;
    if(nm.length < 2 || nm.length > 40){ say("And your <b>name</b> for the bankruptcy profile?"); return; }
    d.name = nm; step.i = 3;
    say("Thanks, <b>"+esc(nm)+"</b>! And the best <b>number</b> to send your bankruptcy plan to?", function(){ setChips([]); });
    return;
  }
  if(step.i === 3){
    if(digits(t).length < 7){ say("Hmm, that doesn't look like a complete number — mind double-checking it? <i>(digits only is fine)</i>"); return; }
    d.phone = t;
    finishBankruptcyQuiz();
    return;
  }
}
function finishBankruptcyQuiz(){
  var d = step.data;
  saveLead({ name:d.name, phone:d.phone, topic:"Bankruptcy quiz — qualified lead",
    details:"Pressure "+d.pressure+" · Timeline "+d.timeline, source:"bankruptcy quiz", kind:"bankruptcy-quiz" });
  step = { flow:null, i:0, data:{} };
  sayMany([
    "✅ <b>Quiz complete!</b> 💳<br><br>Here's your <b>bankruptcy profile</b>:",
    "💳 <b>Debt pressure:</b> "+esc(d.pressure)+"<br>🕐 <b>Timeline:</b> "+esc(d.timeline),
    "A licensed attorney will put together a <b>personalized bankruptcy plan</b> and review your debt picture — and give you an exact written quote at the consultation — when they call <b>"+esc(d.phone)+"</b>. The actual review happens on that call, nothing is pre-judged here.<br><br>That's the whole point — <b>every visitor becomes a consultation</b>, not a missed customer. Anything else I can help with? 🤔"
  ], function(){ setChips(defaultChips()); });
}

/* ============================================================
   FLOW 14 — 60-sec immigration quiz (fleet tenth-quiz port, 2026-12-16)
   Mirrors FLOW 13 and the gym goal quiz (2026-11-23): what kind of
   immigration help the visitor needs + where they are in the
   process — not another intake, Jordan builds an immigration plan
   from the answers.
   TRIGGER ORDERING (the real-estate 'buy'/'buyer' hijack class,
   2026-10-20): the immigration trigger sits FIRST in route(), before
   the bankruptcy, injury, traffic, estate, second-opinion, doc, fit,
   prep, and case-quiz triggers — 'immigration quiz' contains the
   word-start keyword 'quiz', so the case trigger would hijack it
   otherwise, while bare 'quiz' still starts the case quiz, 'prep
   quiz'/'fit quiz'/'document quiz'/'second-opinion quiz'/'estate
   quiz'/'traffic quiz'/'injury quiz'/'bankruptcy quiz' still start
   theirs, and bare 'immigration' / 'visa' / 'green card' alone
   trigger nothing (they fall through to the graceful fallback as
   today — a plain "I need a visa" text must NOT start the quiz).
   ROUTER AUDIT 2026-12-16 (candidates audited, verified in code):
   'contract quiz' REJECTED — "Contract or agreement" is already a
   document-quiz Q1 chip. 'business quiz' REJECTED — 'business' is
   generic page copy ("business day", "simulated business"), not a
   distinct matter. 'workers-comp quiz' REJECTED — blurs into the
   injury quiz's "Hurt at work" Q1 chip. 'immigration'/'employment'/
   'landlord'/'disability'/'tax'/'elder'/'adoption'/'mediation'/
   'arbitration' appear nowhere else in the file (immigration/
   employment/landlord only in the FLOW 13 audit comment);
   immigration chosen as the cleanest high-intent consumer topic,
   employment/landlord clean but lower-intent for this firm.
   No router keyword matches 'immigration'/'visa'/'green card', the
   trigger requires the 'immigration quiz' words (NOT bare
   'immigration'), and the Q1/Q2 chip labels probed standalone reach
   the graceful fallback — zero router keywords in any chip (note:
   'family' deliberately avoided in Q1 labels, it is a router
   keyword for the family-law branch).
   HONESTY (hard rule, same as FLOWS 5-13): Jordan NEVER invents
   approval outcomes, eligibility determinations, fees, guarantees,
   availability, or deadlines — the card promises only a
   personalized immigration plan + an attorney review of the
   visitor's situation, with an exact written quote given AT THE
   CONSULTATION, confirmed on the attorney's call, with nothing
   pre-judged here.
   ============================================================ */
var IMMIGRATION_NEEDS = ["Visa for a relative","Green card through marriage","Work visa sponsorship","Citizenship / naturalization"];
var IMMIGRATION_STAGES = ["Paperwork already filed","Starting from scratch","Renewal coming up","Just exploring"];
function startImmigrationQuiz(){
  step = { flow:"immigrationquiz", i:0, data:{} };
  say("🛂 <b>The 60-second immigration quiz!</b><br><br>Three quick questions and I'll build your <b>immigration profile</b> — then a licensed attorney puts together a <b>personalized immigration plan</b> and reviews your situation. No spam, no guesswork.<br><br><b>First: what kind of immigration help do you need?</b>", function(){
    setChips(IMMIGRATION_NEEDS.map(function(r){ return {label:r, value:r}; }));
  });
}
function immigrationQuizStep(text){
  var t = text.trim(), d = step.data;
  if(step.i === 0){
    d.need = canonChoice(t, IMMIGRATION_NEEDS); step.i = 1;
    say("Got it — <b>"+esc(d.need)+"</b>. 🛂<br><br><b>Where are you</b> in the process?", function(){
      setChips(IMMIGRATION_STAGES.map(function(x){ return {label:x, value:x}; }));
    });
    return;
  }
  if(step.i === 1){
    d.stage = canonChoice(t, IMMIGRATION_STAGES); step.i = 2;
    say("Noted. 🛂<br><br><b>What's your name</b> for the immigration profile?", function(){ setChips([]); });
    return;
  }
  if(step.i === 2){
    var nm = t;
    if(nm.length < 2 || nm.length > 40){ say("And your <b>name</b> for the immigration profile?"); return; }
    d.name = nm; step.i = 3;
    say("Thanks, <b>"+esc(nm)+"</b>! And the best <b>number</b> to send your immigration plan to?", function(){ setChips([]); });
    return;
  }
  if(step.i === 3){
    if(digits(t).length < 7){ say("Hmm, that doesn't look like a complete number — mind double-checking it? <i>(digits only is fine)</i>"); return; }
    d.phone = t;
    finishImmigrationQuiz();
    return;
  }
}
function finishImmigrationQuiz(){
  var d = step.data;
  saveLead({ name:d.name, phone:d.phone, topic:"Immigration quiz — qualified lead",
    details:"Need "+d.need+" · Stage "+d.stage, source:"immigration quiz", kind:"immigration-quiz" });
  step = { flow:null, i:0, data:{} };
  sayMany([
    "✅ <b>Quiz complete!</b> 🛂<br><br>Here's your <b>immigration profile</b>:",
    "🛂 <b>Need:</b> "+esc(d.need)+"<br>🕐 <b>Stage:</b> "+esc(d.stage),
    "A licensed attorney will put together a <b>personalized immigration plan</b> and review your situation — and give you an exact written quote at the consultation — when they call <b>"+esc(d.phone)+"</b>. The actual review happens on that call, nothing is pre-judged here.<br><br>That's the whole point — <b>every visitor becomes a consultation</b>, not a missed customer. Anything else I can help with? 🤔"
  ], function(){ setChips(defaultChips()); });
}

/* ============================================================
   FLOW 15 — 60-sec employment quiz (fleet eleventh-quiz port, 2026-12-21)
   Mirrors FLOW 14 and the gym goal quiz (2026-11-23): what kind of
   workplace problem the visitor has + where they are in the
   process — not another intake, Jordan builds an employment plan
   from the answers.
   TRIGGER ORDERING (the real-estate 'buy'/'buyer' hijack class,
   2026-10-20): the employment trigger sits FIRST in route(), before
   the immigration, bankruptcy, injury, traffic, estate,
   second-opinion, doc, fit, prep, and case-quiz triggers —
   'employment quiz' contains the word-start keyword 'quiz', so the
   case trigger would hijack it otherwise, while bare 'quiz' still
   starts the case quiz, 'prep quiz'/'fit quiz'/'document quiz'/
   'second-opinion quiz'/'estate quiz'/'traffic quiz'/'injury quiz'/
   'bankruptcy quiz'/'immigration quiz' still start theirs, and bare
   'employment' / 'fired' / 'wrongful termination' alone trigger
   nothing (they fall through to the graceful fallback as today — a
   plain "I was fired" text must NOT start the quiz).
   ROUTER AUDIT 2026-12-21 (candidates audited, verified in code):
   'employment'/'landlord'/'disability'/'tax'/'elder'/'adoption'/
   'mediation'/'arbitration' appear nowhere in widget.js/index.html
   outside the FLOW 13/14 audit comments — no router keyword, Q1/Q2
   chip, or booking matter matches any of them. Employment chosen
   as the highest-intent consumer topic (wrongful termination /
   unpaid pay / harassment / discrimination). Landlord rejected as
   lower-ticket tenant work; disability blurs into the injury
   quiz's medical-care angle; tax blurs into accountant work; elder
   blurs into the estate quiz; adoption blurs into the family-law
   booking matter; mediation/arbitration are processes, not
   consumer matters. Employment vs injury: Q1 deliberately avoids
   the injury quiz's "Hurt at work" phrasing and every injury
   router keyword ('injur'/'hurt'/'crash'/'accident'/'slip'/'fall'/
   'dog bite'), and avoids 'wages' (bankruptcy "Wages being
   garnished" chip) — "Missing paychecks" instead. No router
   keyword matches 'employment'/'fired'/'wrongful termination', the
   trigger requires the 'employment quiz' words (NOT bare
   'employment'), and the Q1/Q2 chip labels probed standalone reach
   the graceful fallback — zero router keywords in any chip.
   HONESTY (hard rule, same as FLOWS 5-14): Jordan NEVER invents
   reinstatement, settlement amounts, eligibility determinations,
   fees, guarantees, availability, or deadlines — the card promises
   only a personalized employment plan + an attorney review of the
   visitor's situation, with an exact written quote given AT THE
   CONSULTATION, confirmed on the attorney's call, with nothing
   pre-judged here.
   ============================================================ */
var EMPLOYMENT_ISSUES = ["Fired without warning","Missing paychecks","Workplace harassment","Discrimination concerns"];
var EMPLOYMENT_STAGES = ["Happened this week","Happened this month","Still in that job","Just exploring"];
function startEmploymentQuiz(){
  step = { flow:"employmentquiz", i:0, data:{} };
  say("💼 <b>The 60-second employment quiz!</b><br><br>Three quick questions and I'll build your <b>employment profile</b> — then a licensed attorney puts together a <b>personalized employment plan</b> and reviews your situation. No spam, no guesswork.<br><br><b>First: what kind of workplace problem are you facing?</b>", function(){
    setChips(EMPLOYMENT_ISSUES.map(function(r){ return {label:r, value:r}; }));
  });
}
function employmentQuizStep(text){
  var t = text.trim(), d = step.data;
  if(step.i === 0){
    d.issue = canonChoice(t, EMPLOYMENT_ISSUES); step.i = 1;
    say("Got it — <b>"+esc(d.issue)+"</b>. 💼<br><br><b>Where are you</b> in the process?", function(){
      setChips(EMPLOYMENT_STAGES.map(function(x){ return {label:x, value:x}; }));
    });
    return;
  }
  if(step.i === 1){
    d.stage = canonChoice(t, EMPLOYMENT_STAGES); step.i = 2;
    say("Noted. 💼<br><br><b>What's your name</b> for the employment profile?", function(){ setChips([]); });
    return;
  }
  if(step.i === 2){
    var nm = t;
    if(nm.length < 2 || nm.length > 40){ say("And your <b>name</b> for the employment profile?"); return; }
    d.name = nm; step.i = 3;
    say("Thanks, <b>"+esc(nm)+"</b>! And the best <b>number</b> to send your employment plan to?", function(){ setChips([]); });
    return;
  }
  if(step.i === 3){
    if(digits(t).length < 7){ say("Hmm, that doesn't look like a complete number — mind double-checking it? <i>(digits only is fine)</i>"); return; }
    d.phone = t;
    finishEmploymentQuiz();
    return;
  }
}
function finishEmploymentQuiz(){
  var d = step.data;
  saveLead({ name:d.name, phone:d.phone, topic:"Employment quiz — qualified lead",
    details:"Issue "+d.issue+" · Stage "+d.stage, source:"employment quiz", kind:"employment-quiz" });
  step = { flow:null, i:0, data:{} };
  sayMany([
    "✅ <b>Quiz complete!</b> 💼<br><br>Here's your <b>employment profile</b>:",
    "💼 <b>Issue:</b> "+esc(d.issue)+"<br>🕐 <b>Stage:</b> "+esc(d.stage),
    "A licensed attorney will put together a <b>personalized employment plan</b> and review your situation — and give you an exact written quote at the consultation — when they call <b>"+esc(d.phone)+"</b>. The actual review happens on that call, nothing is pre-judged here.<br><br>That's the whole point — <b>every visitor becomes a consultation</b>, not a missed customer. Anything else I can help with? 🤔"
  ], function(){ setChips(defaultChips()); });
}

/* ============================================================
   FLOW 16 — 60-sec adoption quiz (fleet twelfth-quiz port, 2026-12-26)
   Mirrors FLOW 15 and the gym accountability quiz (2026-12-25): what
   kind of adoption the visitor is considering + where they are in
   the process — not another intake, Jordan builds an adoption plan
   from the answers. Adoption sits inside the page's claimed Family
   Law practice area (index.html: divorce, custody, child support);
   framed ONLY as a general consultation / attorney review — no
   eligibility, approval, placement, or timeline is ever promised.
   TRIGGER ORDERING (the real-estate 'buy'/'buyer' hijack class,
   2026-10-20): the adoption trigger sits FIRST in route(), before
   the employment, immigration, bankruptcy, injury, traffic, estate,
   second-opinion, doc, fit, prep, and case-quiz triggers —
   'adoption quiz' contains the word-start keyword 'quiz', so the
   case trigger would hijack it otherwise, while bare 'quiz' still
   starts the case quiz, 'prep quiz'/'fit quiz'/'document quiz'/
   'second-opinion quiz'/'estate quiz'/'traffic quiz'/'injury quiz'/
   'bankruptcy quiz'/'immigration quiz'/'employment quiz' still
   start theirs, and bare 'adoption' / 'adopt' / 'adopting' alone
   trigger nothing (they fall through to the graceful fallback as
   today — a plain "I want to adopt" text must NOT start the quiz).
   ROUTER AUDIT 2026-12-26 (candidates re-audited, verified in
   code): 'landlord'/'disability'/'tax'/'elder'/'adoption'/
   'mediation'/'arbitration' appear nowhere in widget.js/index.html
   outside the FLOW 13/14/15 audit comments — no router keyword
   (147 has(t,...) keywords scanned), Q1/Q2 chip of the 11 existing
   quizzes, or booking matter (MATTERS + matter matcher) matches
   any of them; 'adoption quiz' matches only the word-start 'quiz'
   owned by the case quiz, ordered after. Adoption chosen as the
   highest-intent remaining consumer topic, grounded in the claimed
   Family Law practice area. Rejected: landlord (lower-ticket
   tenant work, unclaimed), disability (blurs into the injury
   quiz's medical-care angle, unclaimed), tax (accountant work,
   unclaimed), elder (blurs into the estate quiz), mediation /
   arbitration (processes, not consumer matters), guardianship
   (elder/estate blur, unclaimed), expungement (DUI/criminal blur,
   unclaimed), eviction (landlord-tenant, unclaimed), prenup
   (narrower, wedding-timing), paternity (custody/support router
   blur). Adoption vs family branch: Q1/Q2 labels deliberately
   avoid every router keyword — 'child'/'family'/'custod'/'support'/
   'divorce'/'consult'/'book'/'fee'/'call'/'attorney' — probed
   standalone they reach the graceful fallback.
   HONESTY (hard rule, same as FLOWS 5-15): Jordan NEVER invents
   eligibility, approval or placement outcomes, fees, guarantees,
   availability, or deadlines/timelines — the card promises only a
   personalized adoption plan + an attorney review of the visitor's
   situation, with an exact written quote given AT THE
   CONSULTATION, confirmed on the attorney's call, with nothing
   pre-judged here.
   ============================================================ */
var ADOPTION_PATHS = ["Adopting a newborn","Stepparent adoption","Relative adoption","Agency adoption"];
var ADOPTION_STAGES = ["Just starting out","Home study underway","Paperwork in progress","Just exploring"];
function startAdoptionQuiz(){
  step = { flow:"adoptionquiz", i:0, data:{} };
  say("👶 <b>The 60-second adoption quiz!</b><br><br>Three quick questions and I'll build your <b>adoption profile</b> — then a licensed attorney puts together a <b>personalized adoption plan</b> and reviews your situation. No spam, no guesswork.<br><br><b>First: what kind of adoption are you considering?</b>", function(){
    setChips(ADOPTION_PATHS.map(function(r){ return {label:r, value:r}; }));
  });
}
function adoptionQuizStep(text){
  var t = text.trim(), d = step.data;
  if(step.i === 0){
    d.path = canonChoice(t, ADOPTION_PATHS); step.i = 1;
    say("Got it — <b>"+esc(d.path)+"</b>. 👶<br><br><b>Where are you</b> in the process?", function(){
      setChips(ADOPTION_STAGES.map(function(x){ return {label:x, value:x}; }));
    });
    return;
  }
  if(step.i === 1){
    d.stage = canonChoice(t, ADOPTION_STAGES); step.i = 2;
    say("Noted. 👶<br><br><b>What's your name</b> for the adoption profile?", function(){ setChips([]); });
    return;
  }
  if(step.i === 2){
    var nm = t;
    if(nm.length < 2 || nm.length > 40){ say("And your <b>name</b> for the adoption profile?"); return; }
    d.name = nm; step.i = 3;
    say("Thanks, <b>"+esc(nm)+"</b>! And the best <b>number</b> to send your adoption plan to?", function(){ setChips([]); });
    return;
  }
  if(step.i === 3){
    if(digits(t).length < 7){ say("Hmm, that doesn't look like a complete number — mind double-checking it? <i>(digits only is fine)</i>"); return; }
    d.phone = t;
    finishAdoptionQuiz();
    return;
  }
}
function finishAdoptionQuiz(){
  var d = step.data;
  saveLead({ name:d.name, phone:d.phone, topic:"Adoption quiz — qualified lead",
    details:"Path "+d.path+" · Stage "+d.stage, source:"adoption quiz", kind:"adoption-quiz" });
  step = { flow:null, i:0, data:{} };
  sayMany([
    "✅ <b>Quiz complete!</b> 👶<br><br>Here's your <b>adoption profile</b>:",
    "👶 <b>Path:</b> "+esc(d.path)+"<br>🕐 <b>Stage:</b> "+esc(d.stage),
    "A licensed attorney will put together a <b>personalized adoption plan</b> and review your situation — and give you an exact written quote at the consultation — when they call <b>"+esc(d.phone)+"</b>. The actual review happens on that call, nothing is pre-judged here.<br><br>That's the whole point — <b>every visitor becomes a consultation</b>, not a missed customer. Anything else I can help with? 🤔"
  ], function(){ setChips(defaultChips()); });
}


/* ============================================================
   FLOW 17 — 60-sec separation quiz (fleet thirteenth-quiz port, 2026-12-31)
   Mirrors FLOW 16: where things stand right now + what matters most
   to sort first — not another intake, Jordan builds a separation
   plan from the answers. Separation sits inside the page's claimed
   Family Law practice area (index.html: divorce, custody, child
   support); framed ONLY as a general consultation / attorney
   review — no outcome, fee, availability, or deadline is promised.
   TRIGGER ORDERING (the real-estate 'buy'/'buyer' hijack class,
   2026-10-20): the separation trigger sits FIRST in route(), before
   the adoption, employment, immigration, bankruptcy, injury,
   traffic, estate, second-opinion, doc, fit, prep, and case-quiz
   triggers — 'separation quiz' contains the word-start keyword
   'quiz', so the case trigger would hijack it otherwise, while bare
   'quiz' still starts the case quiz, 'prep quiz'/'fit quiz'/
   'document quiz'/'second-opinion quiz'/'estate quiz'/'traffic
   quiz'/'injury quiz'/'bankruptcy quiz'/'immigration quiz'/
   'employment quiz'/'adoption quiz' still start theirs, and bare
   'separation' / 'separated' / 'legal separation' alone trigger
   nothing (they fall through to the graceful fallback as today — a
   plain "we are separated" text must NOT start the quiz).
   ROUTER AUDIT 2026-12-31 (candidates re-audited, verified in
   code): 'separation' appears NOWHERE in widget.js/index.html
   pre-port (grep-verified) — no router keyword (has(t,...) keywords
   scanned), Q1/Q2 chip of the 12 existing quizzes, or booking
   matter (MATTERS + matter matcher) matches it; 'separation quiz'
   matches only the word-start 'quiz' owned by the case quiz,
   ordered after. Separation chosen as the highest-intent remaining
   distinct matter, grounded in the claimed Family Law practice
   area. Rejected: settlement (injury-quiz stage blur, invites
   amount expectations), visitation / parenting / relocation /
   contempt (custody/support blur), protection order (unclaimed,
   urgency framing), annulment / prenup (narrower), inheritance /
   executor / beneficiary (estate/probate blur), maintenance
   (alimony blur), license suspension / probation / reckless
   (DUI/traffic blur or unclaimed criminal), whiplash / uninsured
   (injury subtype), landlord (lower-ticket, unclaimed), disability
   (injury blur), tax (accountant work), elder (estate blur),
   mediation / arbitration (processes, not consumer matters),
   guardianship (elder/estate blur), expungement (criminal blur),
   eviction (unclaimed), paternity (custody/support blur).
   Separation vs family branch: Q1/Q2 labels deliberately avoid
   every router keyword — 'child'/'family'/'custod'/'support'/
   'divorce'/'consult'/'book'/'fee'/'call'/'attorney' — probed
   standalone they reach the graceful fallback.
   HONESTY (hard rule, same as FLOWS 5-16): Jordan NEVER invents
   outcomes, fees, availability, or deadlines — the card promises
   only a personalized separation plan + an attorney review of the
   visitor's situation, with an exact written quote given AT THE
   CONSULTATION, confirmed on the attorney's call, with nothing
   pre-judged here.
   ============================================================ */
var SEPARATION_SITUATIONS = ["Living apart already","Planning a move-out","Spouse left recently","Still under one roof"];
var SEPARATION_PRIORITIES = ["Home and belongings","Money and bills","Time with the kids","Keeping things calm"];
function startSeparationQuiz(){
  step = { flow:"separationquiz", i:0, data:{} };
  say("🏠 <b>The 60-second separation quiz!</b><br><br>Three quick questions and I'll build your <b>separation profile</b> — then a licensed attorney puts together a <b>personalized separation plan</b> and reviews your situation. No spam, no guesswork.<br><br><b>First: where do things stand right now?</b>", function(){
    setChips(SEPARATION_SITUATIONS.map(function(r){ return {label:r, value:r}; }));
  });
}
function separationQuizStep(text){
  var t = text.trim(), d = step.data;
  if(step.i === 0){
    d.situation = canonChoice(t, SEPARATION_SITUATIONS); step.i = 1;
    say("Got it — <b>"+esc(d.situation)+"</b>. 🏠<br><br><b>What matters most</b> to sort first?", function(){
      setChips(SEPARATION_PRIORITIES.map(function(x){ return {label:x, value:x}; }));
    });
    return;
  }
  if(step.i === 1){
    d.priority = canonChoice(t, SEPARATION_PRIORITIES); step.i = 2;
    say("Noted. 🏠<br><br><b>What's your name</b> for the separation profile?", function(){ setChips([]); });
    return;
  }
  if(step.i === 2){
    var nm = t;
    if(nm.length < 2 || nm.length > 40){ say("And your <b>name</b> for the separation profile?"); return; }
    d.name = nm; step.i = 3;
    say("Thanks, <b>"+esc(nm)+"</b>! And the best <b>number</b> to send your separation plan to?", function(){ setChips([]); });
    return;
  }
  if(step.i === 3){
    if(digits(t).length < 7){ say("Hmm, that doesn't look like a complete number — mind double-checking it? <i>(digits only is fine)</i>"); return; }
    d.phone = t;
    finishSeparationQuiz();
    return;
  }
}
function finishSeparationQuiz(){
  var d = step.data;
  saveLead({ name:d.name, phone:d.phone, topic:"Separation quiz — qualified lead",
    details:"Situation "+d.situation+" · Priority "+d.priority, source:"separation quiz", kind:"separation-quiz" });
  step = { flow:null, i:0, data:{} };
  sayMany([
    "✅ <b>Quiz complete!</b> 🏠<br><br>Here's your <b>separation profile</b>:",
    "🏠 <b>Situation:</b> "+esc(d.situation)+"<br>🎯 <b>Priority:</b> "+esc(d.priority),
    "A licensed attorney will put together a <b>personalized separation plan</b> and review your situation — and give you an exact written quote at the consultation — when they call <b>"+esc(d.phone)+"</b>. The actual review happens on that call, nothing is pre-judged here.<br><br>That's the whole point — <b>every visitor becomes a consultation</b>, not a missed customer. Anything else I can help with? 🤔"
  ], function(){ setChips(defaultChips()); });
}

/* ============================================================
   router — word-start keyword matching (proven standard, 2026-10-03)
   ============================================================ */
function route(text){
  var t = text.toLowerCase();
  if(step.flow === "booking")    { bookingStep(text); return; }
  if(step.flow === "afterhours"){ afterHoursStep(text); return; }
  if(step.flow === "caseeval")  { evalStep(text); return; }
  if(step.flow === "review")    { reviewStep(parseInt(text,10) || 0); return; }
  if(step.flow === "casequiz")  { quizStep(text); return; }
  if(step.flow === "prepquiz")  { prepQuizStep(text); return; }
  if(step.flow === "fitquiz")   { fitQuizStep(text); return; }
  if(step.flow === "docquiz")   { docQuizStep(text); return; }
  if(step.flow === "secondopinionquiz") { secondOpinionQuizStep(text); return; }
  if(step.flow === "estatequiz") { estateQuizStep(text); return; }
  if(step.flow === "trafficquiz") { trafficQuizStep(text); return; }
  if(step.flow === "injuryquiz") { injuryQuizStep(text); return; }
  if(step.flow === "bankruptcyquiz") { bankruptcyQuizStep(text); return; }
  if(step.flow === "immigrationquiz") { immigrationQuizStep(text); return; }
  if(step.flow === "employmentquiz") { employmentQuizStep(text); return; }
  if(step.flow === "adoptionquiz") { adoptionQuizStep(text); return; }
  if(step.flow === "separationquiz") { separationQuizStep(text); return; }

  /* 60-sec separation quiz (fleet thirteenth-quiz port, 2026-12-31): MUST sit
     FIRST, before the adoption, employment, immigration, bankruptcy, injury,
     traffic, estate, second-opinion, doc, fit, prep, and case-quiz triggers —
     'separation quiz' contains the word-start keyword 'quiz', so the case
     trigger would hijack it otherwise (the real-estate 'buy'/'buyer' hijack
     class, 2026-10-20). The trigger requires the 'separation quiz' words, so
     bare 'quiz' still starts the case quiz, 'prep quiz'/'fit quiz'/'document
     quiz'/'second-opinion quiz'/'estate quiz'/'traffic quiz'/'injury quiz'/
     'bankruptcy quiz'/'immigration quiz'/'employment quiz'/'adoption quiz'
     still start theirs, and bare 'separation' / 'separated' / 'legal
     separation' alone trigger nothing (they fall through to the graceful
     fallback as today). */
  if(has(t,"separation quiz")){ startSeparationQuiz(); return; }

  /* 60-sec adoption quiz (fleet twelfth-quiz port, 2026-12-26): MUST sit
     FIRST, before the employment, immigration, bankruptcy, injury, traffic,
     estate, second-opinion, doc, fit, prep, and case-quiz triggers —
     'adoption quiz' contains the word-start keyword 'quiz', so the case
     trigger would hijack it otherwise (the real-estate 'buy'/'buyer' hijack
     class, 2026-10-20). The trigger requires the 'adoption quiz' words, so
     bare 'quiz' still starts the case quiz, 'prep quiz'/'fit quiz'/'document
     quiz'/'second-opinion quiz'/'estate quiz'/'traffic quiz'/'injury quiz'/
     'bankruptcy quiz'/'immigration quiz'/'employment quiz' still start
     theirs, and bare 'adoption' / 'adopt' / 'adopting' alone trigger nothing
     (they fall through to the graceful fallback as today). */
  if(has(t,"adoption quiz")){ startAdoptionQuiz(); return; }

  /* 60-sec employment quiz (fleet eleventh-quiz port, 2026-12-21): MUST sit
     FIRST, before the immigration, bankruptcy, injury, traffic, estate,
     second-opinion, doc, fit, prep, and case-quiz triggers — 'employment
     quiz' contains the word-start keyword 'quiz', so the case trigger would
     hijack it otherwise (the real-estate 'buy'/'buyer' hijack class,
     2026-10-20). The trigger requires the 'employment quiz' words, so bare
     'quiz' still starts the case quiz, 'prep quiz'/'fit quiz'/'document
     quiz'/'second-opinion quiz'/'estate quiz'/'traffic quiz'/'injury quiz'/
     'bankruptcy quiz'/'immigration quiz' still start theirs, and bare
     'employment' / 'fired' / 'wrongful termination' alone trigger nothing
     (they fall through to the graceful fallback as today). */
  if(has(t,"employment quiz")){ startEmploymentQuiz(); return; }

  /* 60-sec immigration quiz (fleet tenth-quiz port, 2026-12-16): MUST sit
     FIRST, before the bankruptcy, injury, traffic, estate, second-opinion,
     doc, fit, prep, and case-quiz triggers — 'immigration quiz' contains the
     word-start keyword 'quiz', so the case trigger would hijack it
     otherwise (the real-estate 'buy'/'buyer' hijack class, 2026-10-20).
     The trigger requires the 'immigration quiz' words, so bare 'quiz'
     still starts the case quiz, 'prep quiz'/'fit quiz'/'document quiz'/
     'second-opinion quiz'/'estate quiz'/'traffic quiz'/'injury quiz'/
     'bankruptcy quiz' still start theirs, and bare 'immigration' /
     'visa' / 'green card' alone trigger nothing (they fall through to
     the graceful fallback as today). */
  if(has(t,"immigration quiz")){ startImmigrationQuiz(); return; }

  /* 60-sec bankruptcy quiz (fleet ninth-quiz port, 2026-12-11): MUST sit
     FIRST, before the injury, traffic, estate, second-opinion, doc, fit,
     prep, and case-quiz triggers — 'bankruptcy quiz' contains the
     word-start keyword 'quiz', so the case trigger would hijack it
     otherwise (the real-estate 'buy'/'buyer' hijack class, 2026-10-20).
     The trigger requires the 'bankruptcy quiz' words, so bare 'quiz'
     still starts the case quiz, 'prep quiz'/'fit quiz'/'document quiz'/
     'second-opinion quiz'/'estate quiz'/'traffic quiz'/'injury quiz'
     still start theirs, and bare 'bankruptcy' / 'debt' / 'garnishment'
     alone trigger nothing (they fall through to the graceful fallback
     as today). */
  if(has(t,"bankruptcy quiz")){ startBankruptcyQuiz(); return; }

  /* 60-sec injury quiz (fleet eighth-quiz port, 2026-12-06): MUST sit
     FIRST, before the traffic, estate, second-opinion, doc, fit, prep, and
     case-quiz triggers — 'injury quiz' contains the word-start keyword
     'quiz', so the case trigger would hijack it otherwise, AND it contains
     'injur', so the injury info branch below would hijack it too (the
     real-estate 'buy'/'buyer' hijack class, 2026-10-20). The trigger
     requires the 'injury quiz' / 'personal injury quiz' words, so bare
     'quiz' still starts the case quiz, 'prep quiz'/'fit quiz'/'document
     quiz'/'second-opinion quiz'/'estate quiz'/'traffic quiz' still start
     theirs, and bare 'injury' / 'hurt' / 'crash' / 'accident' / 'slip' /
     'fall' / 'dog bite' / 'personal injury' still reach the injury info
     answer. */
  if(has(t,"injury quiz","personal injury quiz")){ startInjuryQuiz(); return; }

  /* 60-sec traffic-ticket quiz (fleet seventh-quiz port, 2026-11-30): MUST sit
     FIRST, before the estate, second-opinion, doc, fit, prep, and case-quiz
     triggers — 'traffic quiz' contains the word-start keyword 'quiz', so the
     case trigger would hijack it otherwise (the real-estate 'buy'/'buyer'
     hijack class, 2026-10-20). The trigger requires the 'traffic quiz' /
     'ticket quiz' / 'traffic-ticket quiz' words, so bare 'quiz' still starts
     the case quiz, 'prep quiz'/'fit quiz'/'document quiz'/'second-opinion
     quiz'/'estate quiz' still start theirs, and bare 'traffic' / 'ticket' /
     'speeding ticket' / 'i got a ticket' alone trigger nothing (they fall
     through to the graceful fallback as today). */
  if(has(t,"traffic quiz","ticket quiz","traffic-ticket quiz")){ startTrafficQuiz(); return; }

  /* 60-sec estate plan quiz (fleet sixth-quiz port, 2026-11-18): MUST sit
     BEFORE the second-opinion, doc, fit, prep, and case-quiz triggers
     (third, after the injury and traffic triggers above) — 'estate quiz' contains
     the word-start keyword 'quiz', so the case trigger would hijack it
     otherwise, AND it contains 'estate', so the estate info branch below
     would hijack it too (the real-estate 'buy'/'buyer' hijack class,
     2026-10-20). The trigger requires the 'estate quiz' / 'estate plan
     quiz' words, so bare 'quiz' still starts the case quiz, 'prep quiz'/
     'fit quiz'/'document quiz'/'second-opinion quiz' still start theirs,
     and bare 'estate' / 'estate planning' / 'probate' / 'trust' / 'wills'
     still reach the estate info answer — a plain "my will document" text
     must NOT start the quiz. */
  if(has(t,"estate quiz","estate plan quiz")){ startEstateQuiz(); return; }

  /* 60-sec second-opinion quiz (fleet fifth-quiz port, 2026-11-12): MUST sit
     FIRST, before the doc, fit, prep, and case-quiz triggers —
     'second-opinion quiz' contains the word-start keyword 'quiz', so the
     case trigger would hijack it otherwise (the real-estate 'buy'/'buyer'
     hijack class, 2026-10-20). The trigger requires the 'second-opinion
     quiz' / 'second opinion quiz' words, so bare 'quiz' still starts the
     case quiz, 'prep quiz'/'fit quiz'/'document quiz' still start theirs,
     and bare 'second opinion' / 'another lawyer' / 'other lawyer' alone
     trigger nothing (they fall through to the fallback / human branches
     as today). */
  if(has(t,"second-opinion quiz","second opinion quiz")){ startSecondOpinionQuiz(); return; }

  /* 60-sec document-check quiz (fleet fourth-quiz port, 2026-11-07): MUST sit
     FIRST, before the fit, prep, and case-quiz triggers — 'document quiz'
     contains the word-start keyword 'quiz', so the case trigger would
     hijack it otherwise (the real-estate 'buy'/'buyer' hijack class,
     2026-10-20). The doc trigger requires the 'quiz'/'document-check'
     words, so bare 'quiz' still starts the case quiz, 'prep quiz'/'fit
     quiz' still start theirs, and bare 'document' alone triggers nothing
     (it falls through to the estate/fallback branches as today — a plain
     "my will document" text must NOT start the quiz). */
  if(has(t,"document quiz","doc quiz","document-check","document check quiz")){ startDocQuiz(); return; }

  /* 60-sec consult-fit quiz (fleet third-quiz port, 2026-11-02): MUST sit
     BEFORE both the prep-quiz and case-quiz triggers — 'fit quiz' contains
     the word-start keyword 'quiz', so the case trigger would hijack it
     otherwise. The fit trigger requires the 'fit' word, so bare 'quiz'
     still starts the case quiz, bare 'prep quiz' still starts the prep
     quiz, and bare 'fit' alone triggers nothing. */
  if(has(t,"fit quiz","consult fit","consult-fit")){ startFitQuiz(); return; }

  /* 60-sec consult-prep quiz (fleet second-quiz port, 2026-10-27): MUST sit
     BEFORE the case-quiz trigger — 'prep quiz' contains the word-start
     keyword 'quiz', so the case trigger would hijack it otherwise. The prep
     trigger requires the 'prep' word, so bare 'quiz' still starts the case
     quiz and bare 'prep' alone triggers nothing. */
  if(has(t,"prep quiz","consult prep","consult-prep")){ startPrepQuiz(); return; }

  /* 60-sec case-match quiz (fleet lead-capture pilot, 2026-10-22): word-start
     keywords only — verified that NO legal router keyword starts with 'qui',
     so the quiz chip value 'quiz' can never be hijacked (the real-estate
     'buy'/'buyer' bug class, 2026-10-20, does not apply here). */
  if(has(t,"quiz","case quiz","case match","match quiz","intake quiz")){ startQuiz(); return; }

  /* urgent after-hours intake — "dui defense"-style info requests carve out to the DUI answer branch */
  if(has(t,"emergency","midnight","after hour","closed right now","11:47","arrested","in custody","jail","accident tonight","crash tonight") ||
     (has(t,"dui","dwi","drunk") && !has(t,"defense","lawyer","attorney","info","cost","fee","price"))){ startAfterHours(); return; }
  if(has(t,"do i have a case","case eval","evaluate","evaluation","intake")){ startEval(); return; }
  if(/book another/.test(t)){ startBooking(); return; }
  if(has(t,"book","consult","appoint","schedul","free consultation")){ startBooking(); return; }
  if(has(t,"review","rate us","stars","feedback")){ startReview(); return; }
  if(has(t,"injur","hurt","crash","accident","slip","fall","dog bite","contingency")){ say(injuryHtml(), function(){ setChips([{label:"Do I have a case?", value:"evaluate"},{label:"Free consultation", value:"book"}]); }); return; }
  if(has(t,"dui","dwi","drunk","driving under")){ say(duiHtml(), function(){ setChips([{label:"🚨 Flag as urgent", value:"emergency"},{label:"Free consultation", value:"book"}]); }); return; }
  if(has(t,"divorce","custod","family","child support","alimony")){ say(familyHtml(), function(){ setChips([{label:"Free consultation", value:"book"},{label:"Tell me more", value:"family law details"}]); }); return; }
  /* "will" only routes to estate with estate context — "I will call" must not land here */
  if(has(t,"trust","estate","probate","wills") || (hasWhole(t,"will") && has(t,"draft","sign","document","last","testament","plan","power"))){ say(estateHtml(), function(){ setChips([{label:"Free consultation", value:"book"}]); }); return; }
  if(has(t,"practice area","what do you handle") || t.trim() === "services"){ say(practiceHtml(), function(){ setChips([{label:"Personal injury",value:"personal injury"},{label:"DUI defense",value:"dui defense"},{label:"Family law",value:"family law"},{label:"Estate planning",value:"estate planning"}]); }); return; }
  if(has(t,"fee","cost","price","how much","pricing","contingency")){ say(feesHtml(), function(){ setChips([{label:"Do I have a case?", value:"evaluate"}]); }); return; }
  if(has(t,"hour","open","close") || (has(t,"when") && has(t,"open","close"))){ say(hoursHtml()); return; }
  if(has(t,"where","location","address","park","direction","office")){ say("You'll find us at <b>"+esc(ADDRESS)+"</b> 📍 — right in the heart of "+esc(CITY)+". Free parking validation for consultations. Prefer to start from your couch? The chat intake takes 2 minutes.<br><br>" + callLinkHtml() + " &mdash; we're happy to help anytime.", function(){ setChips([{label:"Free consultation", value:"book"}]); }); return; }
  if(has(t,"human","real person","attorney","speak","talk to someone","lawyer","call")){ say("You can reach a human anytime at " + callLinkHtml() + " 📞 — 24/7 urgent line. Or I can keep helping right here — what's going on?"); return; }
  if(has(t,"thank","thx")){ say("Anytime! 😊 Anything else — a free consultation, the case intake, or practice-area questions?"); return; }
  if(has(t,"bye","goodbye","good night")){ say("Take care — and remember, the consultation is always free. ⚖️ I'll be here whenever you need "+esc(BIZ)+"."); setChips([]); step={flow:null,i:0,data:{}}; return; }
  if(has(t,"hello","hey") || hasWhole(t,"hi") || t.trim() === "yo"){ say("Hey! 👋 What can I do for you — a free consultation, the 2-minute case intake, or practice-area questions?", function(){ setChips([{label:"Free consultation",value:"book"},{label:"Do I have a case?",value:"evaluate"},{label:"🚨 Urgent help",value:"emergency"}]); }); return; }

  /* graceful fallback */
  say("Hmm, I want to make sure I get this right — I'm best with <b>free consultations</b>, the <b>2-minute case intake</b>, <b>practice areas &amp; fees</b>, and <b>urgent after-hours help</b>. Which one is it? 🤔", function(){
    setChips(defaultChips());
  });
}

function userSays(text, silent){
  if(!silent) userRow(text);
  lastUserText = text;
  if(FAST){ route(text); return; }
  var t = 250 + Math.random()*300;
  setTimeout(function(){ route(text); }, t);
}

/* ---------- input wiring ---------- */
function sendInput(){ var v = inputEl.value.trim(); if(!v) return; inputEl.value = ""; userSays(v); }
sendBtn.addEventListener("click", sendInput);
inputEl.addEventListener("keydown", function(e){ if(e.key === "Enter") sendInput(); });

/* ---------- CTA buttons on the page ---------- */
document.querySelectorAll("[data-action]").forEach(function(el){
  el.addEventListener("click", function(e){
    e.preventDefault();
    var a = el.getAttribute("data-action");
    openPanel();
    if(a === "book") startBooking();
    else if(a === "evaluate") startEval();
    else if(a === "emergency") startAfterHours();
  });
});

/* ---------- captured-leads inbox toggle (prospect-visible "Saved to your dashboard") ---------- */
var idom = inboxDom();
if(idom){
  renderInbox();
  idom.toggle.addEventListener("click", function(){
    var isHidden = idom.panel.hasAttribute("hidden");
    if(isHidden){ idom.panel.removeAttribute("hidden"); renderInbox(); }
    else { idom.panel.setAttribute("hidden", ""); }
    idom.toggle.setAttribute("aria-expanded", isHidden ? "true" : "false");
  });
}

/* ---------- greeting ---------- */
function greet(){
  sayMany([
    "Hi there! ⚖️ I'm <b>"+esc(HOST)+"</b>, the client coordinator at <b>"+esc(BIZ)+"</b>.",
    "I can book your <b>free consultation</b>, run the 2-minute case intake, answer fee questions — and if it's midnight and urgent, I'm still here. 🚨<br><br>How can I help?"
  ], function(){
    setChips(defaultChips());
  });
  setTimeout(function(){ markUnread(); }, FAST ? 100 : 2500);
}
setTimeout(greet, FAST ? 50 : 900);

/* ---------- test hooks ---------- */
window.__maya = {
  open: openPanel, close: closePanel, say: userSays, send: userSays,
  state: function(){ return { step: step, leads: leads }; },
  saveLead: saveLead, renderInbox: renderInbox,
  getLeads: function(){ return leads; },
  clearLeads: function(){ leads = []; try{ localStorage.removeItem(LEAD_KEY); }catch(e){} renderInbox(); },
  leadKey: LEAD_KEY, host: HOST, biz: BIZ
};
window.__clearLeads = function(){ leads = []; try{ localStorage.removeItem(LEAD_KEY); }catch(e){} renderInbox(); };

})();

