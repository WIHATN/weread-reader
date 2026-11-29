/*
 * WeRead Reader — optional light harmonization of WeRead's own chrome (top bar, catalog, notes, menus).
 * Colors, UI font and promo hiding only: never changes structure, never builds own shelf/navigation,
 * never touches the reading canvas (owned by the engine's paper-theme controller).
 * Targets come from window.__WRR_SELECTORS__.harmonize = { bars, panels, menus, promos } (selectors.js).
 * Mounts window.__WRR_UI__.buildHarmonizeCss(tokens, themeConfig) -> CSS string ("" when disabled).
 */
(function (global) {
  "use strict";

  var UI = (global.__WRR_UI__ = global.__WRR_UI__ || {});
  var GROUPS = ["bars", "panels", "menus", "promos"];

  // WeRead paints its dark mode with light-grey text on descendants; once a panel gets a paper background,
  // every text-bearing descendant must be recolored too. Class-name fragments sort them into tiers.
  var TEXT_TAGS = ":is(h1, h2, h3, h4, h5, h6, p, span, div, li, a, button, label, dt, dd, em, strong, i, b)";
  var SECONDARY_HINTS = ":is([class*='author'], [class*='Author'], [class*='sub'], [class*='Sub'], [class*='desc'], [class*='Desc'], [class*='count'], [class*='Count'], [class*='time'], [class*='Time'], [class*='tip'], [class*='Tip'])";
  var ACTIVE_HINTS = ":is([class*='selected'], [class*='Selected'], [class*='current'], [class*='Current'], [class*='active'], [class*='Active'])";
  var ITEM_HINTS = ":is([class*='item'], [class*='Item'])";
  // Chapter-end "下一章 / 下一页" controls: WeRead ships them as near-transparent fills with white text,
  // which vanish on light paper themes.
  var FOOTER_BUTTONS = [".readerFooter_button", ".readerFooter_ending"];

  function rule(selectors, suffix, decls) {
    if (!selectors.length) return "";
    var sel = selectors.map(function (s) { return s + suffix; }).join(",\n");
    return sel + " {\n" + decls.map(function (d) { return "  " + d + " !important;"; }).join("\n") + "\n}\n";
  }

  function buildHarmonizeCss(tokens, themeConfig) {
    if (!tokens || typeof tokens.resolveThemeSurface !== "function") {
      throw new TypeError("[WRR harmonize] buildHarmonizeCss requires window.__WRR_TOKENS__");
    }
    if (!themeConfig || typeof themeConfig !== "object") {
      throw new TypeError("[WRR harmonize] buildHarmonizeCss requires a theme config object");
    }
    if (themeConfig.harmonizeWeReadChrome === false) return "";

    var sel = global.__WRR_SELECTORS__ && global.__WRR_SELECTORS__.harmonize;
    if (!sel) throw new Error("[WRR harmonize] window.__WRR_SELECTORS__.harmonize is missing; load selectors.js first");
    GROUPS.forEach(function (k) {
      if (!Array.isArray(sel[k])) throw new TypeError("[WRR harmonize] selectors.harmonize." + k + " must be an array");
    });

    var u = tokens.resolveThemeSurface(themeConfig).ui;
    var surfaces = sel.panels.concat(sel.menus);
    var all = sel.bars.concat(surfaces);

    return [
      "/* WeRead Reader harmonize: colors, UI font, promo hiding */",
      rule(sel.bars, "", [
        "background-color: " + u.statusBarBg,
        "color: " + u.textPrimary,
        "border-color: " + u.borderSubtle,
        "box-shadow: none"
      ]),
      rule(surfaces, "", [
        "background-color: " + u.bgSurface,
        "color: " + u.textPrimary,
        "border-color: " + u.borderDefault,
        "scrollbar-color: " + u.borderStrong + " transparent"
      ]),
      rule(all, "", ["font-family: " + tokens.fontFamily.ui]),
      rule(all, " " + TEXT_TAGS, ["color: " + u.textPrimary]),
      rule(all, " " + SECONDARY_HINTS, ["color: " + u.textSecondary]),
      rule(all, " " + ACTIVE_HINTS, ["color: " + u.accent]),
      rule(all, " " + ACTIVE_HINTS + " *", ["color: " + u.accent]),
      rule(all, " svg", ["color: inherit"]),
      rule(surfaces, " " + ITEM_HINTS + ":hover", ["background-color: " + u.bgHover]),
      rule(all, " :is(input, textarea)", [
        "background-color: " + u.bgElevated,
        "color: " + u.textPrimary,
        "border-color: " + u.borderDefault
      ]),
      rule(all, " ::placeholder", ["color: " + u.textMuted]),
      rule(all, " ::selection", ["background-color: " + u.accentSoft]),
      rule(FOOTER_BUTTONS, "", [
        "background-color: " + u.bgSurface,
        "background-image: none",
        "color: " + u.textPrimary,
        "border: 1px solid " + u.borderDefault,
        "font-family: " + tokens.fontFamily.ui,
        "box-shadow: none"
      ]),
      rule(FOOTER_BUTTONS, " *", ["color: " + u.textPrimary]),
      rule(FOOTER_BUTTONS, ":hover", [
        "background-color: " + u.bgHover,
        "border-color: " + u.borderStrong
      ]),
      rule(sel.promos, "", ["display: none"])
    ].join("\n");
  }

  UI.buildHarmonizeCss = buildHarmonizeCss;
})(window);
