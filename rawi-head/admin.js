/* لوحة إدارة «حكاية من قرية» — دخول باسم مستخدم وكلمة مرور، صلاحيات لكل قسم */
(function () {
  "use strict";
  var API = "https://script.google.com/macros/s/AKfycbwvHShezkRmThXHnJJZcP_3uMDtadOCyYVgFN8ZXjyuwdgcv3VhNsReuyv28Cd6MOOY/exec";
  var SITE = "../";
  var ACT_BASE = location.pathname.replace(/[^/]*$/, ""); // /rawi-head/

  var SECTIONS = {
    stories:    { label: "الحكايات" },
    gallery:    { label: "الصور" },
    activities: { label: "الأنشطة" },
    press:      { label: "الصحافة" },
    partners:   { label: "الشركاء" },
    team:       { label: "الفريق" },
    elders:     { label: "الشيوخ" },
    meta:       { label: "نصوص الموقع" },
    socials:    { label: "روابط التواصل" },
    users:      { label: "المستخدمون" }
  };

  var session = null; // {token, username, name, perms}
  var content = null;

  function $(s, r) { return (r || document).querySelector(s); }
  function el(tag, cls, html) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (html != null) e.innerHTML = html;
    return e;
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  // كل نداء بيرجع دايمًا {ok:...} — مفيش تعليق صامت: مهلة واضحة، ورسالة خطأ مفهومة
  function api(body) {
    var up = body && body.action === "uploadMedia";
    var ctl = (typeof AbortController !== "undefined") ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { try { ctl.abort(); } catch (e) {} }, up ? 120000 : 30000) : null;
    var opts = { method: "POST", headers: { "Content-Type": "text/plain" }, body: JSON.stringify(body) };
    if (ctl) opts.signal = ctl.signal;
    return fetch(API, opts).then(function (r) {
      return r.text().then(function (t) {
        if (timer) clearTimeout(timer);
        var out = null;
        try { out = JSON.parse(t); } catch (e) { out = null; }
        if (!out) return { ok: false, error: "رد غير متوقع من الخادم (كود " + r.status + ") — جرّب تاني" };
        return out;
      });
    }).catch(function (err) {
      if (timer) clearTimeout(timer);
      var aborted = err && (err.name === "AbortError" || String(err).indexOf("abort") !== -1);
      return { ok: false, error: aborted ? "انتهت مدة الانتظار — الملف كبير أو الشبكة بطيئة. جرّب تاني." : "مشكلة في الاتصال بالخادم — جرّب تاني." };
    });
  }
  function save() { if (session) sessionStorage.setItem("hk_admin", JSON.stringify(session)); }
  // سطر ACTT الثابت في بطاقات الدخول/التفعيل/كلمة المرور — بتوجيه المالك 00:28، غير قابل للتعديل من اللوحة
  function acttCredit() {
    return '<div class="actt-credit"><img src="../assets/img/actt-logo.webp" alt="شعار ACTT" loading="lazy"><span>تطوير بواسطة ACTT</span></div><div class="actt-secure">الاتصال مشفّر</div>';
  }
  var toastTimer = null;
  function showToast(ok, text, sticky) {
    var t = document.getElementById("hk-toast");
    if (!t) { t = document.createElement("div"); t.id = "hk-toast"; t.className = "toast"; document.body.appendChild(t); }
    t.className = "toast" + (ok === "busy" ? " busy" : ok ? "" : " err");
    t.textContent = text;
    void t.offsetWidth;
    t.classList.add("show");
    clearTimeout(toastTimer);
    if (!sticky) toastTimer = setTimeout(function () { t.classList.remove("show"); }, 3200);
  }
  // تعطيل كل أزرار الحفظ أثناء أي عملية حفظ حتى لا يضغط المستخدم مرتين
  var saveCount = 0;
  function setSaving(on) {
    saveCount = Math.max(0, saveCount + (on ? 1 : -1));
    var active = saveCount > 0;
    var btns = document.querySelectorAll(".save-bar");
    for (var i = 0; i < btns.length; i++) { btns[i].disabled = active; btns[i].classList.toggle("is-saving", active); }
  }
  /* ---------- أدوات مشتركة ---------- */
  // أرقام مصرية فقط: 010xxxxxxxx أو +20/0020/20 10xxxxxxxx — تُطبع بصيغة دولية بلا + لروابط واتساب
  function normalizeEgPhone(raw) {
    var d = String(raw || "").replace(/[^0-9]/g, "");
    if (d.indexOf("0020") === 0) d = d.slice(2);
    if (d.indexOf("20") === 0 && d.length === 12) d = d.slice(2);
    if (d.indexOf("0") === 0 && d.length === 11) d = d.slice(1);
    if (!/^1[0125][0-9]{8}$/.test(d)) return null;
    return "20" + d;
  }
  function isValidEmail(s) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s); }
  function buildWelcome(name, link) {
    return "أهلًا بك يا «" + name + "» في أسرة مبادرة «حكاية من قرية · صوت الماضي» 🌾\n" +
      "سعداء بانضمامك إلى فريق يحفظ حكايات أهلنا ويوصل أصواتهم للأجيال.\n" +
      "تم إنشاء حسابك في لوحة إدارة الموقع. لتفعيل حسابك واختيار كلمة مرورك بنفسك، افتح هذا الرابط خلال ٢٤ ساعة. الرابط خاص بك ويُستخدم مرة واحدة، فلا تشاركه مع أحد:\n" +
      link + "\nبانتظار إسهامك الطيب 🌿";
  }
  // نافذة تأكيد قبل أي حفظ: تعرض البيانات المدخلة كاملة ثم تحفظ بعد موافقته
  function confirmSave(title, rows, onOk) {
    var ov = el("div", "cf-overlay");
    var card = el("div", "cf-card");
    card.innerHTML = '<h3 class="sec-title">' + esc(title) + "</h3>";
    var tb = el("table", "cf-table");
    rows.forEach(function (r) {
      var tr = el("tr");
      var th = el("th"); th.textContent = r[0];
      var td = el("td"); td.textContent = r[1]; if (r[2]) td.dir = "ltr";
      tr.appendChild(th); tr.appendChild(td); tb.appendChild(tr);
    });
    card.appendChild(tb);
    var acts = el("div", "actions");
    var ok = el("button", null, "تأكيد الحفظ");
    var no = el("button", "ghost", "إلغاء");
    ok.onclick = function () { ok.disabled = true; if (ov.parentNode) document.body.removeChild(ov); onOk(); };
    no.onclick = function () { if (ov.parentNode) document.body.removeChild(ov); };
    acts.appendChild(ok); acts.appendChild(no);
    card.appendChild(acts);
    ov.appendChild(card);
    ov.addEventListener("click", function (e) { if (e.target === ov && ov.parentNode) document.body.removeChild(ov); });
    document.body.appendChild(ov);
  }
  // مسار عرض ملفات الموقع النسبية من داخل /rawi-head/
  function mediaUrl(u) {
    u = String(u || "");
    if (!u) return u;
    var m = u.match(/drive\.google\.com\/(?:uc\?[^"']*?\bid=|file\/d\/)([\w-]{10,})/);
    if (m) return "https://lh3.googleusercontent.com/d/" + m[1] + "=w1200";
    if (/^(https?:|data:|blob:)/i.test(u)) return u;
    return SITE + u.replace(/^\.\//, "");
  }

  /* ---------- تغييرات غير محفوظة: تنبيه واضح على زر الحفظ ---------- */
  var dirty = false;
  function markDirty() {
    dirty = true;
    var bs = document.querySelectorAll(".save-bar");
    for (var i = 0; i < bs.length; i++) { bs[i].classList.add("dirty"); bs[i].textContent = "حفظ القسم — فيه تغييرات لسه متحفظتش"; }
  }
  function clearDirty() {
    dirty = false;
    var bs = document.querySelectorAll(".save-bar");
    for (var i = 0; i < bs.length; i++) { bs[i].classList.remove("dirty"); bs[i].textContent = "حفظ القسم"; }
  }
  function leaveGuard() {
    if (!dirty) return true;
    return confirm("فيه تغييرات لسه متحفظتش — لو خرجت هتضيع. تكمل؟");
  }

  /* ---------- رفع ملف للخادم بمهلة ورسالة خطأ واضحة ---------- */
  function uploadToServer(file, section, onDone) {
    if (!file) { onDone({ ok: false, error: "مفيش ملف" }); return; }
    var rd = new FileReader();
    rd.onerror = function () { onDone({ ok: false, error: "مقدرناش نقرا الملف من الجهاز" }); };
    rd.onload = function () {
      var b64 = String(rd.result || "").split(",")[1] || "";
      if (!b64) { onDone({ ok: false, error: "الملف فاضي أو مش صورة صالحة" }); return; }
      api({ action: "uploadMedia", token: session.token, section: section, filename: file.name, mimeType: file.type || "application/octet-stream", base64: b64 })
        .then(function (res) {
          if (res && res.ok && res.url) onDone(res);
          else onDone({ ok: false, error: (res && res.error) || "فشل الرفع" });
        });
    };
    rd.readAsDataURL(file);
  }

  /* ---------- حقل صور متعددة: إضافة / استبدال / حذف ---------- */
  function galleryField(item, f, sec, redraw) {
    var wrap = el("div", "gal-field");
    wrap.appendChild(el("label", null, esc(f.label)));
    if (!Array.isArray(item[f.k])) item[f.k] = [];
    var list = item[f.k];
    var grid = el("div", "gal-grid");
    if (!list.length) grid.appendChild(el("p", "hint", "مفيش صور بعد — اضغط «+ إضافة صورة»."));
    list.forEach(function (src, i) {
      var cell = el("div", "gal-cell");
      var img = el("img", "gal-thumb"); img.src = mediaUrl(src); img.alt = "";
      cell.appendChild(img);
      var acts = el("div", "gal-acts");
      var file = el("input"); file.type = "file"; file.accept = "image/*"; file.style.display = "none";
      var rep = el("button", "small ghost", "استبدال"); rep.type = "button";
      var del = el("button", "small danger", "حذف"); del.type = "button";
      rep.onclick = function () { file.click(); };
      file.onchange = function () {
        if (!file.files[0]) return;
        rep.disabled = true; del.disabled = true; rep.textContent = "جارٍ الرفع…";
        uploadToServer(file.files[0], sec, function (res) {
          if (res.ok) { list[i] = res.url; item[f.k] = list; markDirty(); showToast(true, "تم استبدال الصورة ✓ اضغط «حفظ القسم» لاعتماده"); redraw(); }
          else { rep.disabled = false; del.disabled = false; rep.textContent = "استبدال"; showToast(false, res.error || "فشل الرفع"); }
        });
      };
      del.onclick = function () {
        if (!confirm("حذف الصورة دي؟")) return;
        list.splice(i, 1); item[f.k] = list; markDirty(); redraw();
      };
      acts.appendChild(file); acts.appendChild(rep); acts.appendChild(del);
      cell.appendChild(acts);
      grid.appendChild(cell);
    });
    var addRow = el("div", "file-row");
    var addFile = el("input"); addFile.type = "file"; addFile.accept = "image/*"; addFile.style.display = "none";
    var addBtn = el("button", "small ghost", "+ إضافة صورة"); addBtn.type = "button";
    addBtn.onclick = function () { addFile.click(); };
    addFile.onchange = function () {
      if (!addFile.files[0]) return;
      addBtn.disabled = true; addBtn.textContent = "جارٍ الرفع…";
      uploadToServer(addFile.files[0], sec, function (res) {
        addBtn.disabled = false; addBtn.textContent = "+ إضافة صورة";
        if (res.ok) { list.push(res.url); item[f.k] = list; markDirty(); showToast(true, "تمت إضافة الصورة ✓ اضغط «حفظ القسم» لاعتماده"); redraw(); }
        else showToast(false, res.error || "فشل الرفع");
      });
    };
    addRow.appendChild(addFile); addRow.appendChild(addBtn);
    wrap.appendChild(grid); wrap.appendChild(addRow);
    return wrap;
  }
  function load() {
    try { session = JSON.parse(sessionStorage.getItem("hk_admin") || "null"); } catch (e) { session = null; }
  }
  function clearSession() { session = null; sessionStorage.removeItem("hk_admin"); }
  function can(sec) { return session && (session.perms.indexOf("all") !== -1 || session.perms.indexOf(sec) !== -1); }

  /* ---------- واجهة الدخول ---------- */
  function renderLogin(errMsg) {
    var app = $("#app");
    app.innerHTML = "";
    var wrap = el("div", "center");
    var box = el("div", "card auth-box");
    box.innerHTML =
      '<h1>لوحة إدارة «حكاية من قرية»</h1>' +
      '<p class="sub">تسجيل الدخول للمشرفين</p>' +
      (errMsg ? '<div class="msg err">' + esc(errMsg) + "</div>" : "") +
      '<label>اسم المستخدم</label><input type="text" id="u" autocomplete="username">' +
      '<label>كلمة المرور</label><input type="password" id="p" autocomplete="current-password">' +
      '<div style="margin-top:16px"><button id="go" style="width:100%">دخول</button></div>' + acttCredit();
    wrap.appendChild(box);
    app.appendChild(wrap);
    function go() {
      var u = $("#u").value, p = $("#p").value;
      if (!u || !p) { renderLogin("أدخل اسم المستخدم وكلمة المرور"); return; }
      if (/\s/.test(u)) { renderLogin("اسم المستخدم لا يمكن أن يحتوي على مسافات"); return; }
      $("#go").disabled = true;
      api({ action: "login", username: u, password: p }).then(function (res) {
        if (!res.ok) { renderLogin(res.error || "تعذر الدخول"); return; }
        session = { token: res.token, username: res.username, name: res.name, perms: res.perms || [] };
        save();
        renderDash();
      }).catch(function () { renderLogin("مشكلة في الاتصال، حاول مرة أخرى"); });
    }
    $("#go").onclick = go;
    $("#p").addEventListener("keydown", function (e) { if (e.key === "Enter") go(); });
  }

  /* ---------- واجهة التفعيل (رابط الدعوة) ---------- */
  function renderActivate(token) {
    var app = $("#app");
    app.innerHTML = "";
    var wrap = el("div", "center");
    var box = el("div", "card auth-box");
    box.innerHTML =
      '<h1>تفعيل حسابك</h1>' +
      '<p class="sub">أهلاً بك في فريق «حكاية من قرية» — اختر كلمة مرورك (٨ أحرف على الأقل). لا تُرسل كلمة المرور لأي شخص.</p>' +
      '<div id="am"></div>' +
      '<label>كلمة المرور الجديدة</label><input type="password" id="p1" autocomplete="new-password">' +
      '<label>تأكيد كلمة المرور</label><input type="password" id="p2" autocomplete="new-password">' +
      '<div style="margin-top:16px"><button id="go" style="width:100%">تفعيل ودخول</button></div>' + acttCredit();
    wrap.appendChild(box);
    app.appendChild(wrap);
    $("#go").onclick = function () {
      var p1 = $("#p1").value, p2 = $("#p2").value, m = $("#am");
      if (p1.length < 8) { m.className = "msg err"; m.textContent = "كلمة المرور يجب أن تكون ٨ أحرف على الأقل"; return; }
      if (/\s/.test(p1)) { m.className = "msg err"; m.textContent = "كلمة المرور لا يمكن أن تحتوي على مسافات"; return; }
      if (p1 !== p2) { m.className = "msg err"; m.textContent = "كلمتا المرور غير متطابقتين"; return; }
      $("#go").disabled = true;
      api({ action: "activate", invite: token, password: p1 }).then(function (res) {
        if (!res.ok) { m.className = "msg err"; m.textContent = res.error || "تعذر التفعيل"; $("#go").disabled = false; return; }
        session = { token: res.token, username: res.username, name: res.name, perms: res.perms || [] };
        save();
        history.replaceState(null, "", ACT_BASE);
        renderDash();
      }).catch(function () { m.className = "msg err"; m.textContent = "مشكلة في الاتصال"; $("#go").disabled = false; });
    };
  }

  /* ---------- لوحة التحكم ---------- */
  function renderDash() {
    var app = $("#app");
    app.innerHTML = "";
    var top = el("div", "topbar");
    top.innerHTML =
      '<div><strong style="color:var(--green)">لوحة الإدارة</strong> ' +
      '<span class="who">— ' + esc(session.name || session.username) + '</span></div>' +
      '<div><a class="ghost" style="font-size:12.5px;text-decoration:none;border:1px solid var(--green);color:var(--green);border-radius:10px;padding:8px 14px" href="' + SITE + '" target="_blank">معاينة الموقع ↗</a> ' +
      '<button class="ghost small" id="pw">تغيير كلمة المرور</button> ' +
      '<button class="ghost small" id="out">تسجيل الخروج</button></div>';
    app.appendChild(top);
    $("#out").onclick = function () {
      api({ action: "logout", token: session.token }).finally(function () { clearSession(); renderLogin(); });
    };
    $("#pw").onclick = function () {
      var card = el("div", "card");
      card.innerHTML = '<h3 class="sec-title">تغيير كلمة المرور</h3><div class="msg" id="pwm" style="display:none"></div>' +
        '<label>كلمة المرور الحالية</label><input type="password" id="pw0" autocomplete="current-password">' +
        '<label>الجديدة (٨ أحرف على الأقل، بلا مسافات)</label><input type="password" id="pw1" autocomplete="new-password">' +
        '<label>تأكيد الجديدة</label><input type="password" id="pw2" autocomplete="new-password">' +
        '<div style="margin-top:14px"><button id="pwg">حفظ كلمة المرور</button> <button class="ghost small" id="pwx">إلغاء</button></div>' + acttCredit();
      body.prepend(card);
      $("#pwx").onclick = function () { card.remove(); };
      $("#pwg").onclick = function () {
        var mm = $("#pwm", card);
        var p0 = $("#pw0", card).value, p1 = $("#pw1", card).value, p2 = $("#pw2", card).value;
        function bad(t) { mm.style.display = "block"; mm.className = "msg err"; mm.textContent = t; }
        if (p1.length < 8) return bad("كلمة المرور الجديدة يجب أن تكون ٨ أحرف على الأقل");
        if (/\s/.test(p1)) return bad("كلمة المرور الجديدة لا يمكن أن تحتوي على مسافات");
        if (p1 !== p2) return bad("كلمتا المرور الجديدتان غير متطابقتين");
        $("#pwg", card).disabled = true;
        api({ action: "changePassword", token: session.token, oldPassword: p0, newPassword: p1 }).then(function (res) {
          $("#pwg", card).disabled = false;
          if (!res.ok) return bad(res.error || "تعذر التغيير");
          session.token = res.token; save(); // الجلسات الأخرى أُلغيت في الخادم
          mm.style.display = "block"; mm.className = "msg ok";
          mm.textContent = "تم تغيير كلمة المرور ✓ أُغلقت كل الجلسات الأخرى";
        }).catch(function () { $("#pwg", card).disabled = false; bad("مشكلة في الاتصال"); });
      };
    };

    var tabs = el("div", "tabs");
    var body = el("div");
    app.appendChild(tabs);
    app.appendChild(body);

    var allowed = Object.keys(SECTIONS).filter(function (s) { return can(s); });
    if (!allowed.length) { body.innerHTML = '<div class="msg err">لا تملك صلاحية أي قسم بعد. تواصل مع مدير المبادرة.</div>'; return; }

    var current = "home";
    var HOME_ICONS = { stories: "📖", gallery: "🖼️", activities: "📅", press: "📰", partners: "🤝", team: "👥", elders: "🎙️", meta: "✏️", users: "🔑", socials: "🔗" };
    function drawTabs() {
      tabs.innerHTML = "";
      var hb = el("button", current === "home" ? "on" : "", "الرئيسية");
      hb.onclick = function () { if (!leaveGuard()) return; current = "home"; drawTabs(); drawBody(); };
      tabs.appendChild(hb);
      allowed.forEach(function (s) {
        var b = el("button", s === current ? "on" : "", esc(SECTIONS[s].label));
        b.onclick = function () { if (!leaveGuard()) return; current = s; drawTabs(); drawBody(); };
        tabs.appendChild(b);
      });
    }
    function renderHome(root) {
      var box = el("div", "card");
      box.innerHTML = '<h3 class="sec-title">أهلاً ' + esc(session.name || session.username) + '</h3><p class="hint">اختر القسم الذي تريد إدارته — تبويبات الأقسام تبقى ظاهرة بالأعلى دائمًا.</p>';
      var grid = el("div", "home-grid");
      allowed.forEach(function (s) {
        var t = el("button", "home-tile", '<span class="home-ic">' + (HOME_ICONS[s] || "▦") + "</span><span>" + esc(SECTIONS[s].label) + "</span>");
        t.type = "button";
        t.onclick = function () { current = s; drawTabs(); drawBody(); };
        grid.appendChild(t);
      });
      box.appendChild(grid);
      root.innerHTML = "";
      root.appendChild(box);
    }
    function drawBody() {
      if (current === "home") return renderHome(body);
      body.innerHTML = '<div class="loading">جارٍ التحميل…</div>';
      if (current === "users") return renderUsers(body);
      loadContent().then(function () {
        if (!content) { body.innerHTML = '<div class="msg err">تعذر تحميل المحتوى</div>'; return; }
        renderSection(body, current);
      });
    }
    drawTabs();
    drawBody();
  }

  function loadContent() {
    if (content) return Promise.resolve();
    return api({ action: "getContent", token: session.token }).then(function (res) {
      if (res.ok) content = res.data;
      else if (/غير مصر/.test(res.error || "")) { clearSession(); renderLogin("انتهت الجلسة، سجّل الدخول من جديد"); }
    });
  }

  function saveSection(sec, keys, done) {
    var value = {};
    keys.forEach(function (k) { value[k] = content[k]; });
    setSaving(true);
    showToast("busy", "جارٍ الحفظ…", true);
    api({ action: "saveSection", token: session.token, section: sec, value: value }).then(function (res) {
      setSaving(false);
      if (res && res.ok) { try { localStorage.removeItem("hikaya_remote_cache"); } catch (e) {} }
      done(res);
    }).catch(function () { setSaving(false); done({ ok: false, error: "مشكلة في الاتصال" }); });
  }

  /* ---------- محرر عام للقوائم ---------- */
  // spec: {key, title(item), fields:[{k,label,type(text|textarea|url|date|number|media-img|media-audio|select),opts}]} 
  function listEditor(root, sec, spec, afterSave) {
    var list = content[spec.key] || [];
    var box = el("div", "card");
    box.innerHTML = '<h3 class="sec-title">' + esc(SECTIONS[sec].label) + '</h3><div class="msg" id="sm" style="display:none"></div>';
    var itemsBox = el("div");
    box.appendChild(itemsBox);

    function msg(ok, t) {
      var m = $("#sm", box); m.style.display = "block"; m.className = "msg " + (ok ? "ok" : "err"); m.textContent = t;
    }
    function persist(note) {
      confirmSave("مراجعة قبل الحفظ", [["القسم", SECTIONS[sec].label], ["عدد العناصر", String((content[spec.key] || []).length)]], function () {
        saveSection(sec, spec.saveKeys || [spec.key], function (res) {
          if (res.ok) { clearDirty(); showToast(true, "تم الحفظ ✓"); if (afterSave) afterSave(); }
          else showToast(false, res.error || "فشل الحفظ — لم تُحفظ التعديلات");
        });
      });
    }
    function draw() {
      itemsBox.innerHTML = "";
      if (!list.length) itemsBox.appendChild(el("p", "hint", "لا توجد عناصر بعد — أضف أول عنصر من الزر بالأسفل."));
      list.forEach(function (item, idx) {
        var it = el("div", "item");
        it.appendChild(el("h4", null, esc(spec.title(item, idx))));
        spec.fields.forEach(function (f) {
          if (f.type === "media-gallery") { it.appendChild(galleryField(item, f, sec, draw)); return; }
          var lab = el("label", null, esc(f.label));
          it.appendChild(lab);
          var inp;
          if (f.type === "checkbox") {
            inp = el("input"); inp.type = "checkbox";
            inp.checked = item[f.k] === true || item[f.k] === "true" || item[f.k] === 1;
            inp.onchange = function () { item[f.k] = inp.checked; };
            lab.appendChild(inp);
            return;
          }
          if (f.type === "textarea") inp = el("textarea");
          else if (f.type === "select") {
            inp = el("select");
            (f.opts || []).forEach(function (o) { var op = el("option", null, esc(o.label)); op.value = o.value; inp.appendChild(op); });
          } else inp = el("input");
          if (f.type !== "textarea" && f.type !== "select") inp.type = f.type === "media-img" || f.type === "media-audio" ? "text" : (f.type || "text");
          inp.value = item[f.k] == null ? "" : item[f.k];
          inp.dataset.k = f.k;
          inp.oninput = function () { item[f.k] = inp.value; };
          it.appendChild(inp);
          if (f.type === "media-img" || f.type === "media-audio") {
            var row = el("div", "file-row");
            var file = el("input"); file.type = "file"; file.style.display = "none";
            file.accept = f.type === "media-img" ? "image/*" : "audio/*";
            var pick = el("button", "small ghost pick-file", f.type === "media-img" ? "اختيار صورة من الجهاز" : "اختيار ملف صوتي");
            pick.type = "button";
            pick.onclick = function () { file.click(); };
            var fname = el("span", "hint fname", "");
            file.onchange = function () {
              if (!file.files[0]) return;
              fname.textContent = file.files[0].name;
              pick.disabled = true; pick.textContent = "جارٍ الرفع…";
              var pickLabel = f.type === "media-img" ? "اختيار صورة من الجهاز" : "اختيار ملف صوتي";
              uploadToServer(file.files[0], sec, function (res) {
                pick.disabled = false; pick.textContent = pickLabel;
                if (res.ok) {
                  inp.value = res.url; item[f.k] = res.url;
                  markDirty();
                  showToast(true, "تم رفع الملف ✓ اضغط «حفظ القسم» لاعتماده");
                  draw();
                } else showToast(false, res.error || "فشل الرفع");
              });
            };
            row.appendChild(file); row.appendChild(pick); row.appendChild(fname);
            it.appendChild(row);
            if (f.type === "media-img" && item[f.k] && !f.focus) {
              var im = el("img", "media-preview"); im.src = mediaUrl(item[f.k]); it.appendChild(im);
            }
            if (f.type === "media-img" && f.focus && item[f.k]) {
              var foc = item[f.k + "Focus"] || { x: 50, y: 22, z: 1 };
              item[f.k + "Focus"] = foc;
              var wrap = el("div", "focus-editor");
              wrap.innerHTML = '<div class="focus-frame"><img alt="معاينة الإطار"></div>' +
                '<label class="focus-zoom">تكبير <input type="range" min="1" max="3" step="0.05"></label>' +
                '<p class="hint">اسحب الصورة لضبط موضعها داخل الإطار الدائري كما ستظهر في الموقع، ثم احفظ القسم. ملف الصورة الأصلي لا يتغير.</p>';
              var fimg = wrap.querySelector("img");
              fimg.src = mediaUrl(item[f.k]); fimg.draggable = false;
              var slider = wrap.querySelector("input");
              var frame = wrap.querySelector(".focus-frame");
              function applyF() {
                fimg.style.objectPosition = foc.x + "% " + foc.y + "%";
                fimg.style.transform = "scale(" + foc.z + ")";
                fimg.style.transformOrigin = foc.x + "% " + foc.y + "%";
                slider.value = foc.z;
              }
              slider.oninput = function () { foc.z = +slider.value; applyF(); };
              var dragging = false, sx = 0, sy = 0, ox = 50, oy = 22;
              frame.addEventListener("pointerdown", function (e) {
                dragging = true; sx = e.clientX; sy = e.clientY; ox = foc.x; oy = foc.y;
                if (frame.setPointerCapture) frame.setPointerCapture(e.pointerId);
                e.preventDefault();
              });
              frame.addEventListener("pointermove", function (e) {
                if (!dragging) return;
                var r = frame.getBoundingClientRect();
                foc.x = Math.min(100, Math.max(0, ox - (e.clientX - sx) / r.width * 100));
                foc.y = Math.min(100, Math.max(0, oy - (e.clientY - sy) / r.height * 100));
                applyF();
              });
              frame.addEventListener("pointerup", function () { dragging = false; });
              applyF();
              it.appendChild(wrap);
            }
          }
        });
        var act = el("div", "actions");
        var del = el("button", "small danger", "حذف");
        del.onclick = function () {
          if (!confirm("حذف هذا العنصر نهائيًا؟")) return;
          list.splice(idx, 1);
          content[spec.key] = list;
          persist(); draw();
        };
        var upb = el("button", "small ghost", "↑");
        upb.onclick = function () { if (idx > 0) { list.splice(idx - 1, 0, list.splice(idx, 1)[0]); content[spec.key] = list; persist(); draw(); } };
        act.appendChild(del); act.appendChild(upb);
        it.appendChild(act);
        itemsBox.appendChild(it);
      });
      var add = el("button", "btn-add", "+ إضافة عنصر جديد");
      add.onclick = function () {
        var n = {};
        spec.fields.forEach(function (f) { n[f.k] = f.type === "number" ? (list.length + 1) : ""; });
        if (spec.blank) Object.assign(n, spec.blank());
        list.push(n);
        content[spec.key] = list;
        draw();
      };
      itemsBox.appendChild(add);
      var saveB = el("button", "save-bar", "حفظ القسم");
      saveB.onclick = function () { persist(); };
      box.appendChild(saveB);
    }
    draw();
    root.innerHTML = "";
    root.appendChild(box);
  }

  /* ---------- قسم «الصور»: صور المعرض + مجموعات الصور (الألبومات) ---------- */
  function renderGallery(root) {
    root.innerHTML = "";
    var photoHost = el("div");
    root.appendChild(photoHost);
    listEditor(photoHost, "gallery", {
      key: "gallery", saveKeys: ["gallery", "galleryGroups"],
      title: function (g) { return g.caption || "صورة"; },
      fields: [
        { k: "src", label: "الصورة", type: "media-img" },
        { k: "caption", label: "التعليق" }
      ]
    });
    root.appendChild(albumsEditor());
  }

  // مجموعات الصور الميدانية: عنوان + ملاحظة + صور (إضافة / استبدال / حذف)
  function albumsEditor() {
    var box = el("div", "card");
    box.innerHTML = '<h3 class="sec-title">مجموعات الصور (الألبومات)</h3>' +
      '<p class="hint">المجموعة تظهر في الموقع لما يكون فيها صور. الصور هنا بتيجي تحت صور المعرض فوق.</p>';
    var groups = content.galleryGroups || (content.galleryGroups = []);
    var itemsBox = el("div");
    box.appendChild(itemsBox);
    function persistAlbums() {
      confirmSave("مراجعة قبل الحفظ", [["القسم", "مجموعات الصور"], ["عدد المجموعات", String(groups.length)]], function () {
        saveSection("gallery", ["gallery", "galleryGroups"], function (res) {
          if (res.ok) { clearDirty(); showToast(true, "تم الحفظ ✓"); }
          else showToast(false, res.error || "فشل الحفظ — لم تُحفظ التعديلات");
        });
      });
    }
    function drawGroups() {
      itemsBox.innerHTML = "";
      if (!groups.length) itemsBox.appendChild(el("p", "hint", "مفيش مجموعات بعد — أضف أول مجموعة من الزر تحت."));
      groups.forEach(function (g, gi) {
        var it = el("div", "item");
        it.appendChild(el("h4", null, esc(g.title || "مجموعة بدون عنوان")));
        it.appendChild(el("label", null, "عنوان المجموعة"));
        var t = el("input"); t.type = "text"; t.value = g.title || "";
        t.oninput = function () { g.title = t.value; markDirty(); };
        it.appendChild(t);
        it.appendChild(el("label", null, "ملاحظة تحت العنوان (اختياري)"));
        var n = el("input"); n.type = "text"; n.value = g.note || "";
        n.oninput = function () { g.note = n.value; markDirty(); };
        it.appendChild(n);
        it.appendChild(galleryField(g, { k: "images", label: "صور المجموعة" }, "gallery", drawGroups));
        var acts = el("div", "actions");
        var del = el("button", "small danger", "حذف المجموعة");
        del.onclick = function () {
          if (!confirm("حذف المجموعة بصورها؟")) return;
          groups.splice(gi, 1); content.galleryGroups = groups; markDirty(); drawGroups();
        };
        acts.appendChild(del);
        it.appendChild(acts);
        itemsBox.appendChild(it);
      });
    }
    var add = el("button", "btn-add", "+ إضافة مجموعة");
    add.onclick = function () {
      groups.push({ id: "gg-" + Date.now(), title: "", note: "", images: [] });
      content.galleryGroups = groups; markDirty(); drawGroups();
    };
    itemsBox.appendChild(add);
    var saveB = el("button", "save-bar", "حفظ القسم");
    saveB.onclick = persistAlbums;
    box.appendChild(saveB);
    drawGroups();
    return box;
  }

  /* ---------- الأقسام ---------- */
  function renderSection(root, sec) {
    if (sec === "stories") return listEditor(root, sec, {
      key: "stories",
      title: function (s) { return s.title || "حكاية بدون عنوان"; },
      fields: [
        { k: "id", label: "الرقم", type: "number" },
        { k: "title", label: "العنوان" },
        { k: "desc", label: "الوصف المختصر" },
        { k: "cover", label: "الغلاف", type: "media-img" },
        { k: "audio", label: "الصوت", type: "media-audio" },
        { k: "text", label: "النص الكامل", type: "textarea" }
      ]
    });
    if (sec === "gallery") return renderGallery(root);
    if (sec === "activities") return listEditor(root, sec, {
      key: "activities",
      title: function (a) { return a.title || "نشاط"; },
      fields: [
        { k: "id", label: "المعرف" },
        { k: "title", label: "العنوان" },
        { k: "desc", label: "الوصف", type: "textarea" },
        { k: "place", label: "المكان" },
        { k: "date", label: "التاريخ" },
        { k: "images", label: "صور النشاط (تظهر في الموقع)", type: "media-gallery" }
      ]
    });
    if (sec === "press") return listEditor(root, sec, {
      key: "press", saveKeys: ["press", "pressCategories"],
      title: function (p) { return p.title || "تغطية"; },
      fields: [
        { k: "id", label: "المعرف" },
        { k: "category", label: "التصنيف", type: "select", opts: (content.pressCategories || []).map(function (c) { return { value: c.id, label: c.label }; }) },
        { k: "outlet", label: "الجهة" },
        { k: "title", label: "العنوان" },
        { k: "date", label: "التاريخ" },
        { k: "url", label: "الرابط", type: "url" },
        { k: "text", label: "النص", type: "textarea" },
        { k: "image", label: "صورة", type: "media-img" }
      ],
      blank: function () { return { id: "pr-" + Date.now(), photos: [] }; }
    });
    if (sec === "partners") {
      (content.partners || []).forEach(function (p) {
        if (p.showHeader === undefined && p.showFooter === undefined && p.showPage === undefined) {
          p.showHeader = (p.id === "p1" || p.id === "p2");
          p.showFooter = false;
          p.showPage = true;
        }
      });
      return listEditor(root, sec, {
      key: "partners",
      title: function (p) { return p.name || "شريك"; },
      fields: [
        { k: "id", label: "المعرف" },
        { k: "name", label: "الاسم" },
        { k: "logo", label: "الشعار", type: "media-img" },
        { k: "postUrl", label: "الموقع الرسمي (إن وُجد)", type: "url" },
        { k: "facebook", label: "صفحة فيسبوك (اختياري)", type: "url" },
        { k: "note", label: "ملاحظة" },
        { k: "badge", label: "نوع الشراكة (اختياري — شارة صغيرة على البطاقة، مثل: الشريك التقني أو شريك داعم)" },
        { k: "showHeader", label: " يظهر في الترويسة العلوية ", type: "checkbox" },
        { k: "showFooter", label: " يظهر في التذييل ", type: "checkbox" },
        { k: "showPage", label: " يظهر في صفحة الشركاء ", type: "checkbox" }
      ],
      blank: function () { return { id: "p" + Date.now(), showHeader: false, showFooter: false, showPage: true }; }
      });
    }
    if (sec === "socials") return listEditor(root, sec, {
      key: "socials",
      title: function (s) { return s.label || "رابط"; },
      fields: [
        { k: "id", label: "المعرف" },
        { k: "label", label: "الاسم (مثال: صفحة المبادرة على فيسبوك)" },
        { k: "url", label: "الرابط", type: "url" },
        { k: "kind", label: "المنصة", type: "select", opts: [
          { value: "facebook", label: "فيسبوك" },
          { value: "whatsapp", label: "واتساب" },
          { value: "instagram", label: "إنستجرام" },
          { value: "youtube", label: "يوتيوب" },
          { value: "tiktok", label: "تيك توك" },
          { value: "telegram", label: "تيليجرام" },
          { value: "x", label: "إكس (تويتر)" },
          { value: "site", label: "موقع أو رابط آخر" }
        ] }
      ],
      blank: function () { return { id: "s" + Date.now(), kind: "facebook", label: "", url: "" }; }
    });
    if (sec === "team") return listEditor(root, sec, {
      key: "team",
      title: function (m) { return m.name || "عضو"; },
      fields: [
        { k: "id", label: "المعرف" },
        { k: "name", label: "الاسم" },
        { k: "role", label: "الدور" },
        { k: "photo", label: "الصورة", type: "media-img", focus: true },
        { k: "facebook", label: "فيسبوك", type: "url" },
        { k: "phone", label: "الهاتف", type: "tel" }
      ],
      blank: function () { return { id: "t" + Date.now() }; }
    });
    if (sec === "elders") {
      var em = content.eldersMessages || { title: "", intro: "", items: [] };
      return listEditor(root, sec, {
        key: "eldersMessages", saveKeys: ["eldersMessages"],
        title: function (m) { return m.name || "رسالة"; },
        fields: [
          { k: "id", label: "المعرف" },
          { k: "name", label: "اسم المتحدث" },
          { k: "text", label: "نص الرسالة", type: "textarea" },
          { k: "portrait", label: "الصورة", type: "media-img", focus: true },
          { k: "audio", label: "الصوت", type: "media-audio" },
          { k: "placeholder", label: "الحالة (معتمد = يظهر في الموقع، مؤقت = مخفي)", type: "select", opts: [
            { value: "true", label: "مؤقت — مخفي بانتظار الاعتماد" },
            { value: "", label: "معتمد — يظهر في الموقع" }
          ] }
        ],
        blank: function () { return { id: "em-" + Date.now(), placeholder: "true" }; }
      });
    }
    if (sec === "meta") return renderMeta(root);
  }

  // elders editor edits content.eldersMessages.items — patch listEditor to handle nested key
  var origListEditor = listEditor;
  listEditor = function (root, sec, spec, afterSave) {
    if (spec.key === "eldersMessages") {
      var em = content.eldersMessages || (content.eldersMessages = { title: "", intro: "", items: [] });
      // وحّد قيمة الحالة: true المنطقية و"1" و"true" كلها تعني «مؤقت»، وغير ذلك «معتمد»
      em.items.forEach(function (m) { m.placeholder = (m.placeholder === true || m.placeholder === "true" || m.placeholder === "1") ? "true" : ""; });
      var sub = Object.assign({}, spec, { key: "items", saveKeys: ["eldersMessages"] });
      var proxyRoot = el("div");
      var head = el("div", "card");
      head.innerHTML = '<h3 class="sec-title">إعدادات القسم</h3><label>عنوان القسم</label>';
      var t = el("input"); t.type = "text"; t.value = em.title || "";
      t.oninput = function () { em.title = t.value; };
      var l2 = el("label", null, "النص التمهيدي");
      var ta = el("textarea"); ta.value = em.intro || "";
      ta.oninput = function () { em.intro = ta.value; };
      head.appendChild(t); head.appendChild(l2); head.appendChild(ta);
      head.appendChild(el("p", "hint", "تُحفظ هذه الإعدادات مع زر «حفظ القسم» أسفل الصفحة."));
      root.innerHTML = ""; root.appendChild(head); root.appendChild(proxyRoot);
      // edit items via a temporary holder
      var holder = { items: em.items };
      Object.defineProperty(content, "items", { get: function () { return em.items; }, set: function (v) { em.items = v; }, configurable: true });
      return origListEditor(proxyRoot, sec, sub, afterSave);
    }
    return origListEditor(root, sec, spec, afterSave);
  };

  function renderMeta(root) {
    var m = content.meta || {};
    var box = el("div", "card");
    box.innerHTML = '<h3 class="sec-title">نصوص الموقع</h3><div class="msg" id="sm" style="display:none"></div>';
    var fields = [
      ["name", "اسم المبادرة"], ["tagline", "الشعار المختصر"], ["motto", "الجملة الختامية"],
      ["description", "الوصف (SEO)"], ["heroEyebrow", "سطر فوق العنوان"], ["heroTitle", "عنوان البطل"],
      ["heroText", "نص البطل"], ["aboutText1", "عن المبادرة ١"], ["aboutText2", "عن المبادرة ٢"],
      ["aboutTagline", "جملة عن المبادرة"], ["sectionLabel_elders", "اسم قسم الشيوخ في القوائم والبلاطات"],
      ["footerCredit", "سطر حقوق إضافي (اختياري)"]
    ];
    fields.forEach(function (f) {
      box.appendChild(el("label", null, esc(f[1])));
      var inp = /Text|heroText|description/.test(f[0]) ? el("textarea") : el("input");
      if (inp.tagName === "INPUT") inp.type = "text";
      inp.value = m[f[0]] || "";
      inp.dataset.k = f[0];
      inp.oninput = function () { content.meta[f[0]] = inp.value; };
      box.appendChild(inp);
    });
    box.appendChild(el("h3", "sec-title", "أقسام الموقع الظاهرة"));
    var sv = content.sectionVisibility || {};
    var grid = el("div", "perm-grid");
    ["hero", "elders", "stories", "visuals", "activities", "initiative", "press", "partners", "team"].forEach(function (k) {
      var lab = el("label");
      var cb = el("input"); cb.type = "checkbox"; cb.checked = sv[k] !== false;
      cb.onchange = function () { content.sectionVisibility[k] = cb.checked; };
      lab.appendChild(cb); lab.appendChild(document.createTextNode(k));
      grid.appendChild(lab);
    });
    box.appendChild(grid);
    var b = el("button", "save-bar", "حفظ");
    b.onclick = function () {
      var svNow = content.sectionVisibility || {};
      var visible = Object.keys(svNow).filter(function (k) { return svNow[k] !== false; }).length;
      confirmSave("مراجعة قبل الحفظ", [
        ["القسم", "نصوص الموقع"],
        ["اسم الموقع", (content.meta && content.meta.name) || "—"],
        ["السطر التعريفي", (content.meta && content.meta.tagline) || "—"],
        ["عدد الأقسام الظاهرة", String(visible)]
      ], function () {
        saveSection("meta", ["meta", "sectionVisibility", "logos", "heroImage"], function (res) {
          if (res.ok) { clearDirty(); showToast(true, "تم الحفظ ✓"); }
          else showToast(false, res.error || "فشل الحفظ — لم تُحفظ التعديلات");
        });
      });
    };
    box.appendChild(b);
    root.innerHTML = "";
    root.appendChild(box);
  }

  /* ---------- المستخدمون ---------- */
  // نتيجة إنشاء دعوة: الرابط + أزرار النسخ/واتساب/البريد + تنبيه واضح (الإرسال يدوي دائمًا)
  function inviteDone(res, box, msg) {
    var link = location.origin + ACT_BASE + "#/activate/" + res.invite;
    var welcome = buildWelcome(res.name || res.username, link);
    var wa = res.phone ? "https://wa.me/" + String(res.phone).replace(/[^0-9]/g, "") + "?text=" + encodeURIComponent(welcome) : "";
    var mailTo = res.email ? "mailto:" + res.email + "?subject=" + encodeURIComponent("دعوة للانضمام إلى لوحة إدارة «حكاية من قرية»") + "&body=" + encodeURIComponent(welcome) : "";
    msg(true,
      "تم إنشاء الدعوة ✓ (أُبطل أي رابط سابق لهذا المستخدم)<br>رابط التفعيل (يظهر هنا فقط):<br><code style=\"font-size:11px;direction:ltr;display:block;word-break:break-all\">" + esc(link) + "</code>" +
      '<div class="actions"><button class="small" id="cp">نسخ الرابط</button>' +
      (wa ? ' <a class="wa" href="' + esc(wa) + '" target="_blank" rel="noopener">فتح واتساب مع الرسالة</a>' : "") +
      (mailTo ? ' <a class="wa mail" href="' + esc(mailTo) + '">فتح البريد مع الرسالة</a>' : "") + "</div>" +
      '<p class="hint">الإرسال يدوي منك وحدك: اختر واتساب أو البريد فتُفتح الرسالة جاهزة وترسلها بنفسك — لا يُرسل الموقع شيئًا تلقائيًا.</p>');
    $("#cp", box).onclick = function () { navigator.clipboard.writeText(link); $("#cp", box).textContent = "تم النسخ ✓"; };
    showToast(true, "تم إنشاء رابط تفعيل جديد ✓");
    var um = $("#um", box); if (um) um.scrollIntoView({ block: "start", behavior: "smooth" });
    return { link: link, wa: wa };
  }
  function renderUsers(root) {
    var box = el("div", "card");
    box.innerHTML = '<h3 class="sec-title">المستخدمون والدعوات</h3><div class="msg" id="um" style="display:none"></div>';
    root.innerHTML = "";
    root.appendChild(box);
    function msg(ok, t) { var m = $("#um", box); m.style.display = "block"; m.className = "msg " + (ok ? "ok" : "err"); m.innerHTML = t; }

    // إنشاء دعوة
    var cr = el("div", "item");
    cr.innerHTML = "<h4>دعوة مستخدم جديد</h4>";
    cr.appendChild(el("label", null, "اسم المستخدم (لاتيني، للدخول)"));
    var un = el("input"); un.type = "text"; un.dir = "ltr"; cr.appendChild(un);
    cr.appendChild(el("label", null, "الاسم الظاهر"));
    var nm = el("input"); nm.type = "text"; cr.appendChild(nm);
    cr.appendChild(el("label", null, "رقم الهاتف (واتساب — مصري فقط: 010xxxxxxxx أو ‎+2010xxxxxxxx)"));
    var ph = el("input"); ph.type = "tel"; ph.dir = "ltr"; cr.appendChild(ph);
    cr.appendChild(el("label", null, "البريد الإلكتروني (اختياري — أي مزود، لتسجيله وإرسال الدعوة بريديًا)"));
    var em = el("input"); em.type = "email"; em.dir = "ltr"; cr.appendChild(em);
    cr.appendChild(el("label", null, "الأقسام المسموحة"));
    var pg = el("div", "perm-grid");
    Object.keys(SECTIONS).forEach(function (s) {
      var lab = el("label");
      var cb = el("input"); cb.type = "checkbox"; cb.value = s;
      lab.appendChild(cb); lab.appendChild(document.createTextNode(SECTIONS[s].label));
      pg.appendChild(lab);
    });
    cr.appendChild(pg);
    cr.appendChild(el("p", "hint", "صلاحية «المستخدمون» تتيح إدارة الدعوات والمستخدمين — امنحها فقط لمن تثق به ثقة كاملة."));
    var mk = el("button", null, "إنشاء رابط تفعيل (٢٤ ساعة)");
    mk.onclick = function () {
      var perms = [...pg.querySelectorAll("input:checked")].map(function (c) { return c.value; });
      if (!un.value || !perms.length) { msg(false, "أدخل اسم المستخدم واختر قسمًا واحدًا على الأقل"); return; }
      if (/\s/.test(un.value)) { msg(false, "اسم المستخدم لا يمكن أن يحتوي على مسافات — اكتبه حروفًا لاتينية بلا فراغات"); return; }
      var phoneNorm = "";
      if (ph.value.trim()) {
        phoneNorm = normalizeEgPhone(ph.value);
        if (!phoneNorm) { msg(false, "رقم غير مقبول — يُقبل رقم مصري فقط مثل 010xxxxxxxx أو ‎+2010xxxxxxxx"); return; }
      }
      var mail = em.value.trim().toLowerCase();
      if (mail && !isValidEmail(mail)) { msg(false, "صيغة البريد الإلكتروني غير صحيحة — راجع العنوان وحاول مجددًا"); return; }
      confirmSave("مراجعة بيانات الدعوة قبل الحفظ", [
        ["اسم المستخدم", un.value, 1],
        ["الاسم الظاهر", nm.value.trim() || "—"],
        ["الهاتف", phoneNorm ? "+" + phoneNorm : "—", 1],
        ["البريد الإلكتروني", mail || "—", 1],
        ["الأقسام المسموحة", perms.map(function (x) { return (SECTIONS[x] || {}).label || x; }).join("، ")]
      ], function () {
        mk.disabled = true;
        api({ action: "inviteCreate", token: session.token, username: un.value, name: nm.value.trim(), phone: phoneNorm, email: mail, perms: perms })
          .then(function (res) {
            mk.disabled = false;
            if (!res.ok) { msg(false, esc(res.error || "فشل")); return; }
            inviteDone(res, box, msg);
            drawList();
          });
      });
    };
    cr.appendChild(mk);
    box.appendChild(cr);

    // قائمة المستخدمين
    var listBox = el("div");
    box.appendChild(listBox);
    function drawList() {
      api({ action: "userList", token: session.token }).then(function (res) {
        if (!res.ok) { listBox.innerHTML = '<div class="msg err">' + esc(res.error || "") + "</div>"; return; }
        var t = el("table");
        t.innerHTML = "<tr><th>المستخدم</th><th>الاسم</th><th>الهاتف</th><th>البريد</th><th>الأقسام</th><th>الحالة</th><th></th></tr>";
        res.users.forEach(function (u) {
          var tr = el("tr");
          tr.innerHTML =
            "<td dir=ltr>" + esc(u.username) + "</td><td>" + esc(u.name) + "</td><td dir=ltr>" + esc(u.phone || "—") + "</td><td dir=ltr>" + esc(u.email || "—") + "</td>" +
            "<td>" + (u.perms || []).map(function (p) { return '<span class="pill">' + esc((SECTIONS[p] || {}).label || p) + "</span>"; }).join(" ") + "</td>" +
            '<td><span class="pill ' + (u.active ? "on" : "off") + '">' + (u.active ? "نشط" : (u.hasPassword ? "موقوف" : "بانتظار التفعيل")) + "</span></td>";
          var td = el("td");
          if (u.phone) {
            var w = el("button", "small wa-btn", "واتساب");
            w.title = "ينشئ رابط تفعيل جديدًا ويفتح واتساب برسالة الترحيب والرابط (يُبطل أي رابط سابق)";
            w.onclick = function () {
              w.disabled = true;
              w.textContent = "…";
              api({ action: "inviteCreate", token: session.token, username: u.username, name: u.name, phone: u.phone, email: u.email || "", perms: u.perms }).then(function (r) {
                w.disabled = false;
                w.textContent = "واتساب";
                if (r.ok) {
                  inviteDone(r, box, msg);
                  drawList();
                } else msg(false, esc(r.error || "فشل"));
              }).catch(function () { w.disabled = false; w.textContent = "واتساب"; msg(false, "مشكلة في الاتصال"); });
            };
            td.appendChild(w);
          }
          var re = el("button", "small ghost", "دعوة جديدة");
          re.title = "إبطال الرابط السابق وإنشاء رابط تفعيل جديد";
          re.onclick = function () {
            re.disabled = true;
            api({ action: "inviteCreate", token: session.token, username: u.username, name: u.name, phone: u.phone, email: u.email || "", perms: u.perms }).then(function (r) {
              re.disabled = false;
              if (r.ok) { inviteDone(r, box, msg); drawList(); }
              else msg(false, esc(r.error || "فشل"));
            }).catch(function () { re.disabled = false; msg(false, "مشكلة في الاتصال"); });
          };
          td.appendChild(re);
          var rv = el("button", "small ghost", u.active ? "إيقاف" : "تفعيل");
          rv.onclick = function () {
            if (u.active) {
              api({ action: "userRevoke", token: session.token, username: u.username }).then(function (r) { msg(r.ok, r.ok ? "تم الإيقاف وأُلغيت جلساته وروابطه" : esc(r.error || "")); drawList(); });
            } else {
              rv.disabled = true;
              api({ action: "userUnrevoke", token: session.token, username: u.username }).then(function (r) {
                rv.disabled = false;
                if (r.ok) { showToast(true, "تم إعادة التفعيل ✓"); msg(true, "أُعيد تفعيل الحساب — يدخل بكلمة مروره الحالية."); }
                else msg(false, esc(r.error || "فشل"));
                drawList();
              }).catch(function () { rv.disabled = false; msg(false, "مشكلة في الاتصال"); });
            }
          };
          td.appendChild(rv);
          var dl = el("button", "small danger", "حذف");
          dl.onclick = function () {
            if (!confirm("حذف المستخدم «" + u.username + "» نهائيًا؟ تُلغى جلساته وروابط تفعيله فورًا.")) return;
            api({ action: "userDelete", token: session.token, username: u.username }).then(function (r) { msg(r.ok, r.ok ? "تم الحذف" : esc(r.error || "")); drawList(); });
          };
          td.appendChild(dl);
          tr.appendChild(td);
          t.appendChild(tr);
        });
        listBox.innerHTML = "";
        var tw = el("div", "table-wrap");
        tw.appendChild(t);
        listBox.appendChild(tw);
      });
    }
    drawList();
  }

  /* ---------- التشغيل ---------- */
  load();
  var m = location.hash.match(/#\/activate\/([a-f0-9]{32,})/i);
  if (m) renderActivate(m[1]);
  else if (session) {
    api({ action: "session", token: session.token }).then(function (res) {
      if (res.ok) { session.perms = res.perms; session.name = res.name; save(); renderDash(); }
      else { clearSession(); renderLogin(); }
    }).catch(function () { renderDash(); });
  } else renderLogin();
})();
