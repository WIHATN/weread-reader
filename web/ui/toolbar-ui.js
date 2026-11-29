/*
 * WeRead Reader — right-side floating toolbar, anchored settings panels and micro status bar.
 * Implements Contract 2: window.__WRR_UI__.mount(controller) -> MountedUIHandle.
 * All DOM lives in the Shadow DOM of #wrr-ui-root (fixed, inset 0, pointer-events none):
 * showing / hiding anything here never touches page layout and never dispatches `resize`.
 */
(function (global) {
  "use strict";

  var UI = (global.__WRR_UI__ = global.__WRR_UI__ || {});

  var PANEL_IDS = ["layout", "font", "theme", "preset"];
  var SVG_NS = "http://www.w3.org/2000/svg";
  var FONT_RENDER_LIMIT = 400;
  var CONTROLLER_METHODS = [
    "getState", "subscribe", "previewVisual", "commitConfig",
    "applyThemePreset", "applyPreset", "savePreset", "deletePreset", "resetToOriginal",
    "triggerNativeToc", "triggerNativeNotes", "toggleAutoScroll", "toggleAutoFlip", "setColumnLock",
    "toggleAlwaysOnTop", "toggleZenMode", "navigateShelf", "setBossKey", "requestFontsRefresh", "getDiagnostics"
  ];

  // ---------------------------------------------------------------------------
  // Small helpers
  // ---------------------------------------------------------------------------
  function h(tag, props, kids) {
    var el = document.createElement(tag);
    if (props) {
      Object.keys(props).forEach(function (k) {
        var v = props[k];
        if (v === null || v === undefined || v === false) return;
        if (k === "class") el.className = v;
        else if (k === "text") el.textContent = v;
        else if (k.indexOf("on") === 0) el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? "" : String(v));
      });
    }
    append(el, kids);
    return el;
  }

  function append(el, kids) {
    if (kids === null || kids === undefined || kids === false) return;
    if (Array.isArray(kids)) { kids.forEach(function (k) { append(el, k); }); return; }
    el.appendChild(typeof kids === "string" ? document.createTextNode(kids) : kids);
  }

  function svgFrom(markup) {
    var t = document.createElement("template");
    t.innerHTML = markup;
    return t.content.firstChild;
  }

  function getPath(obj, path) {
    return path.split(".").reduce(function (o, k) { return o === null || o === undefined ? undefined : o[k]; }, obj);
  }

  function patchFor(path, value) {
    var keys = path.split(".");
    var out = {};
    var cur = out;
    keys.forEach(function (k, i) {
      if (i === keys.length - 1) cur[k] = value;
      else { cur[k] = {}; cur = cur[k]; }
    });
    return out;
  }

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function decimalsOf(step) {
    var s = String(step);
    var i = s.indexOf(".");
    return i < 0 ? 0 : s.length - i - 1;
  }

  function roundTo(v, step) { return Number(v.toFixed(decimalsOf(step))); }

  function rectPlain(el) {
    var r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  }

  function cssFamily(name) { return '"' + String(name).replace(/["\\]/g, "\\$&") + '"'; }

  function pad2(n) { return n < 10 ? "0" + n : String(n); }

  // ---------------------------------------------------------------------------
  // mount
  // ---------------------------------------------------------------------------
  function mount(controller, options) {
    var T = global.__WRR_TOKENS__;
    if (!T) throw new Error("[WRR UI] window.__WRR_TOKENS__ is missing; load design-tokens.js before toolbar-ui.js");
    if (!UI.icons || typeof UI.buildStyles !== "function") {
      throw new Error("[WRR UI] icons.js and styles.js must load before toolbar-ui.js");
    }
    if (!controller || typeof controller !== "object") throw new TypeError("[WRR UI] mount(controller) requires a controller object");
    CONTROLLER_METHODS.forEach(function (m) {
      if (typeof controller[m] !== "function") throw new TypeError("[WRR UI] controller." + m + " is not a function");
    });
    if (document.getElementById("wrr-ui-root")) throw new Error("[WRR UI] #wrr-ui-root is already mounted");

    var opts = options || {};
    var I = UI.icons;
    var L = T.layout;
    var TM = T.timing;

    var state = controller.getState();
    var ui = { toolbarVisible: false, toolbarMode: null, activePanel: null, statusBarVisible: false };
    var binders = [];
    var cleanups = [];
    var timers = [];
    var busy = {};
    var uidCounter = 0;
    var unmounted = false;
    var openPicker = null;
    var onFontsChanged = null;
    var keyCapture = null;
    var restoreFocusTo = null;

    function bind(fn) { binders.push(fn); return fn; }
    function uid(p) { uidCounter += 1; return "wrr-" + p + "-" + uidCounter; }
    function listen(target, type, fn, opt) {
      target.addEventListener(type, fn, opt);
      cleanups.push(function () { target.removeEventListener(type, fn, opt); });
    }
    function later(fn, ms) {
      var id = setTimeout(function () {
        var i = timers.indexOf(id);
        if (i >= 0) timers.splice(i, 1);
        fn();
      }, ms);
      timers.push(id);
      return id;
    }
    function cancel(id) {
      if (!id) return 0;
      clearTimeout(id);
      var i = timers.indexOf(id);
      if (i >= 0) timers.splice(i, 1);
      return 0;
    }
    function icon(name, size) { return svgFrom(I.render(name, size || L.iconSizePx)); }
    function iconSm(name) { return icon(name, L.iconSizeSmPx); }

    // ---------- host & shadow root ----------
    var host = document.createElement("div");
    host.id = "wrr-ui-root";
    host.style.setProperty("position", "fixed");
    host.style.setProperty("inset", "0");
    host.style.setProperty("pointer-events", "none");
    host.style.setProperty("z-index", String(L.zIndex));
    if (opts.reducedMotion) host.setAttribute("data-motion", "reduce");
    var root = host.attachShadow({ mode: "open" });
    var cssText = UI.buildStyles(T);
    if ("adoptedStyleSheets" in root && typeof CSSStyleSheet === "function" && "replaceSync" in CSSStyleSheet.prototype) {
      var sheet = new CSSStyleSheet();
      sheet.replaceSync(cssText);
      root.adoptedStyleSheets = [sheet];
    } else {
      root.appendChild(h("style", { text: cssText }));
    }
    var layer = h("div", { class: "wrr-layer", "data-statusbar": "false" });
    root.appendChild(layer);

    // ---------- theme variables ----------
    var themeKey = "";
    var resolved = null;
    function applyTheme(theme) {
      var key = [theme.mode, theme.presetId, theme.cardBackground, theme.gutterBackground, theme.inkColor].join("|");
      if (key === themeKey) return;
      themeKey = key;
      resolved = T.resolveThemeSurface(theme);
      var vars = T.toCssVariables(resolved.ui);
      Object.keys(vars).forEach(function (k) { host.style.setProperty(k, vars[k]); });
      host.setAttribute("data-dark", resolved.isDark ? "true" : "false");
    }

    // =========================================================================
    // Tooltip
    // =========================================================================
    var tip = h("div", { class: "wrr-tooltip", role: "tooltip", id: "wrr-tooltip", "data-visible": "false" });
    var tipTimer = 0;
    var tipNoticeTimer = 0;
    var tipTarget = null;

    function placeTip(target) {
      var hr = host.getBoundingClientRect();
      var r = target.getBoundingClientRect();
      var gap = L.panelGapPx;
      var tw = tip.offsetWidth;
      var th = tip.offsetHeight;
      var left = r.left - hr.left - gap - tw;
      var top = r.top - hr.top + (r.height - th) / 2;
      if (target.getAttribute("data-tip-placement") === "bottom" || left < gap) {
        left = r.left - hr.left + (r.width - tw) / 2;
        top = r.bottom - hr.top + gap;
        if (top + th > hr.height - gap) top = r.top - hr.top - gap - th;
      }
      tip.style.left = clamp(left, gap, Math.max(gap, hr.width - tw - gap)) + "px";
      tip.style.top = clamp(top, gap, Math.max(gap, hr.height - th - gap)) + "px";
    }

    function fillTip(text, key) {
      tip.textContent = text;
      if (key) tip.appendChild(h("span", { class: "wrr-tooltip-key", text: key }));
    }

    function showTip(target) {
      var text = target.getAttribute("data-tip");
      if (!text) return;
      tipTarget = target;
      fillTip(text, target.getAttribute("data-tip-key"));
      placeTip(target);
      tip.setAttribute("data-visible", "true");
    }

    function hideTip() {
      tipTimer = cancel(tipTimer);
      tipNoticeTimer = cancel(tipNoticeTimer);
      tipTarget = null;
      tip.setAttribute("data-visible", "false");
    }

    function notice(target, text) {
      hideTip();
      tipTarget = target;
      fillTip(text, null);
      placeTip(target);
      tip.setAttribute("data-visible", "true");
      tipNoticeTimer = later(hideTip, TM.noticeDurationMs);
    }

    function attachTip(el) {
      el.addEventListener("pointerenter", function (e) {
        if (e.pointerType !== "mouse" || tipNoticeTimer) return;
        tipTimer = cancel(tipTimer);
        tipTimer = later(function () { tipTimer = 0; showTip(el); }, TM.tooltipDelayMs);
      });
      el.addEventListener("pointerleave", function () { if (!tipNoticeTimer) hideTip(); });
      el.addEventListener("pointerdown", function () { if (!tipNoticeTimer) hideTip(); });
      el.addEventListener("focus", function () { if (el.matches(":focus-visible")) showTip(el); });
      el.addEventListener("blur", function () { if (tipTarget === el && !tipNoticeTimer) hideTip(); });
    }

    function iconButton(name, label, onClick, extra) {
      var b = h("button", { type: "button", class: "wrr-icon-btn" + (extra && extra.danger ? " wrr-danger" : ""), "aria-label": label, "data-tip": label, "data-tip-placement": "bottom" }, iconSm(name));
      b.addEventListener("click", onClick);
      attachTip(b);
      return b;
    }

    // =========================================================================
    // Toolbar
    // =========================================================================
    var rail = h("div", { class: "wrr-toolbar-rail" });
    var toolbar = h("div", { class: "wrr-toolbar", role: "toolbar", "aria-orientation": "vertical", "aria-label": "阅读工具栏", "data-visible": "false" });
    toolbar.inert = true;
    rail.appendChild(toolbar);

    var TOOLBAR_ITEMS = [
      { id: "toc", icon: "toc", label: "目录", tip: "打开微信读书目录" },
      { id: "notes", icon: "notes", label: "笔记", tip: "打开笔记与划线" },
      "sep",
      { id: "layout", icon: "layout", label: "排版", tip: "字号、行距、边距与分栏", panel: "layout" },
      { id: "font", icon: "font", label: "字体", tip: "中文、西文与标题字体", panel: "font" },
      { id: "theme", icon: "theme", label: "主题", tip: "纸张配色、纸纹与护眼", panel: "theme" },
      { id: "preset", icon: "preset", label: "预设", tip: "保存与切换整套外观", panel: "preset" },
      "sep",
      { id: "pin", icon: "pin", label: "置顶", tip: "窗口置顶" },
      { id: "zen", icon: "fullscreen", label: "全屏", tip: "全屏禅模式", key: "F11" }
    ];
    var tbButtons = {};
    TOOLBAR_ITEMS.forEach(function (item) {
      if (item === "sep") { toolbar.appendChild(h("div", { class: "wrr-tb-sep", role: "separator" })); return; }
      var btn = h("button", {
        type: "button", class: "wrr-tb-btn", "aria-label": item.label,
        "data-tip": item.label + "：" + item.tip, "data-tip-key": item.key || null
      }, [icon(item.icon), h("span", { class: "wrr-tb-label", text: item.label })]);
      if (item.panel) {
        btn.setAttribute("aria-haspopup", "dialog");
        btn.setAttribute("aria-expanded", "false");
        btn.setAttribute("aria-controls", "wrr-panel-" + item.panel);
      } else if (item.id === "pin" || item.id === "zen") {
        btn.setAttribute("aria-pressed", "false");
      }
      btn.addEventListener("click", function () { onToolbarAction(item); });
      attachTip(btn);
      tbButtons[item.id] = btn;
      toolbar.appendChild(btn);
    });

    toolbar.addEventListener("keydown", function (e) {
      var list = Object.keys(tbButtons).map(function (k) { return tbButtons[k]; }).filter(function (b) { return !b.disabled; });
      var i = list.indexOf(root.activeElement);
      if (i < 0) return;
      var n = -1;
      if (e.key === "ArrowDown") n = (i + 1) % list.length;
      else if (e.key === "ArrowUp") n = (i - 1 + list.length) % list.length;
      else if (e.key === "Home") n = 0;
      else if (e.key === "End") n = list.length - 1;
      if (n >= 0) { e.preventDefault(); list[n].focus(); }
    });

    function onToolbarAction(item) {
      hideTip();
      if (item.panel) {
        if (ui.activePanel === item.panel) closePanels(true);
        else openPanel(item.panel);
        return;
      }
      if (item.id === "toc") runNative("toc", controller.triggerNativeToc());
      else if (item.id === "notes") runNative("notes", controller.triggerNativeNotes());
      else if (item.id === "pin") controller.toggleAlwaysOnTop();
      else if (item.id === "zen") controller.toggleZenMode();
    }

    // Native drawers open on the right; the toolbar steps aside so it never covers them.
    function runNative(id, result) {
      if (!result || typeof result.ok !== "boolean") throw new Error("[WRR UI] triggerNative* must return { ok: boolean }");
      if (result.ok) { hideToolbar(); return; }
      notice(tbButtons[id], result.reason || "当前页面没有可用的原生入口");
    }

    bind(function (s) {
      var m = s.readerMeta;
      tbButtons.toc.disabled = !(m.isReaderPage && m.nativeTocAvailable);
      tbButtons.notes.disabled = !(m.isReaderPage && m.nativeNotesAvailable);
      tbButtons.toc.setAttribute("data-tip", tbButtons.toc.disabled ? "目录：当前页面不可用" : "目录：打开微信读书目录");
      tbButtons.notes.setAttribute("data-tip", tbButtons.notes.disabled ? "笔记：当前页面不可用" : "笔记：打开笔记与划线");
      var pinned = !!s.shellState.alwaysOnTop;
      tbButtons.pin.setAttribute("aria-pressed", String(pinned));
      tbButtons.pin.setAttribute("data-tip", pinned ? "置顶：已置顶，点击取消" : "置顶：窗口保持在最前");
      var zen = !!s.shellState.zenMode;
      tbButtons.zen.setAttribute("aria-pressed", String(zen));
      tbButtons.zen.setAttribute("data-tip", zen ? "全屏：退出禅模式" : "全屏：进入禅模式");
      var zi = tbButtons.zen.querySelector(".wrr-icon");
      var want = zen ? "fullscreenExit" : "fullscreen";
      if (zi.getAttribute("data-name") !== want) {
        var next = icon(want);
        next.setAttribute("data-name", want);
        tbButtons.zen.replaceChild(next, zi);
      }
    });

    // ---------- show / hide ----------
    var hideTimer = 0;

    function toolbarHasFocus() { return !!(root.activeElement && toolbar.contains(root.activeElement)); }

    function showToolbar(mode, focusFirst) {
      hideTimer = cancel(hideTimer);
      if (ui.toolbarVisible) {
        if (mode === "pinned") ui.toolbarMode = "pinned";
      } else {
        ui.toolbarVisible = true;
        ui.toolbarMode = mode;
        toolbar.inert = false;
        toolbar.setAttribute("data-visible", "true");
      }
      if (focusFirst && !toolbarHasFocus()) {
        var first = toolbar.querySelector(".wrr-tb-btn:not(:disabled)");
        if (first) {
          restoreFocusTo = document.activeElement && document.activeElement !== host ? document.activeElement : null;
          first.focus({ preventScroll: true });
        }
      }
    }

    function hideToolbar() {
      hideTimer = cancel(hideTimer);
      closePanels(false);
      hideTip();
      if (!ui.toolbarVisible) return;
      var hadFocus = toolbarHasFocus();
      ui.toolbarVisible = false;
      ui.toolbarMode = null;
      toolbar.setAttribute("data-visible", "false");
      toolbar.inert = true;
      if (hadFocus) {
        if (restoreFocusTo && restoreFocusTo.isConnected) restoreFocusTo.focus({ preventScroll: true });
        else if (root.activeElement) root.activeElement.blur();
      }
      restoreFocusTo = null;
    }

    function toggleToolbar() {
      if (ui.toolbarVisible) hideToolbar();
      else showToolbar("pinned", true);
    }

    function scheduleAutoHide() {
      hideTimer = cancel(hideTimer);
      hideTimer = later(function () {
        hideTimer = 0;
        if (ui.toolbarMode === "peek" && !ui.activePanel && !toolbarHasFocus()) hideToolbar();
      }, TM.toolbarAutoHideMs);
    }

    // Right-edge proximity: pure pointer tracking, no hit-zone element (keeps page scrollbars usable).
    listen(window, "pointermove", function (e) {
      if (e.pointerType !== "mouse" || unmounted) return;
      onPointer(e.clientX, e.clientY);
    }, { capture: true, passive: true });

    function onPointer(x, y) {
      var hr = host.getBoundingClientRect();
      if (y < hr.top || y > hr.bottom || x < hr.left || x > hr.right) return;
      var nearEdge = x >= hr.right - L.edgeTriggerWidthPx;
      if (!ui.toolbarVisible) {
        if (nearEdge) showToolbar("peek", false);
        return;
      }
      if (ui.toolbarMode !== "peek" || ui.activePanel) return;
      var tr = toolbar.getBoundingClientRect();
      var slack = L.edgeTriggerWidthPx * 2;
      var inside = x >= tr.left - slack && y >= tr.top - slack && y <= tr.bottom + slack;
      if (inside || nearEdge) hideTimer = cancel(hideTimer);
      else if (!hideTimer) scheduleAutoHide();
    }

    listen(document.documentElement, "mouseleave", function () {
      if (ui.toolbarMode === "peek" && !ui.activePanel) scheduleAutoHide();
    });

    // =========================================================================
    // Panels
    // =========================================================================
    var panels = {};
    var PANEL_TITLES = { layout: "排版", font: "字体", theme: "主题", preset: "预设" };
    var PANEL_BUILDERS = { layout: buildLayoutPanel, font: buildFontPanel, theme: buildThemePanel, preset: buildPresetPanel };

    PANEL_IDS.forEach(function (id) {
      var titleId = "wrr-panel-title-" + id;
      var panel = h("section", {
        class: "wrr-panel", id: "wrr-panel-" + id, role: "dialog", "aria-modal": "false",
        "aria-labelledby": titleId, "data-open": "false", tabindex: "-1"
      });
      panel.inert = true;
      var closeBtn = iconButton("close", "关闭", function () { closePanels(true); });
      closeBtn.setAttribute("data-tip-key", "Esc");
      var head = h("header", { class: "wrr-panel-head" }, [h("h2", { class: "wrr-panel-title", id: titleId, text: PANEL_TITLES[id] }), closeBtn]);
      var body = h("div", { class: "wrr-panel-body" });
      body.addEventListener("scroll", function () { if (!tipNoticeTimer) hideTip(); }, { passive: true });
      PANEL_BUILDERS[id](body);
      panel.appendChild(head);
      panel.appendChild(body);
      panel.addEventListener("keydown", function (e) { if (e.key === "Tab") trapTab(panel, e); });
      layer.appendChild(panel);
      panels[id] = panel;
    });

    function focusablesIn(container) {
      return Array.prototype.filter.call(
        container.querySelectorAll("button, input, select, [tabindex]:not([tabindex='-1'])"),
        function (el) { return !el.disabled && el.offsetParent !== null; }
      );
    }

    function trapTab(panel, e) {
      var list = focusablesIn(panel);
      if (!list.length) return;
      var first = list[0];
      var last = list[list.length - 1];
      if (e.shiftKey && root.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && root.activeElement === last) { e.preventDefault(); first.focus(); }
    }

    function openPanel(id) {
      if (PANEL_IDS.indexOf(id) < 0) throw new Error("[WRR UI] unknown panel id: " + id);
      if (ui.activePanel === id) { panels[id].focus({ preventScroll: true }); return; }
      if (ui.activePanel) closePanels(false);
      showToolbar(ui.toolbarMode || "pinned", false);
      hideTip();
      ui.activePanel = id;
      var panel = panels[id];
      panel.inert = false;
      tbButtons[id].setAttribute("aria-expanded", "true");
      positionPanel();
      panel.setAttribute("data-open", "true");
      // Focus lands on the dialog itself: keyboard users Tab into controls, mouse users get no stray ring or tooltip.
      panel.focus({ preventScroll: true });
    }

    function closePanels(restoreFocus) {
      var id = ui.activePanel;
      if (!id) return;
      closePicker(false);
      var panel = panels[id];
      var focusInside = panel.contains(root.activeElement);
      panel.setAttribute("data-open", "false");
      panel.inert = true;
      tbButtons[id].setAttribute("aria-expanded", "false");
      ui.activePanel = null;
      if (restoreFocus && focusInside && ui.toolbarVisible) tbButtons[id].focus({ preventScroll: true });
      if (ui.toolbarMode === "peek") scheduleAutoHide();
    }

    // Anchored to the left of its toolbar button, clamped to all four window edges.
    function positionPanel() {
      var id = ui.activePanel;
      if (!id) return;
      var panel = panels[id];
      var hr = host.getBoundingClientRect();
      var m = L.panelMaxHeightMarginPx;
      var width = Math.min(L.panelWidthPx, Math.max(0, hr.width - 2 * m));
      panel.style.width = width + "px";
      panel.style.maxHeight = Math.max(0, hr.height - 2 * m) + "px";
      var railRect = rail.getBoundingClientRect();
      var toolbarLeft = railRect.right - toolbar.offsetWidth - hr.left;
      var br = tbButtons[id].getBoundingClientRect();
      var ph = panel.offsetHeight;
      var left = clamp(toolbarLeft - L.panelGapPx - width, m, Math.max(m, hr.width - width - m));
      var top = clamp(br.top - hr.top, m, Math.max(m, hr.height - ph - m));
      panel.style.left = left + "px";
      panel.style.top = top + "px";
    }

    var resizeObserver = new ResizeObserver(function () { positionPanel(); });
    PANEL_IDS.forEach(function (id) { resizeObserver.observe(panels[id]); });
    listen(window, "resize", function () { hideTip(); positionPanel(); });

    // =========================================================================
    // Controls
    // =========================================================================
    function section(title, aside, kids) {
      var headKids = [h("h3", { class: "wrr-section-title", text: title })];
      if (aside) headKids.push(aside);
      return h("div", { class: "wrr-section" }, [h("div", { class: "wrr-section-head" }, headKids), kids]);
    }

    function valueEl() { return h("span", { class: "wrr-value" }); }

    // kind: "reflow" -> commit with reflow on release; "visual" -> live preview while dragging;
    //       "setting" -> plain persisted setting, committed on release.
    // reflowOnCommit: true -> also reflow on release (visual sliders whose effect lives in the page <canvas>).
    function slider(cfg) {
      var input = h("input", { type: "range", class: "wrr-slider", min: cfg.min, max: cfg.max, step: cfg.step });
      if (cfg.labelledBy) input.setAttribute("aria-labelledby", cfg.labelledBy);
      else input.setAttribute("aria-label", cfg.label);
      var lastInput = "pointer";
      var debounce = 0;

      function read() { return roundTo(parseFloat(input.value), cfg.step); }
      function paint(v) {
        var pct = ((clamp(v, cfg.min, cfg.max) - cfg.min) / (cfg.max - cfg.min)) * 100;
        input.style.setProperty("--wrr-fill", pct + "%");
        var text = cfg.format(v);
        if (cfg.output) cfg.output.textContent = text;
        input.setAttribute("aria-valuetext", text);
        if (cfg.onValue) cfg.onValue(v);
      }
      function set(v) { input.value = String(v); paint(v); }
      function commit(v) {
        debounce = 0;
        delete busy[cfg.path];
        controller.commitConfig(patchFor(cfg.path, v), { reflow: cfg.kind === "reflow" || cfg.reflowOnCommit === true, save: true });
      }

      input.addEventListener("pointerdown", function () { lastInput = "pointer"; busy[cfg.path] = true; });
      input.addEventListener("pointerup", function () { later(function () { if (!debounce) delete busy[cfg.path]; }, 0); });
      input.addEventListener("keydown", function () { lastInput = "keyboard"; });
      input.addEventListener("input", function () {
        var v = read();
        busy[cfg.path] = true;
        paint(v);
        if (cfg.kind === "visual") controller.previewVisual(patchFor(cfg.path, v));
      });
      input.addEventListener("change", function () {
        var v = read();
        debounce = cancel(debounce);
        if (lastInput === "keyboard") debounce = later(function () { commit(v); }, TM.keyboardCommitDebounceMs);
        else commit(v);
      });

      bind(function (s) {
        if (cfg.disabled) input.disabled = !!cfg.disabled(s);
        if (busy[cfg.path]) return;
        var v = getPath(s.config, cfg.path);
        if (typeof v !== "number") throw new TypeError("[WRR UI] config." + cfg.path + " must be a number, got " + v);
        set(v);
      });
      return { input: input, set: set, paint: paint };
    }

    function switchButton(labelledBy, get, onToggle, disabled) {
      var sw = h("button", { type: "button", class: "wrr-switch", role: "switch", "aria-checked": "false", "aria-labelledby": labelledBy });
      sw.addEventListener("click", function () {
        var next = sw.getAttribute("aria-checked") !== "true";
        sw.setAttribute("aria-checked", String(next));
        onToggle(next);
      });
      bind(function (s) {
        sw.setAttribute("aria-checked", String(!!get(s)));
        if (disabled) sw.disabled = !!disabled(s);
      });
      return sw;
    }

    // List row: icon + label + description on the left, control on the right, optional slider below.
    function row(cfg) {
      var labelId = uid("lbl");
      var textKids = [h("span", { class: "wrr-row-label", id: labelId, text: cfg.label })];
      var desc = null;
      if (cfg.desc || cfg.describe) { desc = h("span", { class: "wrr-row-desc", text: cfg.desc || "" }); textKids.push(desc); }
      var main = h("div", { class: "wrr-row-main" }, [
        cfg.icon ? h("span", { class: "wrr-row-icon" }, iconSm(cfg.icon)) : null,
        h("div", { class: "wrr-row-text" }, textKids)
      ]);
      var el = h("div", { class: "wrr-row" }, main);
      var control = cfg.control ? cfg.control(labelId) : null;
      if (control) main.appendChild(h("div", { class: "wrr-row-control" }, control));
      if (cfg.below) el.appendChild(cfg.below(labelId));
      if (cfg.disabled) bind(function (s) { el.setAttribute("data-disabled", String(!!cfg.disabled(s))); });
      if (cfg.describe) bind(function (s) { desc.textContent = cfg.describe(s); });
      return el;
    }

    function sliderRow(cfg) {
      var out = valueEl();
      return row({
        icon: cfg.icon, label: cfg.label, desc: cfg.desc, describe: cfg.describe, disabled: cfg.disabled,
        control: function () { return out; },
        below: function (labelId) {
          return slider({
            path: cfg.path, min: cfg.min, max: cfg.max, step: cfg.step, kind: cfg.kind,
            format: cfg.format, output: out, labelledBy: labelId, disabled: cfg.disabled
          }).input;
        }
      });
    }

    function switchRow(cfg) {
      return row({
        icon: cfg.icon, label: cfg.label, desc: cfg.desc, describe: cfg.describe, disabled: cfg.disabled,
        control: function (labelId) { return switchButton(labelId, cfg.get, cfg.set, cfg.disabled); }
      });
    }

    function list(rows) { return h("div", { class: "wrr-list" }, rows); }

    // Graphic option cards (radio-like).
    function choiceGroup(label, options, columns, onPick) {
      var group = h("div", { class: "wrr-choices", role: "group", "aria-label": label });
      group.style.setProperty("--wrr-cols", String(columns));
      var buttons = options.map(function (o) {
        var b = h("button", { type: "button", class: "wrr-choice", "aria-pressed": "false" }, [
          o.diagram,
          h("span", { text: o.label }),
          o.meta ? h("span", { class: "wrr-choice-meta", text: o.meta }) : null
        ]);
        b.addEventListener("click", function () { onPick(o.value); });
        group.appendChild(b);
        return b;
      });
      return {
        el: group,
        select: function (match) {
          options.forEach(function (o, i) { buttons[i].setAttribute("aria-pressed", String(match(o.value))); });
        }
      };
    }

    function diagram(build) {
      var svg = document.createElementNS(SVG_NS, "svg");
      svg.setAttribute("viewBox", "0 0 64 30");
      svg.setAttribute("class", "wrr-choice-diagram");
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("fill", "none");
      svg.setAttribute("stroke", "currentColor");
      svg.setAttribute("stroke-width", "1.5");
      svg.setAttribute("stroke-linecap", "round");
      svg.setAttribute("stroke-linejoin", "round");
      build(function (tag, attrs) {
        var n = document.createElementNS(SVG_NS, tag);
        Object.keys(attrs).forEach(function (k) { n.setAttribute(k, attrs[k]); });
        n.setAttribute("vector-effect", "non-scaling-stroke");
        svg.appendChild(n);
      });
      return svg;
    }

    function lineSpacingDiagram(lh) {
      var gap = (lh - 1) * 10 + 2;
      var y0 = 15 - gap;
      return diagram(function (add) {
        for (var i = 0; i < 3; i++) add("line", { x1: 8, x2: i === 2 ? 38 : 56, y1: y0 + gap * i, y2: y0 + gap * i });
      });
    }

    function columnDiagram(mode) {
      return diagram(function (add) {
        if (mode === "single") {
          add("rect", { x: 18, y: 2, width: 28, height: 26, rx: 2 });
          [8, 13, 18, 23].forEach(function (y, i) { add("line", { x1: 23, x2: i === 3 ? 34 : 41, y1: y, y2: y }); });
        } else {
          add("rect", { x: 6, y: 2, width: 52, height: 26, rx: 2 });
          add("line", { x1: 32, x2: 32, y1: 5, y2: 25, opacity: 0.45 });
          [8, 13, 18, 23].forEach(function (y, i) {
            add("line", { x1: 11, x2: i === 3 ? 20 : 27, y1: y, y2: y });
            add("line", { x1: 37, x2: i === 3 ? 46 : 53, y1: y, y2: y });
          });
        }
      });
    }

    function note(text) {
      var t = h("span", { text: text });
      return { el: h("p", { class: "wrr-note" }, [iconSm("info"), t]), text: t };
    }

    // Fallback for the rare case WeRead keeps a stale paint after a relayout: reload the current chapter.
    function reloadSection() {
      var btn = h("button", { type: "button", class: "wrr-btn" }, [iconSm("refresh"), h("span", { text: "刷新页面重排" })]);
      btn.addEventListener("click", function () { window.location.reload(); });
      return section("页面重载", null, [btn, note("若微信读书局部未重绘，可一键重载当前章节").el]);
    }

    // =========================================================================
    // Layout panel
    // =========================================================================
    function buildLayoutPanel(body) {
      var FONT_PATH = "typography.fontScalePercent";
      var FONT_MIN = 60;
      var FONT_MAX = 200;
      var sizeOut = valueEl();
      var stepTimer = 0;
      var stepValue = null;
      var dec, inc;
      var size = slider({
        path: FONT_PATH, min: FONT_MIN, max: FONT_MAX, step: 1, kind: "reflow", label: "正文字号",
        format: function (v) { return v + "%"; }, output: sizeOut,
        onValue: function (v) { if (dec) { dec.disabled = v <= FONT_MIN; inc.disabled = v >= FONT_MAX; } }
      });
      function stepFont(delta) {
        var base = stepValue !== null ? stepValue : Number(size.input.value);
        stepValue = clamp(base + delta, FONT_MIN, FONT_MAX);
        busy[FONT_PATH] = true;
        size.set(stepValue);
        stepTimer = cancel(stepTimer);
        stepTimer = later(function () {
          var v = stepValue;
          stepTimer = 0;
          stepValue = null;
          delete busy[FONT_PATH];
          controller.commitConfig(patchFor(FONT_PATH, v), { reflow: true, save: true });
        }, TM.stepperCommitDebounceMs);
      }
      dec = iconButton("fontSmaller", "缩小字号", function () { stepFont(-5); });
      inc = iconButton("fontLarger", "放大字号", function () { stepFont(5); });
      body.appendChild(section("字号", sizeOut, h("div", { class: "wrr-stepper" }, [dec, size.input, inc])));

      // Line height: density diagrams + fine slider.
      var LH = [{ value: 1.5, label: "紧凑" }, { value: 1.85, label: "适中" }, { value: 2.2, label: "舒展" }];
      var lhOut = valueEl();
      var lhCards = choiceGroup("行距预设", LH.map(function (o) {
        return { value: o.value, label: o.label, meta: o.value.toFixed(2), diagram: lineSpacingDiagram(o.value) };
      }), 3, function (v) {
        controller.commitConfig({ typography: { lineHeight: v } }, { reflow: true, save: true });
      });
      var lh = slider({
        path: "typography.lineHeight", min: 1.3, max: 2.6, step: 0.05, kind: "reflow", label: "行距倍数",
        format: function (v) { return v.toFixed(2) + " 倍"; }, output: lhOut,
        onValue: function (v) { lhCards.select(function (x) { return Math.abs(x - v) < 0.001; }); }
      });
      body.appendChild(section("行距", lhOut, [lhCards.el, lh.input]));

      // Columns: layout diagrams + lock.
      var colCards = choiceGroup("分栏方式", [
        { value: "single", label: "单栏", meta: "居中版心", diagram: columnDiagram("single") },
        { value: "double", label: "双栏", meta: "左右两页", diagram: columnDiagram("double") }
      ], 2, function (v) {
        controller.commitConfig({ layout: { columnMode: v } }, { reflow: true, save: true });
      });
      var colNote = note("");
      bind(function (s) {
        colCards.select(function (x) { return x === s.config.layout.columnMode; });
        var fallback = s.config.layout.columnMode === "double" && s.readerMeta.effectiveColumnMode === "single";
        colNote.el.hidden = !fallback;
        colNote.text.textContent = "窗口较窄，当前临时显示为单栏；加宽窗口或锁定栏数即可恢复双栏。";
      });
      var lockList = list([
        switchRow({
          icon: "lock", label: "锁定栏数",
          describe: function (s) {
            return s.readerMeta.columnLocked
              ? "始终保持所选栏数，不随窗口宽度变化"
              : "窗口窄于 " + s.config.layout.autoSingleColumnWidthPx + "px 时自动改用单栏";
          },
          get: function (s) { return s.readerMeta.columnLocked; },
          set: function (v) { controller.setColumnLock(v); }
        })
      ]);
      body.appendChild(section("分栏", null, [colCards.el, colNote.el, lockList]));

      // Advanced spacing list.
      function isDouble(s) { return s.readerMeta.effectiveColumnMode === "double"; }
      body.appendChild(section("间距与边距", null, list([
        sliderRow({ icon: "paragraphSpacing", label: "段间距", desc: "自然段之间的空隙", path: "typography.paragraphSpacingEm", min: 0, max: 2, step: 0.1, kind: "reflow", format: function (v) { return v.toFixed(1) + " em"; } }),
        sliderRow({ icon: "indent", label: "首行缩进", desc: "段首空出的字数，0 为不缩进", path: "typography.firstLineIndentEm", min: 0, max: 4, step: 0.5, kind: "reflow", format: function (v) { return v === 0 ? "不缩进" : v.toFixed(1) + " 字"; } }),
        sliderRow({ icon: "lineWidth", label: "最大行宽", desc: "单栏每行最多字数，窗口更宽时只加大两侧留白", path: "layout.maxLineWidthEm", min: 20, max: 60, step: 1, kind: "reflow", format: function (v) { return v + " 字"; }, disabled: isDouble }),
        sliderRow({ icon: "columnGap", label: "双栏中缝", desc: "左右两栏之间的距离", path: "layout.columnGapPx", min: 16, max: 160, step: 4, kind: "reflow", format: function (v) { return v + " px"; }, disabled: function (s) { return !isDouble(s); } }),
        sliderRow({ icon: "margins", label: "上边距", desc: "正文顶部留白", path: "layout.marginTopPx", min: 0, max: 120, step: 2, kind: "reflow", format: function (v) { return v + " px"; } }),
        sliderRow({ icon: "margins", label: "下边距", desc: "正文底部留白，状态条位于其下", path: "layout.marginBottomPx", min: 0, max: 120, step: 2, kind: "reflow", format: function (v) { return v + " px"; } }),
        sliderRow({ icon: "margins", label: "左右边距", desc: "正文卡片两侧内留白", path: "layout.marginHorizontalPx", min: 0, max: 200, step: 2, kind: "reflow", format: function (v) { return v + " px"; } }),
        sliderRow({ icon: "columnDouble", label: "自动单栏宽度", desc: "未锁定栏数时，窗口窄于此宽度改用单栏", path: "layout.autoSingleColumnWidthPx", min: 600, max: 1600, step: 20, kind: "setting", format: function (v) { return v + " px"; } })
      ])));

      // Page turning & auto reading.
      function toggleButton(get, labels, onClick, disabled) {
        var b = h("button", { type: "button", class: "wrr-btn", "aria-pressed": "false" });
        b.addEventListener("click", onClick);
        bind(function (s) {
          var on = !!get(s);
          b.setAttribute("aria-pressed", String(on));
          b.textContent = on ? labels[1] : labels[0];
          b.disabled = !!disabled(s);
        });
        return b;
      }
      body.appendChild(section("翻页与自动阅读", null, list([
        sliderRow({ icon: "wheel", label: "滚轮翻页间隔", desc: "双栏下一次滚轮最多翻一页，间隔内的滚动会被忽略", path: "layout.wheelFlipDebounceMs", min: 120, max: 800, step: 20, kind: "setting", format: function (v) { return v + " ms"; } }),
        switchRow({ icon: "pointerClick", label: "页边点击翻页", desc: "点击左右留白翻页，不影响拖选划线", get: function (s) { return s.config.layout.edgeClickFlip; }, set: function (v) { controller.commitConfig({ layout: { edgeClickFlip: v } }, { reflow: false, save: true }); } }),
        row({
          icon: "autoScroll", label: "自动滚屏", desc: "单栏匀速滚动，鼠标或空格介入即暂停",
          disabled: function (s) { return isDouble(s); },
          control: function () {
            return toggleButton(function (s) { return s.readerMeta.autoScrolling; }, ["开始", "暂停"],
              function () { controller.toggleAutoScroll(); },
              function (s) { return isDouble(s) || s.config.layout.autoScrollSpeedPxPerSec <= 0; });
          }
        }),
        sliderRow({ icon: "autoScroll", label: "滚屏速度", desc: "每秒滚动的像素，0 为关闭", path: "layout.autoScrollSpeedPxPerSec", min: 0, max: 200, step: 5, kind: "setting", format: function (v) { return v === 0 ? "关闭" : v + " px/s"; }, disabled: isDouble }),
        row({
          icon: "autoFlip", label: "定时翻页", desc: "双栏按固定间隔自动翻到下一页",
          disabled: function (s) { return !isDouble(s); },
          control: function () {
            return toggleButton(function (s) { return s.readerMeta.autoFlipping; }, ["开始", "暂停"],
              function () { controller.toggleAutoFlip(); },
              function (s) { return !isDouble(s) || s.config.layout.autoFlipIntervalSec <= 0; });
          }
        }),
        sliderRow({ icon: "clock", label: "翻页间隔", desc: "每页停留秒数，0 为关闭", path: "layout.autoFlipIntervalSec", min: 0, max: 120, step: 5, kind: "setting", format: function (v) { return v === 0 ? "关闭" : v + " 秒"; }, disabled: function (s) { return !isDouble(s); } })
      ])));

      body.appendChild(section("状态条与禅模式", null, list([
        switchRow({ icon: "statusBar", label: "底部状态条", desc: "章节靠左、进度靠右，禅模式下同样保留", get: function (s) { return s.config.layout.miniStatusBar; }, set: function (v) { controller.commitConfig({ layout: { miniStatusBar: v } }, { reflow: false, save: true }); } }),
        switchRow({ icon: "clock", label: "显示时间", desc: "在进度右侧显示系统时间", get: function (s) { return s.config.layout.statusBarClock; }, set: function (v) { controller.commitConfig({ layout: { statusBarClock: v } }, { reflow: false, save: true }); }, disabled: function (s) { return !s.config.layout.miniStatusBar; } }),
        switchRow({ icon: "fullscreen", label: "禅模式隐藏顶栏", desc: "全屏时隐去顶栏，鼠标贴近上沿再浮现", get: function (s) { return s.config.layout.zenHideChrome; }, set: function (v) { controller.commitConfig({ layout: { zenHideChrome: v } }, { reflow: false, save: true }); } })
      ])));
      body.appendChild(reloadSection());
    }

    // =========================================================================
    // Font panel
    // =========================================================================
    function fontLookup(s, family) {
      for (var i = 0; i < s.fonts.length; i++) if (s.fonts[i].family === family) return s.fonts[i];
      return null;
    }

    function closePicker(returnFocus) {
      if (!openPicker) return;
      var p = openPicker;
      openPicker = null;
      p.close(returnFocus);
    }

    function fontPicker(key, label) {
      var path = "typography." + key;
      var recommended = T.defaultConfig.typography[key];
      var labelId = uid("fp");
      var nameEl = h("span", { class: "wrr-fontpick-name" });
      var metaEl = h("span", { class: "wrr-tag" });
      var btn = h("button", { type: "button", class: "wrr-fontpick-btn", "aria-haspopup": "listbox", "aria-expanded": "false", "aria-labelledby": labelId }, [
        nameEl, metaEl, h("span", { class: "wrr-fontpick-chev" }, iconSm("chevronDown"))
      ]);
      var listId = uid("fl");
      var search = h("input", { type: "text", class: "wrr-input", placeholder: "搜索字体名称（中英文均可）", "aria-label": "搜索" + label + "字体", autocomplete: "off", spellcheck: "false", role: "combobox", "aria-expanded": "true", "aria-controls": listId });
      var listbox = h("div", { class: "wrr-fontpick-list", role: "listbox", id: listId, "aria-label": label });
      var pop = h("div", { class: "wrr-fontpick-pop", hidden: true }, [search, listbox]);
      var wrap = h("div", { class: "wrr-fontpick" }, [h("span", { class: "wrr-fontpick-label", id: labelId, text: label }), btn, pop]);
      var optEls = [];
      var active = -1;
      // Font faces are applied only to rows scrolled into view, so 300+ local fonts stay cheap.
      var faceObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (!e.isIntersecting) return;
          e.target.style.fontFamily = cssFamily(e.target.getAttribute("data-family")) + ", var(--wrr-font-ui)";
          faceObserver.unobserve(e.target);
        });
      }, { root: listbox, rootMargin: "160px 0px" });
      cleanups.push(function () { faceObserver.disconnect(); });

      function current() { return getPath(state.config, path); }

      function setActive(i) {
        if (active >= 0 && optEls[active]) optEls[active].removeAttribute("data-active");
        active = i;
        if (i >= 0 && optEls[i]) {
          optEls[i].setAttribute("data-active", "true");
          search.setAttribute("aria-activedescendant", optEls[i].id);
          optEls[i].scrollIntoView({ block: "nearest" });
        } else {
          search.removeAttribute("aria-activedescendant");
        }
      }

      function scopeTag(entry) { return entry ? (entry.scope === "user" ? "用户" : "系统") : "未安装"; }

      function addOption(o, cur) {
        var nameSpan = h("span", { class: "wrr-fontpick-opt-name", text: o.name });
        if (o.family) { nameSpan.setAttribute("data-family", o.family); faceObserver.observe(nameSpan); }
        var opt = h("div", { class: "wrr-fontpick-opt", role: "option", id: uid("fo"), "aria-selected": String(o.family === cur) }, [
          h("span", { class: "wrr-fontpick-opt-check" }, iconSm("check")),
          nameSpan,
          o.meta ? h("span", { class: "wrr-fontpick-opt-meta", text: o.meta }) : null,
          o.tags.map(function (t) { return h("span", { class: "wrr-tag", "data-tone": t === "推荐" ? "accent" : null, text: t }); })
        ]);
        opt.addEventListener("click", function () { choose(o.family); });
        opt.addEventListener("pointermove", function () { var i = optEls.indexOf(opt); if (i !== active) setActive(i); });
        listbox.appendChild(opt);
        optEls.push(opt);
      }

      function renderList() {
        var q = search.value.trim().toLowerCase();
        var cur = current();
        faceObserver.disconnect();
        listbox.textContent = "";
        optEls = [];
        active = -1;
        if (!q) {
          addOption({ family: "", name: "原页面字体", meta: "不覆盖，沿用微信读书", tags: [] }, cur);
          var rec = fontLookup(state, recommended);
          addOption({ family: recommended, name: rec && rec.displayName ? rec.displayName : recommended, meta: "", tags: ["推荐", scopeTag(rec)] }, cur);
          listbox.appendChild(h("div", { class: "wrr-fontpick-divider", role: "separator" }));
        }
        var matched = state.fonts.filter(function (f) {
          return !q || f.family.toLowerCase().indexOf(q) >= 0 || String(f.displayName || "").toLowerCase().indexOf(q) >= 0;
        });
        if (!matched.length) {
          listbox.appendChild(h("div", { class: "wrr-fontpick-empty", text: state.fonts.length ? "没有匹配「" + search.value.trim() + "」的字体" : "尚未读取到本机字体，可在下方刷新" }));
        }
        matched.slice(0, FONT_RENDER_LIMIT).forEach(function (f) {
          var name = f.displayName || f.family;
          addOption({ family: f.family, name: name, meta: name !== f.family ? f.family : "", tags: [scopeTag(f)] }, cur);
        });
        if (matched.length > FONT_RENDER_LIMIT) {
          listbox.appendChild(h("div", { class: "wrr-fontpick-empty", text: "另有 " + (matched.length - FONT_RENDER_LIMIT) + " 款，继续输入以缩小范围" }));
        }
        var sel = -1;
        optEls.forEach(function (el, i) { if (sel < 0 && el.getAttribute("aria-selected") === "true") sel = i; });
        if (optEls.length) setActive(q ? (sel >= 0 ? sel : 0) : Math.max(sel, 0));
      }

      function choose(family) {
        closePicker(true);
        if (family === current()) return;
        controller.commitConfig(patchFor(path, family), { reflow: true, save: true });
      }

      function open() {
        closePicker(false);
        pop.hidden = false;
        btn.setAttribute("aria-expanded", "true");
        search.value = "";
        renderList();
        search.focus({ preventScroll: true });
        openPicker = {
          el: wrap,
          refresh: renderList,
          close: function (returnFocus) {
            faceObserver.disconnect();
            pop.hidden = true;
            btn.setAttribute("aria-expanded", "false");
            listbox.textContent = "";
            optEls = [];
            if (returnFocus) btn.focus({ preventScroll: true });
          }
        };
      }

      btn.addEventListener("click", function () {
        if (openPicker && openPicker.el === wrap) closePicker(true);
        else open();
      });
      search.addEventListener("input", renderList);
      search.addEventListener("keydown", function (e) {
        if (e.key === "ArrowDown") { e.preventDefault(); if (optEls.length) setActive(Math.min(optEls.length - 1, active + 1)); }
        else if (e.key === "ArrowUp") { e.preventDefault(); if (optEls.length) setActive(Math.max(0, active - 1)); }
        else if (e.key === "Enter") {
          e.preventDefault();
          if (active >= 0 && optEls[active]) optEls[active].click();
        }
      });

      var fontsKey = "";
      bind(function (s) {
        var fam = getPath(s.config, path);
        if (typeof fam !== "string") throw new TypeError("[WRR UI] config." + path + " must be a string");
        var entry = fam ? fontLookup(s, fam) : null;
        nameEl.textContent = fam ? (entry && entry.displayName ? entry.displayName : fam) : "原页面字体";
        nameEl.style.fontFamily = fam ? cssFamily(fam) + ", var(--wrr-font-ui)" : "var(--wrr-font-ui)";
        metaEl.textContent = fam ? scopeTag(entry) : "不覆盖";
        var key = fam + "|" + s.fonts.length + "|" + (s.fonts.length ? s.fonts[0].family + s.fonts[s.fonts.length - 1].family : "");
        if (key !== fontsKey) {
          fontsKey = key;
          if (openPicker && openPicker.el === wrap) renderList();
        }
      });
      return wrap;
    }

    function buildFontPanel(body) {
      body.appendChild(section("正文与标题字体", null, [
        fontPicker("zhFont", "中文正文"),
        fontPicker("enFont", "英文与数字"),
        fontPicker("headingFont", "章节标题")
      ]));

      var heading = h("span", { class: "wrr-sample-heading", text: "第三章　春水初生" });
      var sample = h("div", { class: "wrr-sample", "aria-hidden": "true" }, [heading, "天地玄黄，宇宙洪荒。Reading notes, Vol. 3 — 2026."]);
      function familyList(names) {
        return names.filter(function (n) { return !!n; }).map(cssFamily).concat(["serif"]).join(", ");
      }
      function paintSample(t, stroke) {
        var bodyAliases = (t.enFont ? ["'__WRR_EN__'"] : []).concat(t.zhFont ? ["'__WRR_ZH__'"] : []);
        var headingAliases = (t.headingFont ? ["'__WRR_HEADING__'"] : []).concat(t.zhFont ? ["'__WRR_ZH__'"] : []);
        sample.style.fontFamily = bodyAliases.concat([familyList([t.zhFont, t.enFont])]).join(", ");
        heading.style.fontFamily = headingAliases.concat([familyList([t.headingFont, t.zhFont])]).join(", ");
        sample.style.setProperty("-webkit-text-stroke", stroke + "px currentColor");
      }
      var strokeOut = valueEl();
      var stroke = slider({
        path: "typography.strokeWeight", min: 0, max: 1, step: 0.05, kind: "visual", reflowOnCommit: true, label: "笔画粗细",
        format: function (v) { return v.toFixed(2) + " px"; }, output: strokeOut,
        onValue: function (v) { paintSample(state.config.typography, v); }
      });
      bind(function (s) { paintSample(s.config.typography, Number(stroke.input.value)); });
      body.appendChild(section("预览", null, sample));
      body.appendChild(section("笔画粗细", strokeOut, [
        stroke.input,
        note("给正文文字加一层极细描边，解决高分屏下细体字发虚；0 为原始笔画。").el
      ]));

      var refreshBtn = h("button", { type: "button", class: "wrr-btn" }, [iconSm("refresh"), h("span", { text: "刷新" })]);
      var refreshTimer = 0;
      function finishRefresh(ok) {
        if (!refreshBtn.disabled) return;
        refreshTimer = cancel(refreshTimer);
        refreshBtn.disabled = false;
        refreshBtn.lastChild.textContent = "刷新";
        notice(refreshBtn, ok ? "已更新，共 " + state.fonts.length + " 款本机字体" : "暂未收到字体列表，请稍后再试");
      }
      refreshBtn.addEventListener("click", function () {
        refreshBtn.disabled = true;
        refreshBtn.lastChild.textContent = "刷新中";
        controller.requestFontsRefresh();
        refreshTimer = later(function () { refreshTimer = 0; finishRefresh(false); }, TM.noticeDurationMs * 2);
      });
      onFontsChanged = function () { finishRefresh(true); };
      body.appendChild(section("字体来源", null, list([
        row({
          icon: "refresh", label: "本机字体",
          describe: function (s) {
            var user = s.fonts.filter(function (f) { return f.scope === "user"; }).length;
            return "已识别 " + s.fonts.length + " 款（系统 " + (s.fonts.length - user) + " · 用户 " + user + "）；新装字体通常会自动出现";
          },
          control: function () { return refreshBtn; }
        })
      ])));
      body.appendChild(reloadSection());
    }

    // =========================================================================
    // Theme panel
    // =========================================================================
    function buildThemePanel(body) {
      var currentName = h("span", { class: "wrr-section-aside" });
      var grid = h("div", { class: "wrr-swatches", role: "group", "aria-label": "主题配色" });
      var ordered = T.themePresets.filter(function (p) { return !p.isDark; }).concat(T.themePresets.filter(function (p) { return p.isDark; }));
      var swatches = ordered.map(function (p) {
        var paper = h("span", { class: "wrr-swatch-paper" }, [
          h("span", { class: "wrr-swatch-card" }, [h("span", { class: "wrr-swatch-line" }), h("span", { class: "wrr-swatch-line" }), h("span", { class: "wrr-swatch-line" })]),
          h("span", { class: "wrr-swatch-check" }, svgFrom(I.render("check", L.iconSizeSmPx)))
        ]);
        paper.style.setProperty("--sw-card", p.cardBackground);
        paper.style.setProperty("--sw-gutter", p.gutterBackground);
        paper.style.setProperty("--sw-ink", p.inkColor);
        var b = h("button", { type: "button", class: "wrr-swatch", "aria-pressed": "false", "aria-label": p.name + "：" + p.description, "data-tip": p.description, "data-tip-placement": "bottom" }, [
          paper, h("span", { class: "wrr-swatch-name", text: p.name })
        ]);
        b.addEventListener("click", function () { controller.applyThemePreset(p.id); });
        attachTip(b);
        grid.appendChild(b);
        return { preset: p, el: b };
      });
      bind(function (s) {
        var th = s.config.theme;
        swatches.forEach(function (sw) {
          sw.el.setAttribute("aria-pressed", String(th.mode === "preset" && th.presetId === sw.preset.id));
        });
        var p = th.mode === "preset" ? T.getThemePreset(th.presetId) : null;
        currentName.textContent = th.mode === "original" ? "原版默认" : (p ? p.name : "自定义配色");
      });
      body.appendChild(section("配色", currentName, grid));

      body.appendChild(section("纸张与护眼", null, list([
        sliderRow({ icon: "paperGrain", label: "纸纹浓淡", desc: "程序生成的细微纸张纹理", path: "theme.paperGrainOpacity", min: 0, max: 0.3, step: 0.01, kind: "visual", format: function (v) { return v === 0 ? "关闭" : Math.round(v * 100) + "%"; } }),
        sliderRow({ icon: "warmth", label: "暖色温", desc: "叠加暖色滤镜，减轻夜间蓝光刺眼", path: "theme.warmthOverlayOpacity", min: 0, max: 0.4, step: 0.01, kind: "visual", format: function (v) { return v === 0 ? "关闭" : Math.round(v * 100) + "%"; } })
      ])));

      function colorRow(key, label, desc) {
        return row({
          icon: "colorPick", label: label, desc: desc,
          control: function (labelId) {
            var hex = h("span", { class: "wrr-color-hex" });
            var input = h("input", { type: "color", class: "wrr-color", "aria-labelledby": labelId });
            var path = "theme." + key;
            input.addEventListener("input", function () {
              busy[path] = true;
              hex.textContent = input.value;
              var patch = { theme: { mode: "custom" } };
              patch.theme[key] = input.value.toUpperCase();
              controller.previewVisual(patch);
            });
            input.addEventListener("change", function () {
              delete busy[path];
              var patch = { theme: { mode: "custom" } };
              patch.theme[key] = input.value.toUpperCase();
              controller.commitConfig(patch, { reflow: false, save: true });
            });
            input.addEventListener("blur", function () { delete busy[path]; });
            bind(function (s) {
              if (busy[path]) return;
              var v = s.config.theme[key];
              if (typeof v !== "string") { hex.textContent = ""; return; }
              input.value = v.toLowerCase();
              hex.textContent = v;
            });
            return [hex, input];
          }
        });
      }
      body.appendChild(section("自定义配色", null, list([
        colorRow("cardBackground", "正文卡片底色", "书页本身的纸色"),
        colorRow("gutterBackground", "外侧留白底色", "书页四周的桌面色，顶栏随之协调"),
        colorRow("inkColor", "正文墨色", "只改正文文字，彩色划线与批注保留原色")
      ])));

      body.appendChild(section("其他", null, list([
        switchRow({
          icon: "invertImage", label: "深色插图反色",
          describe: function () { return resolved && resolved.isDark ? "黑字公式与线框图转为浅色，彩图保留色相" : "仅在深色配色下生效"; },
          get: function (s) { return s.config.theme.invertDarkImages; },
          set: function (v) { controller.commitConfig({ theme: { invertDarkImages: v } }, { reflow: false, save: true }); },
          disabled: function () { return !(resolved && resolved.isDark); }
        }),
        switchRow({
          icon: "theme", label: "原页面跟随配色", desc: "书架、目录与笔记面板使用同一套颜色和界面字体",
          get: function (s) { return s.config.theme.harmonizeWeReadChrome !== false; },
          set: function (v) { controller.commitConfig({ theme: { harmonizeWeReadChrome: v } }, { reflow: false, save: true }); }
        })
      ])));
    }

    // =========================================================================
    // Preset panel
    // =========================================================================
    function buildPresetPanel(body) {
      var currentEl = h("div", { class: "wrr-current" });
      var builtInEl = h("div", { class: "wrr-preset-list" });
      var listEl = h("div", { class: "wrr-preset-list" });
      var countEl = h("span", { class: "wrr-section-aside" });
      var nameInput = h("input", { type: "text", class: "wrr-input", placeholder: "预设名称，如「夜读宋体」", maxlength: "24", "aria-label": "新预设名称" });
      var confirmId = null;
      var renderKey = "";

      function clonePart(o) { return JSON.parse(JSON.stringify(o || {})); }

      function themeColorsOf(th) {
        if (th && th.cardBackground && th.gutterBackground) return th;
        return th && th.presetId ? T.getThemePreset(th.presetId) : null;
      }

      function fontName(s, family) {
        if (!family) return "原页面字体";
        var e = fontLookup(s, family);
        return e && e.displayName ? e.displayName : family;
      }

      function summaryOf(s, p) {
        var parts = [];
        var t = p.typography || {};
        if (typeof t.zhFont === "string") parts.push(fontName(s, t.zhFont));
        if (typeof t.lineHeight === "number") parts.push("行距 " + t.lineHeight.toFixed(2));
        var th = p.theme || {};
        var tp = th.mode === "preset" && th.presetId ? T.getThemePreset(th.presetId) : null;
        if (tp) parts.push(tp.name);
        else if (th.mode === "original") parts.push("原版默认");
        else if (th.cardBackground) parts.push("自定义配色");
        return parts.join(" · ") || "字体、排版与配色";
      }

      function sameValue(a, b) {
        if (typeof a === "number" && typeof b === "number") return Math.abs(a - b) < 1e-6;
        if (typeof a === "string" && typeof b === "string") return a.toUpperCase() === b.toUpperCase();
        return a === b;
      }

      // A preset is "adjusted" when any key it stores no longer matches the live config.
      function differs(s, p) {
        return ["typography", "layout", "theme"].some(function (sec) {
          var part = p[sec] || {};
          return Object.keys(part).some(function (k) { return !sameValue(part[k], s.config[sec][k]); });
        });
      }

      function userPresets(s) { return s.config.presets.filter(function (p) { return !p.builtIn; }); }
      function hostBuiltIns(s) { return s.config.presets.filter(function (p) { return !!p.builtIn; }); }

      function findActive(s) {
        var id = s.config.activePresetId;
        var all = s.config.presets.concat(T.builtInPresets);
        for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i];
        return null;
      }

      function apply(p, inConfig) {
        if (inConfig) { controller.applyPreset(p.id); return; }
        controller.commitConfig({
          activePresetId: p.id, typography: clonePart(p.typography), layout: clonePart(p.layout), theme: clonePart(p.theme)
        }, { reflow: true, save: true });
      }

      function dotFor(th) {
        var dot = h("span", { class: "wrr-preset-dot" });
        var colors = themeColorsOf(th);
        dot.style.setProperty("--sw-card", colors ? colors.cardBackground : "var(--wrr-paper-card)");
        dot.style.setProperty("--sw-gutter", colors ? colors.gutterBackground : "var(--wrr-paper-gutter)");
        dot.style.setProperty("--sw-ink", colors ? colors.inkColor : "var(--wrr-paper-ink)");
        return dot;
      }

      function focusNameInput() { nameInput.focus({ preventScroll: false }); }

      function renderCurrent(s) {
        currentEl.textContent = "";
        var p = findActive(s);
        var dirty = p ? differs(s, p) : false;
        var isUser = !!(p && !p.builtIn && s.config.presets.indexOf(p) >= 0);
        var title, meta, action = null;
        if (p && !dirty) {
          title = p.name;
          meta = "正在使用 · " + summaryOf(s, p);
        } else if (p) {
          title = p.name + "（已调整）";
          meta = "当前外观与预设有差异";
          action = h("button", { type: "button", class: "wrr-btn" + (isUser ? " wrr-btn-primary" : ""), "data-role": "current-action", text: isUser ? "更新预设" : "另存为" });
          action.addEventListener("click", isUser ? function () { controller.savePreset(p.name, p.id); } : focusNameInput);
        } else {
          title = "未保存的外观";
          meta = summaryOf(s, { typography: s.config.typography, theme: s.config.theme });
          action = h("button", { type: "button", class: "wrr-btn", "data-role": "current-action", text: "保存为预设" });
          action.addEventListener("click", focusNameInput);
        }
        currentEl.appendChild(dotFor(s.config.theme));
        currentEl.appendChild(h("span", { class: "wrr-current-text" }, [
          h("span", { class: "wrr-current-name", text: title }),
          h("span", { class: "wrr-current-meta", text: meta })
        ]));
        if (action) currentEl.appendChild(action);
      }

      function itemEl(s, p, opts) {
        var active = s.config.activePresetId === p.id;
        var tag = active ? h("span", { class: "wrr-tag", "data-tone": "accent", text: "当前" }) : null;
        var applyBtn = h("button", { type: "button", class: "wrr-preset-apply", "data-role": "apply", "aria-label": "应用预设 " + p.name, "aria-current": active ? "true" : null }, [
          dotFor(p.theme),
          h("span", { class: "wrr-preset-text" }, [h("span", { class: "wrr-preset-name", text: p.name }), h("span", { class: "wrr-preset-meta", text: p.description ? p.description + " · " + summaryOf(s, p) : summaryOf(s, p) })]),
          tag
        ]);
        applyBtn.addEventListener("click", function () { apply(p, opts.inConfig); });
        var kids = [applyBtn];
        if (opts.editable) {
          var overwrite = iconButton("save", "用当前外观覆盖「" + p.name + "」", function () { controller.savePreset(p.name, p.id); });
          overwrite.setAttribute("data-role", "overwrite");
          var del = iconButton("trash", "删除预设", function () {
            confirmId = p.id;
            renderAll(state);
            var c = listEl.querySelector("[data-role='confirm-delete']");
            if (c) c.focus({ preventScroll: true });
          }, { danger: true });
          del.setAttribute("data-role", "delete");
          kids.push(overwrite, del);
        }
        return h("div", { class: "wrr-preset-item", "data-active": String(active), "data-preset-id": p.id }, kids);
      }

      function confirmEl(p) {
        var cancelBtn = h("button", { type: "button", class: "wrr-btn", "data-role": "confirm-cancel", text: "取消" });
        cancelBtn.addEventListener("click", function () {
          confirmId = null;
          renderAll(state);
          var d = listEl.querySelector("[data-preset-id='" + p.id.replace(/'/g, "\\'") + "'] [data-role='delete']");
          if (d) d.focus({ preventScroll: true });
        });
        var okBtn = h("button", { type: "button", class: "wrr-btn wrr-btn-danger", "data-role": "confirm-delete", text: "删除" });
        okBtn.addEventListener("click", function () { confirmId = null; controller.deletePreset(p.id); });
        return h("div", { class: "wrr-confirm", role: "alertdialog", "aria-label": "确认删除" }, [
          h("span", { class: "wrr-confirm-text", text: "删除「" + p.name + "」？此操作无法撤销。" }), cancelBtn, okBtn
        ]);
      }

      function renderAll(s) {
        var active = findActive(s);
        var key = JSON.stringify([s.config.activePresetId, confirmId, s.config.presets, active ? differs(s, active) : null,
          summaryOf(s, { typography: s.config.typography, theme: s.config.theme }), s.fonts.length]);
        if (key === renderKey) return;
        renderKey = key;
        var focused = root.activeElement;
        var focusItem = focused ? focused.closest("[data-preset-id]") : null;
        var refocusId = focusItem ? focusItem.getAttribute("data-preset-id") : null;
        var refocusRole = focused ? focused.getAttribute("data-role") : null;

        renderCurrent(s);

        builtInEl.textContent = "";
        T.builtInPresets.forEach(function (p) { builtInEl.appendChild(itemEl(s, p, { inConfig: false, editable: false })); });
        hostBuiltIns(s).forEach(function (p) { builtInEl.appendChild(itemEl(s, p, { inConfig: true, editable: false })); });

        var mine = userPresets(s);
        listEl.textContent = "";
        countEl.textContent = mine.length ? mine.length + " 套" : "";
        if (!mine.length) {
          listEl.appendChild(h("div", { class: "wrr-empty", text: "还没有个人预设。调好字体、排版与配色后，在下方命名保存。" }));
        }
        mine.forEach(function (p) {
          listEl.appendChild(itemEl(s, p, { inConfig: true, editable: true }));
          if (confirmId === p.id) listEl.appendChild(confirmEl(p));
        });

        if (refocusRole === "current-action") {
          var ca = currentEl.querySelector("[data-role='current-action']");
          if (ca) ca.focus({ preventScroll: true });
        } else if (refocusId && refocusRole) {
          var again = body.querySelector("[data-preset-id='" + refocusId.replace(/'/g, "\\'") + "'] [data-role='" + refocusRole + "']");
          if (again && !again.disabled) again.focus({ preventScroll: true });
        }
      }
      bind(renderAll);
      body.appendChild(section("当前外观", null, currentEl));
      body.appendChild(section("推荐", null, builtInEl));
      body.appendChild(section("我的预设", countEl, listEl));

      // Save current appearance.
      var saveBtn = h("button", { type: "button", class: "wrr-btn wrr-btn-primary" }, [iconSm("save"), h("span", { text: "保存" })]);
      function sameName() {
        var n = nameInput.value.trim();
        var hit = userPresets(state).filter(function (p) { return p.name === n; });
        return hit.length ? hit[0] : null;
      }
      function refreshSave() {
        var n = nameInput.value.trim();
        saveBtn.disabled = !n;
        saveBtn.lastChild.textContent = sameName() ? "覆盖" : "保存";
      }
      function doSave() {
        var n = nameInput.value.trim();
        if (!n) return;
        var hit = sameName();
        if (hit) controller.savePreset(n, hit.id);
        else controller.savePreset(n);
        nameInput.value = "";
        refreshSave();
      }
      nameInput.addEventListener("input", refreshSave);
      nameInput.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); doSave(); } });
      saveBtn.addEventListener("click", doSave);
      bind(refreshSave);
      body.appendChild(section("保存当前外观", null, [
        h("div", { class: "wrr-input-row" }, [nameInput, saveBtn]),
        note("包含三路字体、笔画粗细、全部间距边距与当前配色；同名时覆盖原预设。").el
      ]));

      // Reset to original.
      var resetBtn = h("button", { type: "button", class: "wrr-btn wrr-btn-block" }, [iconSm("reset"), h("span", { text: "恢复原版默认外观" })]);
      var resetConfirm = h("div", { class: "wrr-confirm", role: "alertdialog", "aria-label": "确认恢复", hidden: true });
      var resetCancel = h("button", { type: "button", class: "wrr-btn", text: "取消" });
      var resetOk = h("button", { type: "button", class: "wrr-btn wrr-btn-danger", text: "恢复" });
      resetConfirm.appendChild(h("span", { class: "wrr-confirm-text", text: "字体、排版与配色回到初始状态，个人预设保留。" }));
      resetConfirm.appendChild(resetCancel);
      resetConfirm.appendChild(resetOk);
      resetBtn.addEventListener("click", function () { resetBtn.hidden = true; resetConfirm.hidden = false; resetCancel.focus({ preventScroll: true }); });
      resetCancel.addEventListener("click", function () { resetConfirm.hidden = true; resetBtn.hidden = false; resetBtn.focus({ preventScroll: true }); });
      resetOk.addEventListener("click", function () { resetConfirm.hidden = true; resetBtn.hidden = false; controller.resetToOriginal(); });
      body.appendChild(section("恢复", null, [resetBtn, resetConfirm]));

      // Boss key.
      body.appendChild(section("快捷键", null, [
        list([
          row({
            icon: "keyboard", label: "老板键", desc: "全局隐藏到托盘，再按一次恢复",
            control: function (labelId) {
              var b = h("button", { type: "button", class: "wrr-btn wrr-hotkey", "aria-labelledby": labelId });
              function stop() {
                if (!keyCapture) return;
                keyCapture = null;
                b.setAttribute("aria-pressed", "false");
                b.textContent = state.config.shell.bossKey;
              }
              b.addEventListener("click", function () {
                if (keyCapture) { stop(); return; }
                b.setAttribute("aria-pressed", "true");
                b.textContent = "请按组合键";
                keyCapture = function (e) {
                  e.preventDefault();
                  e.stopPropagation();
                  if (e.key === "Escape") { stop(); return; }
                  if (["Control", "Alt", "Shift", "Meta"].indexOf(e.key) >= 0) return;
                  var isF = /^F([1-9]|1[0-2])$/.test(e.key);
                  if (!isF && !(e.ctrlKey || e.altKey || e.metaKey)) return;
                  var parts = [];
                  if (e.ctrlKey) parts.push("Ctrl");
                  if (e.altKey) parts.push("Alt");
                  if (e.shiftKey) parts.push("Shift");
                  if (e.metaKey) parts.push("Win");
                  parts.push(e.key.length === 1 ? e.key.toUpperCase() : e.key);
                  var combo = parts.join("+");
                  keyCapture = null;
                  b.setAttribute("aria-pressed", "false");
                  b.textContent = combo;
                  controller.setBossKey(combo);
                };
              });
              b.addEventListener("blur", stop);
              bind(function (s) { if (!keyCapture) b.textContent = s.config.shell.bossKey; });
              return b;
            }
          })
        ]),
        note("Alt+S 显隐工具栏 · F11 禅模式 · Esc 关闭面板").el
      ]));
    }

    // =========================================================================
    // Status bar
    // =========================================================================
    var sbChapter = h("span", { class: "wrr-status-chapter" });
    var sbProgress = h("span", { class: "wrr-status-progress" });
    var sbSep = h("span", { class: "wrr-status-sep", "aria-hidden": "true", text: "·" });
    var sbTime = h("span", { class: "wrr-status-time" });
    var statusBar = h("div", { class: "wrr-statusbar", role: "status", "aria-live": "off", "data-visible": "false" }, [
      sbChapter, h("span", { class: "wrr-status-right" }, [sbProgress, sbSep, sbTime])
    ]);
    var clockTimer = 0;

    function tickClock() {
      clockTimer = cancel(clockTimer);
      var d = new Date();
      sbTime.textContent = pad2(d.getHours()) + ":" + pad2(d.getMinutes());
      clockTimer = later(tickClock, (60 - d.getSeconds()) * 1000 - d.getMilliseconds() + 20);
    }

    bind(function (s) {
      var m = s.readerMeta;
      var lay = s.config.layout;
      var visible = !!(m.isReaderPage && lay.miniStatusBar);
      ui.statusBarVisible = visible;
      statusBar.setAttribute("data-visible", String(visible));
      layer.setAttribute("data-statusbar", String(visible));
      // An unknown chapter degrades to a blank left side; progress stays on the right.
      sbChapter.textContent = m.chapterTitle || "";
      sbProgress.textContent = m.progressText || Math.round(m.progressPercent) + "%";
      var clock = visible && !!lay.statusBarClock;
      sbSep.hidden = !clock;
      sbTime.hidden = !clock;
      if (clock && !clockTimer) tickClock();
      else if (!clock) clockTimer = cancel(clockTimer);
    });
    listen(document, "visibilitychange", function () { if (clockTimer && !document.hidden) tickClock(); });

    // =========================================================================
    // Global keyboard / pointer handling
    // =========================================================================
    listen(window, "keydown", function (e) {
      if (keyCapture) { keyCapture(e); return; }
      if (e.key !== "Escape") return;
      if (openPicker) { closePicker(true); }
      else if (ui.activePanel) { closePanels(true); }
      else if (ui.toolbarVisible) { hideToolbar(); }
      else return;
      e.preventDefault();
      e.stopPropagation();
    }, true);

    listen(document, "pointerdown", function (e) {
      var path = e.composedPath();
      if (path.indexOf(host) >= 0) {
        if (openPicker && path.indexOf(openPicker.el) < 0) closePicker(false);
        return;
      }
      if (ui.activePanel) closePanels(false);
      if (ui.toolbarMode === "peek") hideToolbar();
    }, true);

    // =========================================================================
    // Assemble, subscribe, render
    // =========================================================================
    layer.appendChild(statusBar);
    layer.appendChild(rail);
    layer.appendChild(tip);
    (opts.container || document.documentElement).appendChild(host);

    function render(s) {
      state = s;
      applyTheme(s.config.theme);
      binders.forEach(function (fn) { fn(s); });
    }

    var unsubscribe = controller.subscribe(function (event, s, detail) {
      if (unmounted) return;
      if (s) render(s);
      if (event === "command:toggleToolbar") toggleToolbar();
      else if (event === "command:openPanel") openPanel(typeof detail === "string" ? detail : detail && detail.panel);
      else if (event === "command:closePanels") closePanels(true);
      else if (event === "fonts:changed" && onFontsChanged) onFontsChanged();
    });
    if (typeof unsubscribe !== "function") throw new TypeError("[WRR UI] controller.subscribe must return an unsubscribe function");

    render(state);

    function unmount() {
      if (unmounted) return;
      unmounted = true;
      unsubscribe();
      cleanups.forEach(function (fn) { fn(); });
      timers.slice().forEach(function (id) { clearTimeout(id); });
      timers.length = 0;
      resizeObserver.disconnect();
      host.remove();
    }

    return {
      openToolbar: function () { showToolbar("pinned", false); },
      closeToolbar: hideToolbar,
      toggleToolbar: toggleToolbar,
      openPanel: openPanel,
      closePanels: function () { closePanels(true); },
      getUIState: function () {
        return { toolbarVisible: ui.toolbarVisible, activePanel: ui.activePanel, statusBarVisible: ui.statusBarVisible };
      },
      getGeometry: function () {
        return {
          toolbarRect: ui.toolbarVisible ? rectPlain(toolbar) : null,
          panelRect: ui.activePanel ? rectPlain(panels[ui.activePanel]) : null,
          statusBarRect: ui.statusBarVisible ? rectPlain(statusBar) : null
        };
      },
      unmount: unmount
    };
  }

  UI.mount = mount;
})(window);
