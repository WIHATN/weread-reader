/*
 * WeRead Reader — design tokens (Contract 3).
 * Single source of truth for every self-drawn surface: web toolbar / panels / status bar
 * and the native 32px titlebar (via the `chrome` palette synced through HostWebBridge).
 * Exports window.__WRR_TOKENS__.
 */
(function (global) {
  "use strict";

  // ---------------------------------------------------------------------------
  // Color math (sRGB hex only; invalid input throws)
  // ---------------------------------------------------------------------------
  var HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

  function parseHex(hex) {
    if (typeof hex !== "string") {
      throw new TypeError("[WRR tokens] color must be a hex string, got: " + String(hex));
    }
    var m = HEX_RE.exec(hex.trim());
    if (!m) throw new Error("[WRR tokens] invalid hex color: " + hex);
    var s = m[1];
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    return { r: parseInt(s.slice(0, 2), 16), g: parseInt(s.slice(2, 4), 16), b: parseInt(s.slice(4, 6), 16) };
  }

  function toHex(c) {
    function ch(v) {
      var n = Math.round(Math.min(255, Math.max(0, v)));
      var s = n.toString(16).toUpperCase();
      return s.length < 2 ? "0" + s : s;
    }
    return "#" + ch(c.r) + ch(c.g) + ch(c.b);
  }

  function mix(a, b, t) {
    var x = parseHex(a);
    var y = parseHex(b);
    return toHex({ r: x.r + (y.r - x.r) * t, g: x.g + (y.g - x.g) * t, b: x.b + (y.b - x.b) * t });
  }

  function linear(v) {
    v /= 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  }

  function luminance(hex) {
    var c = parseHex(hex);
    return 0.2126 * linear(c.r) + 0.7152 * linear(c.g) + 0.0722 * linear(c.b);
  }

  function contrast(a, b) {
    var la = luminance(a);
    var lb = luminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }

  // Pushes fg away from bg (toward black or white) until the WCAG ratio is met.
  function ensureContrast(fg, bg, min) {
    if (contrast(fg, bg) >= min) return fg;
    var target = luminance(bg) > 0.18 ? "#000000" : "#FFFFFF";
    for (var i = 1; i <= 20; i++) {
      var c = mix(fg, target, i / 20);
      if (contrast(c, bg) >= min) return c;
    }
    return target;
  }

  function rgba(hex, a) {
    var c = parseHex(hex);
    return "rgba(" + c.r + ", " + c.g + ", " + c.b + ", " + a + ")";
  }

  function rgbToHsl(hex) {
    var c = parseHex(hex);
    var r = c.r / 255, g = c.g / 255, b = c.b / 255;
    var max = Math.max(r, g, b), min = Math.min(r, g, b);
    var l = (max + min) / 2;
    var h = 0, s = 0;
    if (max !== min) {
      var d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
      else if (max === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60;
    }
    return { h: h, s: s, l: l };
  }

  function hslToHex(h, s, l) {
    function f(n) {
      var k = (n + h / 30) % 12;
      var a = s * Math.min(l, 1 - l);
      return 255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
    }
    return toHex({ r: f(0), g: f(8), b: f(4) });
  }

  // ---------------------------------------------------------------------------
  // Static scale tokens
  // ---------------------------------------------------------------------------
  var fontFamily = {
    ui: '"Segoe UI Variable Text", "Segoe UI Variable", "Segoe UI", "Microsoft YaHei UI", "Microsoft YaHei", sans-serif',
    mono: '"Cascadia Mono", "Cascadia Code", Consolas, "Microsoft YaHei UI", monospace'
  };

  var fontSize = { xs: "11px", sm: "12px", md: "13px", lg: "15px", xl: "17px" };

  var fontWeight = { regular: 400, medium: 500, semibold: 600 };

  var lineHeight = { none: 1, tight: 1.2, snug: 1.3, normal: 1.4, relaxed: 1.6, reading: 1.7 };

  // Proportions of the miniature paper inside theme swatches (gutter frame -> card -> ink lines).
  var illustration = { swatchCardTop: "18%", swatchCardSide: "20%", swatchCardPadding: "16% 14% 0", swatchLineGap: "14%", swatchShortLine: "62%", swatchInkOpacity: 0.72 };

  var space = { xxs: "2px", xs: "4px", sm: "8px", md: "12px", lg: "16px", xl: "20px", xxl: "24px" };

  // Graded by component scale. `pill` is reserved for the toggle switch and slider thumb only.
  var radius = { xs: "2px", sm: "4px", md: "6px", lg: "8px", pill: "999px" };

  // Shadows only express real overlap. Colors resolve per theme via --wrr-shadow-key / --wrr-shadow-ambient.
  var shadow = {
    toolbar: "0 1px 2px var(--wrr-shadow-ambient), 0 4px 12px var(--wrr-shadow-key)",
    panel: "0 2px 4px var(--wrr-shadow-ambient), 0 12px 28px var(--wrr-shadow-key)",
    tooltip: "0 1px 2px var(--wrr-shadow-ambient), 0 2px 6px var(--wrr-shadow-key)"
  };

  var motion = {
    fast: "110ms",
    normal: "160ms",
    slow: "210ms",
    easeOut: "cubic-bezier(0.1, 0.9, 0.2, 1)",
    easeStandard: "cubic-bezier(0.4, 0, 0.2, 1)"
  };

  var layout = {
    titlebarHeightPx: 32,
    toolbarWidthPx: 56,
    panelWidthPx: 316,
    panelMaxHeightMarginPx: 16,
    statusBarHeightPx: 26,
    edgeTriggerWidthPx: 14,
    toolbarEdgeOffsetPx: 8,
    toolbarButtonHeightPx: 50,
    compactToolbarMaxHeightPx: 600,
    panelGapPx: 8,
    controlHeightPx: 30,
    controlHeightSmPx: 24,
    iconSizePx: 20,
    iconSizeSmPx: 16,
    hairlinePx: 1,
    focusRingPx: 2,
    indicatorWidthPx: 3,
    indicatorHeightPx: 16,
    sliderTrackPx: 4,
    sliderThumbPx: 18,
    sliderThumbRingPx: 5,
    sliderThumbRingHoverPx: 4,
    sliderThumbRingPressedPx: 6,
    switchWidthPx: 40,
    switchHeightPx: 20,
    switchKnobPx: 12,
    switchKnobInsetPx: 3,
    swatchLinePx: 2,
    diagramHeightPx: 30,
    tooltipMaxWidthPx: 240,
    fontListMaxHeightPx: 220,
    slideDistancePx: 8,
    zIndex: 2147483000
  };

  var timing = {
    tooltipDelayMs: 450,
    toolbarAutoHideMs: 700,
    keyboardCommitDebounceMs: 350,
    stepperCommitDebounceMs: 400,
    noticeDurationMs: 2200
  };

  // Shared by the engine's paper/warmth layers and the prototype simulation.
  var filters = {
    warmthColor: "#FF9F43",
    warmthBlendMode: "multiply",
    darkImageFilter: "invert(1) hue-rotate(180deg)",
    grainBaseFrequency: 0.85,
    grainOctaves: 3,
    grainTilePx: 180
  };

  // ---------------------------------------------------------------------------
  // Surface derivation
  // ---------------------------------------------------------------------------
  var WHITE = "#FFFFFF";
  var BLACK = "#000000";
  var DARK_LUMINANCE_THRESHOLD = 0.36;
  var ORIGINAL_NEUTRAL = { card: "#FFFFFF", gutter: "#F3F3F3", ink: "#1B1B1B", accent: "#005FB8" };

  function deriveUi(p) {
    var dark = p.isDark;
    var surface = dark ? mix(p.card, WHITE, 0.06) : mix(p.card, WHITE, 0.45);
    var elevated = dark ? mix(p.card, WHITE, 0.11) : mix(p.card, WHITE, 0.75);
    var fg = dark ? ensureContrast(mix(p.ink, WHITE, 0.35), surface, 10) : ensureContrast(p.ink, surface, 10);
    var accent = ensureContrast(p.accent, surface, 4.5);
    var onAccent = contrast(WHITE, accent) >= contrast(mix(p.card, BLACK, 0.85), accent) ? WHITE : mix(p.card, BLACK, 0.85);
    var danger = ensureContrast(dark ? "#E8877C" : "#B3261E", surface, 4.5);
    var statusText = ensureContrast(mix(p.ink, p.gutter, 0.3), p.gutter, 4.5);
    var shadowBase = mix(p.ink, BLACK, 0.6);

    return {
      bgSurface: surface,
      bgElevated: elevated,
      bgSubtle: mix(surface, fg, dark ? 0.05 : 0.045),
      bgHover: mix(surface, fg, dark ? 0.08 : 0.055),
      bgPressed: mix(surface, fg, dark ? 0.05 : 0.095),
      bgSelected: mix(surface, accent, dark ? 0.16 : 0.1),
      bgDisabled: mix(surface, fg, 0.03),
      borderSubtle: mix(surface, fg, 0.08),
      borderDefault: mix(surface, fg, dark ? 0.15 : 0.16),
      borderStrong: mix(surface, fg, dark ? 0.3 : 0.32),
      borderFocus: ensureContrast(accent, surface, 3),
      textPrimary: fg,
      textSecondary: ensureContrast(mix(fg, surface, 0.25), surface, 5.5),
      textMuted: ensureContrast(mix(fg, surface, 0.42), surface, 4.5),
      textDisabled: mix(fg, surface, 0.62),
      textOnAccent: onAccent,
      accent: accent,
      accentHover: dark ? mix(accent, WHITE, 0.12) : mix(accent, BLACK, 0.12),
      accentPressed: dark ? mix(accent, BLACK, 0.12) : mix(accent, BLACK, 0.22),
      accentSoft: mix(surface, accent, dark ? 0.2 : 0.14),
      danger: danger,
      dangerHover: mix(surface, danger, dark ? 0.16 : 0.1),
      statusBarText: statusText,
      statusBarTextMuted: mix(p.ink, p.gutter, 0.55),
      statusBarBg: p.gutter,
      shadowKey: dark ? "rgba(0, 0, 0, 0.42)" : rgba(shadowBase, 0.14),
      shadowAmbient: dark ? "rgba(0, 0, 0, 0.3)" : rgba(shadowBase, 0.08),
      paperCard: p.card,
      paperGutter: p.gutter,
      paperInk: p.ink
    };
  }

  function deriveChrome(p) {
    var dark = p.isDark;
    var bg = p.gutter;
    var fg = ensureContrast(dark ? mix(p.ink, WHITE, 0.25) : p.ink, bg, 7);
    var activeBg = mix(bg, p.accent, dark ? 0.24 : 0.18);
    return {
      isDark: dark,
      titlebarBg: bg,
      titlebarBorder: mix(bg, fg, dark ? 0.1 : 0.09),
      titlebarFg: fg,
      titlebarFgMuted: ensureContrast(mix(fg, bg, 0.38), bg, 4.5),
      titlebarHoverBg: mix(bg, fg, dark ? 0.08 : 0.06),
      titlebarPressedBg: mix(bg, fg, dark ? 0.05 : 0.1),
      titlebarActiveBg: activeBg,
      titlebarActiveFg: ensureContrast(p.accent, activeBg, 4.5),
      closeHoverBg: "#C42B1C",
      closeHoverFg: "#FFFFFF",
      accent: ensureContrast(p.accent, bg, 3)
    };
  }

  function judgeDark(card, gutter) {
    return (luminance(card) + luminance(gutter)) / 2 < DARK_LUMINANCE_THRESHOLD;
  }

  // Custom palettes get an accent that shares the paper's hue; neutral papers get a muted slate blue.
  function deriveAccent(card, gutter, isDark) {
    var hsl = rgbToHsl(mix(card, gutter, 0.5));
    var hue = hsl.s < 0.06 ? 212 : hsl.h;
    var sat = hsl.s < 0.06 ? 0.28 : Math.min(0.48, Math.max(0.3, hsl.s * 1.2));
    return hslToHex(hue, sat, isDark ? 0.7 : 0.34);
  }

  // ---------------------------------------------------------------------------
  // Built-in theme presets (double-layer paper: card + gutter)
  // ---------------------------------------------------------------------------
  var PRESET_SOURCES = [
    { id: "warm-paper", name: "羊皮纸", description: "暖黄纸面，默认推荐", card: "#F6F1E3", gutter: "#EAE3D2", ink: "#26211C", accent: "#7A5230", grain: 0.08, warmth: 0.05, invert: false },
    { id: "xuan-paper", name: "古籍宣纸", description: "米白宣纸，纤维纹理稍重", card: "#F3EFE4", gutter: "#E4DED0", ink: "#2A2622", accent: "#3F5E73", grain: 0.12, warmth: 0.03, invert: false },
    { id: "sage-green", name: "豆沙绿", description: "低饱和护眼绿", card: "#DCE8D6", gutter: "#CCDAC5", ink: "#1F2A21", accent: "#3D6A4C", grain: 0.05, warmth: 0, invert: false },
    { id: "ink-mist", name: "水墨灰", description: "中性冷灰，适合技术书", card: "#E8E9E5", gutter: "#D9DBD6", ink: "#23272B", accent: "#46596B", grain: 0.06, warmth: 0, invert: false },
    { id: "soft-dark", name: "柔黑", description: "暖调深灰，夜读首选", card: "#25231F", gutter: "#1B1A17", ink: "#CEC6B8", accent: "#D1A66A", grain: 0.04, warmth: 0.06, invert: true },
    { id: "pure-black", name: "纯黑", description: "纯黑正文，适合暗室与 OLED", card: "#000000", gutter: "#111111", ink: "#B9B3A9", accent: "#C29C66", grain: 0, warmth: 0.04, invert: true },
    { id: "pure-white", name: "纯白", description: "无色偏白纸，高对比", card: "#FFFFFF", gutter: "#F1F1F0", ink: "#1B1B1B", accent: "#2F5E8C", grain: 0, warmth: 0, invert: false }
  ];

  function deepFreeze(o) {
    Object.keys(o).forEach(function (k) {
      var v = o[k];
      if (v && typeof v === "object" && !Object.isFrozen(v)) deepFreeze(v);
    });
    return Object.freeze(o);
  }

  var themePresets = PRESET_SOURCES.map(function (s) {
    var isDark = judgeDark(s.card, s.gutter);
    var palette = { card: s.card, gutter: s.gutter, ink: s.ink, accent: s.accent, isDark: isDark };
    return deepFreeze({
      id: s.id,
      name: s.name,
      description: s.description,
      group: isDark ? "dark" : "light",
      isDark: isDark,
      cardBackground: s.card,
      gutterBackground: s.gutter,
      inkColor: s.ink,
      accent: s.accent,
      paperGrainOpacity: s.grain,
      warmthOverlayOpacity: s.warmth,
      invertDarkImages: s.invert,
      chrome: deriveChrome(palette)
    });
  });

  function getThemePreset(presetId) {
    for (var i = 0; i < themePresets.length; i++) {
      if (themePresets[i].id === presetId) return themePresets[i];
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // Public resolvers
  // ---------------------------------------------------------------------------
  function resolveThemeSurface(themeConfig) {
    if (!themeConfig || typeof themeConfig !== "object") {
      throw new TypeError("[WRR tokens] resolveThemeSurface requires a theme config object");
    }
    if (themeConfig.mode === "original") {
      // WeRead's own look: our UI falls back to a neutral Windows 11 light surface, ignoring stored hex fields.
      var neutral = { card: ORIGINAL_NEUTRAL.card, gutter: ORIGINAL_NEUTRAL.gutter, ink: ORIGINAL_NEUTRAL.ink, accent: ORIGINAL_NEUTRAL.accent, isDark: false };
      return {
        isDark: false,
        presetId: null,
        cardBackground: neutral.card,
        gutterBackground: neutral.gutter,
        inkColor: neutral.ink,
        ui: deriveUi(neutral),
        chrome: deriveChrome(neutral)
      };
    }
    var card = toHex(parseHex(themeConfig.cardBackground));
    var gutter = toHex(parseHex(themeConfig.gutterBackground));
    var ink = toHex(parseHex(themeConfig.inkColor));
    var preset = null;
    if (themeConfig.mode === "preset") {
      preset = getThemePreset(themeConfig.presetId);
      if (!preset) throw new Error("[WRR tokens] unknown theme preset id: " + themeConfig.presetId);
    }
    var isDark = judgeDark(card, gutter);
    var accent = preset ? preset.accent : deriveAccent(card, gutter, isDark);
    var palette = { card: card, gutter: gutter, ink: ink, accent: accent, isDark: isDark };
    return {
      isDark: isDark,
      presetId: preset ? preset.id : null,
      cardBackground: card,
      gutterBackground: gutter,
      inkColor: ink,
      ui: deriveUi(palette),
      chrome: deriveChrome(palette)
    };
  }

  function camelToCssVar(key) {
    return "--wrr-" + key.replace(/^statusBar/, "statusbar").replace(/[A-Z]/g, function (m) {
      return "-" + m.toLowerCase();
    });
  }

  function toCssVariables(uiTokens) {
    if (!uiTokens || typeof uiTokens !== "object") {
      throw new TypeError("[WRR tokens] toCssVariables requires a SurfaceTokenSet");
    }
    var out = {};
    Object.keys(uiTokens).forEach(function (k) {
      out[camelToCssVar(k)] = uiTokens[k];
    });
    return out;
  }

  // Scale tokens (font, space, radius, shadow, motion, layout) as CSS custom properties.
  function toStaticCssVariables() {
    var v = {};
    v["--wrr-font-ui"] = fontFamily.ui;
    v["--wrr-font-mono"] = fontFamily.mono;
    Object.keys(fontSize).forEach(function (k) { v["--wrr-fs-" + k] = fontSize[k]; });
    Object.keys(fontWeight).forEach(function (k) { v["--wrr-fw-" + k] = String(fontWeight[k]); });
    Object.keys(lineHeight).forEach(function (k) { v["--wrr-lh-" + k] = String(lineHeight[k]); });
    v["--wrr-swatch-card-top"] = illustration.swatchCardTop;
    v["--wrr-swatch-card-side"] = illustration.swatchCardSide;
    v["--wrr-swatch-card-padding"] = illustration.swatchCardPadding;
    v["--wrr-swatch-line-gap"] = illustration.swatchLineGap;
    v["--wrr-swatch-short-line"] = illustration.swatchShortLine;
    v["--wrr-swatch-ink-opacity"] = String(illustration.swatchInkOpacity);
    Object.keys(space).forEach(function (k) { v["--wrr-space-" + k] = space[k]; });
    Object.keys(radius).forEach(function (k) { v["--wrr-radius-" + k] = radius[k]; });
    Object.keys(shadow).forEach(function (k) { v["--wrr-shadow-" + k] = shadow[k]; });
    v["--wrr-motion-fast"] = motion.fast;
    v["--wrr-motion-normal"] = motion.normal;
    v["--wrr-motion-slow"] = motion.slow;
    v["--wrr-ease-out"] = motion.easeOut;
    v["--wrr-ease-standard"] = motion.easeStandard;
    var px = {
      "titlebar-height": layout.titlebarHeightPx,
      "toolbar-width": layout.toolbarWidthPx,
      "toolbar-edge": layout.toolbarEdgeOffsetPx,
      "toolbar-btn-height": layout.toolbarButtonHeightPx,
      "panel-width": layout.panelWidthPx,
      "panel-margin": layout.panelMaxHeightMarginPx,
      "statusbar-height": layout.statusBarHeightPx,
      "control-height": layout.controlHeightPx,
      "control-height-sm": layout.controlHeightSmPx,
      "icon-size": layout.iconSizePx,
      "icon-size-sm": layout.iconSizeSmPx,
      "hairline": layout.hairlinePx,
      "focus-ring": layout.focusRingPx,
      "indicator-width": layout.indicatorWidthPx,
      "indicator-height": layout.indicatorHeightPx,
      "slider-track": layout.sliderTrackPx,
      "slider-thumb": layout.sliderThumbPx,
      "slider-ring": layout.sliderThumbRingPx,
      "slider-ring-hover": layout.sliderThumbRingHoverPx,
      "slider-ring-pressed": layout.sliderThumbRingPressedPx,
      "switch-width": layout.switchWidthPx,
      "switch-height": layout.switchHeightPx,
      "switch-knob": layout.switchKnobPx,
      "switch-inset": layout.switchKnobInsetPx,
      "swatch-line": layout.swatchLinePx,
      "diagram-height": layout.diagramHeightPx,
      "tooltip-max-width": layout.tooltipMaxWidthPx,
      "font-list-max-height": layout.fontListMaxHeightPx,
      "slide-distance": layout.slideDistancePx
    };
    Object.keys(px).forEach(function (k) { v["--wrr-" + k] = px[k] + "px"; });
    return v;
  }

  // Lightweight procedural paper grain (inline SVG feTurbulence) as a CSS url() value.
  function paperGrainDataUri(isDark) {
    var tone = isDark ? 1 : 0;
    var svg =
      "<svg xmlns='http://www.w3.org/2000/svg' width='" + filters.grainTilePx + "' height='" + filters.grainTilePx + "'>" +
      "<filter id='g'><feTurbulence type='fractalNoise' baseFrequency='" + filters.grainBaseFrequency +
      "' numOctaves='" + filters.grainOctaves + "' stitchTiles='stitch'/>" +
      "<feColorMatrix values='0 0 0 0 " + tone + " 0 0 0 0 " + tone + " 0 0 0 0 " + tone + " 1.6 0 0 0 -0.5'/></filter>" +
      "<rect width='100%' height='100%' filter='url(#g)'/></svg>";
    return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
  }

  // ---------------------------------------------------------------------------
  // Default AppConfig (Contract 1 / spec §4)
  // ---------------------------------------------------------------------------
  var defaultTheme = getThemePreset("warm-paper");
  var defaultConfig = deepFreeze({
    activePresetId: "warm-paper",
    typography: {
      zhFont: "LXGW WenKai",
      enFont: "Georgia",
      headingFont: "Source Han Serif SC",
      fontScalePercent: 100,
      strokeWeight: 0.25,
      lineHeight: 1.85,
      paragraphSpacingEm: 0.9,
      firstLineIndentEm: 2.0
    },
    layout: {
      columnMode: "single",
      columnLocked: false,
      autoSingleColumnWidthPx: 920,
      maxLineWidthEm: 36,
      marginTopPx: 28,
      marginBottomPx: 28,
      marginHorizontalPx: 48,
      columnGapPx: 48,
      wheelFlipDebounceMs: 280,
      edgeClickFlip: true,
      autoScrollSpeedPxPerSec: 0,
      autoFlipIntervalSec: 0,
      zenHideChrome: false,
      miniStatusBar: true,
      statusBarClock: true
    },
    theme: {
      mode: "preset",
      presetId: defaultTheme.id,
      cardBackground: defaultTheme.cardBackground,
      gutterBackground: defaultTheme.gutterBackground,
      inkColor: defaultTheme.inkColor,
      paperGrainOpacity: defaultTheme.paperGrainOpacity,
      warmthOverlayOpacity: defaultTheme.warmthOverlayOpacity,
      invertDarkImages: true,
      harmonizeWeReadChrome: true
    },
    shell: {
      alwaysOnTop: false,
      bossKey: "Alt+Q",
      suspendAfterHiddenSec: 60,
      windowBounds: { x: 160, y: 90, width: 1280, height: 860, maximized: false },
      lastReaderUrl: "https://weread.qq.com/"
    },
    presets: []
  });

  // ---------------------------------------------------------------------------
  // Built-in recommended appearance presets (typography + reading layout + theme).
  // Applied by the UI through commitConfig; they never live in config.presets, so they cannot be deleted.
  // ---------------------------------------------------------------------------
  function presetTheme(id, extra) {
    var p = getThemePreset(id);
    var t = {
      mode: "preset", presetId: p.id, cardBackground: p.cardBackground, gutterBackground: p.gutterBackground,
      inkColor: p.inkColor, paperGrainOpacity: p.paperGrainOpacity, warmthOverlayOpacity: p.warmthOverlayOpacity,
      invertDarkImages: p.invertDarkImages
    };
    Object.keys(extra || {}).forEach(function (k) { t[k] = extra[k]; });
    return t;
  }

  var builtInPresets = deepFreeze([
    {
      id: "builtin-warm-wenkai", name: "羊皮纸 · 文楷", builtIn: true, description: "默认推荐，温润耐读",
      typography: JSON.parse(JSON.stringify(defaultConfig.typography)),
      layout: { maxLineWidthEm: 36, marginTopPx: 28, marginBottomPx: 28, marginHorizontalPx: 48 },
      theme: presetTheme("warm-paper")
    },
    {
      id: "builtin-xuan-song", name: "古籍宣纸 · 宋体", builtIn: true, description: "疏朗宋体，适合文史与古籍",
      typography: { zhFont: "Source Han Serif SC", enFont: "Georgia", headingFont: "Source Han Serif SC", fontScalePercent: 100, strokeWeight: 0.3, lineHeight: 2.0, paragraphSpacingEm: 0.6, firstLineIndentEm: 2.0 },
      layout: { maxLineWidthEm: 32, marginTopPx: 36, marginBottomPx: 36, marginHorizontalPx: 56 },
      theme: presetTheme("xuan-paper")
    },
    {
      id: "builtin-night-soft", name: "夜读 · 柔黑", builtIn: true, description: "深色暖调，略大字号与笔画",
      typography: { zhFont: "LXGW WenKai", enFont: "Georgia", headingFont: "LXGW WenKai", fontScalePercent: 105, strokeWeight: 0.35, lineHeight: 2.0, paragraphSpacingEm: 0.9, firstLineIndentEm: 2.0 },
      layout: { maxLineWidthEm: 34, marginTopPx: 32, marginBottomPx: 32, marginHorizontalPx: 48 },
      theme: presetTheme("soft-dark", { warmthOverlayOpacity: 0.12 })
    },
    {
      id: "builtin-tech-mist", name: "技术书 · 水墨灰", builtIn: true, description: "无衬线、紧凑行距、不缩进",
      typography: { zhFont: "Microsoft YaHei", enFont: "Cambria", headingFont: "Microsoft YaHei", fontScalePercent: 95, strokeWeight: 0.15, lineHeight: 1.7, paragraphSpacingEm: 0.8, firstLineIndentEm: 0 },
      layout: { maxLineWidthEm: 42, marginTopPx: 24, marginBottomPx: 24, marginHorizontalPx: 40 },
      theme: presetTheme("ink-mist")
    }
  ]);

  var lightPreset = getThemePreset("pure-white");
  var darkPreset = getThemePreset("soft-dark");
  var surfaces = deepFreeze({
    light: resolveThemeSurface({ mode: "preset", presetId: lightPreset.id, cardBackground: lightPreset.cardBackground, gutterBackground: lightPreset.gutterBackground, inkColor: lightPreset.inkColor }).ui,
    dark: resolveThemeSurface({ mode: "preset", presetId: darkPreset.id, cardBackground: darkPreset.cardBackground, gutterBackground: darkPreset.gutterBackground, inkColor: darkPreset.inkColor }).ui
  });

  // ---------------------------------------------------------------------------
  // Native 32px titlebar geometry (pure data for NativeShellHost; all sizes in DIP, scale by DPI / 96)
  // Colors are never stored here: every `*Key` names a field of the resolved ChromeTokenPayload.
  // Icon primitives live on a 20×20 grid (same as icons.js); caption glyphs on a 10×10 grid.
  // ---------------------------------------------------------------------------
  var chromeSpec = {
    heightPx: layout.titlebarHeightPx,
    borderBottom: { widthPx: layout.hairlinePx, colorKey: "titlebarBorder" },
    font: { family: "Segoe UI Variable Text, Segoe UI, Microsoft YaHei UI", sizePx: 12, weight: fontWeight.regular },
    buttonRadiusPx: 0,
    focusRing: { widthPx: layout.focusRingPx, inset: true, colorKey: "accent" },
    leading: {
      paddingLeftPx: 0,
      shelfButton: { id: "navigateShelf", label: "书架", tooltip: "返回书架", paddingXPx: 12, iconSizePx: 16, iconLabelGapPx: 4 }
    },
    title: { paddingXPx: 12, colorKey: "titlebarFgMuted", ellipsis: true, dragRegion: true },
    toolButtons: {
      widthPx: 36,
      iconSizePx: 16,
      items: [
        { id: "toggleToolbar", icon: "toolbar", tooltip: "阅读工具栏 (Alt+S)", toggles: false },
        { id: "toggleAlwaysOnTop", icon: "pin", tooltip: "窗口置顶", toggles: true, stateKey: "alwaysOnTop" },
        { id: "toggleZen", icon: "fullscreen", iconActive: "fullscreenExit", tooltip: "禅模式 (F11)", toggles: true, stateKey: "zenMode" }
      ]
    },
    separator: { widthPx: layout.hairlinePx, marginYPx: 8, marginXPx: 4, colorKey: "titlebarBorder" },
    captionButtons: {
      widthPx: 46,
      glyphSizePx: 10,
      glyphStrokePx: 1,
      order: ["minimize", "maximize", "close"],
      // Same glyphs as Segoe Fluent Icons, if the host prefers drawing text glyphs.
      fluentGlyph: { minimize: "\uE921", maximize: "\uE922", restore: "\uE923", close: "\uE8BB" },
      snapLayoutsHitTest: "maximize"
    },
    states: {
      normal: { bgKey: null, fgKey: "titlebarFg" },
      hover: { bgKey: "titlebarHoverBg", fgKey: "titlebarFg" },
      pressed: { bgKey: "titlebarPressedBg", fgKey: "titlebarFg" },
      active: { bgKey: "titlebarActiveBg", fgKey: "titlebarActiveFg" },
      closeHover: { bgKey: "closeHoverBg", fgKey: "closeHoverFg" },
      closePressed: { bgKey: "closeHoverBg", fgKey: "closeHoverFg", opacity: 0.85 },
      windowInactive: { bgKey: null, fgKey: "titlebarFgMuted" }
    },
    motion: { hoverFadeMs: parseInt(motion.fast, 10), zenRevealMs: parseInt(motion.normal, 10), zenRevealEdgePx: 6 },
    icon: { grid: 20, strokeWidthPx: 1.5, lineCap: "round", lineJoin: "round" },
    // Primitives: { type: "polyline", points: [[x,y],...], closed?: bool } | { type: "rect", x, y, w, h, r }
    icons: {
      shelf: [
        { type: "polyline", points: [[3, 16.5], [17, 16.5]] },
        { type: "polyline", points: [[5, 16.5], [5, 5.5], [7.5, 5.5], [7.5, 16.5]] },
        { type: "polyline", points: [[9.25, 16.5], [9.25, 7.5], [11.75, 7.5], [11.75, 16.5]] },
        { type: "polyline", points: [[13, 8.2], [15.4, 7.6], [17.5, 16.2]] }
      ],
      toolbar: [
        { type: "rect", x: 3.5, y: 3.5, w: 13, h: 13, r: 1.5 },
        { type: "polyline", points: [[12.5, 3.5], [12.5, 16.5]] }
      ],
      pin: [
        { type: "polyline", closed: true, points: [[11.6, 3.5], [16.5, 8.4], [14.8, 9], [12, 11.8], [12.3, 14.7], [11.2, 15.8], [4.3, 8.9], [5.4, 7.8], [8.3, 8.1], [11, 5.2]] },
        { type: "polyline", points: [[7.7, 12.3], [3.8, 16.2]] }
      ],
      fullscreen: [
        { type: "polyline", points: [[4, 8], [4, 4], [8, 4]] },
        { type: "polyline", points: [[12, 4], [16, 4], [16, 8]] },
        { type: "polyline", points: [[16, 12], [16, 16], [12, 16]] },
        { type: "polyline", points: [[8, 16], [4, 16], [4, 12]] }
      ],
      fullscreenExit: [
        { type: "polyline", points: [[8, 4], [8, 8], [4, 8]] },
        { type: "polyline", points: [[16, 8], [12, 8], [12, 4]] },
        { type: "polyline", points: [[12, 16], [12, 12], [16, 12]] },
        { type: "polyline", points: [[4, 12], [8, 12], [8, 16]] }
      ]
    },
    captionGlyphs: {
      minimize: [{ type: "polyline", points: [[0, 5], [10, 5]] }],
      maximize: [{ type: "rect", x: 0, y: 0, w: 10, h: 10, r: 0 }],
      restore: [
        { type: "rect", x: 0, y: 2, w: 8, h: 8, r: 0 },
        { type: "polyline", points: [[2, 2], [2, 0], [10, 0], [10, 8], [8, 8]] }
      ],
      close: [
        { type: "polyline", points: [[0, 0], [10, 10]] },
        { type: "polyline", points: [[10, 0], [0, 10]] }
      ]
    }
  };

  global.__WRR_TOKENS__ = Object.freeze({
    version: "1.0.0",
    fontFamily: Object.freeze(fontFamily),
    fontSize: Object.freeze(fontSize),
    fontWeight: Object.freeze(fontWeight),
    lineHeight: Object.freeze(lineHeight),
    illustration: Object.freeze(illustration),
    space: Object.freeze(space),
    radius: Object.freeze(radius),
    shadow: Object.freeze(shadow),
    motion: Object.freeze(motion),
    layout: Object.freeze(layout),
    timing: Object.freeze(timing),
    filters: Object.freeze(filters),
    chromeSpec: deepFreeze(chromeSpec),
    surfaces: surfaces,
    themePresets: Object.freeze(themePresets),
    defaultConfig: defaultConfig,
    builtInPresets: builtInPresets,
    resolveThemeSurface: resolveThemeSurface,
    toCssVariables: toCssVariables,
    toStaticCssVariables: toStaticCssVariables,
    getThemePreset: getThemePreset,
    paperGrainDataUri: paperGrainDataUri,
    color: Object.freeze({ mix: mix, contrast: contrast, luminance: luminance, ensureContrast: ensureContrast, rgba: rgba })
  });
})(window);
