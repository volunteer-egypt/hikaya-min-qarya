/* حكاية من قرية – صوت الماضي | منطق الموقع الرئيسي */
(function () {
  "use strict";

  const OVERRIDE_KEY = "hikaya_admin_override_v1";
  const API_KEY = "hikaya_sheet_api_url";

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  // دمج أي حقول جديدة من النسخة الأساسية داخل نسخة محفوظة قديمة
  function mergeShape(d) {
    const base = window.SITE_DATA;
    for (const k of Object.keys(base)) {
      if (d[k] === undefined) d[k] = JSON.parse(JSON.stringify(base[k]));
    }
    // دمج مفاتيح إظهار الأقسام الجديدة دون إلغاء اختيارات محفوظة
    if (base.sectionVisibility) {
      d.sectionVisibility = Object.assign(JSON.parse(JSON.stringify(base.sectionVisibility)), d.sectionVisibility || {});
    }
    // روابط النشر إعداد برمجي وليست محتوى: تُؤخذ دائمًا من النسخة المضمّنة
    if (base.meta) {
      d.meta = Object.assign({}, base.meta, d.meta || {});
      if (base.meta.apiUrl) d.meta.apiUrl = base.meta.apiUrl;
      if (base.meta.adminUrl) d.meta.adminUrl = base.meta.adminUrl;
    }
    // مفاتيح الشعارات المفقودة (مثل شعار الشريك التقني) تُستكمل من النسخة المضمّنة
    if (base.logos) d.logos = Object.assign({}, base.logos, d.logos || {});
    return d;
  }

  function getLocalData() {
    try {
      const raw = localStorage.getItem(OVERRIDE_KEY);
      if (raw) {
        const d = JSON.parse(raw);
        if (d && d.stories) return mergeShape(d);
      }
    } catch (e) {}
    return null;
  }

  // الشريك التقني: استكمال عرض بطاقة المركز التي أنشأها المالك من اللوحة (بتوجيهه 08:29/08:48) —
// تملأ الحقول الفارغة فقط، وأي قيمة يدخلها بنفسه لاحقًا تَسبق هذه الافتراضات فلا ازدواج.
  var TECH_PARTNER_URL = "actt-official.pages.dev";
  // روابط Drive المرفوعة من اللوحة تُقدَّم عبر CDN مباشر (أثبت على الجوال من uc?export=view)
  function hkImg(u) {
    u = String(u || "");
    var m = u.match(/drive\.google\.com\/(?:uc\?[^"']*?\bid=|file\/d\/)([\w-]{10,})/);
    if (m) return "https://lh3.googleusercontent.com/d/" + m[1] + "=w1200";
    return u;
  }
  // لا صورة مكسورة أبدًا في بطاقات/شعارات الشركاء: شعار بديل للشريك التقني، وإطار «الشعار لاحقًا» لغيره
  if (!window.__hkImgGuard) {
    window.__hkImgGuard = true;
    document.addEventListener("error", function (e) {
      var t = e.target;
      if (!t || t.tagName !== "IMG" || !t.classList.contains("p-logo")) return;
      var fb = t.getAttribute("data-fallback");
      if (fb && String(t.getAttribute("src") || "").indexOf(fb) === -1) { t.src = fb; return; }
      var ph = document.createElement("div");
      ph.className = "partner-logo-ph";
      ph.innerHTML = '<svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6"/></svg><span>الشعار لاحقًا</span>';
      t.replaceWith(ph);
    }, true);
  }
  function normalizePartners(d) {
    if (!d || !d.partners) return d;
    d.partners.forEach(function (p) {
      if (!p || String(p.postUrl || "").indexOf(TECH_PARTNER_URL) === -1) return;
      p.isTechPartner = true;
    });
    return d;
  }
  function getData() {
    return normalizePartners(getLocalData() || window.SITE_DATA);
  }

  // مزامنة اختيارية من جدول Google Sheet عبر Apps Script
  async function syncFromSheet() {
    // نسخة مستقلة/بدون إنترنت (file:// أو فتح محلي): المحتوى المضمّن هو المرجع دائمًا
    if (location.protocol !== "https:" && location.protocol !== "http:") return;
    const url = localStorage.getItem(API_KEY) || (window.SITE_DATA.meta && window.SITE_DATA.meta.apiUrl) || "";
    if (!url) return;
    try {
      const cached = JSON.parse(localStorage.getItem("hikaya_remote_cache") || "null");
      if (cached && Date.now() - cached.t < 60 * 1000) return false; // إعادة تحقق كل دقيقة
      const res = await fetch(url + (url.includes("?") ? "&" : "?") + "action=data", { cache: "no-store" });
      if (!res.ok) return false;
      const data = await res.json();
      if (data && data.stories && data.stories.length) {
        const prev = localStorage.getItem(OVERRIDE_KEY) || JSON.stringify(window.SITE_DATA);
        const next = JSON.stringify(data);
        localStorage.setItem(OVERRIDE_KEY, next);
        localStorage.setItem("hikaya_remote_cache", JSON.stringify({ t: Date.now() }));
        return prev !== next; // هل تغيّر المحتوى فعلًا؟
      }
    } catch (e) { /* الشبكة غير متاحة: نكمل بالنسخة المحلية */ }
    return false;
  }

  const AR_NUM = ["١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩", "١٠"];

  /* ---------- إظهار/إخفاء الأقسام ---------- */
  const SECTION_LABELS = {
    hero: "الواجهة الرئيسية",
    elders: "الشيوخ",
    stories: "مكتبة الحكايات",
    visuals: "معرض الصور",
    activities: "الأنشطة",
    initiative: "عن المبادرة",
    press: "الصحافة والإعلام",
    partners: "الشركاء",
    team: "فريق العمل"
  };

  // اسم القسم قابل للتعديل من لوحة الإدارة عبر meta.sectionLabel_<id>
  function secLabel(d, id) {
    return (d && d.meta && d.meta["sectionLabel_" + id]) || SECTION_LABELS[id] || id;
  }

  function sectionVisible(d, id) {
    const v = d.sectionVisibility || {};
    return v[id] !== false;
  }

  function partnerFlags(p) {
    function on(v) { return v === true || v === "true" || v === 1 || v === "1"; }
    var has = p.showHeader !== undefined || p.showFooter !== undefined || p.showPage !== undefined;
    if (!has) return { header: p.id === "p1" || p.id === "p2", footer: false, page: true };
    return { header: on(p.showHeader), footer: on(p.showFooter), page: p.showPage === undefined ? true : on(p.showPage) };
  }


  // أقسام بلا محتوى حقيقي تُحسب من البيانات نفسها حتى تتفق كل الصفحات (الرئيسية وصفحات الحكايات)
  function computeEmptyRoutes(d) {
    const e = {};
    if (!((d && d.press) || []).length) e.press = true;
    const em = d && d.eldersMessages;
    const realElders = em && em.items ? em.items.filter(m => !m.placeholder) : [];
    if (!realElders.length) e.elders = true;
    return e;
  }

  function applySectionVisibility(d) {
    Object.keys(SECTION_LABELS).forEach(id => {
      if (id === "elders") {
        const el = document.getElementById("eldersBlock");
        if (el) el.style.display = sectionVisible(d, "elders") ? "" : "none";
        return;
      }
      const sec = document.getElementById(id);
      if (sec) sec.style.display = sectionVisible(d, id) ? "" : "none";
    });
  }

  /* ---------- الهيدر ---------- */
  function renderHeader(active) {
    const d = getData();
    window.HK_EMPTY_ROUTES = computeEmptyRoutes(d);
    const links = [
      ["index.html", "الرئيسية", ""],
      ["index.html#/stories", "الحكايات", "stories"],
      ["index.html#/media", "الصور والأنشطة", "visuals"],
      ["index.html#/elders", secLabel(d, "elders"), "elders"],
      ["index.html#/initiative", "عن المبادرة", "initiative"],
      ["index.html#/press", "الصحافة والإعلام", "press"],
      ["index.html#/partners", "الشركاء", "partners"],
      ["index.html#/team", "الفريق", "team"]
    ].filter(l => l[2] === "" || (sectionVisible(d, l[2]) && !window.HK_EMPTY_ROUTES[l[2]]));
    document.getElementById("siteHeader").innerHTML = `
      <div class="wrap">
        <div class="logos-row">
${(() => {
            const hp = (d.partners || []).filter(p => partnerFlags(p).header && p.logo);
            const im = p => `<img class="p-logo" src="${esc(hkImg(p.logo))}" alt="شعار ${esc(p.name || "شريك")}"${p.isTechPartner ? ' data-fallback="assets/img/actt-logo.webp"' : ""}>`;
            return `<div class="logo-box logo-ministry">${hp[0] ? im(hp[0]) : ""}</div>
          <div class="logo-box logo-youth">${hp.slice(1).map(im).join("")}</div>`;
          })()}
          <a class="logo-box logo-initiative" href="index.html">
            <span class="name">${esc(d.meta.name)}<small>${esc(d.meta.tagline)}</small></span>
            <img src="${esc(d.logos.initiative)}" alt="شعار حكاية من قرية">
          </a>
        </div>
        <div class="nav-row"><nav>${links.map(l => `<a href="${l[0]}"${l[2] === active ? ' class="active"' : ""}>${l[1]}</a>`).join("")}</nav></div>
      </div>`;
  }

  /* ---------- روابط التواصل الاجتماعي (تُدار من لوحة الإدارة) ---------- */
  const SOCIAL_ICONS = {
    facebook: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.5 22v-8h2.7l.4-3.1h-3.1V8.9c0-.9.25-1.5 1.55-1.5h1.65V4.6c-.3-.04-1.3-.1-2.45-.1-2.4 0-4.05 1.47-4.05 4.17v2.33H7.5V14h2.7v8h3.3z"/></svg>',
    whatsapp: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.6-6.1c-.3-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1-.2.3-.7.8-.8 1-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.4-3c-.3-.4 0-.5.2-.7l.5-.6c.1-.2 0-.4 0-.5l-.8-1.9c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.2.3-.9.9-.9 2.2s.9 2.5 1.1 2.7c.1.2 1.9 2.9 4.6 4 .6.3 1.1.4 1.5.6.6.2 1.2.2 1.6.1.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.2-.2-.4-.3z"/></svg>',
    instagram: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8.8A3.2 3.2 0 1 0 12 15.2 3.2 3.2 0 0 0 12 8.8zm0-2.1a5.3 5.3 0 1 1 0 10.6 5.3 5.3 0 0 1 0-10.6zm6.8-.4a1.2 1.2 0 1 1-2.4 0 1.2 1.2 0 0 1 2.4 0zM12 4.2c-2.5 0-2.8 0-3.8.1a5 5 0 0 0-1.7.3 3.4 3.4 0 0 0-2 2 5 5 0 0 0-.3 1.7c-.1 1-.1 1.3-.1 3.8s0 2.8.1 3.8a5 5 0 0 0 .3 1.7 3.4 3.4 0 0 0 2 2 5 5 0 0 0 1.7.3c1 .1 1.3.1 3.8.1s2.8 0 3.8-.1a5 5 0 0 0 1.7-.3 3.4 3.4 0 0 0 2-2 5 5 0 0 0 .3-1.7c.1-1 .1-1.3.1-3.8s0-2.8-.1-3.8a5 5 0 0 0-.3-1.7 3.4 3.4 0 0 0-2-2 5 5 0 0 0-1.7-.3c-1-.1-1.3-.1-3.8-.1zM12 2.5c2.6 0 2.9 0 3.9.1a6.7 6.7 0 0 1 2.2.4 5.1 5.1 0 0 1 3 3 6.7 6.7 0 0 1 .4 2.2c.1 1 .1 1.3.1 3.9s0 2.9-.1 3.9a6.7 6.7 0 0 1-.4 2.2 5.1 5.1 0 0 1-3 3 6.7 6.7 0 0 1-2.2.4c-1 .1-1.3.1-3.9.1s-2.9 0-3.9-.1a6.7 6.7 0 0 1-2.2-.4 5.1 5.1 0 0 1-3-3 6.7 6.7 0 0 1-.4-2.2c-.1-1-.1-1.3-.1-3.9s0-2.9.1-3.9a6.7 6.7 0 0 1 .4-2.2 5.1 5.1 0 0 1 3-3 6.7 6.7 0 0 1 2.2-.4c1-.1 1.3-.1 3.9-.1z"/></svg>',
    youtube: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M23 8s-.2-1.6-.9-2.3c-.9-.9-1.9-.9-2.4-1C16.6 4.4 12 4.4 12 4.4s-4.6 0-7.7.3c-.5.1-1.5.1-2.4 1-.7.7-.9 2.3-.9 2.3S.8 9.9.8 11.8v1.7c0 1.9.2 3.8.2 3.8s.2 1.6.9 2.3c.9.9 2 .9 2.5 1 1.8.2 7.6.3 7.6.3s4.6 0 7.7-.3c.5-.1 1.5-.1 2.4-1 .7-.7.9-2.3.9-2.3s.2-1.9.2-3.8v-1.7C23.2 9.9 23 8 23 8zM9.8 15.3V8.4l6.1 3.5-6.1 3.4z"/></svg>',
    tiktok: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16.8 2c.4 2.2 1.8 3.6 4.2 3.8v3c-1.6 0-3-.5-4.2-1.3v6.6A6.1 6.1 0 1 1 10.7 8v3.2a2.9 2.9 0 1 0 2.9 2.9V2h3.2z"/></svg>',
    telegram: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M22 4.6 3.3 11.8c-1.2.5-1.1 1.2-.2 1.5l4.8 1.5 1.8 5.6c.2.7.4.9 1 .9.5 0 .7-.2 1-.5l2.3-2.3 4.7 3.5c.9.5 1.5.2 1.7-.8l3.1-14.9c.3-1.2-.4-1.8-1.5-1.7zM7.7 13.6l10.9-6.9c.5-.3 1-.1.6.2l-9.3 8.4-.4 3.9-1.8-5.6z"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17.7 3H21l-7.1 8.2L22.2 21h-6.6l-5.1-6.1L4.6 21H1.3l7.6-8.7L1.6 3h6.7l4.6 5.5L17.7 3zm-1.2 16h1.8L7.1 4.9H5.2L16.5 19z"/></svg>',
    site: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10.6 13.4a1 1 0 0 0 1.4 1.4l3-3a3 3 0 0 0-4.2-4.2l-1.7 1.7M13.4 10.6a1 1 0 0 0-1.4-1.4l-3 3a3 3 0 0 0 4.2 4.2l1.7-1.7"/></svg>'
  };
  function socialsRow(d, extraCls) {
    const items = (d && d.socials || []).filter(s => s && s.url);
    if (!items.length) return "";
    return `<div class="social-row ${extraCls || ""}" role="group" aria-label="روابط التواصل الاجتماعي">` + items.map(s => {
      const kind = SOCIAL_ICONS[s.kind] ? s.kind : "site";
      return `<a class="social-ic ${esc(kind)}" href="${esc(s.url)}" target="_blank" rel="noopener" title="${esc(s.label || "رابط")}" aria-label="${esc(s.label || "رابط")}">${SOCIAL_ICONS[kind]}</a>`;
    }).join("") + `</div>`;
  }

  function renderFooter() {
    const d = getData();
    document.getElementById("siteFooter").innerHTML = `
      <img src="${esc(d.logos.initiative)}" alt="شعار المبادرة">
      <p>${esc(d.meta.name)} · ${esc(d.meta.tagline)}</p>
      <small>${esc(d.meta.motto)}</small>
      ${socialsRow(d, "footer-socials")}
      ${d.meta.footerCredit ? `<br><span class="footer-credit${d.meta.footerCreditPending ? " is-pending" : ""}">${esc(d.meta.footerCredit)}</span>` : ""}
      ${d.logos.techPartner
        ? `<div class="tech-logo-slot has-logo" role="img" aria-label="${esc(d.meta.footerCredit || "الشريك التقني")}"><img src="${esc(d.logos.techPartner)}" alt=""></div>`
        : ""}
      ${(() => {
        const fp = (d.partners || []).filter(p => partnerFlags(p).footer && p.logo);
        if (!fp.length) return "";
        return `<div class="footer-partners">` + fp.map(p => {
          const img = `<img class="p-logo" src="${esc(hkImg(p.logo))}" alt="شعار ${esc(p.name || "شريك")}"${p.isTechPartner ? ' data-fallback="assets/img/actt-logo.webp"' : ""}>`;
          return p.facebook ? `<a href="${esc(p.facebook)}" target="_blank" rel="noopener" title="${esc(p.name || "")}">${img}</a>` : img;
        }).join("") + `</div>`;
      })()}`;
  }

  /* ---------- الصفحة الرئيسية ---------- */
  function renderHome() {
    const d = getData();
    applySectionVisibility(d);

    // البطل
    document.getElementById("hero").innerHTML = `
      <div class="hero-copy">
        <span class="eyebrow">${esc(d.meta.heroEyebrow)}</span>
        <h1>كل قرية وراها<br><em>حكاية</em></h1>
        <p>${esc(d.meta.heroText)}</p>
        <div class="hero-buttons">
          <a class="btn" href="#stories">ابدأ رحلة الحكايات</a>
          <a class="btn outline" href="#initiative">اعرف المبادرة</a>
        </div>
        <div class="stats">
          <div><strong>٦</strong><span>حكايات صوتية</span></div>
          <div><strong>١</strong><span>رحلة من التراث للأمل</span></div>
          <div><strong>∞</strong><span>حكايات ممكن نضيفها</span></div>
        </div>
      </div>
      <div class="hero-visual">
        <img src="${esc(hkImg(d.heroImage.src))}" alt="${esc(d.heroImage.alt)}">
        <div class="floating-note">حكاياتنا هويتنا<br>ومستقبلنا</div>
      </div>`;

    // رسائل كبار شمال سيناء للأطفال (أعلى مكتبة الحكايات)
    renderElders(d);

    // الحكايات
    const cards = d.stories.map((s, i) => `
      <article class="story" data-title="${esc(s.title)}">
        <a class="story-link" href="story.html?id=${s.id}">
          <div class="cover"><img src="${esc(hkImg(s.cover))}" alt="غلاف ${esc(s.title)}" loading="lazy"><span class="badge">${AR_NUM[i] || i + 1}</span></div>
          <div class="body"><h3>${esc(s.title)}</h3><p>${esc(s.desc)}</p><span class="read">صفحة الحكاية ←</span></div>
        </a>
        <div class="listen"><label>اسمع الحكاية</label><audio controls preload="none" src="${esc(s.audio)}" aria-label="صوت ${esc(s.title)}"></audio></div>
        <button type="button" class="share-btn" data-share-id="${s.id}" data-share-title="${esc(s.title)}">مشاركة الحكاية ↗</button>
      </article>`).join("");
    document.getElementById("storiesGrid").innerHTML = cards;

    const search = document.getElementById("search");
    const emptyMsg = document.getElementById("empty");
    search.addEventListener("input", () => {
      const q = search.value.trim();
      let shown = 0;
      document.querySelectorAll("#storiesGrid .story").forEach(c => {
        const ok = !q || c.dataset.title.includes(q);
        c.style.display = ok ? "" : "none";
        if (ok) shown++;
      });
      emptyMsg.hidden = shown > 0;
    });

    // المعرض
    document.getElementById("galleryGrid").innerHTML = d.gallery.map((g, i) => `
      <figure${i === 0 ? ' class="gallery-main"' : ""}><img src="${esc(hkImg(g.src))}" alt="${esc(g.caption)}" loading="lazy"><figcaption>${esc(g.caption)}</figcaption></figure>`).join("");
    document.getElementById("coverStrip").innerHTML = d.stories.map((s, i) => `
      <a href="story.html?id=${s.id}"><img src="${esc(hkImg(s.cover))}" alt="غلاف ${esc(s.title)}" loading="lazy"></a>`).join("");

    // مجموعات الصور الميدانية (التنفيذ + الحفل الختامي)
    renderGalleryGroups(d);

    // الأنشطة
    const acts = d.activities || [];
    const actHost = document.getElementById("activitiesGrid");
    actHost.innerHTML = acts.length ? acts.map(a => {
      const story = d.stories.find(s => s.id === a.storyId);
      const imgs = (a.images || []).filter(Boolean);
      return `
      <article class="activity-card">
        ${imgs.length ? `<div class="activity-card-media"><img src="${esc(hkImg(imgs[0]))}" alt="صورة توثيق: ${esc(a.title)}" loading="lazy" data-zoom></div>` : ""}
        <div class="activity-card-body">
          ${story ? `<span class="activity-story-tag">${esc(story.title)}</span>` : ""}
          <h3>${esc(a.title)}</h3>
          <p>${esc(a.desc)}</p>
          ${(a.place || a.date) ? `<div class="activity-meta">${a.place ? `<span>📍 ${esc(a.place)}</span>` : ""}${a.date ? `<span>📅 ${esc(a.date)}</span>` : ""}</div>` : ""}
          ${imgs.length > 1 ? `<div class="activity-thumbs">${imgs.map((im, i) => `<img src="${esc(hkImg(im))}" alt="${esc(a.title)} — صورة ${AR_NUM[i] || i + 1}" loading="lazy" data-zoom>`).join("")}</div>` : ""}
        </div>
      </article>`;
    }).join("") : `<p class="empty">سيتم توثيق الأنشطة القادمة هنا.</p>`;
    if (!actHost.dataset.zoomBound) {
      actHost.dataset.zoomBound = "1";
      actHost.addEventListener("click", e => {
        const img = e.target.closest("img[data-zoom]");
        if (!img) return;
        const lb = document.getElementById("pressLightbox");
        document.getElementById("pressLightboxImage").src = img.src;
        document.getElementById("pressLightboxCaption").textContent = img.alt || "";
        lb.classList.add("open");
      });
    }

    // عن المبادرة
    document.getElementById("aboutBlock").innerHTML = `
      <img src="${esc(d.logos.initiative)}" alt="شعار مبادرة حكاية من قرية">
      <div>
        <span class="eyebrow">عن المبادرة</span>
        <h2>حكاياتنا هويتنا</h2>
        <p>${esc(d.meta.aboutText1)}</p>
        <p>${esc(d.meta.aboutText2)}</p>
        <strong class="tagline">${esc(d.meta.aboutTagline)}</strong>
      </div>`;

    renderPress(d);
    renderPartners(d);
    renderTeam(d);
  }

  /* ---------- الشيوخ ---------- */
  function renderElders(d) {
    const host = document.getElementById("eldersBlock");
    if (!host) return;
    const em = d.eldersMessages;
    if (!em || !em.items) { host.innerHTML = ""; return; }
    const realItems = em.items.filter(m => !m.placeholder);
    if (!realItems.length) { host.innerHTML = ""; return; }
    host.innerHTML = `
      <div class="elders-head">
        <span class="eyebrow">${esc(em.title)}</span>
        <p>${esc(em.intro)}</p>
      </div>
      <div class="elders-grid">
        ${realItems.map(m => `
          <article class="elder-card${m.placeholder ? " is-placeholder" : ""}">
            <div class="elder-portrait">
              ${m.portrait ? `<img src="${esc(hkImg(m.portrait))}" alt="صورة ${esc(m.name)}" loading="lazy" style="object-position:${(m.portraitFocus && m.portraitFocus.x != null ? m.portraitFocus.x : 50)}% ${(m.portraitFocus && m.portraitFocus.y != null ? m.portraitFocus.y : 22)}%;transform:scale(${(m.portraitFocus && m.portraitFocus.z) || 1});transform-origin:${(m.portraitFocus && m.portraitFocus.x != null ? m.portraitFocus.x : 50)}% ${(m.portraitFocus && m.portraitFocus.y != null ? m.portraitFocus.y : 22)}%">`
                : `<div class="ph-frame" aria-label="مكان صورة المتحدث"><svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="8" r="3.4"/><path d="M4.5 19.5c1.6-3.6 4.3-5.4 7.5-5.4s5.9 1.8 7.5 5.4"/></svg><span>الصورة قادمة</span></div>`}
            </div>
            <div class="elder-body">
              <h3>${esc(m.name)}</h3>
              <p>${esc(m.text)}</p>
              ${m.audio ? `<audio controls preload="none" src="${esc(m.audio)}" aria-label="رسالة صوتية: ${esc(m.name)}"></audio>`
                : `<span class="ph-audio">التسجيل الصوتي يُضاف بعد الاعتماد</span>`}
              ${m.placeholder ? `<span class="ph-flag">محتوى مؤقت بانتظار الاعتماد</span>` : ""}
            </div>
          </article>`).join("")}
      </div>`;
  }

  /* ---------- مجموعات الصور الميدانية ---------- */
  function renderGalleryGroups(d) {
    const host = document.getElementById("galleryGroups");
    if (!host) return;
    const groups = (d.galleryGroups || []).filter(g => (g.images || []).length);
    host.innerHTML = groups.map(g => `
      <div class="ggroup">
        <div class="ggroup-head">
          <h3>${esc(g.title)}</h3>
          ${g.note ? `<p>${esc(g.note)}</p>` : ""}
        </div>
        <div class="ggroup-grid">
          ${(g.images || []).map(im => `<figure><img src="${esc(hkImg(im.src || im))}" alt="${esc(im.caption || g.title)}" loading="lazy" data-zoom>${im.caption ? `<figcaption>${esc(im.caption)}</figcaption>` : ""}</figure>`).join("")}
        </div>
      </div>`).join("");
    // لايت بوكس لصور المجموعات
    host.onclick = e => {
      const img = e.target.closest("img[data-zoom]");
      if (!img) return;
      const lb = document.getElementById("pressLightbox");
      document.getElementById("pressLightboxImage").src = img.src;
      document.getElementById("pressLightboxCaption").textContent = img.alt || "";
      lb.classList.add("open");
    };
  }

  /* ---------- الصحافة ---------- */
  function renderPress(d) {
    const tabsEl = document.getElementById("pressTabs");
    const grid = document.getElementById("pressGrid");
    const empty = document.getElementById("pressEmpty");
    const items = d.press || [];
    const cats = (d.pressCategories || []).filter(c => items.some(p => p.category === c.id));
    window.HK_EMPTY_ROUTES = window.HK_EMPTY_ROUTES || {};
    if (!items.length) {
      window.HK_EMPTY_ROUTES.press = true;
      const sec = document.getElementById("press");
      if (sec) sec.style.display = "none";
      return;
    }
    delete window.HK_EMPTY_ROUTES.press;

    tabsEl.innerHTML = `<button data-cat="" class="active">الكل</button>` + cats.map(c => `<button data-cat="${c.id}">${esc(c.label)}</button>`).join("");

    function draw(cat) {
      const list = cat ? items.filter(p => p.category === cat) : items;
      if (!list.length) {
        grid.innerHTML = "";
        empty.style.display = "block";
        empty.textContent = items.length ? "لا توجد تغطيات في هذا التصنيف بعد." : "الأرشيف جاهز لتوثيق أول تغطية إعلامية للمبادرة. تُضاف التغطيات من لوحة الإدارة.";
        return;
      }
      empty.style.display = "none";
      grid.innerHTML = list.map(p => {
        const title = p.title || p.headline || "";
        const text = p.text || p.description || "";
        const img = p.image || p.cover || "";
        return `
        <article class="press-card">
          ${img ? `<img class="press-cover" src="${esc(img)}" alt="صورة: ${esc(title)}" loading="lazy" data-zoom>` : `<div class="press-cover-empty">▤</div>`}
          <div class="press-body">
            ${p.outlet ? `<span class="press-outlet">${esc(p.outlet)}</span>` : ""}
            <h3>${esc(title)}</h3>
            ${p.date ? `<div class="press-meta"><span>📅 ${esc(p.date)}</span></div>` : ""}
            ${text ? `<p>${esc(text)}</p>` : ""}
            ${p.photos && p.photos.length ? `<div class="press-photo-strip">${p.photos.map((ph, i) => `<img src="${esc(hkImg(ph))}" alt="صورة من التغطية ${i + 1}" loading="lazy" data-zoom>`).join("")}</div>` : ""}
            ${p.url ? `<div class="press-actions"><a class="press-link" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">قراءة الخبر الأصلي ↗</a></div>` : ""}
          </div>
        </article>`;
      }).join("");
    }

    tabsEl.querySelectorAll("button").forEach(b => b.addEventListener("click", () => {
      tabsEl.querySelectorAll("button").forEach(x => x.classList.remove("active"));
      b.classList.add("active");
      draw(b.dataset.cat);
    }));
    draw("");

    // لايت بوكس
    const lb = document.getElementById("pressLightbox");
    const lbImg = document.getElementById("pressLightboxImage");
    const lbCap = document.getElementById("pressLightboxCaption");
    grid.addEventListener("click", e => {
      const img = e.target.closest("img[data-zoom]");
      if (!img) return;
      lbImg.src = img.src;
      lbCap.textContent = img.alt || "";
      lb.classList.add("open");
    });
    document.getElementById("pressLightboxClose").addEventListener("click", () => lb.classList.remove("open"));
    lb.addEventListener("click", e => { if (e.target === lb) lb.classList.remove("open"); });
    document.addEventListener("keydown", e => { if (e.key === "Escape") lb.classList.remove("open"); });
  }

  /* ---------- الشركاء ---------- */
  function renderPartners(d) {
    const grid = document.getElementById("partnersGrid");
    const list = (d.partners || []).filter(p => partnerFlags(p).page);
    grid.innerHTML = list.map((p, i) => `
      <div class="partner-card" role="button" tabindex="0" data-i="${i}" aria-label="عرض شعار ومعلومات ${esc(p.name)}">
        <div class="partner-logo-frame">${p.logo
          ? `<img class="p-logo" src="${esc(hkImg(p.logo))}" alt="شعار ${esc(p.name)}" loading="lazy"${p.isTechPartner ? ' data-fallback="assets/img/actt-logo.webp"' : ""}>`
          : `<div class="partner-logo-ph"><svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3 21h18M5 21V8l7-5 7 5v13M9 21v-6h6v6"/></svg><span>الشعار لاحقًا</span></div>`}</div>
        <strong>${esc(p.name)}</strong>
        ${p.badge ? '<span class="partner-badge"' + (p.note ? ' role="button" tabindex="0" data-note-toggle title="اضغط لعرض الملاحظة"' : "") + '>' + esc(p.badge) + "</span>" : ""}
        ${p.note ? '<span class="partner-note-pop" hidden>' + esc(p.note) + "</span>" : ""}
        <span class="partner-cta">اضغط لعرض الشعار والصفحة</span>
      </div>`).join("");

    const modal = document.getElementById("partnerModal");
    const open = i => {
      const p = list[i];
      if (!p) return;
      const mimg = document.getElementById("partnerModalImg");
      mimg.classList.add("p-logo");
      if (p.isTechPartner) mimg.setAttribute("data-fallback", "assets/img/actt-logo.webp"); else mimg.removeAttribute("data-fallback");
      if (p.logo) { mimg.src = hkImg(p.logo); mimg.alt = "شعار " + p.name; mimg.style.display = ""; }
      else mimg.style.display = "none";
      document.getElementById("partnerModalName").textContent = p.name || "";
      const mbadge = document.getElementById("partnerModalBadge");
      if (mbadge) { mbadge.textContent = p.badge || ""; mbadge.style.display = p.badge ? "" : "none"; }
      const mnote = document.getElementById("partnerModalNote");
      if (mnote) { mnote.textContent = p.note || ""; mnote.style.display = p.note ? "" : "none"; }
      const link = document.getElementById("partnerModalLink");
      if (p.facebook) { link.href = p.facebook; link.style.display = ""; }
      else link.style.display = "none";
      const post = document.getElementById("partnerModalPost");
      if (p.postUrl) { post.href = p.postUrl; post.style.display = ""; }
      else post.style.display = "none";
      modal.classList.add("open");
    };
    grid.querySelectorAll(".partner-card").forEach(c => {
      c.addEventListener("click", () => open(+c.dataset.i));
      c.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(+c.dataset.i); } });
    });
    // الضغط على شارة نوع الشراكة يُبرز ملاحظة الشريك تحتها (دون فتح النافذة)
    grid.querySelectorAll(".partner-badge[data-note-toggle]").forEach(b => {
      const toggle = e => {
        e.stopPropagation();
        const pop = b.parentElement.querySelector(".partner-note-pop");
        if (!pop) return;
        const isOpen = !pop.hasAttribute("hidden");
        grid.querySelectorAll(".partner-note-pop").forEach(n => n.setAttribute("hidden", ""));
        if (!isOpen) pop.removeAttribute("hidden");
      };
      b.addEventListener("click", toggle);
      b.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(e); } });
    });
    const close = () => modal.classList.remove("open");
    document.getElementById("partnerModalClose").addEventListener("click", close);
    modal.addEventListener("click", e => { if (e.target === modal) close(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
  }

  /* ---------- الفريق ---------- */
  function renderTeam(d) {
    const grid = document.getElementById("teamGrid");
    grid.innerHTML = d.team.map((m, i) => [m, i]).filter(pair => !pair[0].placeholder).map(pair => {
      const m = pair[0], i = pair[1];
      return `
      <article class="team-card${m.placeholder ? " is-placeholder" : ""}" ${m.placeholder ? "" : 'role="button" tabindex="0"'} data-i="${i}" aria-label="${m.placeholder ? "مكان محجوز لعضو فريق" : "عرض معلومات التواصل: " + esc(m.name)}">
        <div class="team-photo">
          ${m.photo ? `<img src="${esc(hkImg(m.photo))}" alt="${esc(m.name)}" loading="lazy" style="object-position:${(m.photoFocus && m.photoFocus.x != null ? m.photoFocus.x : 50)}% ${(m.photoFocus && m.photoFocus.y != null ? m.photoFocus.y : 22)}%;transform:scale(${(m.photoFocus && m.photoFocus.z) || 1});transform-origin:${(m.photoFocus && m.photoFocus.x != null ? m.photoFocus.x : 50)}% ${(m.photoFocus && m.photoFocus.y != null ? m.photoFocus.y : 22)}%">`
            : `<div class="ph-frame"><svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="12" cy="8" r="3.4"/><path d="M4.5 19.5c1.6-3.6 4.3-5.4 7.5-5.4s5.9 1.8 7.5 5.4"/></svg><span>الصورة لاحقًا</span></div>`}
        </div>
        <h3>${esc(m.name)}</h3>
        <span class="team-role">${esc(m.role)}</span>
        ${m.placeholder ? `<span class="ph-flag">مكان محجوز</span>` : `<span class="contact-hint">اضغط لعرض معلومات التواصل</span>`}
      </article>`;}).join("");

    const modal = document.getElementById("teamContactModal");
    const open = i => {
      const m = d.team[i];
      if (!m || m.placeholder) return;
      document.getElementById("teamContactName").textContent = m.name;
      document.getElementById("teamContactRole").textContent = m.role;
      document.getElementById("teamContactActions").innerHTML = `
        ${m.facebook ? `<a class="fb-link" href="${esc(m.facebook)}" target="_blank" rel="noopener noreferrer">صفحة فيسبوك ↗</a>` : ""}
        ${m.phone ? `<a class="phone-link" href="tel:${esc(String(m.phone).replace(/[^0-9+]/g, ""))}">اتصال مباشر · ${esc(m.phone)}</a>` : ""}`;
      const mSocials = socialsRow(d, "modal-socials");
      const mNote = document.querySelector("#teamContactModal .contact-modal-note");
      if (mNote) {
        let holder = document.getElementById("teamContactSocials");
        if (!holder) {
          holder = document.createElement("div");
          holder.id = "teamContactSocials";
          mNote.parentNode.insertBefore(holder, mNote);
        }
        holder.innerHTML = mSocials ? `<span class="modal-socials-label">تابعوا المبادرة</span>${mSocials}` : "";
      }
      modal.classList.add("open");
      modal.setAttribute("aria-hidden", "false");
    };
    grid.querySelectorAll(".team-card").forEach(c => {
      c.addEventListener("click", () => open(+c.dataset.i));
      c.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(+c.dataset.i); } });
    });
    const close = () => { modal.classList.remove("open"); modal.setAttribute("aria-hidden", "true"); };
    modal.querySelector(".contact-modal-close").addEventListener("click", close);
    modal.addEventListener("click", e => { if (e.target === modal) close(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
  }

  /* ---------- مشاركة الحكاية ---------- */
  function storyUrl(id) { return new URL("story.html?id=" + encodeURIComponent(id), location.href).href; }
  function shareStory(id, title) {
    const url = storyUrl(id);
    const text = "حكاية «" + title + "» من " + (getData().meta.name || "حكاية من قرية");
    function copyFallback() {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(function () { showToast("تم نسخ رابط الحكاية"); }, function () { showToast(url); });
      } else {
        showToast(url);
      }
    }
    if (navigator.share) {
      navigator.share({ title: text, text: text, url: url }).catch(function (err) {
        if (err && err.name === "AbortError") return; // المستخدم أغلق نافذة المشاركة بنفسه
        copyFallback();
      });
    } else {
      copyFallback();
    }
  }
  let toastTimer = null;
  function showToast(msg) {
    let t = document.getElementById("hkToast");
    if (!t) { t = document.createElement("div"); t.id = "hkToast"; t.className = "hk-toast"; document.body.appendChild(t); }
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
  }
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-share-id]");
    if (!b) return;
    e.preventDefault();
    shareStory(b.getAttribute("data-share-id"), b.getAttribute("data-share-title") || "");
  });

  /* ---------- صفحة الحكاية ---------- */
  function renderStoryPage() {
    const d = getData();
    const id = +(new URLSearchParams(location.search).get("id") || 0);
    const s = d.stories.find(x => x.id === id);
    const root = document.getElementById("storyPage");
    if (!s) {
      root.innerHTML = `<div class="story-page"><p class="empty">الحكاية غير موجودة.</p><a class="back-link" href="index.html#stories">← العودة لمكتبة الحكايات</a></div>`;
      return;
    }
    document.title = s.title + " | " + d.meta.name + " · " + d.meta.tagline;
    const idx = d.stories.indexOf(s);
    const paras = String(s.text || "").split(/\n\s*\n/).map(p => `<p>${esc(p.trim())}</p>`).join("");
    const related = (d.activities || []).filter(a => a.storyId === s.id);
    root.innerHTML = `
      <div class="story-page">
        <div class="story-page-head">
          <span class="badge-lg">الحكاية ${AR_NUM[idx] || idx + 1}</span>
          <h1>${esc(s.title)}</h1>
          <p class="lede">${esc(s.desc)}</p>
        </div>
        <div class="story-hero-img"><img src="${esc(hkImg(s.cover))}" alt="غلاف ${esc(s.title)}"></div>
        <div class="story-audio-box">
          <label>اسمع الحكاية بصوت الراوي</label>
          <audio controls preload="none" src="${esc(s.audio)}" aria-label="صوت ${esc(s.title)}"></audio>
        </div>
        <div class="story-text">${paras}</div>
        ${related.length ? `<div class="section" style="padding:26px 0 0"><h2 style="color:var(--green);font-size:22px">الحكاية على أرض الواقع</h2><div class="activities-grid" style="margin-top:14px">${related.map(a => `
          <article class="activity-card">
            ${a.images && a.images[0] ? `<div class="activity-card-media"><img src="${esc(hkImg(a.images[0]))}" alt="${esc(a.title)}" loading="lazy" data-zoom></div>` : ""}
            <div class="activity-card-body"><h3>${esc(a.title)}</h3><p>${esc(a.desc)}</p>
            ${(a.images || []).filter(Boolean).length > 1 ? `<div class="activity-thumbs">${a.images.filter(Boolean).map((im, i) => `<img src="${esc(hkImg(im))}" alt="${esc(a.title)} — صورة ${AR_NUM[i] || i + 1}" loading="lazy" data-zoom>`).join("")}</div>` : ""}
            </div>
          </article>`).join("")}</div></div>` : ""}
        <button type="button" class="share-btn share-btn-lg" data-share-id="${s.id}" data-share-title="${esc(s.title)}">مشاركة الحكاية ↗</button>
        <a class="back-link" href="index.html#stories">← العودة لمكتبة الحكايات</a>
      </div>`;
  }

  /* ---------- تشغيل ---------- */
  document.addEventListener("DOMContentLoaded", () => {
    const page = document.body.dataset.page;
    const renderAll = () => {
      renderHeader(page === "home" ? "" : "stories");
      renderFooter();
      if (page === "home") renderHome();
      if (page === "story") renderStoryPage();
      document.dispatchEvent(new CustomEvent("hikaya:rendered"));
    };
    // عرض فوري من المخزّن/المضمّن، ثم تحقق في الخلفية: لو المحتوى اتغيّر من اللوحة نعيد التحميل مرة واحدة
    renderAll();
    syncFromSheet().then(changed => { if (changed) location.reload(); });
  });
})();
