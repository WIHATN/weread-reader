(function (root) {
  "use strict";
  var engine = root.__WRR_ENGINE__ = root.__WRR_ENGINE__ || {};
  engine.createThemeController = function (store, options) {
    options = options || {};
    var doc = root.document;
    var waiting = false;
    var lastChrome = null;
    var lastInk = "";
    function nudgeCanvas(nextInk, nextMode) {
      var signature = String(nextMode || "") + "|" + String(nextInk || "");
      if (lastInk && signature !== lastInk && root.location && root.location.protocol !== "file:" && doc && doc.querySelector(".wr_canvasContainer")) {
        var reflow = root.__WRR_ENGINE__ && root.__WRR_ENGINE__.nudgeVerticalReflow;
        if (typeof reflow === "function") reflow();
        else if (root.dispatchEvent && root.Event) root.dispatchEvent(new root.Event("resize"));
      }
      lastInk = signature;
    }
    function node(id, tag) {
      if (!doc) return null;
      var n = doc.getElementById(id);
      if (!n) { n = doc.createElement(tag); n.id = id; }
      return n;
    }
    function parentForStyle() { return doc && (doc.head || doc.documentElement); }
    function parentForOverlay() { return doc && (doc.body || doc.documentElement); }
    function mount() {
      var p = parentForStyle();
      if (!p) {
        if (!waiting && doc && doc.addEventListener) { waiting = true; doc.addEventListener("DOMContentLoaded", function () { waiting = false; apply(store.getState().config); }, { once: true }); }
        return false;
      }
      var s = node("wrr-theme-style", "style"); if (s && !s.parentNode) p.appendChild(s);
      var h = node("wrr-harmonize-style", "style"); if (h && !h.parentNode) p.appendChild(h);
      return true;
    }
    function overlay(id) {
      var n = node(id, "div"), p = parentForOverlay();
      if (n && p && !n.parentNode) p.appendChild(n);
      return n;
    }
    function apply(config) {
      config = config || {};
      var theme = config.theme || {};
      if (!mount()) return;
      var style = node("wrr-theme-style", "style"), harmonize = node("wrr-harmonize-style", "style");
      var grain = overlay("wrr-paper-grain"), warmth = overlay("wrr-warmth-overlay");
      if (theme.mode === "original") {
        nudgeCanvas(theme.inkColor || "", theme.mode);
        if (style) style.textContent = "";
        if (harmonize) harmonize.textContent = "";
        if (grain) { grain.style.display = "none"; grain.style.backgroundImage = "none"; }
        if (warmth) warmth.style.display = "none";
        var originalTokens = root.__WRR_TOKENS__ || {};
        if (typeof originalTokens.resolveThemeSurface === "function") {
          var originalResolved = originalTokens.resolveThemeSurface({ mode: "original" });
          var originalChrome = originalResolved.chrome || originalResolved;
          var nextChrome = JSON.stringify(originalChrome);
          if (nextChrome !== lastChrome) { lastChrome = nextChrome; store.sendToHost("chrome:sync", { themeChrome: originalChrome }); }
        }
        return;
      }
      var tokens = root.__WRR_TOKENS__ || {};
      var resolved = tokens.resolveThemeSurface(theme);
      nudgeCanvas(resolved.inkColor || theme.inkColor || "", theme.mode);
      if (style) style.textContent = "html,body,.wr_horizontalReader,.readerTopBar,.app_content{background-color:" + resolved.gutterBackground + " !important;color:" + resolved.inkColor + " !important;} .wr_horizontalReader_app_content,.readerChapterContent,.app_content.app_content_in_reader,.renderTargetContainer,.renderTargetContent{background-color:" + resolved.cardBackground + " !important;color:" + resolved.inkColor + " !important;} .readerChapterContent .renderTargetContent span.wr_absolute,.readerChapterContent .renderTargetContent .wr_absolute{color:" + resolved.inkColor + " !important;} .readerFooter{background-color:" + resolved.gutterBackground + " !important;padding-bottom:120px !important;}.readerFooter_button,.readerFooter button{background-color:" + resolved.cardBackground + " !important;color:" + resolved.inkColor + " !important;border:1px solid " + (resolved.chrome && resolved.chrome.titlebarBorder ? resolved.chrome.titlebarBorder : "#CFC8BA") + " !important;opacity:1 !important;}" + (resolved.isDark && theme.invertDarkImages ? ".readerChapterContent img,.wr_canvasContainer img{filter:invert(1) hue-rotate(180deg) !important;}" : "");
      if (harmonize) harmonize.textContent = theme.harmonizeWeReadChrome !== false && root.__WRR_UI__ && typeof root.__WRR_UI__.buildHarmonizeCss === "function" ? root.__WRR_UI__.buildHarmonizeCss(tokens, theme) : "";
      if (grain) {
        grain.style.position = "fixed"; grain.style.inset = "0"; grain.style.left = "0"; grain.style.top = "0"; grain.style.right = "0"; grain.style.bottom = "0";
        grain.style.pointerEvents = "none"; grain.style.zIndex = "2147482000"; grain.style.opacity = String(Number(theme.paperGrainOpacity || 0));
        grain.style.display = Number(theme.paperGrainOpacity || 0) > 0 ? "block" : "none";
        grain.style.backgroundImage = Number(theme.paperGrainOpacity || 0) > 0 && typeof tokens.paperGrainDataUri === "function" ? tokens.paperGrainDataUri(resolved.isDark) : "none";
      }
      if (warmth) {
        warmth.style.position = "fixed"; warmth.style.inset = "0"; warmth.style.left = "0"; warmth.style.top = "0"; warmth.style.right = "0"; warmth.style.bottom = "0";
        warmth.style.pointerEvents = "none"; warmth.style.zIndex = "2147482001"; warmth.style.background = "#FF9F43"; warmth.style.mixBlendMode = "multiply";
        warmth.style.opacity = String(Number(theme.warmthOverlayOpacity || 0)); warmth.style.display = Number(theme.warmthOverlayOpacity || 0) > 0 ? "block" : "none";
      }
      if (resolved.chrome && JSON.stringify(resolved.chrome) !== lastChrome) { lastChrome = JSON.stringify(resolved.chrome); store.sendToHost("chrome:sync", { themeChrome: resolved.chrome }); }
    }
    var controller = { apply: apply, refresh: function () { apply(store.getState().config); } };
    store.subscribe(function (event) { if (event === "state:changed" || event === "host:init") apply(store.getState().config); });
    apply(store.getState().config);
    return controller;
  };
})(typeof window !== "undefined" ? window : globalThis);
