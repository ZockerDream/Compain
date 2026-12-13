/* Compain web app. Plain JavaScript, no build step. Talks only to the Compain API. */
(function () {
  "use strict";

  /* ---------- helpers ---------- */
  var SVG_NS = "http://www.w3.org/2000/svg";
  function $(id) { return document.getElementById(id); }

  function el(tag, attrs) {
    var node = document.createElement(tag);
    var children = Array.prototype.slice.call(arguments, 2);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === "class") node.className = v;
      else if (k === "text") node.textContent = v;
      else if (k.indexOf("on") === 0) node.addEventListener(k.slice(2), v);
      else if (k === "checked" || k === "disabled" || k === "selected") node[k] = !!v;
      else node.setAttribute(k, v === true ? "" : v);
    });
    function add(c) {
      if (c === null || c === undefined || c === false) return;
      if (Array.isArray(c)) { c.forEach(add); return; }
      node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    }
    children.forEach(add);
    return node;
  }

  function icon(name, cls) {
    var svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "ic " + (cls || ""));
    svg.setAttribute("aria-hidden", "true");
    var use = document.createElementNS(SVG_NS, "use");
    use.setAttribute("href", "#" + name);
    svg.appendChild(use);
    return svg;
  }

  function toast(msg) {
    var t = $("toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.classList.remove("show"); }, 2200);
  }

  function initials(name) {
    var parts = String(name || "?").trim().split(/\s+/);
    return ((parts[0] || "?")[0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
  }

  // Avatar: the character's picture if there is one, otherwise the initials.
  function avatar(name, characterId, hasPicture, cls) {
    var box = el("span", { class: "avatar" + (cls ? " " + cls : ""), text: hasPicture ? null : initials(name) });
    if (hasPicture && characterId) {
      var img = el("img", { src: "/api/characters/" + characterId + "/picture", alt: "", loading: "lazy",
        style: "width:100%;height:100%;object-fit:cover;border-radius:inherit;display:block" });
      img.addEventListener("error", function () { box.textContent = initials(name); });
      box.appendChild(img);
    }
    return box;
  }

  // The character's picture, large (cards), or null without one. A click shows it full size.
  function coverPicture(name, characterId, hasPicture, cls) {
    if (!hasPicture || !characterId) return null;
    var btn = el("button", { class: "char-cover" + (cls ? " " + cls : ""), type: "button", "aria-label": "Show the picture of " + name + " in full size",
      onclick: function () { openPicture(name, characterId); } },
      el("img", { src: "/api/characters/" + characterId + "/picture", alt: "", loading: "lazy" }));
    btn.querySelector("img").addEventListener("error", function () { btn.remove(); });
    return btn;
  }

  // Full-size picture over the page. Click anywhere or Escape closes it.
  function openPicture(name, characterId) {
    var box = el("div", { class: "lightbox", role: "dialog", "aria-modal": "true", "aria-label": name },
      el("img", { src: "/api/characters/" + characterId + "/picture", alt: name }),
      el("div", { class: "lightbox-name", text: name }));
    function close() { box.remove(); document.removeEventListener("keydown", onKey); }
    function onKey(e) { if (e.key === "Escape") close(); }
    box.addEventListener("click", close);
    document.addEventListener("keydown", onKey);
    document.body.appendChild(box);
  }

  // The user's own profile picture, or initials.
  function userAvatar(u, cls, style) {
    var box = el("span", { class: "avatar alt" + (cls ? " " + cls : ""), style: style || null, text: u.has_avatar ? null : initials(u.display_name || u.username) });
    if (u.has_avatar) box.appendChild(el("img", { src: "/api/users/" + u.id + "/avatar?v=" + (u._v || 0), alt: "",
      style: "width:100%;height:100%;object-fit:cover;border-radius:inherit;display:block" }));
    return box;
  }

  function fmtTime(iso) {
    if (!iso) return "";
    var d = new Date(iso), now = new Date();
    if (d.toDateString() === now.toDateString()) return d.toTimeString().slice(0, 5);
    var y = new Date(now); y.setDate(now.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return "Yesterday";
    return d.toLocaleDateString();
  }

  async function api(path, opts) {
    opts = opts || {};
    var init = { method: opts.method || "GET", credentials: "same-origin", headers: {} };
    if (opts.body !== undefined) {
      init.headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(opts.body);
    }
    var r = await fetch(path, init);
    var data = null;
    try { data = await r.json(); } catch (e) { data = null; }
    if (!r.ok) {
      var detail = data && data.detail;
      if (Array.isArray(detail)) detail = detail.map(function (d) { return d.msg; }).join("; ");
      var err = new Error(detail || ("Request failed (" + r.status + ")"));
      err.status = r.status;
      throw err;
    }
    return data;
  }

  /* ---------- preferences (per device) ---------- */
  var PALETTES = [
    { id: "ember", name: "Ember", color: "#e8703a" },
    { id: "indigo", name: "Indigo", color: "#6366f1" },
    { id: "emerald", name: "Emerald", color: "#10b981" },
    { id: "ocean", name: "Ocean", color: "#0ea5e9" },
    { id: "rose", name: "Rose", color: "#f43f5e" },
    { id: "amber", name: "Amber", color: "#f59e0b" },
    { id: "mono", name: "Mono", color: "#52525b" }
  ];
  var OLD_PALETTES = { forest: "emerald", violet: "indigo" };
  var DESIGNS = [
    { id: "classic", name: "Classic", sub: "Sidebar, solid surfaces", glassy: false, top: false },
    { id: "glass", name: "Glass", sub: "Glass panels over a background", glassy: true, top: false },
    { id: "modern", name: "Modern", sub: "Navigation on top, calm surfaces", glassy: false, top: true },
    { id: "modern-glass", name: "Modern Glass", sub: "Navigation on top, glass over a background", glassy: true, top: true }
  ];
  // The Android app offers only these (per device, see activeDesign). V3 exists only there, on phones.
  var APP_DESIGNS = [
    { id: "classic", name: "Classic", sub: "Sidebar, solid surfaces", glassy: false, top: false },
    { id: "glass", name: "Glass", sub: "Glass panels over a background", glassy: true, top: false },
    { id: "v3", name: "V3", sub: "Floating bottom bar, flat bubbles. Phones only.", glassy: false, top: false, v3: true },
    { id: "v4", name: "V4", sub: "Black, gradient bubbles, icon bar. Phones only.", glassy: false, top: false, v4: true }
  ];
  // V4 bottom bar: icon-only, in this order. Other designs keep the NAV order.
  var V4_BAR = ["home", "characters", "chats", "community", "profile"];
  var BACKGROUNDS = [["dusk", "Dusk"], ["night", "Night"], ["forest", "Forest"], ["none", "None"], ["custom", "My picture"]];
  var MODELS = [
    { value: "self", label: "Self-hosted model (unlimited)" },
    { value: "hosted", label: "Hosted API (daily limit)" }
  ];
  var REPLY_LENGTHS = [["short", "Short"], ["medium", "Medium"], ["long", "Long"], ["xlong", "Extra long"]];
  var CONTEXTS = [[20, "Last 20 messages"], [60, "Last 60 messages + summary"], [200, "Last 200 messages + summary"]];

  function loadPrefs() {
    var p = { palette: "ember", mode: "system", replyLength: "short", ctx: 60, language: "auto", uiLanguage: "en",
      design: "classic", bg: "dusk", blur: 22, alpha: 52, dim: 20 };
    try {
      var raw = localStorage.getItem("compain-prefs");
      if (raw) Object.assign(p, JSON.parse(raw));
    } catch (e) { /* private window or blocked storage: defaults apply */ }
    return p;
  }
  function savePrefs() {
    try { localStorage.setItem("compain-prefs", JSON.stringify(prefs)); } catch (e) { /* ignore */ }
    // Also on the server, so every device of this user looks the same.
    if (me) api("/api/auth/preferences", { method: "PUT", body: prefs }).catch(function () { /* offline: kept on this device */ });
  }
  // The Android app has its own design, stored on that device only (localStorage "compain.app.design").
  // The browser keeps the design in the account preferences. The two are independent.
  function inAppShell() {
    return !!(window.CompainApp && typeof window.CompainApp.serverUrl === "function");
  }
  function activeDesign() {
    if (inAppShell()) {
      var d = null;
      try { d = localStorage.getItem("compain.app.design"); } catch (e) { /* blocked storage: default */ }
      return APP_DESIGNS.some(function (x) { return x.id === d; }) ? d : "classic";
    }
    return prefs.design || "classic";
  }
  function applyPrefs() {
    if (window.CompainI18n) window.CompainI18n.setLanguage(prefs.uiLanguage);
    if (OLD_PALETTES[prefs.palette]) prefs.palette = OLD_PALETTES[prefs.palette];
    var root = document.documentElement;
    root.setAttribute("data-design", activeDesign());
    root.setAttribute("data-bg", prefs.bg || "dusk");
    // Own background picture (only this user sees it); the version forces a reload after a new upload.
    if (prefs.bg === "custom") root.style.setProperty("--user-bg", 'url("/api/auth/background?v=' + (state.bgVersion || 0) + '")');
    root.style.setProperty("--g-blur", (prefs.blur == null ? 22 : prefs.blur) + "px");
    root.style.setProperty("--g-alpha", String((prefs.alpha == null ? 52 : prefs.alpha) / 100));
    root.style.setProperty("--g-dim", String((prefs.dim == null ? 20 : prefs.dim) / 100));
    document.documentElement.setAttribute("data-palette", prefs.palette);
    if (prefs.mode === "system") document.documentElement.removeAttribute("data-mode");
    else document.documentElement.setAttribute("data-mode", prefs.mode);
    applyContrast();
  }

  /* ---------- readable colours (WCAG contrast) ----------
     Every colour theme, light or dark: text on the accent colour and accent-coloured text must stay readable
     (at least 4.5 : 1). Worked out from the accent the theme really uses, so new themes are covered too:
     --accent-fg  text on accent surfaces (white or near black, whichever reads better)
     --accent-bg  the accent for surfaces with text, nudged a little if neither text colour reaches 4.5
     --accent-2   the second colour of accent gradients (own messages, hero, initials), moving away from the text
     --accent-text  accent-coloured text and links on the page background */
  function rgbOf(value) {
    var probe = document.createElement("span");
    probe.style.color = value;
    probe.style.display = "none";
    document.body.appendChild(probe);
    var c = getComputedStyle(probe).color;
    probe.remove();
    var n = (c.match(/-?[\d.]+/g) || []).map(Number);
    if (c.indexOf("color(srgb") === 0) n = n.map(function (v, i) { return i < 3 ? v * 255 : v; });
    return n.length >= 3 ? n.slice(0, 3) : null;
  }
  function luminance(c) {
    return c.map(function (v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); })
      .reduce(function (sum, v, i) { return sum + v * [0.2126, 0.7152, 0.0722][i]; }, 0);
  }
  function contrast(a, b) { var x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  function mixRgb(a, b, t) { return a.map(function (v, i) { return Math.round(v + (b[i] - v) * t); }); }
  function css(c) { return "rgb(" + c.join(" ") + ")"; }
  function applyContrast() {
    if (!document.body) return;
    var root = document.documentElement, cs = getComputedStyle(root);
    ["--accent-fg", "--accent-bg", "--accent-2", "--accent-text"].forEach(function (k) { root.style.removeProperty(k); });
    var accent = rgbOf(cs.getPropertyValue("--accent").trim());
    var bg = rgbOf(cs.getPropertyValue("--bg").trim());
    var fg = rgbOf(cs.getPropertyValue("--fg").trim());
    if (!accent || !bg || !fg) return;
    var WHITE = [255, 255, 255], DARK = [12, 12, 15];
    var onAccent = contrast(accent, WHITE) >= contrast(accent, DARK) ? WHITE : DARK;
    var away = onAccent === WHITE ? [0, 0, 0] : WHITE;
    var surface = accent;
    for (var t = 0; t <= 0.5 && contrast(surface, onAccent) < 4.6; t += 0.05) surface = mixRgb(accent, away, t);
    var second = mixRgb(surface, away, onAccent === WHITE ? 0.3 : 0.25);
    var text = accent;
    for (var u = 0; u <= 0.9 && contrast(text, bg) < 4.6; u += 0.05) text = mixRgb(accent, fg, u);
    root.style.setProperty("--accent-fg", css(onAccent));
    root.style.setProperty("--accent-bg", css(surface));
    root.style.setProperty("--accent-2", css(second));
    root.style.setProperty("--accent-text", css(text));
  }
  if (window.matchMedia) {
    var schemeQuery = window.matchMedia("(prefers-color-scheme: dark)");
    if (schemeQuery.addEventListener) schemeQuery.addEventListener("change", function () { applyContrast(); });
  }

  /* ---------- state ---------- */
  var prefs = loadPrefs();
  var me = null;
  var state = { chatId: null, cfilter: "all", query: "", communityFilter: "all", adminTab: "overview", editing: null, sending: false, route: "home" };

  /* ---------- navigation ---------- */
  var NAV = [
    { id: "home", label: "Home", icon: "i-home" },
    { id: "chats", label: "Chats", icon: "i-chat" },
    { id: "characters", label: "Characters", icon: "i-users" },
    { id: "community", label: "Community", icon: "i-globe" },
    { id: "profile", label: "Profile", icon: "i-user" },
    { id: "settings", label: "Settings", icon: "i-gear" },
    { id: "help", label: "Help", icon: "i-help" }
  ];
  var VIEWS = ["home", "chats", "characters", "community", "profile", "settings", "help", "admin"];

  function buildNav() {
    var desk = $("nav-desktop"), bar = $("bottombar");
    desk.textContent = "";
    bar.textContent = "";
    NAV.forEach(function (n) {
      desk.appendChild(el("button", { "data-go": n.id, onclick: function () { go(n.id); } }, icon(n.icon), el("span", { text: n.label }),
        n.id === "help" ? el("i", { class: "badge nav-badge help-badge", hidden: true }) : null));
    });
    if (me && me.role === "admin") {
      desk.appendChild(el("button", { "data-go": "admin", onclick: function () { go("admin"); } }, icon("i-shield"), el("span", { text: "Server Management" })));
    }
    var barItems = activeDesign() === "v4"
      ? V4_BAR.map(function (id) { return NAV.filter(function (n) { return n.id === id; })[0]; })
      : NAV.slice(0, 5);
    barItems.forEach(function (n) {
      bar.appendChild(el("button", { "data-go": n.id, onclick: function () { go(n.id); } }, icon(n.icon), el("span", { text: n.label }),
        n.id === "profile" ? el("i", { class: "badge nav-badge help-badge", hidden: true }) : null));
    });
    var pills = $("topnav-pills");
    pills.textContent = "";
    NAV.concat(me && me.role === "admin" ? [{ id: "admin", label: "Server Management", icon: "i-shield" }] : []).forEach(function (n) {
      pills.appendChild(el("button", { "data-go": n.id, onclick: function () { go(n.id); } }, icon(n.icon, "sm"), el("span", { text: n.label }),
        n.id === "help" ? el("i", { class: "badge nav-badge help-badge", hidden: true }) : null));
    });
    updateHelpBadge();
  }

  function go(route) {
    var parts = String(route || "home").split("/");
    var name = parts[0];
    if (name === "chat" || (name === "chats" && parts[1])) { name = "chats"; if (parts[1]) state.chatId = Number(parts[1]); }
    if (name === "help") {
      if (parts[1] && HELP_TABS.indexOf(parts[1]) !== -1) state.helpTab = parts[1];
      state.ticketId = parts[1] === "support" && parts[2] ? Number(parts[2]) : (parts[1] ? null : state.ticketId);
    }
    if (VIEWS.indexOf(name) === -1) name = "home";
    if (name === "admin" && (!me || me.role !== "admin")) name = "home";
    var openChat = name === "chats" && parts.length > 1;
    document.body.setAttribute("data-chat", openChat ? "1" : "0");

    state.route = name;
    VIEWS.forEach(function (v) { $("view-" + v).classList.toggle("hidden", v !== name); });
    closePopover();
    document.querySelectorAll(".nav button, .bottombar button, .topnav-pills button").forEach(function (b) {
      if (b.getAttribute("data-go") === name) b.setAttribute("aria-current", "page");
      else b.removeAttribute("aria-current");
    });

    var hash = "#" + (name === "chats" && openChat ? "chats/" + state.chatId : name === "help" ? helpHash() : name);
    if (location.hash !== hash) history.replaceState(null, "", hash);
    window.scrollTo(0, 0);

    var renderers = { home: renderHome, chats: renderChats, characters: renderCharacters, community: renderCommunity, profile: renderProfile, settings: renderSettings, help: renderHelp, admin: renderAdmin };
    Promise.resolve(renderers[name]()).catch(function (e) { toast(e.message); });
  }

  /* ---------- home ---------- */
  async function renderHome() {
    var view = $("view-home");
    view.textContent = "";
    var chats = await api("/api/chats");
    var latest = chats[0];
    var used = me.hosted_used_today, limit = me.hosted_limit;

    var hero = el("div", { class: "hero" },
      el("div", { class: "caps", style: "color:rgba(255,255,255,.8)", text: "Welcome back" }),
      el("h1", { style: "margin-top:8px", text: latest ? "Pick up where you left off." : "Create your first character." }),
      el("p", { text: latest ? "Your most recent conversation is below. Messages sync to every device." : "Characters are the people you chat with. Make one, then start a chat." }),
      latest ? el("button", { class: "hero-chat", onclick: function () { go("chat/" + latest.id); } },
        avatar(latest.character_name, latest.character_id, latest.character_has_picture),
        el("span", { class: "grow" },
          el("span", { style: "display:block;font-weight:600", text: latest.title }),
          el("span", { style: "display:block;font-size:13px;opacity:.85", class: "ellipsis", text: plain(latest.last_message) || "No messages yet" }))) : null,
      el("div", { class: "actions" },
        el("button", { class: "primary", onclick: function () { go("chats"); } }, "Open chats"),
        el("button", { onclick: function () { go("characters"); } }, "My characters"),
        el("button", { onclick: function () { go("community"); } }, "Community")));

    var stats = el("div", { class: "grid grid-3", style: "margin-top:18px" },
      statCard("i-chat", "Chats", String(chats.length), "conversations"),
      statCard("i-bolt", "Messages", String(chats.reduce(function (a, c) { return a + c.message_count; }, 0)), "in all chats"),
      el("div", { class: "card stat-card" },
        el("div", { class: "ic-wrap" }, icon("i-clock")),
        el("div", { class: "caps", text: "Hosted API today" }),
        el("div", { class: "stat" }, String(used), el("span", { class: "muted", style: "font-size:16px", text: " / " + limit })),
        el("div", { class: "meter", style: "margin-top:10px" }, el("span", { style: "width:" + Math.min(100, Math.round(used / Math.max(1, limit) * 100)) + "%" }))));

    var recent = chats.slice(0, 5).map(function (c) {
      return el("li", null,
        avatar(c.character_name, c.character_id, c.character_has_picture, "sm"),
        el("div", { class: "grow", style: "min-width:0" },
          el("div", { class: "ellipsis", text: c.character_name + " · " + c.title }),
          el("div", { class: "muted small ellipsis", text: plain(c.last_message) || "No messages yet" })),
        el("span", { class: "time", text: fmtTime(c.updated_at) }));
    });

    view.appendChild(hero);
    view.appendChild(stats);
    view.appendChild(el("div", { class: "grid grid-2", style: "margin-top:18px" },
      el("div", { class: "card" },
        el("div", { class: "row", style: "justify-content:space-between;margin-bottom:16px" }, el("h2", { text: "Recent chats" })),
        recent.length ? el("ul", { class: "feed" }, recent) : el("p", { class: "muted", text: "No chats yet." })),
      el("div", { class: "card" },
        el("h2", { style: "margin-bottom:16px", text: "You" }),
        el("div", { class: "row", style: "margin-bottom:16px" },
          userAvatar(me, "lg"),
          el("div", { class: "grow" },
            el("div", { style: "font-weight:600;font-size:17px", text: me.display_name || me.username }),
            el("div", { class: "muted small", text: me.role === "admin" ? "Admin" : "User" }))),
        el("button", { onclick: function () { go("profile"); } }, "Open profile"))));
  }

  function statCard(iconId, label, value, sub) {
    return el("div", { class: "card stat-card lift" },
      el("div", { class: "ic-wrap" }, icon(iconId)),
      el("div", { class: "caps", text: label }),
      el("div", { class: "stat", text: value }),
      el("div", { class: "muted small", text: sub }));
  }

  /* ---------- chats ---------- */
  async function renderChats() {
    var view = $("view-chats");
    // Own actions and live updates can start two renders at once: only the newest one may draw.
    var mine = state.chatRender = (state.chatRender || 0) + 1;
    var chats = await api("/api/chats");
    if (mine !== state.chatRender) return;
    view.textContent = "";
    if (state.chatId && !chats.some(function (c) { return c.id === state.chatId; })) state.chatId = null;
    if (!state.chatId && chats.length && location.hash.indexOf("#chats/") === 0) state.chatId = chats[0].id;

    var search = el("input", { id: "chat-search", placeholder: "Search chats or characters", "aria-label": "Search chats", value: state.query });
    var searchTimer = null, searchSeq = 0;
    search.addEventListener("input", function () {
      state.query = search.value;
      if (state.query.trim().length < 2) { searchSeq++; hitBox.textContent = ""; } // no stale hits while the box is emptied
      drawList();
      clearTimeout(searchTimer);
      searchTimer = setTimeout(searchMessages, 250);
    });

    var chips = el("div", { class: "chips", role: "group", "aria-label": "Filter chats" });
    [["all", "All"], ["unread", "Unread"], ["pinned", "Pinned"], ["important", "Important"], ["bookmarks", "Bookmarks"]].forEach(function (f) {
      chips.appendChild(el("button", { class: "chip", "aria-pressed": state.cfilter === f[0] ? "true" : "false",
        onclick: function () { state.cfilter = f[0]; renderChats(); } }, f[1]));
    });

    var listBox = el("div", { class: "list-scroll", id: "chat-list" });
    var listPane = el("aside", { class: "list-pane", "aria-label": "Chat list" },
      el("div", { class: "list-head" }, el("div", { class: "search" }, icon("i-search", "sm"), search), chips), listBox);
    var convPane = el("section", { class: "conv-pane", id: "conv" });

    view.appendChild(el("div", { class: "page-head" },
      el("div", null, el("div", { class: "caps eyebrow", text: "Conversations" }), el("h1", { text: "Chats" }),
        el("p", { text: "Pick a conversation. Messages sync to every device." })),
      el("div", { class: "actions" },
        el("button", { id: "import-chats", onclick: function () { importChats(); } }, icon("i-up", "sm"), " Import chats"),
        el("button", { class: "primary", onclick: function () { go("characters"); } }, "New chat"))));
    view.appendChild(el("div", { class: "chats-shell" }, listPane, convPane));

    function visible() {
      var q = state.query.trim().toLowerCase();
      return chats.filter(function (c) {
        if (state.cfilter === "unread" && !c.unread) return false;
        if (state.cfilter === "pinned" && !c.pinned) return false;
        if (state.cfilter === "important" && c.important_count === 0) return false;
        if (!q) return true;
        return (c.title + " " + c.character_name + " " + c.last_message).toLowerCase().indexOf(q) !== -1;
      });
    }

    // A hit in the text of a message (search) or a bookmark: opens the chat at that message.
    function hitRow(x, q) {
      var snip = el("span", { class: "preview", style: "display:block" });
      var text = plain(x.snippet), at = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
      if (at >= 0) {
        snip.appendChild(document.createTextNode(text.slice(0, at)));
        snip.appendChild(el("mark", { text: text.slice(at, at + q.length) }));
        snip.appendChild(document.createTextNode(text.slice(at + q.length)));
      } else snip.textContent = text;
      return el("button", { class: "c-row hit-row", onclick: function () { state.jumpTo = x.message_id; if (state.chatId === x.chat_id) renderChats(); else go("chat/" + x.chat_id); } },
        avatar(x.character_name, x.character_id, x.character_has_picture),
        el("span", { class: "grow", style: "min-width:0" },
          el("span", { class: "top" },
            x.bookmarked ? icon("i-bookmark", "sm pin-ic") : null,
            el("span", { class: "title ellipsis", text: (x.role === "user" ? (me.persona_name || "You") : x.character_name) + " · " + x.chat_title }),
            el("span", { class: "time", text: fmtTime(x.created_at) })),
          snip));
    }

    var hitBox = el("div", { id: "message-hits" });
    async function searchMessages() {
      var q = state.query.trim(), seq = ++searchSeq;
      if (state.cfilter === "bookmarks") return;
      if (q.length < 2) { hitBox.textContent = ""; return; }
      var hits = [];
      try { hits = await api("/api/chats/search?q=" + encodeURIComponent(q)); } catch (e) { return; }
      if (seq !== searchSeq) return; // a newer search is running
      hitBox.textContent = "";
      hitBox.appendChild(el("div", { class: "caps group-label" }, el("span", { text: "In messages" }), " (" + hits.length + (hits.length >= 50 ? "+" : "") + ")"));
      if (!hits.length) hitBox.appendChild(el("div", { class: "muted small", style: "padding:6px 12px", text: "No message contains this text." }));
      hits.forEach(function (x) { hitBox.appendChild(hitRow(x, q)); });
    }

    function row(c) {
      return el("button", { class: "c-row", "aria-current": state.chatId === c.id ? "true" : "false",
        onclick: function () { go("chat/" + c.id); } },
        avatar(c.character_name, c.character_id, c.character_has_picture),
        el("span", { class: "grow", style: "min-width:0" },
          el("span", { class: "top" },
            c.pinned ? icon("i-pin", "sm pin-ic") : null,
            el("span", { class: "title ellipsis", text: c.title }),
            el("span", { class: "time", text: fmtTime(c.updated_at) })),
          el("span", { class: "preview ellipsis", style: "display:block", text: c.character_name + " · " + (plain(c.last_message) || (c.message_count ? "…" : "No messages yet")) })),
        // The open chat counts as read: it is on screen.
        c.unread && state.chatId !== c.id ? el("span", { class: "badge", "aria-label": c.unread + " unread", text: String(c.unread) }) : null);
    }

    function drawList() {
      listBox.textContent = "";
      if (state.cfilter === "bookmarks") return drawBookmarks();
      var items = visible();
      if (!items.length) {
        listBox.appendChild(el("div", { class: "empty" }, icon("i-search"), el("div", { text: chats.length ? "No chats match." : "No chats yet." }),
          el("div", { class: "small", text: chats.length ? "Try another search or filter." : "Start one from Characters." })));
        listBox.appendChild(hitBox); // lines inside messages can match even when no chat title does
        return;
      }
      var pinned = items.filter(function (c) { return c.pinned; });
      var rest = items.filter(function (c) { return !c.pinned; });
      if (pinned.length) { listBox.appendChild(el("div", { class: "caps group-label", text: "Pinned" })); pinned.forEach(function (c) { listBox.appendChild(row(c)); }); }
      if (rest.length) { listBox.appendChild(el("div", { class: "caps group-label", text: "Recent" })); rest.forEach(function (c) { listBox.appendChild(row(c)); }); }
      listBox.appendChild(hitBox);
    }

    var bookmarkList = null;
    // Live updates redraw only the list, not the open chat (see the "chats" message below).
    state.updateChatList = async function () {
      var fresh;
      try { fresh = await api("/api/chats"); } catch (e) { return; }
      if (!listBox.isConnected) return;
      chats = fresh;
      bookmarkList = null;
      drawList();
    };
    async function drawBookmarks() {
      if (!bookmarkList) { try { bookmarkList = await api("/api/chats/bookmarks"); } catch (e) { bookmarkList = []; } }
      listBox.textContent = "";
      var q = state.query.trim().toLowerCase();
      var items = bookmarkList.filter(function (x) { return !q || (x.snippet + " " + x.chat_title + " " + x.character_name).toLowerCase().indexOf(q) !== -1; });
      if (!items.length) {
        listBox.appendChild(el("div", { class: "empty" }, icon("i-bookmark"), el("div", { text: bookmarkList.length ? "No bookmarks match." : "No bookmarks yet." }),
          el("div", { class: "small", text: "Use Bookmark under a message to find a scene again." })));
        return;
      }
      listBox.appendChild(el("div", { class: "caps group-label", text: "Bookmarks" }));
      items.forEach(function (x) { listBox.appendChild(hitRow(x, state.query.trim())); });
    }
    drawList();
    if (state.query.trim().length >= 2) searchMessages();

    if (state.chatId) await renderConversation(convPane, state.chatId, chats, drawList);
    else convPane.appendChild(el("div", { class: "chat-empty" }, el("div", null,
      el("h2", { text: "Pick a conversation" }), el("p", { text: "Your chats stay here, synced to every device." }))));
  }

  /* ---------- Markdown in messages ----------
     Roleplay text uses *actions*, **emphasis**, `code`, lists and quotes. Rendered with DOM nodes only,
     so nothing in a message can inject HTML. */
  function mdInline(text) {
    var out = [];
    // An action that is still being written (or was cut off by Stop) has no closing star yet: close it.
    var singles = (text.replace(/\*\*/g, "").match(/\*/g) || []).length;
    if (singles % 2 === 1) text = text + "*";
    // Order matters: *** before ** before *; ` and ~~ too.
    var re = /(\*\*\*[^*\n]+?\*\*\*|\*\*[^*\n]+?\*\*|\*[^*\n]+?\*|_[^_\n]+?_|`[^`\n]+?`|~~[^~\n]+?~~)/g;
    var last = 0, m;
    while ((m = re.exec(text)) !== null) {
      if (m.index > last) out.push(document.createTextNode(text.slice(last, m.index)));
      var t = m[0];
      if (t.indexOf("***") === 0) out.push(el("strong", null, el("em", { text: t.slice(3, -3) })));
      else if (t.indexOf("**") === 0) out.push(el("strong", { text: t.slice(2, -2) }));
      else if (t[0] === "*" || t[0] === "_") out.push(el("em", { text: t.slice(1, -1) }));
      else if (t[0] === "`") out.push(el("code", { text: t.slice(1, -1) }));
      else out.push(el("del", { text: t.slice(2, -2) }));
      last = m.index + t.length;
    }
    if (last < text.length) out.push(document.createTextNode(text.slice(last)));
    return out;
  }

  function mdRender(text) {
    var box = document.createDocumentFragment();
    var lines = String(text || "").replace(/\r/g, "").split("\n");
    var para = [], list = null, listTag = null, quote = null;
    function flush() {
      if (para.length) {
        var p = el("p");
        para.forEach(function (l, i) { if (i) p.appendChild(el("br")); mdInline(l).forEach(function (n) { p.appendChild(n); }); });
        (quote || box).appendChild(p);
        para = [];
      }
    }
    function endList() { list = null; listTag = null; }
    lines.forEach(function (raw) {
      var line = raw.replace(/\s+$/, "");
      var ul = /^\s*[-•]\s+(.*)$/.exec(line), ol = /^\s*\d+[.)]\s+(.*)$/.exec(line), q = /^>\s?(.*)$/.exec(line), h = /^#{1,3}\s+(.*)$/.exec(line);
      if (!line.trim()) { flush(); endList(); quote = null; return; }
      if (ul || ol) {
        flush();
        var tag = ul ? "ul" : "ol";
        if (!list || listTag !== tag) { list = el(tag); listTag = tag; (quote || box).appendChild(list); }
        var li = el("li"); mdInline((ul || ol)[1]).forEach(function (n) { li.appendChild(n); }); list.appendChild(li);
        return;
      }
      endList();
      if (q) { flush(); if (!quote) { quote = el("blockquote"); box.appendChild(quote); } para.push(q[1]); return; }
      if (h) { flush(); var s = el("p", { class: "md-h" }); mdInline(h[1]).forEach(function (n) { s.appendChild(n); }); box.appendChild(s); return; }
      if (quote) { flush(); quote = null; }
      para.push(line);
    });
    flush();
    return box;
  }

  function setBubble(bubble, text) {
    bubble.textContent = "";
    bubble.appendChild(mdRender(text));
  }

  // List previews: the text without Markdown signs.
  function plain(text) { return String(text || "").replace(/(\*\*\*|\*\*|\*|__|_|~~|`)/g, "").replace(/^>\s?/gm, ""); }

  /* ---------- sound when a reply is complete (Settings → Sound) ---------- */
  var audioCtx = null;
  function chime() {
    if (!prefs.sound) return;
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      var now = audioCtx.currentTime;
      [660, 880].forEach(function (f, i) {
        var o = audioCtx.createOscillator(), g = audioCtx.createGain();
        o.type = "sine"; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, now + i * 0.12);
        g.gain.exponentialRampToValueAtTime(0.12, now + i * 0.12 + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.12 + 0.25);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(now + i * 0.12); o.stop(now + i * 0.12 + 0.3);
      });
    } catch (e) { /* no audio: fine */ }
  }

  /* ---------- conversation ---------- */

  // ---------- speech to text: dictation into the chat field (never a voice message) ----------
  // Android app: the phone's own recogniser, through window.CompainApp (MainActivity). Browser: the browser's
  // speech service. In Chrome and Edge that service is run by Google, so the voice leaves the server; the
  // button's tooltip says so. Nothing is recorded or sent as audio by Compain itself.
  var dictation = null; // { field, base, button, engine, rec } while the microphone is on
  function dictationEngine() {
    if (window.CompainApp && typeof window.CompainApp.dictationAvailable === "function") {
      try { if (window.CompainApp.dictationAvailable()) return "native"; } catch (e) { /* old app: browser path */ }
    }
    return (window.SpeechRecognition || window.webkitSpeechRecognition) ? "browser" : null;
  }
  // German or English, following the interface language.
  function dictationLang() {
    var de = prefs.uiLanguage === "de" || (prefs.uiLanguage !== "en" && (navigator.language || "").indexOf("de") === 0);
    return de ? "de-DE" : "en-US";
  }
  // What went wrong, in words. Browser error names and the Android recogniser's names both end up here.
  function dictationErrorText(code) {
    var texts = {
      "unavailable": "Speech to text is not available on this device.",
      "network": "The speech service cannot be reached. It needs an internet connection.",
      "network-timeout": "The speech service cannot be reached. It needs an internet connection.",
      "server": "The speech service has an error. Try again in a moment.",
      "server-disconnected": "The speech service has an error. Try again in a moment.",
      "not-allowed": "Allow the microphone for this site, then try again.",
      "service-not-allowed": "Allow the microphone for this site, then try again.",
      "permission": "Allow the microphone for Compain, then tap the button again.",
      "audio-capture": "No microphone found.",
      "audio": "The microphone does not deliver sound.",
      "language-not-supported": "This language is not available for speech to text.",
      "language-unavailable": "This language is not available for speech to text.",
      "busy": "The speech recogniser is busy. Try again in a moment.",
      "too-many-requests": "Too many speech requests. Try again in a moment.",
      "client": "The phone's speech recogniser has an error. Check that its speech service is installed and set up."
    };
    return texts[code] || ("Speech to text stopped (" + code + ").");
  }
  function endDictation() {
    if (!dictation) return;
    dictation.button.classList.remove("on");
    dictation.button.setAttribute("aria-pressed", "false");
    dictation = null;
  }
  function stopDictation() {
    if (!dictation) return;
    if (dictation.engine === "native") { window.CompainApp.stopDictation(); endDictation(); }
    else if (dictation.rec) { dictation.rec.stop(); } // onend closes it
  }
  function startDictation(field, button) {
    if (dictation) { stopDictation(); return; }
    var engine = dictationEngine();
    if (!engine) { toast("Speech to text is not available on this device."); return; }
    // Browsers give no microphone on plain http (only https and localhost), and then the speech service never starts.
    if (engine === "browser" && !window.isSecureContext) { toast("Speech to text needs https or localhost. The browser does not allow the microphone on this address."); return; }
    dictation = { field: field, base: field.value ? field.value.replace(/\s*$/, " ") : "", button: button, engine: engine, rec: null };
    button.classList.add("on");
    button.setAttribute("aria-pressed", "true");
    if (engine === "native") { window.CompainApp.startDictation(dictationLang()); return; }
    var Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
    var rec = new Rec();
    var finalText = "";
    rec.lang = dictationLang();
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = function (e) {
      var interim = "";
      for (var i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) finalText += e.results[i][0].transcript; else interim += e.results[i][0].transcript;
      }
      if (dictation) dictation.field.value = dictation.base + finalText + interim;
    };
    rec.onerror = function (e) {
      if (e.error !== "no-speech" && e.error !== "aborted") { endDictation(); toast(dictationErrorText(e.error)); }
    };
    rec.onend = function () { endDictation(); };
    dictation.rec = rec;
    rec.start();
  }
  // Results from the Android app (window.compainDictation, called by MainActivity).
  window.compainDictation = function (state, text) {
    if (!dictation) return;
    if (state === "partial" || state === "final") dictation.field.value = dictation.base + text;
    else if (state === "end") endDictation();
    else if (state === "listening") { /* the button already shows it */ }
    else if (state === "permission") { endDictation(); toast("Allow the microphone for Compain, then tap the button again."); }
    else if (state === "permitted") { toast("Microphone allowed. Tap the button again to dictate."); }
    else if (state === "error") { endDictation(); toast(dictationErrorText(text)); }
  };
  function dictationButton(field) {
    var engine = dictationEngine();
    var b = el("button", { class: "dictate", type: "button", "aria-label": "Speech to text", "aria-pressed": "false",
      title: engine === "browser" ? "Speech to text: speak, the text goes into the field. The browser's speech service hears your voice (Chrome and Edge: Google)." : "Speech to text: speak, the text goes into the field." },
      icon("i-speech"));
    if (!engine) b.hidden = true;
    b.addEventListener("click", function () { startDictation(field, b); });
    return b;
  }

  async function renderConversation(pane, chatId, chats, drawList) {
    var chat = await api("/api/chats/" + chatId);
    if (!pane.isConnected) return; // a newer render replaced this one meanwhile
    pane.textContent = "";

    var modelSel = el("select", { class: "model-select", id: "chat-model", "aria-label": "Model for this chat" });
    MODELS.forEach(function (m) { modelSel.appendChild(el("option", { value: m.value, selected: chat.model === m.value, text: m.label })); });
    modelSel.addEventListener("change", async function () {
      try {
        await api("/api/chats/" + chatId, { method: "PATCH", body: { model: modelSel.value } });
        toast("Model for this chat: " + modelSel.options[modelSel.selectedIndex].text);
      } catch (e) { toast(e.message); }
    });

    var pinBtn = el("button", { class: "ghost icon-only", "aria-label": "Pin chat", "aria-pressed": chat.pinned ? "true" : "false",
      onclick: async function () {
        try { await api("/api/chats/" + chatId, { method: "PATCH", body: { pinned: !chat.pinned } }); renderChats(); }
        catch (e) { toast(e.message); }
      } }, icon("i-pin"));
    // Export: JSON (can be imported again) or Markdown (to read and print).
    var exportMenu = el("div", { class: "pop-menu hidden", id: "export-menu", role: "menu" },
      el("a", { class: "btn ghost", role: "menuitem", href: "/api/export/chat/" + chatId + "?format=md", download: "" }, "Markdown (to read)"),
      el("a", { class: "btn ghost", role: "menuitem", href: "/api/export/chat/" + chatId, download: "" }, "JSON (to import again)"));
    function setExportMenu(open) {
      exportMenu.classList.toggle("hidden", !open);
      exportBtn.setAttribute("aria-expanded", open ? "true" : "false");
      // A click anywhere else closes it (registered after this click has finished).
      if (open) setTimeout(function () {
        document.addEventListener("click", function close(ev) {
          if (exportMenu.contains(ev.target) && !ev.target.closest("a")) { document.addEventListener("click", close, { once: true }); return; }
          exportMenu.classList.add("hidden"); exportBtn.setAttribute("aria-expanded", "false");
        }, { once: true });
      }, 0);
    }
    var exportBtn = el("button", { class: "ghost icon-only", id: "export-btn", "aria-label": "Export this chat", "aria-haspopup": "menu", "aria-expanded": "false",
      onclick: function () { if (exportMenu.classList.contains("hidden")) setExportMenu(true); } }, icon("i-down"));
    var exportLink = el("div", { class: "pop-wrap" }, exportBtn, exportMenu);
    // Delete the whole chat (messages, versions, bookmarks, summary, relationship), after asking once.
    var deleteMenu = el("div", { class: "pop-menu delete-menu hidden", id: "delete-menu", role: "dialog", "aria-label": "Delete this chat" },
      el("p", { class: "small", text: "Delete this chat with all its messages? This cannot be undone. The character stays." }),
      el("div", { class: "row", style: "gap:6px;justify-content:flex-end" },
        el("button", { class: "ghost", onclick: function () { deleteMenu.classList.add("hidden"); } }, "Cancel"),
        el("button", { class: "danger-btn", id: "delete-chat-confirm", onclick: async function () {
          this.disabled = true;
          state.chatId = null; // so that a live update during the delete does not load this chat again
          try {
            await api("/api/chats/" + chatId, { method: "DELETE" });
            toast("Chat deleted");
            go("chats");
            renderChats();
          } catch (e) { this.disabled = false; state.chatId = chatId; toast(e.message); }
        } }, "Delete chat")));
    var deleteBtn = el("button", { class: "ghost icon-only", id: "delete-chat", "aria-label": "Delete this chat", "aria-haspopup": "dialog",
      onclick: function (ev) {
        ev.stopPropagation();
        var open = deleteMenu.classList.toggle("hidden") === false;
        if (open) setTimeout(function () {
          document.addEventListener("click", function close(e2) {
            if (deleteMenu.contains(e2.target)) { document.addEventListener("click", close, { once: true }); return; }
            deleteMenu.classList.add("hidden");
          }, { once: true });
        }, 0);
      } }, icon("i-trash"));
    var deleteWrap = el("div", { class: "pop-wrap" }, deleteBtn, deleteMenu);

    // Bookmarks of this chat: a list to jump back to a scene.
    var marks = chat.messages.filter(function (m) { return m.bookmarked; });
    var bookmarkBox = el("div", { class: "bookmark-box hidden", id: "bookmark-box" },
      el("div", { class: "caps", style: "width:100%", text: "Bookmarks" }),
      marks.length ? marks.map(function (m) {
        return el("button", { class: "bm-row", onclick: function () { jump(m.id); } },
          icon("i-bookmark", "sm"), el("span", { class: "preview ellipsis", text: (m.role === "user" ? "" : (m.character_name || chat.character_name) + ": ") + plain(m.content).slice(0, 140) }));
      }) : el("div", { class: "muted small", text: "No bookmarks yet. Use Bookmark under a message to find a scene again." }));
    var bookmarkBtn = el("button", { class: "ghost icon-only", id: "bookmarks-btn", "aria-label": "Bookmarks in this chat", "aria-pressed": "false",
      onclick: function () { var open = bookmarkBox.classList.toggle("hidden") === false; bookmarkBtn.setAttribute("aria-pressed", open ? "true" : "false"); } },
      icon("i-bookmark"), marks.length ? el("span", { class: "mini-count", text: String(marks.length) }) : null);
    // Relationship: how the character feels about you. Judged by the model every few messages; you can adjust it.
    var rel = chat.relation;
    var relationBox = el("div", { class: "relation-box hidden", id: "relation-box" });
    function relationMeter(label, value, id) {
      return el("div", { class: "rel-meter" },
        el("div", { class: "row", style: "justify-content:space-between" }, el("span", { text: label }), el("b", { id: id, text: String(value) })),
        el("div", { class: "meter" }, el("span", { style: "width:" + value + "%" })));
    }
    async function relationCall(path, method, body, busyBtn) {
      if (busyBtn) { busyBtn.disabled = true; busyBtn.textContent = "Checking…"; }
      try { await api("/api/chats/" + chatId + "/relation" + path, { method: method, body: body }); state.keepPanels = { relation: true }; renderChats(); }
      catch (e) { toast(e.message); if (busyBtn) { busyBtn.disabled = false; busyBtn.textContent = "Check now"; } }
    }
    function drawRelation(editing) {
      relationBox.textContent = "";
      relationBox.appendChild(el("div", { class: "caps", text: "Relationship" }));
      if (!rel.enabled) {
        relationBox.appendChild(el("p", { class: "muted small", text: "Turned off in this chat: the character does not keep track of how they feel about you." }));
        relationBox.appendChild(el("div", { class: "row" }, el("button", { class: "primary", id: "relation-on", onclick: function () { relationCall("", "PATCH", { enabled: true }); } }, "Turn on")));
        return;
      }
      if (editing) {
        var trust = el("input", { type: "range", min: "0", max: "100", value: String(rel.trust), id: "rel-trust", "aria-label": "Trust" });
        var aff = el("input", { type: "range", min: "0", max: "100", value: String(rel.affection), id: "rel-affection", "aria-label": "Affection" });
        var tOut = el("b", { text: String(rel.trust) }), aOut = el("b", { text: String(rel.affection) });
        trust.addEventListener("input", function () { tOut.textContent = trust.value; });
        aff.addEventListener("input", function () { aOut.textContent = aff.value; });
        var mood = el("input", { id: "rel-mood", maxlength: "64", placeholder: "for example curious", value: rel.mood });
        var note = el("input", { id: "rel-note", maxlength: "400", placeholder: "How the character sees you", value: rel.note });
        relationBox.appendChild(el("div", { class: "form", style: "gap:10px" },
          el("label", { for: "rel-trust" }, el("span", { text: "Trust" }), " ", tOut), trust,
          el("label", { for: "rel-affection" }, el("span", { text: "Affection" }), " ", aOut), aff,
          el("div", null, el("label", { for: "rel-mood", text: "Mood" }), mood),
          el("div", null, el("label", { for: "rel-note", text: "How the character sees you" }), note),
          el("div", { class: "row", style: "flex-wrap:wrap" },
            el("button", { class: "primary", id: "relation-save", onclick: function () {
              relationCall("", "PATCH", { trust: +trust.value, affection: +aff.value, mood: mood.value, note: note.value }); } }, "Save"),
            el("button", { onclick: function () { drawRelation(false); } }, "Cancel"))));
        return;
      }
      relationBox.appendChild(el("div", { class: "rel-grid" },
        relationMeter("Trust", rel.trust, "rel-trust-value"), relationMeter("Affection", rel.affection, "rel-affection-value")));
      if (rel.mood || rel.note) relationBox.appendChild(el("p", { class: "rel-note", id: "rel-text" },
        rel.mood ? el("span", { class: "pill", text: rel.mood }) : null, rel.note ? " " + rel.note : ""));
      relationBox.appendChild(el("p", { class: "muted small", text: rel.set
        ? "The character knows this and acts on it. It is judged again every few messages."
        : "Not judged yet. The model judges it every few messages, or press Check now." }));
      var checkBtn = el("button", { class: "primary", id: "relation-check", onclick: function () { relationCall("/check", "POST", null, checkBtn); } }, "Check now");
      relationBox.appendChild(el("div", { class: "row", style: "flex-wrap:wrap" }, checkBtn,
        el("button", { id: "relation-edit", onclick: function () { drawRelation(true); } }, "Adjust"),
        el("button", { class: "ghost", id: "relation-reset", onclick: function () { relationCall("", "DELETE"); } }, "Reset"),
        el("button", { class: "ghost", id: "relation-off", onclick: function () { relationCall("", "PATCH", { enabled: false }); } }, "Turn off")));
    }
    drawRelation(false);
    var relationBtn = el("button", { class: "ghost icon-only", id: "relation-btn", "aria-label": "Relationship with " + chat.character_name, "aria-pressed": "false",
      title: rel.enabled && rel.set ? "Trust " + rel.trust + " · Affection " + rel.affection + (rel.mood ? " · " + rel.mood : "") : "",
      onclick: function () { var open = relationBox.classList.toggle("hidden") === false; relationBtn.setAttribute("aria-pressed", open ? "true" : "false"); } },
      icon("i-heart"), rel.enabled && rel.set ? el("span", { class: "mini-count", text: String(rel.affection) }) : null);

    var summaryBox = el("div", { class: "conv-stats hidden", style: "display:block;font-size:13px;line-height:1.55;color:var(--fg)" },
      el("div", { class: "caps", style: "margin-bottom:6px", text: "Story so far" }),
      el("div", { text: chat.summary || "No summary yet. It is written automatically after every 40 messages and keeps long stories consistent." }));
    var infoBtn = el("button", { class: "ghost icon-only", "aria-label": "Story summary", "aria-pressed": "false",
      onclick: function () { var open = summaryBox.classList.toggle("hidden") === false; infoBtn.setAttribute("aria-pressed", open ? "true" : "false"); } }, icon("i-info"));

    // Search in this chat
    var searchBar = el("div", { class: "chat-search hidden" });
    var searchInput = el("input", { type: "search", placeholder: "Search in this chat", "aria-label": "Search in this chat" });
    var searchCount = el("span", { class: "muted small" });
    var hits = [], hitAt = -1;
    function runSearch() {
      var q = searchInput.value.trim().toLowerCase();
      hits = [];
      box.querySelectorAll(".msg").forEach(function (n) {
        n.classList.remove("hit", "hit-now");
        if (q && n.textContent.toLowerCase().indexOf(q) !== -1) { n.classList.add("hit"); hits.push(n); }
      });
      hitAt = hits.length ? hits.length - 1 : -1;
      showHit();
    }
    function showHit() {
      searchCount.textContent = hits.length ? (hitAt + 1) + " / " + hits.length : (searchInput.value.trim() ? "0" : "");
      hits.forEach(function (n, i) { n.classList.toggle("hit-now", i === hitAt); });
      if (hitAt >= 0) hits[hitAt].scrollIntoView({ block: "center", behavior: "smooth" });
    }
    searchInput.addEventListener("input", runSearch);
    searchInput.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); step(e.shiftKey ? 1 : -1); } if (e.key === "Escape") toggleSearch(false); });
    function step(d) { if (!hits.length) return; hitAt = (hitAt + d + hits.length) % hits.length; showHit(); }
    searchBar.appendChild(searchInput);
    searchBar.appendChild(searchCount);
    searchBar.appendChild(el("button", { class: "ghost icon-only", "aria-label": "Earlier match", onclick: function () { step(-1); } }, "↑"));
    searchBar.appendChild(el("button", { class: "ghost icon-only", "aria-label": "Later match", onclick: function () { step(1); } }, "↓"));
    function toggleSearch(on) {
      var show = on === undefined ? searchBar.classList.contains("hidden") : on;
      searchBar.classList.toggle("hidden", !show);
      if (show) searchInput.focus(); else { searchInput.value = ""; runSearch(); }
    }
    var searchBtn = el("button", { class: "ghost icon-only", "aria-label": "Search in this chat", onclick: function () { toggleSearch(); } }, icon("i-search"));

    // Tools of the chat. On phones they sit in a ⋮ menu, so the header only shows back, picture, name and ⋮.
    var tools = el("div", { class: "tools", id: "chat-tools" }, searchBtn, relationBtn, bookmarkBtn, pinBtn, infoBtn, exportLink, deleteWrap);
    var moreBtn = el("button", { class: "ghost icon-only more-btn", id: "chat-more", "aria-label": "More", "aria-haspopup": "menu", "aria-expanded": "false" }, icon("i-more"));
    var toolsWrap = el("div", { class: "tools-wrap" }, moreBtn, tools);
    function setToolsMenu(open) {
      toolsWrap.classList.toggle("open", open);
      moreBtn.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) setTimeout(function () {
        document.addEventListener("click", function close(ev) {
          if (!toolsWrap.classList.contains("open")) return;
          // Export and delete open their own small menu inside: keep the ⋮ menu open for them.
          if (ev.target.closest && (ev.target.closest("#export-btn, #delete-chat, .pop-menu"))) { document.addEventListener("click", close, { once: true }); return; }
          setToolsMenu(false);
        }, { once: true });
      }, 0);
    }
    moreBtn.addEventListener("click", function () { setToolsMenu(!toolsWrap.classList.contains("open")); });

    pane.appendChild(el("header", { class: "conv-head" },
      el("button", { class: "ghost icon-only back-btn", "aria-label": "Back to chat list", onclick: function () { go("chats"); } }, icon("i-back")),
      chat.character_has_picture
        ? el("button", { class: "avatar-btn", type: "button", "aria-label": "Show the picture of " + chat.character_name + " in full size",
            onclick: function () { openPicture(chat.character_name, chat.character_id); } }, avatar(chat.character_name, chat.character_id, true))
        : avatar(chat.character_name, chat.character_id, false),
      el("div", { class: "grow", style: "min-width:0" },
        el("div", { class: "name ellipsis", text: chat.character_name }),
        el("div", { class: "meta ellipsis", text: chat.title + (chat.character_tagline ? " · " + chat.character_tagline : "") })),
      toolsWrap));
    pane.appendChild(searchBar);
    pane.appendChild(bookmarkBox);
    pane.appendChild(relationBox);

    var important = chat.messages.filter(function (m) { return m.important; }).length;
    var importantPill = el("span", { class: "pill", id: "stat-important" }, icon("i-star", "sm"), " " + important + " of 10 important");
    var summaryPill = el("span", { class: "pill", id: "stat-summary", text: chat.summary ? "Story summary saved" : "No story summary yet" });
    pane.appendChild(el("div", { class: "conv-stats" },
      importantPill,
      summaryPill,
      el("span", { class: "pill", text: "Model:" }), modelSel,
      el("span", { class: "pill model-state hidden", id: "model-state" })));
    pane.appendChild(summaryBox);
    // Busy or loading self-hosted model: say so before you send.
    if ((chat.model || "self") === "self") {
      api("/api/chats/model-status").then(function (st) {
        var pill = $("model-state");
        if (!pill) return;
        pill.textContent = "";
        if (st.state === "loading") pill.appendChild(el("span", { text: "The model is loading…" }));
        else if (st.state === "down") pill.appendChild(el("span", { text: "Model not reachable" }));
        else if (st.waiting > 0 || st.running >= st.slots) {
          pill.appendChild(el("span", { text: "Model busy:" }));
          pill.appendChild(document.createTextNode(" " + st.waiting + " "));
          pill.appendChild(el("span", { text: "waiting" }));
        } else return;
        pill.classList.remove("hidden");
      }).catch(function () {});
    }

    var busy = false, controller = null;
    var ctx = {
      chat: chat, chatId: chatId,
      busy: function () { return busy; },
      regenerate: function () { generate("regenerate"); },
      resend: function () { generate("next"); }
    };
    var box = el("div", { class: "messages", id: "messages" });
    pane.appendChild(box);
    // Messages are reconciled, not redrawn: a message that did not change keeps its node, new ones are added,
    // changed ones replaced. A live update or a finished reply therefore never makes the chat flicker.
    function signature(m, isLast) {
      return [m.id, m.content, m.important, m.bookmarked, m.variant_index, m.variant_count, isLast, m.character_id].join("\u0001");
    }
    function drawMessages(list) {
      var lastId = list.length ? list[list.length - 1].id : null;
      var old = {};
      Array.prototype.forEach.call(box.children, function (n) { if (n.dataset && n.dataset.sig) old[n.getAttribute("data-id")] = n; });
      var want = [], prevChar = null;
      list.forEach(function (m) {
        // When the character changes in the story, show who comes in.
        if (m.role === "assistant" && m.character_id && prevChar && m.character_id !== prevChar) {
          want.push(el("div", { class: "day", text: (m.character_name || "Someone") + " joins the scene" }));
        }
        if (m.role === "assistant" && m.character_id) prevChar = m.character_id;
        var sig = signature(m, m.id === lastId), node = old[String(m.id)];
        if (!node || node.dataset.sig !== sig) { node = messageNode(m, chat, m.id === lastId, ctx); node.dataset.sig = sig; }
        want.push(node);
      });
      var cur = box.firstChild;
      want.forEach(function (n) {
        if (cur === n) { cur = cur.nextSibling; return; }
        if (cur && n.classList.contains("day") && cur.classList && cur.classList.contains("day") && cur.textContent === n.textContent) { cur = cur.nextSibling; return; }
        box.insertBefore(n, cur);
      });
      while (cur) { var next = cur.nextSibling; box.removeChild(cur); cur = next; }
    }
    drawMessages(chat.messages);

    // Live update of the open chat: new and changed messages, the facts above the chat, the relationship number.
    async function refresh() {
      if (busy || !pane.isConnected) return;
      var fresh;
      try { fresh = await api("/api/chats/" + chatId); }
      catch (e) { if (pane.isConnected) renderChats(); return; } // deleted on another device, for example
      if (busy || !pane.isConnected) return;
      var grew = fresh.messages.length > chat.messages.length;
      ["messages", "summary", "relation", "replying", "title"].forEach(function (k) { chat[k] = fresh[k]; });
      drawMessages(chat.messages);
      importantPill.lastChild.textContent = " " + chat.messages.filter(function (m) { return m.important; }).length + " of 10 important";
      summaryPill.textContent = chat.summary ? "Story summary saved" : "No story summary yet";
      var count = relationBtn.querySelector(".mini-count");
      if (count && chat.relation && chat.relation.set) count.textContent = String(chat.relation.affection);
      state.msgCount[chatId] = chat.messages.length;
      if (grew) { stick = true; box.scrollTop = box.scrollHeight; }
      if (fresh.replying && !busy) run("/api/chats/" + chatId + "/stream", null, null, true); // another device started a reply
    }
    state.liveConv = { chatId: chatId, pane: pane, refresh: refresh };

    var quick = el("div", { class: "quick" });
    quick.appendChild(el("button", { type: "button", class: "accent-chip", text: "Continue", title: "The character writes on",
      onclick: function () { generate("next"); } }));
    ["Describe the scene", "Shorter", "Longer", "Narrate the weather"].forEach(function (t) {
      quick.appendChild(el("button", { type: "button", text: t, onclick: function () { input.value = t; input.focus(); } }));
    });
    pane.appendChild(quick);

    var input = el("textarea", { rows: "1", placeholder: "Write your line or action…", "aria-label": "Message" });
    var sendBtn = el("button", { class: "primary send", type: "submit", "aria-label": "Send" }, icon("i-send"));
    var form = el("form", { class: "composer" }, input, dictationButton(input), sendBtn);
    pane.appendChild(form);
    // After a reply the chat is drawn again: put the cursor back into the field (and keep what was typed meanwhile).
    state.drafts = state.drafts || {};
    if (state.drafts[chatId]) { input.value = state.drafts[chatId]; delete state.drafts[chatId]; }
    var refocus = state.refocus === chatId;
    state.refocus = null;
    // Only with a mouse and keyboard: on a phone, focusing the field would open the on-screen keyboard by itself.
    var touch = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
    if (refocus && !touch) {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      if (busy) { stopReply(); return; } // the send button is the Stop button while writing
      send();
    });
    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); if (!busy) send(); }
    });

    function setBusy(on) {
      busy = on;
      state.sending = on ? pane : (state.sending === pane ? null : state.sending); // live updates wait while this chat is open and writing
      sendBtn.textContent = "";
      sendBtn.appendChild(on ? el("span", { class: "stop-square", "aria-hidden": "true" }) : icon("i-send"));
      sendBtn.setAttribute("aria-label", on ? "Stop" : "Send");
      sendBtn.classList.toggle("stopping", on);
    }

    async function send() {
      var text = input.value.trim();
      if (!text) return;
      input.value = "";
      input.focus();
      box.appendChild(messageNode({ id: null, role: "user", content: text, important: false }, chat, false, ctx));
      await run("/api/chats/" + chatId + "/messages", { content: text }, null);
    }

    async function generate(mode) {
      if (busy) return;
      var replace = null;
      if (mode === "regenerate") {
        var nodes = box.querySelectorAll(".msg.char");
        replace = nodes.length ? nodes[nodes.length - 1] : null;
      }
      await run("/api/chats/" + chatId + "/reply", { mode: mode }, replace);
    }

    // Stop asks the server to end the reply (it keeps the part written so far); the stream then ends by itself.
    var stopRequested = false;
    async function stopReply() {
      stopRequested = true;
      try { await api("/api/chats/" + chatId + "/stop", { method: "POST" }); }
      catch (e) { if (controller) controller.abort(); }
    }

    // The reply is written on the server. Leaving the chat only stops watching it; it is finished and saved anyway.
    // attach = follow a reply that is already running (after coming back to the chat).
    async function run(url, body, replaceNode, attach) {
      setBusy(true);
      stopRequested = false;
      controller = new AbortController();
      var detached = false;
      function stillHere() {
        if (pane.isConnected) return true;
        if (!detached) { detached = true; if (controller) controller.abort(); }
        return false;
      }
      var statusLine = el("div", { class: "typing-status", id: "typing-status", "aria-live": "polite" });
      var typing = el("div", { class: "msg char typing" }, avatar(chat.character_name, chat.character_id, chat.character_has_picture, "xs"),
        el("div", null, el("div", { class: "bubble" }, el("span", { class: "dot" }), el("span", { class: "dot" }), el("span", { class: "dot" })), statusLine));
      // Status from the server: place in line, model loading, reading the story (with seconds after a moment).
      var since = Date.now(), status = null, ticker = null;
      function drawStatus() {
        statusLine.textContent = "";
        if (!status) return;
        var secs = Math.round((Date.now() - since) / 1000);
        if (status.status === "queued") {
          statusLine.appendChild(el("span", { text: "Waiting in line, place" }));
          statusLine.appendChild(document.createTextNode(" " + status.position));
        } else if (status.status === "loading") statusLine.appendChild(el("span", { text: "The model is loading…" }));
        else if (status.status === "down") statusLine.appendChild(el("span", { text: "The model is starting…" }));
        else if (status.status === "thinking") {
          if (secs < 3) return;
          statusLine.appendChild(el("span", { text: "Reading the story…" }));
        }
        if (secs >= 3) statusLine.appendChild(document.createTextNode(" · " + secs + " s"));
      }
      function onStatus(ev) {
        if (!status || status.status !== ev.status) since = Date.now();
        status = ev; drawStatus();
        if (!ticker) ticker = setInterval(drawStatus, 1000);
      }
      if (replaceNode) replaceNode.replaceWith(typing); else box.appendChild(typing);
      box.scrollTop = box.scrollHeight;
      var bubble = null, reply = "", stopped = false;
      try {
        await streamTo(url, body, controller.signal, function (delta) {
          if (!stillHere()) return;
          if (!bubble) {
            if (ticker) { clearInterval(ticker); ticker = null; }
            var node = messageNode({ id: null, role: "assistant", content: "", important: false, character_name: chat.character_name }, chat, false, ctx);
            typing.replaceWith(node);
            bubble = node.querySelector(".bubble");
            bubble.classList.add("cursor");
          }
          reply += delta;
          setBubble(bubble, reply);
          box.scrollTop = box.scrollHeight;
        }, function (ev) { if (stillHere()) onStatus(ev); });
        if (stopRequested) { stopped = true; toast("Stopped. The part written so far is kept."); }
        else if (!attach || bubble) chime();
      } catch (e) {
        if (detached) { if (ticker) clearInterval(ticker); controller = null; busy = false; if (state.sending === pane) state.sending = null; return; }
        if (e.name === "AbortError") { stopped = true; toast("Stopped. The part written so far is kept."); }
        else if (e.name === "TypeError") toast("Connection lost. The reply is still being written and shows up when it is done.");
        else toast(e.message);
        if (!bubble) typing.remove();
      } finally {
        if (ticker) clearInterval(ticker);
        if (bubble) bubble.classList.remove("cursor");
        controller = null;
        setBusy(false);
      }
      if (detached || !pane.isConnected) return; // the user went elsewhere; the reply was saved on the server
      // Fetch the saved messages (ids and actions) and put them in place. Nothing else is drawn again, so the
      // input field, the keyboard and the scroll position stay as they are. After Stop, give the server a moment.
      setTimeout(function () { refresh(); if (state.updateChatList) state.updateChatList(); }, stopped ? 600 : 0);
    }
    box.scrollTop = box.scrollHeight;
    // Follow the end of the chat. A new message (own, the character's, or from another device) always scrolls
    // to the end. While the reader is at the end, it stays there when the size changes: the keyboard opens,
    // a picture loads, the window or the app changes size.
    state.msgCount = state.msgCount || {};
    var seenCount = state.msgCount[chatId];
    state.msgCount[chatId] = chat.messages.length;
    if (seenCount !== undefined && chat.messages.length > seenCount) state.keepScroll = null;
    var stick = !(state.keepScroll !== undefined && state.keepScroll !== null);
    function toEnd() { if (stick) box.scrollTop = box.scrollHeight; }
    box.addEventListener("scroll", function () { stick = box.scrollHeight - box.scrollTop - box.clientHeight < 80; }, { passive: true });
    if (state.chatObserver) state.chatObserver.disconnect();
    if (window.ResizeObserver) {
      state.chatObserver = new ResizeObserver(toEnd);
      state.chatObserver.observe(box);
    }
    if (window.MutationObserver) {
      var grow = new MutationObserver(function () { if (stick) requestAnimationFrame(toEnd); });
      grow.observe(box, { childList: true, subtree: true, characterData: true });
      var prevDisconnect = state.chatObserver;
      state.chatObserver = { disconnect: function () { grow.disconnect(); if (prevDisconnect) prevDisconnect.disconnect(); } };
    }
    box.querySelectorAll("img").forEach(function (img) { if (!img.complete) img.addEventListener("load", toEnd, { once: true }); });
    // A reply is still being written (sent before leaving the chat): show it and follow it.
    if (chat.replying && !busy) run("/api/chats/" + chatId + "/stream", null, null, true);

    function jump(id, quiet) {
      var node = box.querySelector('.msg[data-id="' + id + '"]');
      if (!node) { if (!quiet) toast("This message is no longer in the chat"); return; }
      node.scrollIntoView({ block: "center" });
      if (!quiet) { node.classList.add("flash"); setTimeout(function () { node.classList.remove("flash"); }, 2200); }
    }
    if (state.keepScroll !== undefined && state.keepScroll !== null) box.scrollTop = state.keepScroll;
    state.keepScroll = null;
    if (state.keepPanels && state.keepPanels.bookmarks) { bookmarkBox.classList.remove("hidden"); bookmarkBtn.setAttribute("aria-pressed", "true"); }
    if (state.keepPanels && state.keepPanels.exportMenu) setExportMenu(true);
    if (state.keepPanels && state.keepPanels.relation) { relationBox.classList.remove("hidden"); relationBtn.setAttribute("aria-pressed", "true"); }
    state.keepPanels = null;
    // Coming from the search, a bookmark, or after (un)bookmarking: show that message.
    if (state.jumpTo) { var target = state.jumpTo, quietJump = state.jumpQuiet; state.jumpTo = null; state.jumpQuiet = false; jump(target, quietJump); }
  }

  // One message with its actions. ctx gives access to the running conversation (regenerate, resend).
  function messageNode(m, chat, isLast, ctx) {
    var mine = m.role === "user";
    var name = mine ? "You" : (m.character_name || chat.character_name);
    var wrap = el("div", { class: "msg " + (mine ? "user" : "char") + (m.important ? " important" : "") + (m.bookmarked ? " bookmarked" : ""), "data-id": m.id || null });
    if (!mine) wrap.appendChild(avatar(name, m.character_id || chat.character_id, m.character_id ? m.character_has_picture : chat.character_has_picture, "xs"));
    var bubble = el("div", { class: "bubble" });
    setBubble(bubble, m.content);
    var col = el("div", { style: "min-width:0" }, bubble);
    if (m.id && ctx) {
      var line = el("div", { class: "meta-line" });
      var act = async function (fn) { if (ctx.busy()) return; try { await fn(); } catch (e) { toast(e.message); } };
      // Both sides can be marked: a reply worth remembering, or your own line with important context.
      line.appendChild(el("button", { class: "mark", "aria-pressed": m.important ? "true" : "false", title: "Always keep this in mind",
        onclick: function () { act(async function () {
          await api("/api/chats/" + chat.id + "/messages/" + m.id, { method: "PATCH", body: { important: !m.important } });
          toast(!m.important ? "Marked important" : "Unmarked");
          await renderChats();
        }); } }, icon("i-star", "sm"), m.important ? " Important" : " Mark important"));
      // A bookmark is only for you (jump back to a scene later); the model never sees it.
      line.appendChild(el("button", { class: "mark bm", "aria-pressed": m.bookmarked ? "true" : "false", title: "Bookmark this scene for yourself",
        onclick: function () { act(async function () {
          await api("/api/chats/" + chat.id + "/messages/" + m.id, { method: "PATCH", body: { bookmarked: !m.bookmarked } });
          toast(!m.bookmarked ? "Bookmarked" : "Bookmark removed");
          state.jumpTo = m.id; state.jumpQuiet = true;
          await renderChats();
        }); } }, icon("i-bookmark", "sm"), m.bookmarked ? " Bookmarked" : " Bookmark"));
      if (!mine) {
        if (m.variant_count > 1) {
          var flip = function (d) { act(async function () {
            var i = (m.variant_index + d + m.variant_count) % m.variant_count;
            await api("/api/chats/" + chat.id + "/messages/" + m.id + "/variant", { method: "POST", body: { index: i } });
            await renderChats();
          }); };
          line.appendChild(el("span", { class: "variants" },
            el("button", { class: "mark", "aria-label": "Previous version", onclick: function () { flip(-1); } }, "‹"),
            el("span", { text: (m.variant_index + 1) + " / " + m.variant_count }),
            el("button", { class: "mark", "aria-label": "Next version", onclick: function () { flip(1); } }, "›")));
        }
        if (isLast) line.appendChild(el("button", { class: "mark", title: "Write a new version of this reply", onclick: function () { if (!ctx.busy()) ctx.regenerate(); } }, "↻ Regenerate"));
      }
      line.appendChild(el("button", { class: "mark", onclick: function () { editMessage(m, chat, bubble, col, ctx); } }, "Edit"));
      line.appendChild(el("button", { class: "mark", onclick: function () {
        var b = this;
        if (b.dataset.armed !== "1") { b.dataset.armed = "1"; b.textContent = "Delete?"; setTimeout(function () { b.dataset.armed = ""; b.textContent = "Delete"; }, 3000); return; }
        act(async function () { await api("/api/chats/" + chat.id + "/messages/" + m.id, { method: "DELETE" }); await renderChats(); });
      } }, "Delete"));
      col.appendChild(line);
    }
    wrap.appendChild(col);
    return wrap;
  }

  function editMessage(m, chat, bubble, col, ctx) {
    if (ctx.busy() || col.querySelector(".edit-box")) return;
    var ta = el("textarea", { rows: "4", "aria-label": "Edit message" });
    ta.value = m.content;
    var save = async function (resend) {
      var text = ta.value.trim();
      if (!text) return;
      try {
        await api("/api/chats/" + chat.id + "/messages/" + m.id, { method: "PATCH", body: { content: text } });
        if (resend) {
          // Edit and resend: everything after this line goes, then the character answers again.
          await api("/api/chats/" + chat.id + "/messages/" + m.id + "/after", { method: "DELETE" });
          await renderChats();
          var again = document.querySelector("#conv .quick .accent-chip");
          if (again) again.click();
          return;
        }
        await renderChats();
      } catch (e) { toast(e.message); }
    };
    var boxEl = el("div", { class: "edit-box" }, ta,
      el("div", { class: "row", style: "flex-wrap:wrap;gap:6px;margin-top:6px" },
        el("button", { class: "primary", onclick: function () { save(false); } }, "Save"),
        m.role === "user" ? el("button", { onclick: function () { save(true); } }, "Save and resend") : null,
        el("button", { class: "ghost", onclick: function () { boxEl.remove(); bubble.classList.remove("hidden"); } }, "Cancel")));
    bubble.classList.add("hidden");
    col.insertBefore(boxEl, bubble.nextSibling);
    ta.focus();
  }

  // Stream a reply over Server-Sent Events. Closing the connection only stops watching; the server writes on.
  async function streamTo(url, body, signal, onDelta, onStatus) {
    var r = body === null
      ? await fetch(url, { credentials: "same-origin", signal: signal })  // follow a running reply
      : await fetch(url, {
          method: "POST", credentials: "same-origin", signal: signal,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(Object.assign({ reply_length: prefs.replyLength, context_messages: prefs.ctx, language: prefs.language }, body))
        });
    if (r.status === 204) return; // nothing is being written any more
    if (!r.ok) {
      var data = null;
      try { data = await r.json(); } catch (e) { data = null; }
      throw new Error((data && data.detail) || ("Could not send (" + r.status + ")"));
    }
    var reader = r.body.getReader();
    var decoder = new TextDecoder();
    var buf = "";
    for (;;) {
      var chunk = await reader.read();
      if (chunk.done) break;
      buf += decoder.decode(chunk.value, { stream: true });
      var idx;
      while ((idx = buf.indexOf("\n\n")) !== -1) {
        var block = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        block.split("\n").forEach(function (line) {
          if (line.indexOf("data: ") !== 0) return;
          var ev = JSON.parse(line.slice(6));
          if (ev.error) throw new Error(ev.error);
          if (ev.status && onStatus) onStatus(ev);
          if (ev.delta) onDelta(ev.delta);
        });
      }
    }
  }

  /* ---------- import: chats (Compain export files) and character cards ---------- */
  function pickFiles(accept, multiple, then) {
    var input = el("input", { type: "file", accept: accept, multiple: multiple || null, style: "display:none" });
    input.addEventListener("change", function () { var files = Array.prototype.slice.call(input.files || []); input.remove(); if (files.length) then(files); });
    document.body.appendChild(input);
    input.click();
  }

  async function postFile(url, file) {
    var r = await fetch(url, { method: "POST", credentials: "same-origin",
      headers: { "Content-Type": file.type || "application/octet-stream", "X-Filename": file.name }, body: file });
    var data = null; try { data = await r.json(); } catch (e) {}
    if (!r.ok) throw new Error((data && data.detail) || "Import failed");
    return data;
  }

  function importChats() {
    pickFiles(".json,application/json", true, async function (files) {
      var chats = 0, chars = 0, first = null;
      for (var i = 0; i < files.length; i++) {
        try {
          var d = await postFile("/api/export/import", files[i]);
          chats += d.chats; chars += d.characters; first = first || d.first_chat_id;
          pictureNote(d);
        } catch (e) { toast(files[i].name + ": " + e.message); }
      }
      if (!chats && !chars) return;
      if (!chats) { toast(chars === 1 ? "1 character imported" : chars + " characters imported"); renderCharacters(); return; }
      toast(chats === 1 ? "1 chat imported" : chats + " chats imported");
      if (first) go("chat/" + first); else renderChats();
    });
  }

  // Pictures that could not be loaded during an import: shown once, the characters are there anyway.
  function pictureNote(d) {
    if (d && d.picture_errors && d.picture_errors.length) {
      console.warn("Pictures not imported:", d.picture_errors);
      setTimeout(function () { toast(d.picture_errors.length + " pictures could not be loaded: " + d.picture_errors[0]); }, 2500);
    }
  }

  async function importCards(files) {
    var names = [];
    for (var i = 0; i < files.length; i++) {
      try {
        // Compain character lists (examples/demo-characters.json) are recognised by the server.
        var d = await postFile("/api/characters/import", files[i]); pictureNote(d); (d.characters || [d]).forEach(function (c) { names.push(c.name); });
      }
      catch (e) { toast(files[i].name + ": " + e.message); }
    }
    if (names.length) { toast(names.length === 1 ? (names[0] ? "Imported " + names[0] : "1 character imported") : names.length + " characters imported"); renderCharacters(); }
  }

  /* ---------- characters ---------- */
  async function renderCharacters() {
    var view = $("view-characters");
    view.textContent = "";
    if (state.editing !== null) return renderEditor(view);

    var chars = await api("/api/characters");
    var importInput = el("input", { type: "file", multiple: true, accept: ".json,.png,.txt,application/json,image/png,text/plain", style: "display:none", "aria-label": "Import a character card" });
    importInput.addEventListener("change", function () {
      var files = Array.prototype.slice.call(importInput.files || []);
      importInput.value = "";
      if (files.length) importCards(files);
    });
    view.appendChild(importInput);
    // Drop card files anywhere on the page.
    if (!view.dataset.drop) {
      view.dataset.drop = "1";
      view.addEventListener("dragover", function (e) { if (state.editing === null && e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types, "Files") !== -1) { e.preventDefault(); view.classList.add("dropping"); } });
      view.addEventListener("dragleave", function (e) { if (e.target === view) view.classList.remove("dropping"); });
      view.addEventListener("drop", function (e) {
        view.classList.remove("dropping");
        if (state.editing !== null || !e.dataTransfer || !e.dataTransfer.files.length) return;
        e.preventDefault();
        importCards(Array.prototype.slice.call(e.dataTransfer.files));
      });
    }
    view.appendChild(el("div", { class: "page-head" },
      el("div", null, el("div", { class: "caps eyebrow", text: "Your library" }), el("h1", { text: "Characters" }),
        el("p", { text: "Characters you created. You can edit and delete only these. Import character cards (SillyTavern, Chub and others: PNG or JSON, V1 to V3) or plain text, also several at once or by dropping files here." })),
      el("div", { class: "actions" },
        el("button", { onclick: function () { importInput.click(); } }, "Import card"),
        el("button", { class: "primary", onclick: function () { state.editing = {}; renderCharacters(); } }, "New character"))));

    var grid = el("div", { class: "grid grid-3" });
    chars.forEach(function (c) {
      grid.appendChild(characterCard(c));
    });
    grid.appendChild(el("button", { class: "new-tile", onclick: function () { state.editing = {}; renderCharacters(); } }, icon("i-plus"), el("span", { text: "Create a new character" })));
    view.appendChild(grid);
  }

  function characterCard(c) {
    var status = c.visibility === "public" ? "Public" : c.visibility === "pending" ? "In review" : "Private";
    var card = el("article", { class: "card char-card lift" + (c.has_picture ? " with-cover" : "") },
      coverPicture(c.name, c.id, c.has_picture),
      el("div", { class: "row" }, c.has_picture ? null : avatar(c.name, c.id, false),
        el("div", { class: "grow", style: "min-width:0" }, el("h3", { class: "ellipsis", text: c.name }), el("div", { class: "muted small ellipsis", text: c.tagline || "" }))),
      el("p", { class: "desc", text: c.description || "No description yet." }),
      el("div", { class: "tags" }, el("span", { class: "pill", text: status }), c.tags.map(function (t) { return el("span", { class: "pill", text: t }); })),
      el("div", { class: "foot" },
        el("button", { class: "primary", onclick: async function () {
          try { var chat = await api("/api/chats", { method: "POST", body: { character_id: c.id } }); go("chat/" + chat.id); }
          catch (e) { toast(e.message); }
        } }, "Chat"),
        el("button", { class: "ghost", onclick: function () { state.editing = c; renderCharacters(); } }, "Edit"),
        el("a", { class: "btn ghost", href: "/api/characters/" + c.id + "/card", download: "", title: "Download as a character card (PNG with picture, else JSON)" }, "Card"),
        c.visibility === "private" ? el("button", { class: "ghost", onclick: async function () {
          try {
            var pub = await api("/api/characters/" + c.id + "/publish", { method: "POST" });
            toast(pub.visibility === "public" ? "Published in the Community" : "Sent to review");
            renderCharacters();
          }
          catch (e) { toast(e.message); }
        } }, "Publish") : null));
    return card;
  }

  function renderEditor(view) {
    var c = state.editing || {};
    var isNew = !c.id;
    var fields = {};
    function field(key, label, multi, value) {
      var input = multi ? el("textarea", { rows: "3", id: "f-" + key }) : el("input", { id: "f-" + key });
      input.value = value || "";
      fields[key] = input;
      return el("div", null, el("label", { for: "f-" + key, text: label }), input);
    }
    var pictureInput = el("input", { type: "file", accept: "image/png,image/jpeg,image/webp", id: "f-picture", style: "width:auto" });
    // Large preview: the saved picture, or the chosen file before saving.
    var picturePreview = el("div", { class: "picture-preview" + (c.has_picture ? "" : " hidden") },
      c.has_picture ? el("img", { src: "/api/characters/" + c.id + "/picture", alt: "Current picture" }) : null);
    pictureInput.addEventListener("change", function () {
      var file = pictureInput.files && pictureInput.files[0];
      if (!file) return;
      picturePreview.textContent = "";
      picturePreview.appendChild(el("img", { src: URL.createObjectURL(file), alt: "Chosen picture" }));
      picturePreview.classList.remove("hidden");
    });
    var err = el("p", { class: "small", style: "color:var(--warn);min-height:1.2em" });

    // Character assistant: the model writes a draft of every field from a short idea. Nothing is saved yet.
    var idea = el("textarea", { id: "assist-idea", rows: "2", maxlength: "2000", placeholder: "For example: a grumpy mercenary with a soft heart who waits for jobs in a tavern" });
    var assistNote = el("p", { class: "muted small", id: "assist-note", text: "Describe your idea in two or three sentences. The model fills in every field; you change what you like and save." });
    var assistBtn = el("button", { class: "primary", id: "assist-btn", onclick: async function () {
      if (idea.value.trim().length < 3) { assistNote.textContent = "Write a few words about your idea first."; return; }
      var filled = ["name", "description", "personality", "greeting", "scenario"].some(function (k) { return fields[k].value.trim(); });
      if (filled && assistBtn.dataset.armed !== "1") {
        assistBtn.dataset.armed = "1"; assistBtn.textContent = "Click again to replace the fields";
        setTimeout(function () { assistBtn.dataset.armed = ""; assistBtn.textContent = "Write a draft"; }, 4000);
        return;
      }
      assistBtn.dataset.armed = ""; assistBtn.disabled = true; assistBtn.textContent = "Writing…";
      assistNote.textContent = "The model writes the character. This can take a minute.";
      try {
        var d = await api("/api/characters/assist", { method: "POST", body: { idea: idea.value, language: prefs.language } });
        ["name", "tagline", "description", "personality", "greeting", "scenario", "tags"].forEach(function (k) { if (d[k] !== undefined) fields[k].value = d[k]; });
        assistNote.textContent = "Draft ready. Change what you like, then save the character.";
        fields.name.focus();
      } catch (e) { assistNote.textContent = e.message; }
      assistBtn.disabled = false; assistBtn.textContent = "Write a draft";
    } }, "Write a draft");
    var assistBox = el("div", { class: "assist-box" },
      el("label", { for: "assist-idea", text: "Character assistant" }), idea, assistNote,
      el("div", { class: "row" }, assistBtn));

    async function save() {
      var body = {};
      ["name", "tagline", "description", "personality", "greeting", "scenario", "tags"].forEach(function (k) { body[k] = fields[k].value; });
      body.tags = body.tags.split(",").map(function (t) { return t.trim(); }).filter(Boolean).join(",");
      try {
        var saved = isNew ? await api("/api/characters", { method: "POST", body: body })
                          : await api("/api/characters/" + c.id, { method: "PATCH", body: body });
        var file = pictureInput.files && pictureInput.files[0];
        if (file) {
          var r = await fetch("/api/characters/" + saved.id + "/picture", { method: "PUT", credentials: "same-origin", headers: { "Content-Type": file.type }, body: file });
          if (!r.ok) { var d = null; try { d = await r.json(); } catch (e) {} throw new Error((d && d.detail) || "Picture not saved"); }
        }
        toast("Character saved");
        state.editing = null;
        renderCharacters();
      } catch (e) { err.textContent = e.message; }
    }

    async function remove() {
      if (!confirm_inline(this)) return;
      try { await api("/api/characters/" + c.id, { method: "DELETE" }); toast("Character deleted"); state.editing = null; renderCharacters(); }
      catch (e) { err.textContent = e.message; }
    }

    view.appendChild(el("div", { class: "page-head" },
      el("div", null, el("div", { class: "caps eyebrow", text: "Character" }), el("h1", { text: isNew ? "New character" : "Edit " + c.name }),
        el("p", { text: "Adults only (18+). Pictures: PNG, JPG or WebP, up to 10 MB." }))));
    view.appendChild(el("div", { class: "card form", style: "max-width:720px" },
      assistBox,
      el("div", { class: "two" }, field("name", "Name", false, c.name), field("tagline", "Tagline", false, c.tagline)),
      field("description", "Description", true, c.description),
      field("personality", "Personality", true, c.personality),
      field("greeting", "Greeting", true, c.greeting),
      field("scenario", "Scenario", true, c.scenario),
      field("tags", "Tags (comma-separated)", false, (c.tags || []).join(", ")),
      el("div", null, el("label", { for: "f-picture", text: "Profile picture" }),
        el("div", { class: "picture-edit" }, picturePreview, pictureInput)),
      err,
      el("div", { class: "row", style: "flex-wrap:wrap" },
        el("button", { class: "primary", onclick: save }, "Save character"),
        el("button", { onclick: function () { state.editing = null; renderCharacters(); } }, "Cancel"),
        isNew ? null : el("button", { class: "ghost", onclick: remove }, "Delete character"))));
  }

  function confirm_inline(btn) {
    if (btn.dataset.armed === "1") return true;
    btn.dataset.armed = "1";
    btn.textContent = "Click again to delete";
    setTimeout(function () { btn.dataset.armed = ""; btn.textContent = "Delete character"; }, 4000);
    return false;
  }

  /* ---------- community ---------- */
  async function renderCommunity() {
    var view = $("view-community");
    view.textContent = "";
    var items = await api("/api/community");
    view.appendChild(el("div", { class: "page-head" },
      el("div", null, el("div", { class: "caps eyebrow", text: "Shared by users" }), el("h1", { text: "Community" }),
        el("p", { text: "Published characters. Add one to your list, then start a chat." }))));

    if (!items.length) {
      view.appendChild(el("div", { class: "empty-card" }, "Nothing published yet. Publish one of your characters from the Characters page; an admin approves it first."));
      return;
    }
    var top = items[0];
    if (top.visibility === "public") view.appendChild(el("div", { class: "featured" },
      el("div", { class: "grow", style: "min-width:0" },
        el("div", { class: "caps", text: top.likes ? "Most liked · ♥ " + top.likes : "Featured" }),
        el("h2", { style: "margin-top:6px;font-size:24px", text: top.name }),
        el("p", { text: top.description || top.tagline }),
        el("div", { class: "row", style: "margin-top:14px;flex-wrap:wrap" },
          el("button", { class: "primary", onclick: function () { startChat(top.id); } }, "Start chat"),
          el("button", { onclick: function () { addToMine(top.id); } }, "Add to my characters"))),
      coverPicture(top.name, top.id, top.has_picture, "featured-pic") || avatar(top.name, top.id, false, "lg")));

    var filters = el("div", { class: "filter-row", role: "group", "aria-label": "Community filter" });
    ["all", "fantasy", "modern", "drama"].forEach(function (f) {
      filters.appendChild(el("button", { class: "chip", "aria-pressed": state.communityFilter === f ? "true" : "false",
        onclick: function () { state.communityFilter = f; renderCommunity(); } }, f === "all" ? "All" : f[0].toUpperCase() + f.slice(1)));
    });
    view.appendChild(filters);

    var grid = el("div", { class: "grid grid-3" });
    items.filter(function (c) { return state.communityFilter === "all" || c.tags.indexOf(state.communityFilter) !== -1; })
      .forEach(function (c) {
        var pending = c.visibility !== "public";
        grid.appendChild(el("article", { class: "card char-card lift" + (c.has_picture ? " with-cover" : "") },
          coverPicture(c.name, c.id, c.has_picture),
          el("div", { class: "row" }, c.has_picture ? null : avatar(c.name, c.id, false, "alt"),
            el("div", { class: "grow", style: "min-width:0" }, el("h3", { class: "ellipsis", text: c.name }), el("div", { class: "muted small", text: c.mine ? "Yours" : "Shared by a user" }))),
          el("p", { class: "desc", text: c.description || c.tagline }),
          el("div", { class: "tags" }, pending ? el("span", { class: "pill", text: "Waiting for review" }) : null, c.tags.map(function (t) { return el("span", { class: "pill", text: t }); })),
          pending ? el("p", { class: "muted small", text: "Only you see it here until an admin approves it." }) : el("div", { class: "foot" },
            el("span", { class: "stats" },
              el("button", { class: "like" + (c.liked ? " on" : ""), "aria-pressed": c.liked ? "true" : "false", "aria-label": c.liked ? "Unlike" : "Like",
                onclick: async function () {
                  try { await api("/api/community/" + c.id + "/like", { method: c.liked ? "DELETE" : "POST" }); renderCommunity(); }
                  catch (e) { toast(e.message); }
                } }, c.liked ? "♥" : "♡", " " + c.likes),
              el("span", { title: "Chats with this character" }, icon("i-chat", "sm"), " " + c.uses)),
            el("button", { class: "ghost", onclick: function () { addToMine(c.id); } }, "Add"),
            el("button", { class: "primary", onclick: function () { startChat(c.id); } }, "Chat"))));
      });
    view.appendChild(grid);
  }

  async function startChat(characterId) {
    try { var chat = await api("/api/chats", { method: "POST", body: { character_id: characterId } }); go("chat/" + chat.id); }
    catch (e) { toast(e.message); }
  }
  async function addToMine(characterId) {
    try { await api("/api/community/" + characterId + "/add", { method: "POST" }); toast("Added to your characters"); }
    catch (e) { toast(e.message); }
  }

  /* ---------- profile ---------- */
  async function renderProfile() {
    var view = $("view-profile");
    view.textContent = "";
    var chars = await api("/api/characters");
    var chats = await api("/api/chats");
    var msgs = chats.reduce(function (a, c) { return a + c.message_count; }, 0);
    var nameInput = el("input", { id: "display", value: me.display_name || "" });
    var save = el("button", { class: "primary", onclick: async function () {
      try { var r = await api("/api/auth/profile", { method: "PATCH", body: { display_name: nameInput.value } }); me.display_name = r.display_name; buildNav(); toast("Profile saved"); }
      catch (e) { toast(e.message); }
    } }, "Save profile");

    view.appendChild(el("div", { class: "page-head" }, el("div", null, el("div", { class: "caps eyebrow", text: "Account" }), el("h1", { text: "Profile" }))));
    view.appendChild(el("div", { class: "card profile-card", style: "padding:0;overflow:hidden" },
      el("div", { class: "cover" }),
      el("div", { style: "padding:0 24px 24px" },
        el("div", { class: "profile-top" },
          userAvatar(me, "lg", "width:92px;height:92px;border-radius:28px;font-size:28px;margin-top:-46px"),
          el("div", { class: "grow", style: "min-width:180px" },
            el("div", { style: "font-family:var(--display);font-size:24px;font-weight:600", text: me.display_name || me.username }),
            el("div", { class: "muted small", text: (me.role === "admin" ? "Admin" : "User") + " · " + chars.length + " characters · " + chats.length + " chats" })),
          el("div", { class: "actions" },
            el("button", { onclick: function () { go("settings"); } }, "Settings"),
            el("button", { onclick: function () { go("help"); } }, "Help"),
            me.role === "admin" ? el("button", { onclick: function () { go("admin"); } }, "Server Management") : null)),
        el("div", { class: "kpis" },
          kpi(chars.length, "characters"), kpi(chats.length, "chats"), kpi(msgs, "messages")))));

    // V4 (Android app): the profile shows your characters as a grid instead of the stats (see designs.css).
    if (activeDesign() === "v4") {
      var grid = el("div", { class: "v4-grid" });
      chars.forEach(function (c) {
        grid.appendChild(el("a", { class: "v4-char", href: "#characters", "aria-label": c.name },
          avatar(c.name, c.id, c.has_picture, "lg"), el("span", { text: c.name })));
      });
      grid.appendChild(el("a", { class: "v4-char new", href: "#characters", "aria-label": "New character" },
        el("span", { class: "v4-plus", "aria-hidden": "true", text: "+" }), el("span", { text: "New character" })));
      view.appendChild(el("div", { class: "v4-chars" }, el("div", { class: "v4-sec", text: "Your characters" }), grid));
    }
    var picInput = el("input", { type: "file", accept: "image/png,image/jpeg,image/webp", style: "display:none", "aria-label": "Profile picture" });
    picInput.addEventListener("change", async function () {
      var f = picInput.files && picInput.files[0];
      if (!f) return;
      try {
        var r = await fetch("/api/auth/avatar", { method: "PUT", credentials: "same-origin", headers: { "Content-Type": f.type }, body: f });
        if (!r.ok) { var d = null; try { d = await r.json(); } catch (e) {} throw new Error((d && d.detail) || "Picture not saved"); }
        me.has_avatar = true; me._v = Date.now(); refreshMe(); renderProfile(); toast("Picture saved");
      } catch (e) { toast(e.message); }
    });
    var personaName = el("input", { id: "persona-name", value: me.persona_name || "", placeholder: "e.g. Jay" });
    var personaDesc = el("textarea", { id: "persona-desc", rows: "4", placeholder: "Who you play: look, job, how you know the characters. The characters know this." });
    personaDesc.value = me.persona_description || "";
    view.appendChild(picInput);
    view.appendChild(el("div", { class: "grid grid-2", style: "margin-top:18px" },
      el("div", { class: "card form" }, el("h2", { text: "Details" }),
        el("div", null, el("label", { for: "display", text: "Display name" }), nameInput),
        el("div", null, el("label", { text: "Profile picture" }),
          el("div", { class: "row", style: "flex-wrap:wrap" },
            el("button", { onclick: function () { picInput.click(); } }, me.has_avatar ? "Change picture" : "Upload picture"),
            me.has_avatar ? el("button", { class: "ghost", onclick: async function () {
              try { await api("/api/auth/avatar", { method: "DELETE" }); me.has_avatar = false; refreshMe(); renderProfile(); } catch (e) { toast(e.message); }
            } }, "Remove") : null)),
        el("div", { class: "row" }, save)),
      el("div", { class: "card form" }, el("h2", { text: "Persona" }),
        el("p", { class: "muted small", text: "Who you are in the roleplays. Every character knows it." }),
        el("div", null, el("label", { for: "persona-name", text: "Your role name" }), personaName),
        el("div", null, el("label", { for: "persona-desc", text: "About your role" }), personaDesc),
        el("div", { class: "row" }, el("button", { class: "primary", onclick: async function () {
          try {
            var r = await api("/api/auth/profile", { method: "PATCH", body: { persona_name: personaName.value, persona_description: personaDesc.value } });
            me.persona_name = r.persona_name; me.persona_description = r.persona_description; toast("Persona saved");
          } catch (e) { toast(e.message); }
        } }, "Save persona"))),
      el("div", { class: "card form" }, el("h2", { text: "Your data" }),
        el("p", { class: "muted small", text: "Download everything you own as JSON. The files can be imported again, here or on another Compain server." }),
        el("div", { class: "row", style: "flex-wrap:wrap" },
          el("a", { class: "btn", href: "/api/export/characters", download: "" }, "Characters"),
          el("a", { class: "btn", href: "/api/export/chats", download: "" }, "Chats"),
          el("a", { class: "btn primary", href: "/api/export/all", download: "" }, "Everything")),
        el("div", { class: "row", style: "flex-wrap:wrap" },
          el("button", { id: "profile-import", onclick: function () { importChats(); } }, icon("i-up", "sm"), " Import a file")))));
  }
  function kpi(n, label) { return el("div", { class: "kpi" }, el("b", { text: String(n) }), el("span", { text: label })); }

  /* ---------- help: FAQ, guide, Markdown, support tickets ---------- */
  var HELP_TABS = ["faq", "guide", "md", "support"];
  var TICKET_STATUS = { open: "Open", in_progress: "In progress", answered: "Answered", closed: "Closed" };
  var TICKET_CATEGORY = { question: "Question", bug: "Bug", idea: "Idea", account: "Account", other: "Other" };
  var TICKET_PRIORITY = { low: "Low", normal: "Normal", high: "High" };
  state.helpTab = "faq";
  state.ticketId = null;
  state.ticketScope = null; // "mine" or "all"; admins start with all
  state.ticketStatus = "active";
  state.ticketDrafts = {};

  function helpText() {
    var h = window.CompainHelp || {};
    return (prefs.uiLanguage === "de" ? h.de : h.en) || h.en;
  }
  function helpHash() {
    return "help/" + state.helpTab + (state.helpTab === "support" && state.ticketId ? "/" + state.ticketId : "");
  }
  function setHelpHash() { var h = "#" + helpHash(); if (location.hash !== h) history.replaceState(null, "", h); }
  // FAQ and guide are documents: full Markdown (lists, code blocks with commands, links), not translated again.
  function helpDoc(text) { var d = mdDoc(text); d.classList.add("help-doc"); return d; }
  function md(text) { var d = el("div", { class: "md", "data-no-i18n": "" }); d.appendChild(mdRender(text)); return d; }
  function statusPill(s) {
    var cls = s === "answered" ? " ok" : s === "open" ? " accent" : "";
    return el("span", { class: "pill t-status t-" + s + cls, text: TICKET_STATUS[s] || s });
  }
  function optionsOf(map, current) {
    return Object.keys(map).map(function (k) { return el("option", { value: k, selected: k === current, text: map[k] }); });
  }

  async function updateHelpBadge() {
    if (!me) return;
    var n = 0;
    try {
      var s = await api("/api/tickets/summary");
      n = s.unread + (s.admin_unread || 0);
      state.ticketSummary = s;
    } catch (e) { return; }
    document.querySelectorAll(".help-badge").forEach(function (b) { b.textContent = String(n); b.hidden = n === 0; });
  }

  async function renderHelp() {
    var view = $("view-help");
    // A live update must not eat a reply that is being written.
    var draft = $("ticket-reply");
    if (draft && state.ticketId) state.ticketDrafts[state.ticketId] = draft.value;
    var T = helpText();
    view.textContent = "";
    view.appendChild(el("div", { class: "page-head" }, el("div", null,
      el("div", { class: "caps eyebrow", text: T.ui.eyebrow }), el("h1", { text: T.ui.title }), el("p", { text: T.ui.lead }))));
    var tabs = el("div", { class: "subtabs", role: "tablist", id: "help-tabs" });
    HELP_TABS.forEach(function (t) {
      tabs.appendChild(el("button", { role: "tab", "data-tab": t, "aria-selected": state.helpTab === t ? "true" : "false",
        onclick: function () { state.helpTab = t; if (t !== "support") state.ticketId = null; setHelpHash(); renderHelp(); } },
        T.ui.tabs[t], t === "support" ? el("i", { class: "badge nav-badge help-badge", hidden: true, style: "margin-left:6px" }) : null));
    });
    view.appendChild(tabs);
    var body = el("div", { class: "help-body" });
    view.appendChild(body);
    updateHelpBadge();
    if (state.helpTab === "faq") return helpFaq(body, T);
    if (state.helpTab === "guide") return helpGuide(body, T);
    if (state.helpTab === "md") return helpMarkdown(body, T);
    if (state.ticketId) return helpTicket(body, state.ticketId);
    return helpTickets(body);
  }

  function helpFaq(body, T) {
    var search = el("input", { id: "faq-search", placeholder: T.ui.faqSearch, "aria-label": T.ui.faqSearch });
    var list = el("div", { class: "faq-list" });
    function draw() {
      var q = search.value.trim().toLowerCase();
      list.textContent = "";
      var hits = T.faq.filter(function (f) { return !q || (f.q + " " + f.a).toLowerCase().indexOf(q) !== -1; });
      hits.forEach(function (f) {
        list.appendChild(el("details", { class: "card faq" }, el("summary", { "data-no-i18n": "", text: f.q }), helpDoc(f.a)));
      });
      if (!hits.length) list.appendChild(el("p", { class: "muted", text: T.ui.noFaq }));
    }
    search.addEventListener("input", draw);
    body.appendChild(el("div", { class: "search", style: "margin-bottom:14px" }, icon("i-search", "sm"), search));
    body.appendChild(list);
    draw();
    body.appendChild(el("div", { class: "card row", style: "margin-top:18px;flex-wrap:wrap;justify-content:space-between" },
      el("span", { text: "Didn't find an answer?" }),
      el("button", { class: "primary", onclick: function () { state.helpTab = "support"; state.ticketId = null; state.newTicket = true; setHelpHash(); renderHelp(); } }, "Open a ticket")));
  }

  function helpGuide(body, T) {
    var toc = el("div", { class: "row guide-toc", style: "flex-wrap:wrap;gap:6px;margin-bottom:16px" });
    var grid = el("div", { class: "grid grid-2" });
    T.guide.forEach(function (g, i) {
      var id = "guide-" + i;
      toc.appendChild(el("button", { class: "ghost", onclick: function () { var t = $(id); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); } }, g.title));
      grid.appendChild(el("div", { class: "card guide-card", id: id }, el("h2", { text: g.title }), helpDoc(g.body)));
    });
    body.appendChild(toc);
    body.appendChild(grid);
  }

  function helpMarkdown(body, T) {
    var M = T.md;
    var table = el("table", { class: "md-table" },
      el("thead", null, el("tr", null, el("th", { text: "You write" }), el("th", { text: "You see" }), el("th", { text: "Meaning" }))),
      el("tbody", null, M.rows.map(function (r) {
        return el("tr", null, el("td", null, el("pre", { class: "md-src", text: r[0] })), el("td", null, md(r[0])), el("td", { class: "muted small", text: r[1] }));
      })));
    body.appendChild(el("div", { class: "card" }, md(M.intro), el("div", { class: "table-wrap", style: "margin-top:14px" }, table), el("div", { style: "margin-top:14px" }, md(M.notes))));
    var input = el("textarea", { id: "md-try", rows: "7", "aria-label": M.tryLabel });
    input.value = M.tryText;
    var preview = el("div", { class: "bubble md-preview", id: "md-preview" });
    function draw() { setBubble(preview, input.value); }
    input.addEventListener("input", draw);
    draw();
    body.appendChild(el("div", { class: "card", style: "margin-top:18px" }, el("h2", { text: M.tryLabel }),
      el("div", { class: "grid grid-2", style: "margin-top:12px" }, input, el("div", { class: "msg char md-try-out" }, preview))));
  }

  async function helpTickets(body) {
    var admin = me.role === "admin";
    if (!state.ticketScope) state.ticketScope = admin ? "all" : "mine";
    var scope = admin ? state.ticketScope : "mine";
    var tickets = await api("/api/tickets?scope=" + scope + (state.ticketStatus !== "all" ? "&status=" + state.ticketStatus : ""));

    // New ticket form
    var subject = el("input", { id: "ticket-subject", maxlength: "200", placeholder: "Short summary, e.g. Replies stop mid sentence" });
    var category = el("select", { id: "ticket-category", "aria-label": "Category" }, optionsOf(TICKET_CATEGORY, "question"));
    var text = el("textarea", { id: "ticket-text", rows: "6", maxlength: "5000", placeholder: "What did you do, what did you expect, what happened? Markdown works." });
    var form = el("div", { class: "card form" + (state.newTicket ? "" : " hidden"), id: "ticket-form" },
      el("h2", { text: "New ticket" }),
      el("div", null, el("label", { for: "ticket-subject", text: "Subject" }), subject),
      el("div", null, el("label", { for: "ticket-category", text: "Category" }), category),
      el("div", null, el("label", { for: "ticket-text", text: "Message" }), text),
      el("div", { class: "row", style: "flex-wrap:wrap" },
        el("button", { class: "primary", id: "ticket-send", onclick: async function () {
          try {
            var t = await api("/api/tickets", { method: "POST", body: { subject: subject.value, category: category.value, content: text.value } });
            state.newTicket = false; state.ticketId = t.id; setHelpHash(); toast("Ticket sent"); renderHelp();
          } catch (e) { toast(e.message); }
        } }, "Send ticket"),
        el("button", { class: "ghost", onclick: function () { state.newTicket = false; form.classList.add("hidden"); } }, "Cancel")));

    var bar = el("div", { class: "row", style: "flex-wrap:wrap;gap:8px;margin-bottom:14px" },
      el("button", { class: "primary", id: "ticket-new", onclick: function () { state.newTicket = true; form.classList.remove("hidden"); subject.focus(); } }, icon("i-plus", "sm"), " New ticket"));
    if (admin) {
      bar.appendChild(el("div", { class: "segmented", role: "group" }, [["all", "All tickets"], ["mine", "My tickets"]].map(function (o) {
        return el("button", { "aria-pressed": scope === o[0] ? "true" : "false", "data-scope": o[0],
          onclick: function () { state.ticketScope = o[0]; renderHelp(); } }, o[1]);
      })));
    }
    var filter = el("select", { id: "ticket-filter", "aria-label": "Show", onchange: function () { state.ticketStatus = filter.value; renderHelp(); } },
      [["active", "Not closed"], ["open", "Open"], ["in_progress", "In progress"], ["answered", "Answered"], ["closed", "Closed"], ["all", "All"]].map(function (o) {
        return el("option", { value: o[0], selected: state.ticketStatus === o[0], text: o[1] });
      }));
    bar.appendChild(el("span", { class: "spacer", style: "flex:1" }));
    bar.appendChild(filter);

    body.appendChild(bar);
    body.appendChild(form);
    var list = el("div", { class: "ticket-list", id: "ticket-list" });
    if (!tickets.length) {
      list.appendChild(el("div", { class: "card empty" }, el("h2", { text: "No tickets here" }),
        el("p", { class: "muted", text: scope === "all" ? "Nothing to answer right now." : "Questions, problems or ideas? Open a ticket; the admins answer here." })));
    }
    tickets.forEach(function (t) {
      list.appendChild(el("button", { class: "card ticket-row" + (t.unread ? " unread" : ""), "data-id": String(t.id),
        onclick: function () { state.ticketId = t.id; setHelpHash(); renderHelp(); } },
        el("div", { class: "row", style: "gap:8px;flex-wrap:wrap" },
          t.unread ? el("i", { class: "unread-dot", "aria-label": "New answer" }) : null,
          el("b", { class: "grow ellipsis", "data-no-i18n": "", text: t.subject }),
          statusPill(t.status)),
        el("div", { class: "muted small ellipsis", style: "margin-top:6px", text: plain(t.last_message) }),
        el("div", { class: "row small muted", style: "gap:10px;margin-top:8px;flex-wrap:wrap" },
          el("span", { text: "#" + t.id }),
          el("span", { text: TICKET_CATEGORY[t.category] || t.category }),
          admin && !t.mine ? el("span", { text: t.user_name }) : null,
          admin && t.priority !== "normal" ? el("span", { class: "pill" + (t.priority === "high" ? " accent" : ""), text: TICKET_PRIORITY[t.priority] }) : null,
          admin && t.assigned_name ? el("span", { text: "→ " + t.assigned_name }) : null,
          el("span", { class: "grow" }),
          el("span", { text: fmtTime(t.updated_at) }))));
    });
    body.appendChild(list);
    if (state.newTicket) subject.focus();
  }

  async function helpTicket(body, id) {
    var t;
    try { t = await api("/api/tickets/" + id); }
    catch (e) { state.ticketId = null; setHelpHash(); toast(e.message); return helpTickets(body); }
    updateHelpBadge();
    var asAdmin = me.role === "admin" && !t.mine;
    var refresh = function (nt) { if (nt) t = nt; renderHelp(); };

    var head = el("div", { class: "card ticket-head" },
      el("button", { class: "ghost", id: "ticket-back", onclick: function () { state.ticketId = null; setHelpHash(); renderHelp(); } }, icon("i-back", "sm"), " All tickets"),
      el("div", { class: "row", style: "gap:10px;flex-wrap:wrap;margin-top:10px" },
        el("h2", { class: "grow", id: "ticket-title", "data-no-i18n": "", text: t.subject }), statusPill(t.status)),
      el("div", { class: "row small muted", style: "gap:12px;flex-wrap:wrap;margin-top:6px" },
        el("span", { text: "#" + t.id }),
        el("span", { text: TICKET_CATEGORY[t.category] || t.category }),
        el("span", { text: "From " + t.user_name }),
        el("span", { text: fmtTime(t.created_at) }),
        t.assigned_name ? el("span", { text: "Handled by " + t.assigned_name }) : null));

    var controls = el("div", { class: "row ticket-controls", style: "gap:8px;flex-wrap:wrap;margin-top:12px" });
    async function patch(b) { try { refresh(await api("/api/tickets/" + t.id, { method: "PATCH", body: b })); } catch (e) { toast(e.message); } }
    if (asAdmin) {
      var admins = await api("/api/tickets/admins");
      var lab = function (txt, node) { return el("label", { class: "inline-field small" }, el("span", { class: "muted", text: txt }), node); };
      var st = el("select", { id: "ticket-status", onchange: function () { patch({ status: st.value }); } }, optionsOf(TICKET_STATUS, t.status));
      var pr = el("select", { id: "ticket-priority", onchange: function () { patch({ priority: pr.value }); } }, optionsOf(TICKET_PRIORITY, t.priority));
      var ca = el("select", { id: "ticket-cat", onchange: function () { patch({ category: ca.value }); } }, optionsOf(TICKET_CATEGORY, t.category));
      var as = el("select", { id: "ticket-assign", onchange: function () { patch(as.value ? { assigned_to: Number(as.value) } : { unassign: true }); } },
        el("option", { value: "", text: "Nobody", selected: !t.assigned_to }),
        admins.map(function (a) { return el("option", { value: String(a.id), selected: a.id === t.assigned_to, text: a.name }); }));
      controls.appendChild(lab("Status", st));
      controls.appendChild(lab("Priority", pr));
      controls.appendChild(lab("Category", ca));
      controls.appendChild(lab("Handled by", as));
      controls.appendChild(el("button", { class: "ghost danger", id: "ticket-delete", onclick: function () {
        var b = this;
        if (b.dataset.armed !== "1") { b.dataset.armed = "1"; b.textContent = "Delete?"; setTimeout(function () { b.dataset.armed = ""; b.textContent = "Delete ticket"; }, 3000); return; }
        api("/api/tickets/" + t.id, { method: "DELETE" }).then(function () { toast("Ticket deleted"); state.ticketId = null; setHelpHash(); renderHelp(); }, function (e) { toast(e.message); });
      } }, "Delete ticket"));
    } else {
      controls.appendChild(t.status === "closed"
        ? el("button", { id: "ticket-reopen", onclick: function () { patch({ status: "open" }); } }, "Reopen ticket")
        : el("button", { id: "ticket-close", onclick: function () { patch({ status: "closed" }); } }, "Close ticket"));
    }
    head.appendChild(controls);
    body.appendChild(head);

    var thread = el("div", { class: "ticket-thread", id: "ticket-thread" });
    t.messages.forEach(function (m) {
      var cls = "t-msg" + (m.from_admin ? " admin" : " user") + (m.internal ? " internal" : "") + (m.mine ? " mine" : "");
      thread.appendChild(el("div", { class: cls },
        el("div", { class: "row small", style: "gap:8px;flex-wrap:wrap" },
          m.mine ? el("b", { text: "You" }) : el("b", { "data-no-i18n": "", text: m.author_name }),
          m.from_admin ? el("span", { class: "pill accent", text: "Admin" }) : null,
          m.internal ? el("span", { class: "pill", text: "Internal note" }) : null,
          el("span", { class: "grow" }),
          el("span", { class: "muted", text: fmtTime(m.created_at) })),
        el("div", { class: "bubble" }, mdRender(m.content))));
    });
    body.appendChild(thread);

    var reply = el("textarea", { id: "ticket-reply", rows: "4", maxlength: "5000", placeholder: asAdmin ? "Answer (Markdown works)…" : "Write an answer (Markdown works)…", "aria-label": "Answer" });
    reply.value = state.ticketDrafts[t.id] || "";
    var internal = asAdmin ? el("input", { type: "checkbox", id: "ticket-internal", style: "width:auto" }) : null;
    async function send(status) {
      var text = reply.value.trim();
      if (!text) { reply.focus(); return; }
      var b = { content: text };
      if (internal && internal.checked) b.internal = true;
      if (status) b.status = status;
      try {
        await api("/api/tickets/" + t.id + "/messages", { method: "POST", body: b });
        delete state.ticketDrafts[t.id];
        reply.value = "";
        toast(b.internal ? "Note saved" : "Answer sent");
        renderHelp();
      } catch (e) { toast(e.message); }
    }
    reply.addEventListener("keydown", function (e) { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); } });
    body.appendChild(el("div", { class: "card form ticket-reply" },
      t.status === "closed" ? el("p", { class: "muted small", text: "This ticket is closed. Writing an answer opens it again." }) : null,
      reply,
      el("div", { class: "row", style: "flex-wrap:wrap;gap:8px" },
        el("button", { class: "primary", id: "ticket-answer", onclick: function () { send(); } }, icon("i-send", "sm"), " Send"),
        asAdmin ? el("button", { id: "ticket-answer-close", onclick: function () { send("closed"); } }, "Send and close") : null,
        internal ? el("label", { class: "row small", style: "gap:6px;cursor:pointer" }, internal, el("span", { text: "Internal note (only admins see it)" })) : null,
        el("span", { class: "muted small", text: "Ctrl+Enter sends" }))));
  }

  /* ---------- settings ---------- */
  function renderSettings() {
    var view = $("view-settings");
    view.textContent = "";

    var swatches = el("div", { class: "palette-grid", role: "radiogroup", "aria-label": "Color theme" });
    PALETTES.forEach(function (p) {
      swatches.appendChild(el("button", { class: "palette-card", role: "radio", "aria-checked": prefs.palette === p.id ? "true" : "false",
        onclick: function () { prefs.palette = p.id; savePrefs(); applyPrefs(); renderSettings(); } },
        el("span", { class: "preview" },
          el("i", { style: "background:" + p.color }),
          el("b", { style: "background:linear-gradient(90deg," + p.color + ",color-mix(in srgb," + p.color + " 40%,#000))" })),
        el("span", { class: "name" }, el("span", { text: p.name }), prefs.palette === p.id ? el("span", { class: "pill accent", text: "Active" }) : null)));
    });

    var modes = el("div", { class: "segmented", role: "group", "aria-label": "Appearance" });
    [["system", "System"], ["light", "Light"], ["dark", "Dark"]].forEach(function (m) {
      modes.appendChild(el("button", { "aria-pressed": prefs.mode === m[0] ? "true" : "false",
        onclick: function () { prefs.mode = m[0]; savePrefs(); applyPrefs(); renderSettings(); } }, m[1]));
    });

    var len = el("select", { id: "len" });
    REPLY_LENGTHS.forEach(function (r) { len.appendChild(el("option", { value: r[0], selected: prefs.replyLength === r[0], text: r[1] })); });
    len.addEventListener("change", function () { prefs.replyLength = len.value; savePrefs(); toast("Reply length: " + len.value); });

    var ctx = el("select", { id: "ctx" });
    CONTEXTS.forEach(function (c) { ctx.appendChild(el("option", { value: String(c[0]), selected: prefs.ctx === c[0], text: c[1] })); });
    ctx.addEventListener("change", function () { prefs.ctx = Number(ctx.value); savePrefs(); toast("Context saved"); });

    var inShell = inAppShell();
    var current = activeDesign();
    var designs = el("div", { class: "design-grid", role: "radiogroup", "aria-label": "Design" });
    (inShell ? APP_DESIGNS : DESIGNS).forEach(function (d) {
      var mini = d.v3 || d.v4
        ? el("span", { class: "mini " + (d.v4 ? "v4" : "v3") },el("span", { class: "panel", style: "left:8px;top:8px;right:8px;bottom:30px" }), el("span", { class: "nav-pill" }))
        : el("span", { class: "mini" + (d.glassy ? " glassy" : "") },
          d.top ? el("span", { class: "bar" }, el("b")) : el("span", { class: "side" }),
          el("span", { class: "panel", style: d.top ? "left:6px;top:26px" : "left:calc(22% + 12px);top:6px" }));
      designs.appendChild(el("button", { class: "design-card", role: "radio", "aria-checked": current === d.id ? "true" : "false", "data-design-id": d.id,
        onclick: function () {
          if (inShell) setAppPref("design", d.id);
          else { prefs.design = d.id; savePrefs(); }
          applyPrefs(); buildNav(); if (state.route) go(state.route); renderSettings();
        } },
        mini,
        el("span", { class: "name" }, el("span", { text: d.name }), current === d.id ? el("span", { class: "pill accent", text: "Active" }) : null),
        el("span", { class: "sub", text: d.sub })));
    });
    var glassCard = null;
    if (current === "glass" || current === "modern-glass") {
      var bgs = el("div", { class: "segmented", role: "group", "aria-label": "Background" });
      var bgFile = el("input", { type: "file", accept: "image/png,image/jpeg,image/webp", style: "display:none", "aria-label": "Background picture" });
      bgFile.addEventListener("change", async function () {
        var f = bgFile.files && bgFile.files[0];
        if (!f) return;
        try {
          var r = await fetch("/api/auth/background", { method: "PUT", credentials: "same-origin", headers: { "Content-Type": f.type }, body: f });
          if (!r.ok) { var d = null; try { d = await r.json(); } catch (e) {} throw new Error((d && d.detail) || "Picture not saved"); }
          me.has_background = true; state.bgVersion = Date.now(); prefs.bg = "custom"; savePrefs(); applyPrefs(); renderSettings(); toast("Background saved");
        } catch (e) { toast(e.message); }
      });
      BACKGROUNDS.forEach(function (b) {
        bgs.appendChild(el("button", { "aria-pressed": prefs.bg === b[0] ? "true" : "false", onclick: function () {
          if (b[0] === "custom" && !me.has_background) { bgFile.click(); return; }
          prefs.bg = b[0]; savePrefs(); applyPrefs(); renderSettings();
        } }, b[1]));
      });
      var slider = function (key, label, min, max, unit) {
        var out = el("output", { text: prefs[key] + unit });
        var input = el("input", { type: "range", min: String(min), max: String(max), value: String(prefs[key]), id: "g-" + key, "aria-label": label });
        input.addEventListener("input", function () { prefs[key] = Number(input.value); out.textContent = input.value + unit; applyPrefs(); });
        input.addEventListener("change", function () { savePrefs(); });
        return el("div", { class: "slider-row" }, el("label", { for: "g-" + key, text: label }), input, out);
      };
      glassCard = el("div", { class: "card form" }, el("h2", { text: "Glass" }),
        el("div", null, el("label", { text: "Background" }), bgs),
        bgFile,
        el("div", { class: "row", style: "flex-wrap:wrap" },
          el("button", { onclick: function () { bgFile.click(); } }, me.has_background ? "Change my picture" : "Upload my picture"),
          me.has_background ? el("button", { class: "ghost", onclick: async function () {
            try { await api("/api/auth/background", { method: "DELETE" }); me.has_background = false; if (prefs.bg === "custom") prefs.bg = "dusk"; savePrefs(); applyPrefs(); renderSettings(); }
            catch (e) { toast(e.message); }
          } }, "Remove my picture") : null,
          el("span", { class: "muted small", text: "Only you see your picture." })),
        slider("blur", "Blur", 0, 40, " px"), slider("alpha", "Panel opacity", 20, 95, " %"), slider("dim", "Dim background", 0, 80, " %"),
        el("p", { class: "muted small", text: "On phones the blur is switched off, so scrolling stays smooth." }));
    }
    view.appendChild(el("div", { class: "page-head" }, el("div", null, el("div", { class: "caps eyebrow", text: "Preferences" }), el("h1", { text: "Settings" }),
      el("p", { text: "Changes apply at once on all your devices." }))));
    view.appendChild(el("div", { class: "grid", style: "gap:18px" },
      el("div", { class: "card" }, el("h2", { text: "Design" }), el("p", { class: "muted small", style: "margin:6px 0 16px", text: inShell ? "How Compain looks in this app." : "How Compain looks on all your devices." }), designs),
      glassCard,
      el("div", { class: "card" }, el("h2", { text: "Color theme" }), el("p", { class: "muted small", style: "margin:6px 0 16px", text: "Accent color and tinted surfaces for the whole app." }), swatches),
      el("div", { class: "card" }, el("div", { class: "row", style: "justify-content:space-between;flex-wrap:wrap;gap:14px" },
        el("div", null, el("h2", { text: "Appearance" }), el("p", { class: "muted small", text: "System follows your device." })), modes)),
      appCard(),
      androidCard(),
      languageCard(),
      el("div", { class: "card form" }, el("h2", { text: "Replies" }),
        el("div", { class: "two" },
          el("div", null, el("label", { for: "len", text: "Reply length" }), len),
          el("div", null, el("label", { for: "ctx", text: "Context sent to the model" }), ctx)),
        el("div", { class: "switch" }, el("div", null, el("div", { text: "Sound when a reply is complete" }), el("div", { class: "muted small", text: "A short chime, also handy when the model is slow." })),
          el("button", { class: "toggle", role: "switch", "aria-checked": prefs.sound ? "true" : "false", "aria-label": "Sound when a reply is complete",
            onclick: function () { prefs.sound = !prefs.sound; savePrefs(); renderSettings(); if (prefs.sound) chime(); } }))),
      aboutCard(),
      accountCard(),
      passwordCard(),
      twoFactorCard(),
      devicesCard(),
      el("div", { class: "card" }, el("h2", { text: "Account" }),
        el("div", { class: "row", style: "flex-wrap:wrap;margin-top:12px" },
          el("button", { onclick: logout }, "Log out on this device"),
          el("button", { class: "ghost", onclick: logoutAll }, "Log out on all devices"))),
      deleteAccountCard()));
  }

  // Username and email: both log you in. The password confirms a change.
  function accountCard() {
    var un = el("input", { id: "acc-user", autocomplete: "username", value: me.username });
    var em = el("input", { id: "acc-email", type: "email", autocomplete: "email", value: me.email || "" });
    var cur = el("input", { id: "acc-pw", type: "password", autocomplete: "current-password" });
    return el("div", { class: "card form", id: "account-card" }, el("h2", { text: "Username and email" }),
      el("p", { class: "muted small", text: "You can log in with either." }),
      el("div", { class: "two" },
        el("div", null, el("label", { for: "acc-user", text: "Username" }), un),
        el("div", null, el("label", { for: "acc-email", text: "Email" }), em),
        el("div", null, el("label", { for: "acc-pw", text: "Current password" }), cur)),
      el("div", null, el("button", { class: "primary", id: "acc-save", onclick: async function () {
        try {
          var r = await api("/api/auth/account", { method: "PATCH", body: { username: un.value, email: em.value, current: cur.value } });
          me.username = r.username; me.email = r.email; cur.value = "";
          toast("Saved");
        } catch (e) { toast(e.message); }
      } }, "Save")));
  }

  function passwordCard() {
    var cur = el("input", { type: "password", autocomplete: "current-password", id: "pw-cur" });
    var nw = el("input", { type: "password", autocomplete: "new-password", id: "pw-new" });
    var nw2 = el("input", { type: "password", autocomplete: "new-password", id: "pw-new2" });
    return el("div", { class: "card form" }, el("h2", { text: "Password" }),
      el("div", { class: "two" },
        el("div", null, el("label", { for: "pw-cur", text: "Current password" }), cur),
        el("div", null, el("label", { for: "pw-new", text: "New password" }), nw),
        el("div", null, el("label", { for: "pw-new2", text: "New password again" }), nw2)),
      el("p", { class: "muted small", text: "Your other devices are logged out; this one stays logged in." }),
      el("div", null, el("button", { class: "primary", onclick: async function () {
        if (nw.value !== nw2.value) { toast("The new passwords are not the same"); return; }
        try { await api("/api/auth/password", { method: "POST", body: { current: cur.value, new: nw.value } }); cur.value = nw.value = nw2.value = ""; toast("Password changed"); }
        catch (e) { toast(e.message); }
      } }, "Change password")));
  }

  function twoFactorCard() {
    var card = el("div", { class: "card form" }, el("h2", { text: "Two-factor login" }));
    if (me.totp_enabled) {
      var pw = el("input", { type: "password", autocomplete: "current-password", id: "tf-pw" });
      card.appendChild(el("p", null, el("span", { class: "pill ok", text: "On" }), " ", el("span", { class: "muted small", text: me.recovery_codes_left + " recovery codes left" })));
      card.appendChild(el("div", null, el("label", { for: "tf-pw", text: "Password to switch it off" }), pw));
      card.appendChild(el("div", null, el("button", { class: "ghost", onclick: async function () {
        try { await api("/api/auth/2fa/disable", { method: "POST", body: { password: pw.value } }); await refreshMe(); renderSettings(); toast("Two-factor login is off"); }
        catch (e) { toast(e.message); }
      } }, "Switch off")));
      return card;
    }
    card.appendChild(el("p", { class: "muted small", text: "After the password, Compain also asks for a code from an authenticator app (for example Aegis, Google Authenticator, 1Password)." }));
    var area = el("div", { class: "form" });
    card.appendChild(area);
    area.appendChild(el("div", null, el("button", { class: "primary", onclick: async function () {
      try {
        var r = await api("/api/auth/2fa/setup", { method: "POST" });
        area.textContent = "";
        var qr = new DOMParser().parseFromString(r.qr_svg, "image/svg+xml").documentElement; // our own server's SVG
        qr.setAttribute("class", "qr");
        var code = el("input", { id: "tf-code", inputmode: "numeric", autocomplete: "one-time-code", placeholder: "123456" });
        area.appendChild(el("div", { class: "row", style: "flex-wrap:wrap;align-items:flex-start;gap:18px" }, document.importNode(qr, true),
          el("div", { class: "grow form" },
            el("p", { class: "small", text: "1. Scan the code with your authenticator app (or type the key)." }),
            el("code", { class: "secret", text: r.secret }),
            el("div", null, el("label", { for: "tf-code", text: "2. Code from the app" }), code),
            el("div", null, el("button", { class: "primary", onclick: async function () {
              try {
                var res = await api("/api/auth/2fa/enable", { method: "POST", body: { code: code.value } });
                area.textContent = "";
                area.appendChild(el("p", { class: "small", text: "Two-factor login is on. Keep these recovery codes somewhere safe; each works once if your phone is gone:" }));
                area.appendChild(el("pre", { class: "codes", text: res.recovery_codes.join("\n") }));
                area.appendChild(el("button", { onclick: async function () { await refreshMe(); renderSettings(); } }, "I saved them"));
              } catch (e) { toast(e.message); }
            } }, "Switch on")))));
      } catch (e) { toast(e.message); }
    } }, "Set up")));
    return card;
  }

  function devicesCard() {
    var card = el("div", { class: "card" }, el("h2", { text: "Devices" }),
      el("p", { class: "muted small", style: "margin:6px 0 10px", text: "Where your account is logged in. End anything you do not recognise." }));
    var list = el("div", { class: "form" });
    card.appendChild(list);
    api("/api/auth/sessions").then(function (rows) {
      rows.forEach(function (d) {
        var ua = d.user_agent || "Unknown device";
        var label = /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iPhone / iPad" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "Device";
        var browser = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "";
        list.appendChild(el("div", { class: "switch" },
          el("div", { style: "min-width:0" },
            el("div", null, label + (browser ? " · " + browser : ""), d.current ? el("span", { class: "pill accent", style: "margin-left:8px", text: "This device" }) : null),
            el("div", { class: "muted small ellipsis", text: (d.ip || "") + (d.last_seen ? " · last used " + fmtTime(d.last_seen) : "") })),
          d.current ? null : el("button", { class: "ghost", onclick: async function () {
            try { await api("/api/auth/sessions/" + d.id, { method: "DELETE" }); renderSettings(); toast("Device logged out"); } catch (e) { toast(e.message); }
          } }, "Log out")));
      });
    }).catch(function (e) { list.textContent = e.message; });
    return card;
  }

  function deleteAccountCard() {
    var pw = el("input", { type: "password", autocomplete: "current-password", id: "del-pw" });
    var confirmName = el("input", { id: "del-name", placeholder: me.username });
    return el("div", { class: "card form danger" }, el("h2", { text: "Delete account" }),
      el("p", { class: "muted small", text: "Deletes your account with all characters, chats, pictures and settings. This cannot be undone. Export your data first (Profile → Your data)." }),
      el("div", { class: "two" },
        el("div", null, el("label", { for: "del-name", text: "Type your username" }), confirmName),
        el("div", null, el("label", { for: "del-pw", text: "Password" }), pw)),
      el("div", null, el("button", { class: "danger-btn", onclick: async function () {
        try {
          await api("/api/auth/delete-account", { method: "POST", body: { password: pw.value, confirm: confirmName.value } });
          me = null; location.hash = ""; location.reload();
        } catch (e) { toast(e.message); }
      } }, "Delete my account")));
  }

  async function refreshMe() {
    var v = me && me._v;
    me = await api("/api/auth/me");
    me._v = v || Date.now();
    var ini = $("me-ini");
    ini.replaceWith(Object.assign(userAvatar(me, "sm"), { id: "me-ini" }));
  }

  function aboutCard() {
    var version = el("span", { class: "pill", text: "…" });
    fetch("/api/health").then(function (r) { return r.json(); }).then(function (h) { version.textContent = "Version " + h.version; }).catch(function () {});
    return el("div", { class: "card" },
      el("div", { class: "row", style: "justify-content:space-between;flex-wrap:wrap;gap:12px" },
        el("div", null, el("h2", { text: "About Compain" }), el("p", { class: "muted small", text: "What changed, and who runs this server." })),
        version),
      el("div", { class: "row", style: "flex-wrap:wrap;margin-top:14px" },
        el("button", { onclick: function () { openPopover("changelog", null); } }, "Changelog"),
        el("button", { onclick: function () { openPopover("impressum", null); } }, "Impressum"),
        el("button", { onclick: function () { openPopover("datenschutz", null); } }, "Datenschutz")));
  }

  /* ---------- Android app (mobile_app/) ----------
     The app adds window.CompainApp (a bridge to the native side). These settings exist only there and only
     on that device, so they live in localStorage, not in the account. */
  var inApp = !!(window.CompainApp && typeof window.CompainApp.serverUrl === "function");
  function appPref(key, fallback) { try { var v = localStorage.getItem("compain.app." + key); return v === null ? fallback : v; } catch (e) { return fallback; } }
  function setAppPref(key, value) { try { localStorage.setItem("compain.app." + key, value); } catch (e) { /* not stored */ } }
  function applyAppPrefs() {
    if (!inApp) return;
    document.body.setAttribute("data-in-app", "1");
    document.body.setAttribute("data-chat-full", appPref("chatFull", "0") === "1" ? "1" : "0");
  }
  function appCard() {
    if (!inApp) return null;
    var full = el("input", { type: "checkbox", id: "app-chat-full", checked: appPref("chatFull", "0") === "1" });
    full.addEventListener("change", function () { setAppPref("chatFull", full.checked ? "1" : "0"); applyAppPrefs(); toast("Saved"); });
    var server = "", version = "";
    try { server = window.CompainApp.serverUrl(); version = window.CompainApp.version(); } catch (e) { /* older app */ }
    return el("div", { class: "card form", id: "app-card" }, el("h2", { text: "App" }),
      el("label", { class: "row", style: "justify-content:space-between;gap:16px;cursor:pointer", for: "app-chat-full" },
        el("span", null, el("b", { text: "Full-screen chats" }),
          el("span", { class: "muted small", style: "display:block;margin-top:4px", text: "Hide the bottom bar while a chat is open. Back with the arrow at the top or the back gesture." })),
        full),
      el("div", { class: "row", style: "justify-content:space-between;gap:16px;flex-wrap:wrap" },
        el("span", { style: "min-width:0" }, el("b", { text: "Server" }), el("span", { class: "muted small ellipsis", style: "display:block;margin-top:4px", "data-no-i18n": "", text: server })),
        el("button", { id: "app-change-server", onclick: function () { try { window.CompainApp.changeServer(); } catch (e) { toast(e.message); } } }, "Change server")),
      updateRow(version));
  }

  function t(text) { return window.CompainI18n ? window.CompainI18n.t(text) : text; }

  // Settings → App: compare with the newest APK on this server (mobile_app/build.sh publishes it) and update.
  function updateRow(version) {
    var note = el("span", { class: "muted small", id: "app-update-note", style: "display:block;margin-top:4px", "data-no-i18n": "", text: "App " + (version || "?") });
    var btn = el("button", { id: "app-update", class: "primary", disabled: true }, "Update");
    var row = el("div", { class: "row", style: "justify-content:space-between;gap:16px;flex-wrap:wrap" },
      el("span", { style: "min-width:0" }, el("b", { text: "Updates" }), note), btn);
    var code = 0;
    try { code = window.CompainApp.versionCode ? window.CompainApp.versionCode() : 0; } catch (e) { /* older app */ }
    fetch("/static/android/version.json", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (latest) {
      if (!latest) { note.textContent = "App " + version + " · " + t("No app update on this server"); btn.remove(); return; }
      var apk = "/static/android/" + latest.file;
      if (latest.versionCode <= code) { note.textContent = "App " + version + " · " + t("up to date"); btn.remove(); return; }
      note.textContent = "App " + version + " → " + latest.versionName;
      btn.disabled = false;
      btn.textContent = t("Update to") + " " + latest.versionName;
      btn.onclick = function () {
        if (typeof window.CompainApp.startUpdate !== "function") { location.href = apk; return; } // app 1.0.0: download, then tap it
        btn.disabled = true;
        window.CompainApp.startUpdate(location.origin + apk, latest.sha256 || "");
      };
      window.compainUpdateStatus = function (status, detail) {
        if (status === "progress") note.textContent = t("Downloading…") + " " + (Number(detail) >= 0 ? detail + " %" : "");
        else if (status === "installing") note.textContent = t("Installing… Android asks you to confirm.");
        else if (status === "permission") { btn.disabled = false; note.textContent = t("Allow Compain to install apps, come back and press Update again."); }
        else if (status === "done") note.textContent = t("Updated. The app restarts.");
        else if (status === "error") { btn.disabled = false; note.textContent = t("Update failed:") + " " + (detail || ""); }
      };
    }).catch(function () { btn.remove(); });
    return row;
  }

  // Android phones in the browser: offer the app, if this server has one.
  function androidCard() {
    if (inApp || !/Android/i.test(navigator.userAgent)) return null;
    var card = el("div", { class: "card form hidden", id: "android-card" }, el("h2", { text: "Android app" }));
    fetch("/static/android/version.json", { cache: "no-store" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (latest) {
      if (!latest) return;
      card.appendChild(el("p", { class: "muted small", text: "Compain as an app: full screen, the back gesture, downloads into your Downloads folder. Open the file after the download and allow the installation once." }));
      card.appendChild(el("a", { class: "btn primary", href: "/static/android/" + latest.file, download: latest.file, style: "width:fit-content" }, t("Download the app") + " " + latest.versionName));
      card.classList.remove("hidden");
    }).catch(function () {});
    return card;
  }

  function languageCard() {
    var ui = el("select", { id: "ui-lang" });
    [["en", "English"], ["de", "Deutsch"]].forEach(function (o) { ui.appendChild(el("option", { value: o[0], selected: prefs.uiLanguage === o[0], text: o[1] })); });
    ui.addEventListener("change", function () {
      prefs.uiLanguage = ui.value;
      savePrefs();
      setTimeout(function () { location.reload(); }, 300); // redraw every screen in the new language
    });
    var rl = el("select", { id: "rp-lang" });
    [["auto", "Same as the interface"], ["en", "English"], ["de", "Deutsch"]].forEach(function (o) { rl.appendChild(el("option", { value: o[0], selected: prefs.language === o[0], text: o[1] })); });
    rl.addEventListener("change", function () { prefs.language = rl.value; savePrefs(); toast("Saved"); });
    return el("div", { class: "card form" }, el("h2", { text: "Language" }),
      el("div", { class: "two" },
        el("div", null, el("label", { for: "ui-lang", text: "Interface" }), ui),
        el("div", null, el("label", { for: "rp-lang", text: "Replies in" }), rl)));
  }

  async function logout() {
    try { await api("/api/auth/logout", { method: "POST" }); } catch (e) { /* already logged out */ }
    location.reload();
  }
  async function logoutAll() {
    try { await api("/api/auth/logout-all", { method: "POST" }); } catch (e) { /* ignore */ }
    location.reload();
  }

  /* ---------- admin ---------- */
  var ADMIN_TABS = [
    ["overview", "Overview"], ["users", "Users"], ["characters", "Characters"], ["api", "Hosted API"],
    ["security", "Access & security"], ["domain", "Domain & HTTPS"], ["models", "Models"], ["backups", "Backups"],
    ["storage", "Storage"], ["logs", "Logs & maintenance"]
  ];
  var adminSettings = null;

  async function loadAdminSettings() {
    adminSettings = await api("/api/admin/settings");
    return adminSettings;
  }

  // A form that saves only the fields the admin changed.
  function settingsForm(fields, note) {
    var inputs = {};
    var box = el("div", { class: "form" });
    var grid = el("div", { class: "two" }); // short fields side by side
    box.appendChild(grid);
    fields.forEach(function (f) {
      var v = adminSettings[f.key];
      var input;
      if (f.type === "bool") {
        input = el("button", { class: "toggle", role: "switch", "aria-checked": v ? "true" : "false", "aria-label": f.label,
          onclick: function () { input.setAttribute("aria-checked", input.getAttribute("aria-checked") === "true" ? "false" : "true"); } });
        box.appendChild(el("div", { class: "switch" }, el("div", null, el("div", { text: f.label }), f.help ? el("div", { class: "muted small", text: f.help }) : null), input));
      } else if (f.type === "select") {
        input = el("select", null);
        f.options.forEach(function (o) { input.appendChild(el("option", { value: o[0], selected: String(v) === o[0], text: o[1] })); });
        grid.appendChild(el("div", null, el("label", { text: f.label }), input));
      } else {
        input = el("input", { type: f.type === "int" ? "number" : "text", min: f.type === "int" ? "0" : null, value: v === null || v === undefined ? "" : String(v) });
        grid.appendChild(el("div", null, el("label", { text: f.label }), input, f.help ? el("div", { class: "muted small", style: "margin-top:6px", text: f.help }) : null));
      }
      inputs[f.key] = { el: input, type: f.type, original: v };
    });
    var status = el("span", { class: "muted small" });
    var save = el("button", { class: "primary", onclick: async function () {
      var body = {};
      Object.keys(inputs).forEach(function (k) {
        var i = inputs[k], value;
        if (i.type === "bool") value = i.el.getAttribute("aria-checked") === "true";
        else if (i.type === "int") value = Number(i.el.value);
        else value = i.el.value;
        if (value !== i.original) body[k] = value;
      });
      if (!Object.keys(body).length) { status.textContent = "Nothing changed."; return; }
      try {
        adminSettings = await api("/api/admin/settings", { method: "PUT", body: body });
        toast("Saved");
        renderAdmin();
      } catch (e) { toast(e.message); }
    } }, "Save");
    box.appendChild(el("div", { class: "row", style: "flex-wrap:wrap" }, save, status));
    if (note) box.appendChild(el("p", { class: "muted small", text: note }));
    return box;
  }

  function panel(title, content) {
    return el("div", { class: "card" }, el("h2", { text: title }), el("div", { style: "margin-top:12px" }, content));
  }

  async function renderAdmin() {
    var view = $("view-admin");
    view.textContent = "";
    view.appendChild(el("div", { class: "page-head" }, el("div", null, el("div", { class: "caps eyebrow", text: "Admins only" }), el("h1", { text: "Server Management" }),
      el("p", { text: "The server, the users and the models." }))));
    var tabs = el("div", { class: "subtabs", role: "tablist" });
    ADMIN_TABS.forEach(function (t) {
      tabs.appendChild(el("button", { role: "tab", "aria-selected": state.adminTab === t[0] ? "true" : "false",
        onclick: function () { state.adminTab = t[0]; renderAdmin(); } }, t[1]));
    });
    view.appendChild(tabs);
    var body = el("div", { class: "admin-panel" });
    view.appendChild(body);
    await loadAdminSettings();
    var tab = state.adminTab;
    if (tab === "overview") return adminOverview(body);
    if (tab === "users") return adminUsers(body);
    if (tab === "characters") return adminCharacters(body);
    if (tab === "api") return adminApi(body);
    if (tab === "security") return adminSecurity(body);
    if (tab === "domain") return adminDomain(body);
    if (tab === "models") return adminModels(body);
    if (tab === "backups") return adminBackups(body);
    if (tab === "storage") return adminStorage(body);
    if (tab === "logs") return adminLogs(body);
  }

  async function adminOverview(body) {
    var o = await api("/api/admin/overview");
    var disk = o.disk;
    body.appendChild(el("div", { class: "grid grid-3" },
      statCard("i-users", "Users", String(o.users), "accounts"),
      statCard("i-users", "Characters", String(o.characters), "all users"),
      statCard("i-chat", "Chats", String(o.chats), "all users"),
      statCard("i-chat", "Messages", String(o.messages), "stored"),
      statCard("i-clock", "Hosted API today", String(o.hosted_used_today), "messages, all users"),
      el("button", { class: "card stat-card lift", style: "text-align:left", id: "admin-tickets", onclick: function () { state.helpTab = "support"; state.ticketId = null; state.ticketScope = "all"; go("help/support"); } },
        el("div", { class: "ic-wrap" }, icon("i-help")), el("div", { class: "caps", text: "Tickets" }),
        el("div", { class: "stat", text: String(o.tickets_waiting || 0) }), el("div", { class: "muted small", text: "waiting for an answer" })),
      el("div", { class: "card stat-card", id: "admin-queue" }, el("div", { class: "ic-wrap" }, icon("i-chat")), el("div", { class: "caps", text: "Model queue" }),
        el("div", { class: "stat", text: (o.model_queue ? o.model_queue.running : 0) + " / " + (o.model_queue ? o.model_queue.slots : 0) }),
        el("div", { class: "muted small" }, el("span", { text: "writing now," }), " " + (o.model_queue ? o.model_queue.waiting : 0) + " ", el("span", { text: "waiting" }))),
      el("div", { class: "card stat-card" }, el("div", { class: "caps", text: "Disk" }),
        el("div", { class: "stat", text: disk.percent + "%" }),
        el("div", { class: "muted small", text: disk.used_gb + " of " + disk.total_gb + " GB used" }),
        el("div", { class: "meter", style: "margin-top:8px" }, el("span", { style: "width:" + disk.percent + "%" })))));
    body.appendChild(panel("Endpoints and status", el("div", { class: "form" },
      el("div", { class: "switch" }, el("span", { text: "Self-hosted model" }), el("span", { class: "muted small", text: o.self_hosted_url })),
      el("div", { class: "switch", id: "admin-device" }, el("span", { text: "Model runs on" }),
        el("span", { class: "pill " + (o.self_hosted_device === "gpu" ? "ok" : ""), text: o.self_hosted_device === "gpu" ? "Graphics card (GPU)" : "Processor (CPU)" })),
      el("p", { class: "muted small", text: "Change it on the server with ./scripts/llm.sh gpu or ./scripts/llm.sh cpu." }),
      el("div", { class: "switch" }, el("span", { text: "Hosted API" }), el("span", { class: "muted small", text: o.hosted_url })),
      el("div", { class: "switch" }, el("span", { text: "Database" }), el("span", { class: "muted small", text: o.database })),
      el("div", { class: "switch" }, el("span", { text: "Maintenance mode" }), el("span", { class: "pill " + (o.maintenance_mode ? "accent" : "ok"), text: o.maintenance_mode ? "On" : "Off" })))));
    if (disk.percent >= adminSettings.disk_warn_percent) {
      body.appendChild(el("div", { class: "card", style: "border-color:var(--warn)" }, el("p", { text: "The disk is " + disk.percent + "% full. Check backups and storage." })));
    }
  }

  async function adminUsers(body) {
    var users = await api("/api/admin/users");
    function roleSelect(value, attrs) {
      var sel = el("select", attrs);
      [["user", "User"], ["admin", "Admin"]].forEach(function (o) { sel.appendChild(el("option", { value: o[0], selected: value === o[0], text: o[1] })); });
      return sel;
    }
    var nu = { u: el("input", { placeholder: "username", "aria-label": "New username", id: "nu-user" }),
               e: el("input", { type: "email", placeholder: "email (optional)", "aria-label": "Email of the new user", id: "nu-email" }),
               p: el("input", { type: "password", placeholder: "password", "aria-label": "New password", id: "nu-pw" }),
               r: roleSelect("user", { "aria-label": "Role of the new user", id: "nu-role", style: "width:auto" }) };
    var table = el("table", null,
      el("thead", null, el("tr", null, el("th", { text: "User" }), el("th", { text: "Email" }), el("th", { text: "Role" }), el("th", { text: "Status" }), el("th", null))),
      el("tbody", null, users.map(function (u) {
        var self = u.id === me.id;
        // Admin or User. Your own role stays: an admin cannot lock themselves out.
        var role = roleSelect(u.role, { "aria-label": "Role of " + u.username, "data-role-for": u.username, disabled: self, style: "width:auto",
          title: self ? "You cannot change your own role" : "" });
        role.addEventListener("change", async function () {
          try { await api("/api/admin/users/" + u.id, { method: "PATCH", body: { role: role.value } }); toast(u.username + ": " + role.options[role.selectedIndex].text); renderAdmin(); }
          catch (e) { toast(e.message); role.value = u.role; }
        });
        return el("tr", null,
          el("td", { text: u.username }),
          el("td", { class: "muted", text: u.email || "–" }),
          el("td", null, role),
          el("td", null, el("span", { class: "pill " + (u.active ? "ok" : ""), text: u.active ? "Active" : "Disabled" })),
          el("td", null, el("div", { class: "row", style: "gap:6px;flex-wrap:wrap" },
            self ? null : el("button", { class: "ghost", onclick: async function () {
              try { await api("/api/admin/users/" + u.id, { method: "PATCH", body: { active: !u.active } }); renderAdmin(); }
              catch (e) { toast(e.message); }
            } }, u.active ? "Disable" : "Enable"),
            // Change username and email, for example after a typo.
            el("button", { class: "ghost", "data-edit": u.username, onclick: function () {
              var cell = this.parentNode;
              if (cell.querySelector("input")) return;
              var nm = el("input", { value: u.username, "aria-label": "Username of " + u.username, style: "width:auto;min-width:130px" });
              var ml = el("input", { type: "email", value: u.email, placeholder: "email", "aria-label": "Email of " + u.username, style: "width:auto;min-width:170px" });
              cell.appendChild(nm); cell.appendChild(ml);
              cell.appendChild(el("button", { class: "primary", onclick: async function () {
                try { await api("/api/admin/users/" + u.id, { method: "PATCH", body: { username: nm.value, email: ml.value } }); toast("Saved"); renderAdmin(); }
                catch (e) { toast(e.message); }
              } }, "Save"));
              nm.focus();
            } }, "Edit"),
            // For a user who forgot the password: set a new one and tell them.
            el("button", { class: "ghost", "data-user": u.username, onclick: function () {
              var cell = this.parentNode;
              if (cell.querySelector("input[type=password]")) return;
              var pw = el("input", { type: "password", placeholder: "New password", "aria-label": "New password for " + u.username, style: "width:auto;min-width:150px" });
              cell.appendChild(pw);
              cell.appendChild(el("button", { class: "primary", onclick: async function () {
                try { await api("/api/admin/users/" + u.id, { method: "PATCH", body: { password: pw.value } }); toast("Password set"); renderAdmin(); }
                catch (e) { toast(e.message); }
              } }, "Save"));
              pw.focus();
            } }, "Set password"))));
      })));
    body.appendChild(panel("Users", el("div", null,
      el("div", { class: "table-wrap" }, table),
      el("div", { class: "row", style: "flex-wrap:wrap;margin-top:16px" }, nu.u, nu.e, nu.p, nu.r,
        el("button", { class: "primary", id: "nu-add", onclick: async function () {
          try { await api("/api/admin/users", { method: "POST", body: { username: nu.u.value, email: nu.e.value, password: nu.p.value, role: nu.r.value } }); toast("User created"); renderAdmin(); }
          catch (e) { toast(e.message); }
        } }, "Add user")))));
    body.appendChild(panel("Settings for new accounts", settingsForm([
      { key: "upload_max_mb", label: "Largest upload (MB)", type: "int", help: "Pictures and card files" },
      { key: "password_min_length", label: "Minimum password length", type: "int" }
    ])));
  }

  async function adminCharacters(body) {
    var queue = await api("/api/admin/community/queue");
    var list = queue.length ? el("ul", { class: "feed" }, queue.map(function (c) {
      return el("li", null, el("div", { class: "grow", text: c.name + " (owner #" + c.owner_id + ")" }),
        el("button", { class: "ghost", onclick: async function () { await review(c.id, "approve"); } }, "Approve"),
        el("button", { class: "ghost", onclick: async function () { await review(c.id, "hide"); } }, "Hide"));
    })) : el("p", { class: "muted", text: "Nothing waiting for review." });
    body.appendChild(panel("Community review queue", list));
    body.appendChild(panel("Community and import", settingsForm([
      { key: "card_import_enabled", label: "Allow card import", type: "bool", help: "SillyTavern JSON, PNG cards and plain text" }
    ], "The adults-only check runs on every save and import. Review every character before it becomes public.")));
    async function review(id, action) {
      try { await api("/api/admin/community/" + id + "/review", { method: "POST", body: { action: action } }); toast("Done"); renderAdmin(); }
      catch (e) { toast(e.message); }
    }
  }

  var PROVIDERS = [
    { id: "", name: "From .env (default)", url: "", model: "", note: "Uses COMPAIN_HOSTED_API_BASE_URL and COMPAIN_HOSTED_API_KEY from .env." },
    { id: "groq", name: "Groq (free)", url: "https://api.groq.com/openai/v1", model: "llama-3.1-8b-instant", note: "Free, rate-limited per model, very fast. Recommended start." },
    { id: "openrouter", name: "OpenRouter (free models)", url: "https://openrouter.ai/api/v1", model: "", note: "Many free models behind one key. Enter the model id from openrouter.ai (free ones end with :free)." },
    { id: "cerebras", name: "Cerebras (free)", url: "https://api.cerebras.ai/v1", model: "llama3.1-8b", note: "Free, fast, but about 8K tokens of context on the free tier." },
    { id: "mistral", name: "Mistral (free plan)", url: "https://api.mistral.ai/v1", model: "mistral-small-latest", note: "Free plan with rate limits." },
    { id: "google", name: "Google AI Studio (free, strict filter)", url: "https://generativelanguage.googleapis.com/v1beta/openai", model: "gemini-2.0-flash", note: "Strict content filter. Not suitable for adult roleplay." },
    { id: "venice", name: "Venice (paid, uncensored)", url: "https://api.venice.ai/api/v1", model: "venice-uncensored", note: "Paid. Built around uncensored models. Recommended paid option." },
    { id: "deepseek", name: "DeepSeek (paid, low price)", url: "https://api.deepseek.com/v1", model: "deepseek-chat", note: "Paid, very cheap. Test the content policy before relying on it." },
    { id: "custom", name: "Custom endpoint", url: "", model: "", note: "Any OpenAI-compatible endpoint." }
  ];

  function adminApi(body) {
    var s = adminSettings;
    var prov = el("select", { id: "h-prov" });
    PROVIDERS.forEach(function (p) { prov.appendChild(el("option", { value: p.id, selected: s.hosted_provider === p.id, text: p.name })); });
    var url = el("input", { id: "h-url", value: s.hosted_url || "", placeholder: "https://…/v1" });
    var model = el("input", { id: "h-model", value: s.hosted_model || "", placeholder: "model id" });
    var key = el("input", { id: "h-key", type: "password", value: s.hosted_api_key || "", placeholder: "API key", autocomplete: "off" });
    var note = el("p", { class: "muted small" });
    function showNote() { var p = PROVIDERS.filter(function (x) { return x.id === prov.value; })[0]; note.textContent = p ? p.note + " Check the model name on the provider's page." : ""; }
    prov.addEventListener("change", function () {
      var p = PROVIDERS.filter(function (x) { return x.id === prov.value; })[0];
      if (p && p.id !== "custom") { url.value = p.url; model.value = p.model; }
      showNote();
    });
    showNote();
    var result = el("p", { class: "small", style: "min-height:1.2em" });
    body.appendChild(panel("Provider", el("div", { class: "form" },
      el("div", { class: "two" },
        el("div", null, el("label", { for: "h-prov", text: "Provider" }), prov),
        el("div", null, el("label", { for: "h-model", text: "Model" }), model),
        el("div", null, el("label", { for: "h-url", text: "Endpoint (OpenAI-compatible)" }), url),
        el("div", null, el("label", { for: "h-key", text: "API key" }), key)),
      note,
      el("div", { class: "row", style: "flex-wrap:wrap" },
        el("button", { class: "primary", onclick: async function () {
          try {
            adminSettings = await api("/api/admin/settings", { method: "PUT", body: { hosted_provider: prov.value, hosted_url: url.value, hosted_model: model.value, hosted_api_key: key.value } });
            toast("Saved");
            key.value = adminSettings.hosted_api_key;
          } catch (e) { toast(e.message); }
        } }, "Save provider"),
        el("button", { onclick: async function () {
          result.textContent = "Testing…";
          try {
            var r = await api("/api/admin/hosted/test", { method: "POST" });
            result.textContent = r.ok ? ("Connected. Reply: \u201c" + r.reply + "\u201d (" + r.seconds + " s, " + r.model + ")") : ("Not connected: " + r.error + " at " + r.endpoint);
          } catch (e) { result.textContent = e.message; }
        } }, "Test connection")),
      result,
      el("p", { class: "muted small", text: "The key is stored encrypted and never shown again. It is also inside backups (encrypted), so keep COMPAIN_SECRET_KEY safe." }))));
    body.appendChild(panel("Limits for the hosted API", settingsForm([
      { key: "hosted_daily_limit", label: "Messages per user per day", type: "int" },
      { key: "hosted_daily_total", label: "Total per day (all users)", type: "int" }
    ], "Self-hosted models are unlimited.")));
  }

  async function adminSecurity(body) {
    var inv = el("code", { text: adminSettings.invite_code || "no code yet" });
    body.appendChild(panel("Sign-up", el("div", null,
      el("div", { class: "row", style: "flex-wrap:wrap;margin-bottom:12px" }, el("span", { class: "muted small", text: "Invite code: " }), inv,
        el("button", { onclick: async function () {
          try { var r = await api("/api/admin/invite-code", { method: "POST" }); toast("New invite code created"); inv.textContent = r.invite_code; }
          catch (e) { toast(e.message); }
        } }, "New invite code")),
      settingsForm([
        { key: "signup_mode", label: "New accounts", type: "select", options: [["closed", "Closed (admin creates users)"], ["invite", "With invite code"]] }
      ]))));
    body.appendChild(panel("Sessions and lockout", settingsForm([
      { key: "session_hours", label: "Login lasts (hours)", type: "int" },
      { key: "remember_days", label: "\"Stay logged in\" lasts (days)", type: "int" },
      { key: "failed_login_limit", label: "Lock after failed tries", type: "int" },
      { key: "lock_minutes", label: "Lock time (minutes)", type: "int" },
      { key: "password_min_length", label: "Minimum password length", type: "int" }
    ])));
    body.appendChild(panel("Log out everyone", el("div", { class: "row", style: "flex-wrap:wrap" },
      el("p", { class: "muted small", style: "flex:1", text: "Ends every login, including yours. Users must log in again." }),
      el("button", { class: "ghost", onclick: async function () {
        if (!confirm_inline(this)) return;
        try { await api("/api/admin/logout-everyone", { method: "POST" }); location.reload(); }
        catch (e) { toast(e.message); }
      } }, "Log out everyone"))));
  }

  function adminDomain(body) {
    body.appendChild(panel("Address", settingsForm([
      { key: "domain", label: "Domain (optional)", type: "text", help: "For example compain.example.com. It must point to this server." },
      { key: "https_enabled", label: "HTTPS is set up", type: "bool", help: "Turn this on after starting the proxy: set COMPAIN_DOMAIN and COMPOSE_PROFILES=https in .env, then docker compose up -d." }
    ])));
    body.appendChild(panel("Where to reach Compain", el("p", { class: "muted small", text: "Now: http://this-server:8080 (home network only). After HTTPS: https://your-domain. Login details are not encrypted over plain HTTP, so do not open port 8080 to the internet." })));
  }

  async function adminModels(body) {
    var s = adminSettings;
    var last = s.last_speed_test || {};
    var result = el("p", { class: "muted small", text: last.at ? ("Last test " + last.at + ": " + last.pieces_per_second + " pieces per second, first piece after " + last.first_piece_seconds + " s") : "No speed test yet." });
    body.appendChild(panel("Models", settingsForm([
      { key: "self_hosted_model_name", label: "Name of the self-hosted model", type: "text", help: "Shown in chats. Start: Mistral Small 3.2 abliteration (Q4_K_M)." },
      { key: "default_model", label: "Default for new chats", type: "select", options: [["self", "Self-hosted model"], ["hosted", "Hosted API"]] },
      { key: "context_tokens", label: "Context window per request (tokens)", type: "int", help: "Must fit the model server. Compose starts it with 16384 tokens for 2 slots, so 8192 each." },
      { key: "model_slots", label: "Replies at the same time", type: "int", help: "Slots of the self-hosted model (LLM_SLOTS in .env, default 2). More requests wait in line and see their place." },
      { key: "relation_every", label: "Relationship check every … messages", type: "int", help: "After this many new messages the model judges again how the character feels about the user (one short extra request). 0 = only when the user asks." }
    ])));
    body.appendChild(panel("Speed test", el("div", null,
      el("p", { class: "muted small", text: "Measures how fast the self-hosted model writes. Run it after changing the model or the server." }),
      el("div", { class: "row", style: "flex-wrap:wrap" }, el("button", { class: "primary", onclick: async function () {
        result.textContent = "Testing…";
        try { var r = await api("/api/admin/models/speedtest", { method: "POST" }); toast("Done"); result.textContent = "Result: " + r.pieces_per_second + " pieces per second (" + r.pieces + " pieces in " + r.seconds + " s)."; }
        catch (e) { result.textContent = e.message; }
      } }, "Run speed test")),
      result)));
  }

  async function adminBackups(body) {
    body.appendChild(panel("Nightly backup", settingsForm([
      { key: "backup_time", label: "Time (24-hour clock)", type: "text", help: "Backups run once a day at this time." },
      { key: "backup_keep_days", label: "Keep backups for (days)", type: "int" },
      { key: "backup_include_pictures", label: "Include character pictures", type: "bool" },
      { key: "backup_offsite", label: "Also copy to a second place", type: "bool", help: "For example a NAS or USB disk: set BACKUP_OFFSITE_DIR in .env to its folder. Old copies are removed with the same rule." }
    ], "Last run: " + (adminSettings.backup_last_run || "never") + " · status: " + adminSettings.backup_last_status)));
    api("/api/admin/backups-offsite").then(function (o) {
      body.appendChild(panel("Second place", el("p", { class: "small" },
        el("span", { class: "pill " + (o.writable ? "ok" : ""), text: o.writable ? "Ready" : "Not available" }), " ",
        el("span", { class: "muted", text: o.writable ? "Backups can be copied there." : "Mount a folder with BACKUP_OFFSITE_DIR in .env and restart." }))));
    }).catch(function () {});
    var list = el("div", { class: "table-wrap" });
    async function drawList() {
      var rows = await api("/api/admin/backups");
      list.textContent = "";
      if (!rows.length) { list.appendChild(el("p", { class: "muted", text: "No backups yet." })); return; }
      list.appendChild(el("table", null,
        el("thead", null, el("tr", null, el("th", { text: "File" }), el("th", { text: "Size" }), el("th", { text: "Created" }), el("th", null))),
        el("tbody", null, rows.map(function (b) {
          return el("tr", null,
            el("td", { text: b.name }), el("td", { text: b.size_mb + " MB" }), el("td", { text: b.created }),
            el("td", null,
              el("a", { class: "btn ghost", href: "/api/admin/backups/" + encodeURIComponent(b.name), download: "" }, "Download"),
              el("button", { class: "ghost", onclick: async function () {
                var typed = prompt("Restoring replaces all current data. Type the file name to confirm:\n" + b.name);
                if (typed === null) return;
                try { await api("/api/admin/backups/" + encodeURIComponent(b.name) + "/restore", { method: "POST", body: { confirm: typed } }); toast("Restored. Reloading."); setTimeout(function () { location.reload(); }, 1200); }
                catch (e) { toast(e.message); }
              } }, "Restore")));
        }))));
    }
    body.appendChild(panel("Backups", el("div", null,
      el("div", { class: "row", style: "margin-bottom:12px" }, el("button", { class: "primary", onclick: async function () {
        try { var r = await api("/api/admin/backups/run", { method: "POST" }); toast("Backup " + r.name + " created"); renderAdmin(); }
        catch (e) { toast(e.message); }
      } }, "Back up now")),
      list)));
    drawList();
  }

  function adminStorage(body) {
    body.appendChild(panel("Uploads and disk", settingsForm([
      { key: "upload_max_mb", label: "Largest upload (MB)", type: "int", help: "Pictures and card files (1 to 50)" },
      { key: "disk_warn_percent", label: "Warn when the disk is full at (%)", type: "int" }
    ])));
    body.appendChild(panel("Cleanup", el("div", { class: "row", style: "flex-wrap:wrap" },
      el("p", { class: "muted small", style: "flex:1", text: "Removes picture files that no character uses any more." }),
      el("button", { onclick: async function () {
        try { var r = await api("/api/admin/storage/cleanup", { method: "POST" }); toast("Removed " + r.removed + " files (" + r.freed_mb + " MB)"); }
        catch (e) { toast(e.message); }
      } }, "Remove unused pictures"))));
  }

  async function adminLogs(body) {
    body.appendChild(panel("Maintenance", settingsForm([
      { key: "maintenance_mode", label: "Maintenance mode", type: "bool", help: "Users see a notice and cannot use the app. Admins can still log in." },
      { key: "notice", label: "Notice for users", type: "text", help: "Shown on the login page and in the app. Leave empty for none." }
    ])));
    body.appendChild(panel("Logging", settingsForm([
      { key: "log_chat_content", label: "Keep chat content in logs", type: "bool", help: "Off by default. Your chats stay private." },
      { key: "log_keep_days", label: "Keep logs (days)", type: "int" }
    ])));
    var rows = await api("/api/admin/audit");
    body.appendChild(panel("Recent admin activity", rows.length ? el("div", { class: "table-wrap" }, el("table", null,
      el("thead", null, el("tr", null, el("th", { text: "Time" }), el("th", { text: "User" }), el("th", { text: "Action" }), el("th", { text: "Detail" }))),
      el("tbody", null, rows.slice(0, 50).map(function (r) {
        return el("tr", null, el("td", { text: fmtTime(r.time) }), el("td", { text: r.user_id === me.id ? "you" : "#" + r.user_id }),
          el("td", { text: r.action }), el("td", { text: r.detail || "" }));
      })))) : el("p", { class: "muted", text: "Nothing yet." })));
  }

  /* ---------- popovers: Changelog and Impressum ---------- */
  var popover = null;
  var appVersion = null;

  // Small Markdown for the two texts: "# ", "## ", "- " and `code`. Built with text nodes only (no HTML from the file).
  /* ---------- Markdown for documents (Changelog, Impressum, Datenschutz) ----------
     Full Markdown: headings, paragraphs, bold/italic/strikethrough, code and code blocks, links, nested and
     numbered lists, task lists, quotes, tables and rules. Built as DOM nodes, never as HTML, so a document
     cannot inject markup. Pictures are shown as links. Chats keep their own, smaller renderer (mdRender). */
  function safeUrl(url) {
    url = String(url || "").trim();
    return /^(https?:|mailto:|#|\/(?!\/))/i.test(url) ? url : null;
  }

  function docInline(text) {
    var out = [];
    var buf = "";
    function flushText() { if (buf) { out.push(document.createTextNode(buf)); buf = ""; } }
    function link(label, url) {
      var href = safeUrl(url);
      if (!href) return docInline(label);
      var a = el("a", { href: href });
      if (/^https?:/i.test(href)) { a.target = "_blank"; a.rel = "noopener noreferrer"; }
      docInline(label).forEach(function (n) { a.appendChild(n); });
      return [a];
    }
    var i = 0;
    while (i < text.length) {
      var rest = text.slice(i), m;
      if (rest[0] === "\\" && /^\\[\\`*_{}\[\]()#+\-.!~|>]/.test(rest)) { buf += rest[1]; i += 2; continue; }
      if ((m = /^(`+)([\s\S]*?[^`])\1(?!`)/.exec(rest))) { flushText(); out.push(el("code", { text: m[2].trim() })); i += m[0].length; continue; }
      if ((m = /^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/.exec(rest))) { flushText(); out = out.concat(link(m[1] || m[2], m[2])); i += m[0].length; continue; }
      if ((m = /^\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/.exec(rest))) { flushText(); out = out.concat(link(m[1], m[2])); i += m[0].length; continue; }
      if ((m = /^<((?:https?:\/\/|mailto:)[^>\s]+)>/.exec(rest))) { flushText(); out = out.concat(link(m[1].replace(/^mailto:/, ""), m[1])); i += m[0].length; continue; }
      if ((m = /^https?:\/\/[^\s<]*[^\s<.,;:!?)\]'"]/.exec(rest)) && !/[\w\/]$/.test(buf)) { flushText(); out = out.concat(link(m[0], m[0])); i += m[0].length; continue; }
      if ((m = /^(\*\*\*|___)(?=\S)([\s\S]*?\S)\1/.exec(rest))) { flushText(); var se = el("strong"), em3 = el("em"); docInline(m[2]).forEach(function (n) { em3.appendChild(n); }); se.appendChild(em3); out.push(se); i += m[0].length; continue; }
      if ((m = /^(\*\*|__)(?=\S)([\s\S]*?\S)\1/.exec(rest))) { flushText(); var st = el("strong"); docInline(m[2]).forEach(function (n) { st.appendChild(n); }); out.push(st); i += m[0].length; continue; }
      if ((m = /^~~(?=\S)([\s\S]*?\S)~~/.exec(rest))) { flushText(); var de = el("del"); docInline(m[1]).forEach(function (n) { de.appendChild(n); }); out.push(de); i += m[0].length; continue; }
      if ((m = /^\*(?=[^\s*])([\s\S]*?[^\s*])\*(?!\*)/.exec(rest)) || (!/\w$/.test(buf) && (m = /^_(?=[^\s_])([\s\S]*?[^\s_])_(?!\w)/.exec(rest)))) {
        flushText(); var em = el("em"); docInline(m[1]).forEach(function (n) { em.appendChild(n); }); out.push(em); i += m[0].length; continue;
      }
      if ((m = /^ {2,}\n/.exec(rest)) || (m = /^\\\n/.exec(rest))) { flushText(); out.push(el("br")); i += m[0].length; continue; }
      buf += rest[0] === "\n" ? " " : rest[0];
      i += 1;
    }
    flushText();
    return out;
  }

  function mdDoc(text) {
    var box = el("div", { class: "md md-doc", "data-no-i18n": "" });
    docBlocks(String(text || "").replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n"), box);
    return box;
  }

  function docBlocks(lines, parent) {
    var i = 0;
    function add(tag, inlineText, attrs) { var n = el(tag, attrs || null); docInline(inlineText).forEach(function (x) { n.appendChild(x); }); parent.appendChild(n); return n; }
    function isBlockStart(line) {
      return /^\s{0,3}(#{1,6}\s|>|```|~~~|([-*_])(\s*\2){2,}\s*$)/.test(line) || /^\s{0,3}([-*+]|\d+[.)])\s+/.test(line);
    }
    function cells(row) { return row.replace(/^\s*\|/, "").replace(/\|\s*$/, "").split(/(?<!\\)\|/).map(function (c) { return c.trim(); }); }
    while (i < lines.length) {
      var line = lines[i], m;
      if (!line.trim()) { i++; continue; }
      // fenced code
      if ((m = /^\s{0,3}(```|~~~)\s*([\w-]*)/.exec(line))) {
        var fence = m[1], code = [];
        i++;
        while (i < lines.length && lines[i].trim().indexOf(fence) !== 0) code.push(lines[i++]);
        i++;
        parent.appendChild(el("pre", null, el("code", { text: code.join("\n") })));
        continue;
      }
      // heading
      if ((m = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line))) { add("h" + m[1].length, m[2]); i++; continue; }
      // rule
      if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line)) { parent.appendChild(el("hr")); i++; continue; }
      // quote
      if (/^\s{0,3}>/.test(line)) {
        var q = [];
        while (i < lines.length && lines[i].trim() && (/^\s{0,3}>/.test(lines[i]) || !isBlockStart(lines[i]))) q.push(lines[i++].replace(/^\s{0,3}>\s?/, ""));
        var bq = el("blockquote"); docBlocks(q, bq); parent.appendChild(bq);
        continue;
      }
      // table: header row, then a separator row like |---|:---:|
      if (line.indexOf("|") >= 0 && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(lines[i + 1])) {
        var head = cells(line), align = cells(lines[i + 1]).map(function (c) { return /^:-+:$/.test(c) ? "center" : /-:$/.test(c) ? "right" : ""; });
        var table = el("table"), thead = el("thead"), tr = el("tr"), tbody = el("tbody");
        head.forEach(function (c, k) { var th = el("th", align[k] ? { style: "text-align:" + align[k] } : null); docInline(c).forEach(function (x) { th.appendChild(x); }); tr.appendChild(th); });
        thead.appendChild(tr); table.appendChild(thead); table.appendChild(tbody);
        i += 2;
        while (i < lines.length && lines[i].trim() && lines[i].indexOf("|") >= 0) {
          var row = el("tr");
          cells(lines[i]).forEach(function (c, k) { var td = el("td", align[k] ? { style: "text-align:" + align[k] } : null); docInline(c).forEach(function (x) { td.appendChild(x); }); row.appendChild(td); });
          tbody.appendChild(row); i++;
        }
        parent.appendChild(el("div", { class: "md-table" }, table));
        continue;
      }
      // list (nested by indentation, items can run over several lines)
      if ((m = /^(\s*)([-*+]|\d+[.)])\s+/.exec(line))) {
        var baseIndent = m[1].length, ordered = /\d/.test(m[2]);
        var list = el(ordered ? "ol" : "ul");
        if (ordered && parseInt(m[2], 10) !== 1) list.setAttribute("start", parseInt(m[2], 10));
        var items = [], cur = null;
        while (i < lines.length) {
          var l = lines[i], im = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(l);
          if (im && im[1].length <= baseIndent + 1 && /\d/.test(im[2]) === ordered) { cur = { first: im[3], more: [], width: im[0].length - im[3].length }; items.push(cur); i++; continue; }
          if (im && im[1].length <= baseIndent + 1) break; // a list of the other kind starts
          if (!l.trim()) {
            var next = lines[i + 1];
            if (next !== undefined && next.trim() && (/^\s+/.exec(next) || [""])[0].length > baseIndent) { cur.more.push(""); i++; continue; }
            break;
          }
          var ind = (/^\s*/.exec(l) || [""])[0].length;
          if (ind > baseIndent || !isBlockStart(l)) { cur.more.push(l.slice(Math.min(ind, cur.width))); i++; continue; }
          break;
        }
        items.forEach(function (it) {
          var li = el("li"), first = it.first, task = /^\[([ xX])\]\s+/.exec(first);
          if (task) { li.className = "task"; li.appendChild(el("input", { type: "checkbox", disabled: true, checked: task[1] !== " " })); first = first.slice(task[0].length); }
          var sub = it.more, split = sub.findIndex(function (x) { return !x.trim() || isBlockStart(x); });
          var lead = [first].concat(split < 0 ? sub : sub.slice(0, split)).join("\n");
          docInline(lead).forEach(function (x) { li.appendChild(x); });
          if (split >= 0) docBlocks(sub.slice(split), li);
          list.appendChild(li);
        });
        parent.appendChild(list);
        continue;
      }
      // paragraph: lines until an empty line or another block
      var para = [line];
      i++;
      while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i]) && !(lines[i].indexOf("|") >= 0 && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1]))) para.push(lines[i++]);
      add("p", para.join("\n").replace(/^\s+/, ""));
    }
  }

  function closePopover() {
    if (!popover) return;
    popover.node.remove();
    if (popover.backdrop) popover.backdrop.remove();
    if (popover.button) popover.button.setAttribute("aria-expanded", "false");
    popover = null;
  }

  async function openPopover(kind, button) {
    var same = popover && popover.kind === kind;
    closePopover();
    if (same && button) return; // second click on the same button closes it
    var title = kind === "changelog" ? "Changelog" : kind === "datenschutz" ? "Datenschutz" : "Impressum";
    var body = el("div", null, el("p", { class: "muted small", text: "Loading…" }));
    var node = el("div", { class: "popover" + (button ? "" : " floating"), role: "dialog", "aria-label": title },
      el("div", { class: "popover-head" }, el("h2", { text: title }),
        el("button", { class: "ghost icon-only", "aria-label": "Close", onclick: closePopover }, "✕")),
      body);
    var backdrop = button ? null : el("div", { class: "popover-backdrop", onclick: closePopover });
    if (backdrop) document.body.appendChild(backdrop);
    (button ? $("tb-actions") : document.body).appendChild(node);
    if (button) button.setAttribute("aria-expanded", "true");
    popover = { kind: kind, node: node, backdrop: backdrop, button: button };
    try {
      var r = await fetch(kind === "changelog" ? "/api/changelog" : "/api/legal/" + kind, { credentials: "same-origin" });
      var text = r.ok ? await r.text() : "";
      body.textContent = "";
      if (!text) body.appendChild(el("p", { class: "muted", text: kind === "impressum" ? "The Impressum is not set up yet. The operator creates the file .impressum (template: .impressum-example)."
        : kind === "datenschutz" ? "The privacy policy is not set up yet. The operator creates the file .datenschutz (template: .datenschutz-example)." : "No changelog found." }));
      else body.appendChild(mdDoc(text.replace(/^# [^\n]*\n/, "")));
    } catch (e) { body.textContent = e.message; }
    if (kind === "changelog" && appVersion && me) {
      $("tb-dot").hidden = true;
      if (prefs.seenChangelog !== appVersion) { prefs.seenChangelog = appVersion; savePrefs(); }
    }
  }

  function updateChangelogDot() {
    fetch("/api/health").then(function (r) { return r.json(); }).then(function (h) {
      appVersion = h.version;
      $("tb-dot").hidden = !me || prefs.seenChangelog === appVersion;
    }).catch(function () {});
  }

  $("tb-changelog").addEventListener("click", function () { openPopover("changelog", this); });
  $("tb-impressum").addEventListener("click", function () { openPopover("impressum", this); });
  $("tb-datenschutz").addEventListener("click", function () { openPopover("datenschutz", this); });
  document.querySelectorAll("[data-pop]").forEach(function (a) {
    a.addEventListener("click", function (e) { e.preventDefault(); openPopover(a.getAttribute("data-pop"), null); });
  });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape") closePopover(); });
  document.addEventListener("click", function (e) {
    if (popover && popover.button && !popover.node.contains(e.target) && !popover.button.contains(e.target)) closePopover();
  });

  /* ---------- live sync ---------- */
  var liveSocket = null;
  function connectLive() {
    if (!window.WebSocket) return;
    var proto = location.protocol === "https:" ? "wss://" : "ws://";
    var ws = new WebSocket(proto + location.host + "/ws");
    liveSocket = ws;
    ws.onmessage = function (ev) {
      var msg = null;
      try { msg = JSON.parse(ev.data); } catch (e) { return; }
      if (!me) return;
      if (msg.type === "prefs" && msg.prefs) {
        // Settings changed on another device or browser of this account: apply them here too.
        var languageChanged = msg.prefs.uiLanguage && msg.prefs.uiLanguage !== prefs.uiLanguage;
        Object.assign(prefs, msg.prefs);
        try { localStorage.setItem("compain-prefs", JSON.stringify(prefs)); } catch (e) { /* ignore */ }
        applyPrefs();
        if (appVersion) $("tb-dot").hidden = prefs.seenChangelog === appVersion;
        if (languageChanged) { location.reload(); return; }
        if (state.route === "settings") renderSettings();
        return;
      }
      if (msg.type === "tickets") {
        updateHelpBadge();
        if (state.route === "help" && state.helpTab === "support") renderHelp();
        return;
      }
      if (msg.type !== "chats" || (state.sending && state.sending.isConnected)) return;
      if (state.route === "chats") {
        // The open chat and the list update in place: no redraw, nothing flickers, the keyboard stays as it is.
        var live = state.liveConv;
        if (live && live.pane.isConnected && live.chatId === state.chatId) { live.refresh(); if (state.updateChatList) state.updateChatList(); return; }
        if (!state.chatId && state.updateChatList && $("chat-list")) { state.updateChatList(); return; }
        // A live update must not move the reader: keep the scroll position, the open panels and the typed text.
        var mbox = $("messages");
        if (mbox && !state.jumpTo) state.keepScroll = mbox.scrollHeight - mbox.scrollTop - mbox.clientHeight < 40 ? null : mbox.scrollTop;
        var openBm = $("bookmark-box"), field = document.querySelector("#conv .composer textarea");
        var openEx = $("export-menu"), openRel = $("relation-box");
        state.keepPanels = { bookmarks: !!(openBm && !openBm.classList.contains("hidden")), exportMenu: !!(openEx && !openEx.classList.contains("hidden")),
          relation: !!(openRel && !openRel.classList.contains("hidden")) };
        if (field && field.value.trim() && state.chatId) { state.drafts = state.drafts || {}; state.drafts[state.chatId] = field.value; }
        if (field && document.activeElement === field) state.refocus = state.chatId;
        renderChats();
      }
      else if (state.route === "home") renderHome();
    };
    ws.onclose = function () {
      liveSocket = null;
      if (me) setTimeout(connectLive, 3000); // reconnect after a short wait
    };
  }

  /* ---------- login and start ---------- */
  function showLogin() {
    $("boot").classList.add("hidden");
    $("app").classList.add("hidden");
    $("bottombar").classList.add("hidden");
    $("view-login").classList.remove("hidden");
  }

  function showAgeGate() {
    ["boot", "view-login", "app", "bottombar"].forEach(function (id) { $(id).classList.add("hidden"); });
    $("age-gate").classList.remove("hidden");
  }

  $("age-yes").addEventListener("click", async function () {
    try {
      await api("/api/auth/confirm-age", { method: "POST", body: { adult: true } });
      me.age_confirmed = true;
      $("age-gate").classList.add("hidden");
      showApp();
    } catch (e) { toast(e.message); }
  });

  $("age-no").addEventListener("click", async function () {
    try { await api("/api/auth/confirm-age", { method: "POST", body: { adult: false } }); } catch (e) { /* expected: logged out */ }
    me = null;
    $("age-gate").classList.add("hidden");
    showLogin();
    $("login-error").textContent = "Compain is for adults only (18+).";
  });

  function showApp() {
    if (!me.age_confirmed) { showAgeGate(); return; }
    $("age-gate").classList.add("hidden");
    $("boot").classList.add("hidden");
    $("view-login").classList.add("hidden");
    $("app").classList.remove("hidden");
    $("bottombar").classList.remove("hidden");
    $("me-ini").replaceWith(Object.assign(userAvatar(me, "sm"), { id: "me-ini" }));
    $("me-name").textContent = me.display_name || me.username;
    $("me-role").textContent = me.role === "admin" ? "Admin" : "User";
    buildNav();
    api("/api/auth/preferences").then(function (p) {
      if (p && Object.keys(p).length) {
        Object.assign(prefs, p);
        try { localStorage.setItem("compain-prefs", JSON.stringify(prefs)); } catch (e) { /* ignore */ }
        applyPrefs();
        if (appVersion) $("tb-dot").hidden = prefs.seenChangelog === appVersion;
        if (state.route === "settings") renderSettings();
      }
    }).catch(function () { /* keep the local values */ });
    var banner = $("notice-banner");
    if (banner) { banner.textContent = me.notice || ""; banner.classList.toggle("hidden", !me.notice); }
    go(location.hash.slice(1) || "home");
    connectLive();
    updateChangelogDot();
  }

  $("login-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    $("login-error").textContent = "";
    try {
      var res = await api("/api/auth/login", { method: "POST", body: {
        username: $("user").value, password: $("pw").value, remember: $("remember").checked } });
      $("pw").value = "";
      if (res.mfa_required) {
        $("login-form").classList.add("hidden");
        $("mfa-form").classList.remove("hidden");
        $("mfa-code").focus();
        return;
      }
      me = await api("/api/auth/me");
      showApp();
    } catch (err) {
      $("login-error").textContent = err.message;
    }
  });

  $("mfa-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    $("mfa-error").textContent = "";
    try {
      await api("/api/auth/login/2fa", { method: "POST", body: { code: $("mfa-code").value } });
      $("mfa-code").value = "";
      $("mfa-form").classList.add("hidden");
      $("login-form").classList.remove("hidden");
      me = await api("/api/auth/me");
      showApp();
    } catch (err) { $("mfa-error").textContent = err.message; }
  });

  $("remember").addEventListener("change", function () {
    $("session-note").textContent = this.checked ? "Stays logged in on this device." : "Logs in for 48 hours.";
  });

  window.addEventListener("hashchange", function () { if (me) go(location.hash.slice(1) || "home"); });

  /* ---------- boot ---------- */
  applyAppPrefs();
  // Installable app (PWA). Service workers need HTTPS or localhost; elsewhere the app works without it.
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    // When a new version takes over, load it once, so nobody keeps working on an old copy.
    var hadController = !!navigator.serviceWorker.controller, reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", function () {
      if (!hadController || reloaded) return;
      reloaded = true;
      location.reload();
    });
    navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).then(function (reg) {
      // Installed apps on phones stay open for days: look for a new version when the app comes back to the front.
      document.addEventListener("visibilitychange", function () { if (document.visibilityState === "visible") reg.update().catch(function () {}); });
    }).catch(function () { /* not essential */ });
  }
  // Height of the phone bottom bar, so an open chat ends right above it (designs.css, 1.6.1).
  function syncBottombar() {
    var bar = document.querySelector(".bottombar");
    if (bar && bar.offsetHeight) document.documentElement.style.setProperty("--bottombar-h", bar.offsetHeight + "px");
  }
  window.addEventListener("resize", syncBottombar);
  setInterval(syncBottombar, 2000); // also after fonts, translation and the login have changed the bar
  if (window.CompainI18n) window.CompainI18n.start();
  applyPrefs();
  fetch("/static/sprite.svg").then(function (r) { return r.text(); }).then(function (svg) {
    var holder = document.createElement("div");
    holder.innerHTML = svg;
    document.body.insertBefore(holder.firstChild, document.body.firstChild);
  }).catch(function () { /* icons missing: layout still works */ });

  fetch("/api/auth/status", { credentials: "same-origin" }).then(function (r) { return r.json(); }).then(function (st) {
    if (st.notice) { $("login-notice").textContent = st.notice; $("login-notice").classList.remove("hidden"); }
    if (st.signup_open) $("register-box").classList.remove("hidden");
  }).catch(function () { /* offline: the login still works */ });

  $("register-form").addEventListener("submit", async function (e) {
    e.preventDefault();
    $("register-error").textContent = "";
    try {
      await api("/api/auth/register", { method: "POST", body: {
        username: $("reg-user").value, email: $("reg-email").value, password: $("reg-pw").value, invite: $("reg-invite").value } });
      $("register-error").textContent = "Account created. You can log in now.";
      $("user").value = $("reg-user").value;
      $("pw").value = "";
    } catch (err) { $("register-error").textContent = err.message; }
  });

  api("/api/auth/me").then(function (u) { me = u; showApp(); }).catch(function () { showLogin(); });
})();
