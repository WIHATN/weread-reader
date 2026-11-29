(function (root) {
  "use strict";
  var engine = root.__WRR_ENGINE__ = root.__WRR_ENGINE__ || {};
  engine.createLayoutController = function (store) {
    var doc = root.document, style = doc.getElementById("wrr-layout-style") || doc.createElement("style"), waiting = false, lastFonts = "", nudgePhase = false, initialReflowDone = false;
    style.id = "wrr-layout-style";
    function state() { return store.getState(); }
    function esc(v) { return String(v == null ? "" : v).replace(/\\/g, "\\\\").replace(/'/g, "\\'"); }
    function find(n) { var f = state().fonts || [], w = (state().config.typography || {})[n], i; for (i = 0; i < f.length; i++) if (f[i].family === w || f[i].displayName === w) return f[i]; return null; }
    function face(n, e, r) { if (!e) return ""; var fmt = e.format ? " format('" + esc(e.format) + "')" : ""; return "@font-face{font-family:'" + esc(n) + "';src:url('" + esc(e.url) + "')" + fmt + ";" + (r ? "unicode-range:" + r + ";" : "") + "}@font-face{font-family:'" + esc(e.family) + "';src:url('" + esc(e.url) + "')" + fmt + "}"; }
    function css() {
      var c = state().config || {}, t = c.typography || {}, l = c.layout || {}, th = c.theme || {};
      if (th.mode === "original") return "";
      var zh = t.zhFont ? find("zhFont") : null, en = t.enFont ? find("enFont") : null, hd = t.headingFont ? find("headingFont") : null;
      var scale = Number(t.fontScalePercent || 100) / 100, sp = t.paragraphSpacingEm != null ? Number(t.paragraphSpacingEm) : 0.9, ind = t.firstLineIndentEm != null ? Number(t.firstLineIndentEm) : 2;
      var bodyParts = [], headParts = [], maxLine = Number(l.maxLineWidthEm || 36), margin = Number(l.marginHorizontalPx || 0), meta = state().readerMeta || {};
      var stroke = Number(t.strokeWeight || 0) > 0 ? "-webkit-text-stroke:" + (Number(t.strokeWeight) * 0.45).toFixed(3) + "px currentColor;" : "-webkit-text-stroke:0px;";
      if (en) bodyParts.push("'__WRR_EN__'"); if (zh) bodyParts.push("'__WRR_ZH__'"); if (zh) bodyParts.push("'" + esc(zh.family) + "'"); if (en) bodyParts.push("'" + esc(en.family) + "'"); if (bodyParts.length) bodyParts.push("sans-serif");
      if (hd) headParts.push("'__WRR_HEADING__'", "'" + esc(hd.family) + "'"); headParts = headParts.concat(bodyParts);
      var bodyFont = bodyParts.length ? "font-family:" + bodyParts.join(", ") + " !important;" : "", headFont = headParts.length ? "font-family:" + headParts.join(", ") + " !important;" : "";
      var max = meta.effectiveColumnMode !== "double" ? "max-width:" + maxLine + "em;margin-left:auto;margin-right:auto;" : "";
      var single = meta.effectiveColumnMode !== "double" && !doc.querySelector(".wr_horizontalReader") ? ".app_content .readerChapterContent{" + (nudgePhase ? "max-width:calc(" + maxLine + "em + " + (margin * 2) + "px - 4px) !important;width:calc(100% - 4px) !important;" : "max-width:calc(" + maxLine + "em + " + (margin * 2) + "px) !important;") + "margin-left:auto !important;margin-right:auto !important;}" : "";
      return face("__WRR_EN__", en, "U+0020-007E, U+00A0-00FF") + face("__WRR_ZH__", zh, "U+2000-206F, U+3000-303F, U+4E00-9FFF, U+FF00-FFEF") + face("__WRR_HEADING__", hd, "") +
        ".readerChapterContent .preRenderContent p,.readerChapterContent .renderTargetContent p{font-size:" + scale + "em !important;line-height:" + (t.lineHeight != null ? Number(t.lineHeight) : 1.85) + " !important;margin-bottom:" + sp + "em !important;text-indent:" + ind + "em !important;" + bodyFont + "}" +
        ".readerChapterContent .preRenderContent .content{" + bodyFont + "}" +
        ".readerChapterContent .renderTargetContent span.wr_absolute,.readerChapterContent .renderTargetContent .wr_absolute{" + bodyFont + stroke + "}" +
        ".readerChapterContent .preRenderContent p:last-child,.readerChapterContent .renderTargetContent p:last-child{margin-bottom:0 !important}" +
        ".readerChapterContent h1,.readerChapterContent h2,.readerChapterContent h3,.readerChapterContent .chapterTitle,.readerChapterContent .firstTitle,.readerChapterContent .secondTitle,.readerChapterContent .thirdTitle,.readerChapterContent .fourthTitle,.readerChapterContent .copyRightTitle{" + headFont + "}" +
        ".readerChapterContent{padding-top:" + Number(l.marginTopPx || 0) + "px !important;padding-bottom:" + Number(l.marginBottomPx || 0) + "px !important;padding-left:" + margin + "px !important;padding-right:" + margin + "px !important;}" +
        ".readerChapterContent .preRenderContent,.readerChapterContent .renderTargetContent{padding-top:0 !important;padding-bottom:0 !important;padding-left:0 !important;padding-right:0 !important;column-gap:" + Number(l.columnGapPx || 0) + "px !important;" + max + "}" +
        ".readerChapterContent .preRenderContent{padding-bottom:0 !important}" + single;
    }
    function ensure() { if (style.parentNode) return true; var p = doc.head || doc.documentElement; if (p) { p.appendChild(style); return true; } if (!waiting) { waiting = true; doc.addEventListener("DOMContentLoaded", function () { waiting = false; ensure(); style.textContent = css(); }, { once: true }); } return false; }
    function triggerVerticalReflow() {
      var chap = doc.querySelector(".readerChapterContent"), real = root.location && root.location.protocol !== "file:" && !doc.querySelector(".wr_horizontalReader") && chap && doc.querySelector(".wr_canvasContainer");
      if (real) {
        var curW = Math.round(chap.getBoundingClientRect().width), original = (state().config.theme || {}).mode === "original";
        if (original) {
          chap.style.setProperty("width", (curW - 4) + "px", "important"); chap.style.setProperty("max-width", (curW - 4) + "px", "important");
          if (root.dispatchEvent && root.Event) root.dispatchEvent(new root.Event("resize"));
          root.setTimeout(function () { chap.style.removeProperty("width"); chap.style.removeProperty("max-width"); if (root.dispatchEvent && root.Event) root.dispatchEvent(new root.Event("resize")); }, 500);
        } else {
          nudgePhase = !nudgePhase; style.textContent = css();
          if (root.dispatchEvent && root.Event) root.dispatchEvent(new root.Event("resize"));
          root.setTimeout(function () { chap.getBoundingClientRect(); }, 50);
        }
        return;
      }
      if (store.recordEngineResize) store.recordEngineResize();
      if (root.dispatchEvent && root.Event) root.dispatchEvent(new root.Event("resize"));
    }
    function resize() { triggerVerticalReflow(); }
    function loadFonts() {
      var t = (state().config || {}).typography || {}, zh = t.zhFont ? find("zhFont") : null, en = t.enFont ? find("enFont") : null, hd = t.headingFont ? find("headingFont") : null, ps = [];
      function load(faceName, sample) { ps.push(Promise.resolve(doc.fonts.load(faceName, sample)).catch(function () {})); }
      if (!doc.fonts || !doc.fonts.load) return Promise.resolve();
      if (zh) { load("16px '__WRR_ZH__'", "中文“”……"); load("16px '" + esc(zh.family) + "'", "中文“”……"); }
      if (en) { load("16px '__WRR_EN__'", "Aa01"); load("16px '" + esc(en.family) + "'", "Aa01"); }
      if (hd) { load("16px '__WRR_HEADING__'", "中文Aa01"); load("16px '" + esc(hd.family) + "'", "中文Aa01"); }
      return Promise.race([Promise.all(ps), new Promise(function (r) { root.setTimeout(r, 1500); })]);
    }
    function apply(config, opts) { opts = opts || {}; if (!ensure()) return; style.textContent = css(); if (opts.reflow === true) { var t = (state().config && state().config.typography) || {}, key = [t.zhFont || "", t.enFont || "", t.headingFont || ""].join("|"), changed = key !== lastFonts; lastFonts = key; if (changed) loadFonts().then(resize); else resize(); } }
    store.subscribe(function (ev, st, detail) { if (ev === "fonts:changed" || ev === "state:changed") apply(st && st.config, { reflow: !!(detail && detail.reflow) }); else if (ev === "readerMeta:changed" && detail && detail.effectiveColumnMode !== undefined) apply(st && st.config, { reflow: false }); if (ev === "fonts:changed" && !initialReflowDone && state().fonts && state().fonts.length && throttleRealPage()) { initialReflowDone = true; loadFonts().then(resize); } });
    function throttleRealPage() { return root.location && root.location.protocol !== "file:" && !!doc.querySelector(".wr_canvasContainer") && ((doc.querySelector(".wr_canvasContainer canvas") || {}).width || 0) > 0 && (state().config.theme || {}).mode !== "original"; }
    apply({}, {}); engine.nudgeVerticalReflow = triggerVerticalReflow;
    return { apply: apply, refresh: function () { apply({}, {}); }, triggerVerticalReflow: triggerVerticalReflow };
  };
})(typeof window !== "undefined" ? window : globalThis);

