[CmdletBinding()]
param([switch]$SkipBuild)

$ErrorActionPreference = 'Stop'
$appRoot = Split-Path -Parent $PSScriptRoot
$exe = Join-Path $appRoot 'bin\WeReadReader.exe'
$fixture = 'file:///' + (Join-Path $PSScriptRoot 'fixture-reader.html').Replace('\', '/')
$work = Join-Path $env:TEMP ('wrr-e2e-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work -Force | Out-Null
$probe1 = Join-Path $work 'phase1.js'; $out1 = Join-Path $work 'phase1.json'
$probe2 = Join-Path $work 'phase2.js'; $out2 = Join-Path $work 'phase2.json'

try {
  if (-not $SkipBuild) {
    & (Join-Path $appRoot 'build.ps1')
    if ($LASTEXITCODE -ne 0) { throw 'build.ps1 failed' }
  }
  if (-not (Test-Path -LiteralPath $exe)) { throw "Executable missing: $exe" }

  @'
(function () {
  "use strict";
  window.__WRR_PROBE_PENDING__ = true;
  var F = window.__FIXTURE__, G = [];
  function w(ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); }
  function a(name, ok, evidence) { G.push({ name: name, ok: !!ok, evidence: evidence === undefined ? null : evidence }); }
  function q(selector, property) { return getComputedStyle(document.querySelector(selector))[property]; }
  function bounds(rect) { return rect && rect.left >= 0 && rect.top >= 0 && rect.right <= innerWidth + 1 && rect.bottom <= innerHeight + 1; }
  function req(type, payload) {
    return new Promise(function (done) {
      var id = "e2e-" + Date.now() + "-" + Math.random();
      function onMessage(event) { var message = event.data || {}, value = message.payload || {}; if (message.type === "host:testResult" && value.requestId === id) { chrome.webview.removeEventListener("message", onMessage); done(value); } }
      chrome.webview.addEventListener("message", onMessage);
      payload = payload || {}; payload.requestId = id;
      chrome.webview.postMessage({ type: type, payload: payload });
    });
  }
  async function run() {
    try {
      await w(500);
      var W = window.__WRR__, S = W.store, U = W.ui(), fs = S.getState().fonts || [];
      var sys = fs.filter(function (font) { return font.scope === "system"; });
      var usr = fs.filter(function (font) { return font.scope === "user"; });
      var systemCount = sys.length;
      a("G1-fonts-enum", fs.length > 0 && systemCount > 0, { count: fs.length, systemCount: systemCount });
      async function fetchFont(font) { if (!font) return null; var response = await fetch(font.url), bytes = await response.arrayBuffer(); return { status: response.status, bytes: bytes.byteLength }; }
      var systemFetch = await fetchFont(sys[0]), userFetch = await fetchFont(usr[0]);
      a("G1-virtual-host-200", !!systemFetch && systemFetch.status === 200 && systemFetch.bytes > 0 && (!userFetch || (userFetch.status === 200 && userFetch.bytes > 0)), { system: systemFetch, user: userFetch });
      var fA = sys.find(function (font) { return /Consolas|Courier New|Georgia|Arial/i.test(font.displayName || font.family); }) || sys[0];
      var fB = sys.find(function (font) { return font.family !== (fA && fA.family) && /Microsoft YaHei|SimSun|Segoe UI/i.test(font.displayName || font.family); }) || sys.find(function (font) { return font.family !== (fA && fA.family); });
      S.previewVisual({ typography: { zhFont: fA.family, enFont: fA.family } }); await document.fonts.load("22px '__WRR_ZH__'"); await document.fonts.load("22px '__WRR_EN__'"); await w(60); F.redraw(); var hA = F.getCanvasHash();
      S.previewVisual({ typography: { zhFont: fB.family, enFont: fB.family } }); await document.fonts.load("22px '__WRR_ZH__'"); await document.fonts.load("22px '__WRR_EN__'"); await w(60); F.redraw(); var hB = F.getCanvasHash();
      a("G1-canvas-font-switch-delta", hA !== hB, { hA: hA, hB: hB, fontA: fA.family, fontB: fB.family });
      S.previewVisual({ typography: { strokeWeight: 0 } }); F.redraw(); var h0 = F.getCanvasHash(); S.previewVisual({ typography: { strokeWeight: 0.75 } }); F.redraw(); var h1 = F.getCanvasHash();
      a("G1-canvas-stroke-delta", h0 !== h1, { h0: h0, h1: h1 });

      U.openToolbar(); U.openPanel("layout"); await w(80);
      var shadow = document.getElementById("wrr-ui-root").shadowRoot, slider = shadow && shadow.querySelector("input[type='range']"), rSlider = F.getResizeCount();
      slider.value = String(Number(slider.value) + Number(slider.step || 1)); slider.dispatchEvent(new Event("input", { bubbles: true })); slider.dispatchEvent(new Event("input", { bubbles: true })); slider.dispatchEvent(new Event("input", { bubbles: true })); var rMid = F.getResizeCount(); slider.dispatchEvent(new Event("change", { bubbles: true })); await w(150); var rEnd = F.getResizeCount(); U.closePanels(); U.closeToolbar();
      a("G2-ui-slider-input-change", !!slider && rMid === rSlider && rEnd === rSlider + 1, { found: !!slider, r0: rSlider, rMid: rMid, rEnd: rEnd });
      var rReflow = F.getResizeCount(), fs0 = q(".preRenderContent p", "fontSize"), lh0 = q(".preRenderContent p", "lineHeight"), ti0 = q(".preRenderContent p", "textIndent");
      S.commitConfig({ typography: { fontScalePercent: 115, lineHeight: 2.2, paragraphSpacingEm: 1.15, firstLineIndentEm: 2.5 }, layout: { columnMode: "single", marginTopPx: 30, marginBottomPx: 28, marginHorizontalPx: 50, maxLineWidthEm: 34, columnGapPx: 44 } }, { reflow: true, save: false }); await w(150);
      a("G2-reflow-styles", q(".preRenderContent p", "fontSize") !== fs0 && q(".preRenderContent p", "lineHeight") !== lh0 && q(".preRenderContent p", "textIndent") !== ti0 && q(".preRenderContent p", "marginBottom") !== "0px" && q(".preRenderContent p:last-child", "marginBottom") === "0px" && q(".readerChapterContent", "paddingTop") === "30px" && q(".readerChapterContent", "paddingBottom") === "28px" && q(".readerChapterContent", "paddingLeft") === "50px" && q(".readerChapterContent", "paddingRight") === "50px" && q(".renderTargetContent", "paddingTop") === "0px" && q(".renderTargetContent", "paddingLeft") === "0px" && q("#preRenderContent", "paddingBottom") === "0px" && q(".renderTargetContent", "columnGap") === "44px" && q(".renderTargetContent", "maxWidth") !== "none", { fontSize: q(".preRenderContent p", "fontSize"), lineHeight: q(".preRenderContent p", "lineHeight") });
      var styleText = document.getElementById("wrr-layout-style").textContent, enFaceStart = styleText.indexOf("@font-face{font-family:'__WRR_EN__'"), zhFaceStart = styleText.indexOf("@font-face{font-family:'__WRR_ZH__'"), enFace = enFaceStart >= 0 && zhFaceStart > enFaceStart ? styleText.slice(enFaceStart, zhFaceStart) : ""; a("G2-redline-clean", styleText.indexOf("@font-face") >= 0 && styleText.indexOf("__WRR_ZH__") >= 0 && styleText.indexOf("U+2000-206F") >= 0 && enFace.indexOf("U+2000-206F") < 0 && styleText.indexOf("span.wr_absolute") >= 0 && styleText.indexOf("#preRenderContent *") < 0 && styleText.indexOf("letter-spacing") < 0, styleText); a("G2-single-resize", F.getResizeCount() - rReflow === 1, { delta: F.getResizeCount() - rReflow });

      S.applyThemePreset("soft-dark"); await w(250); var hit = await req("test:hitTest", {}), themeChrome = hit.data && hit.data.chrome || {};
      a("G3-dark-layers-and-chrome", q("body", "backgroundColor") === "rgb(27, 26, 23)" && q(".readerChapterContent", "backgroundColor") === "rgb(37, 35, 31)" && themeChrome.titlebarBg === "#1B1A17", themeChrome);
      var grain = document.getElementById("wrr-paper-grain"), warmth = document.getElementById("wrr-warmth-overlay"), grainStyle = getComputedStyle(grain), warmthStyle = getComputedStyle(warmth); a("G3-grain-warmth-nonblocking", grainStyle.backgroundImage.indexOf("feTurbulence") >= 0 && grainStyle.display !== "none" && Number(grainStyle.opacity) > 0 && grainStyle.pointerEvents === "none" && warmthStyle.pointerEvents === "none", { grain: grainStyle.backgroundImage, opacity: grainStyle.opacity });
      var filter = q(".readerChapterContent img.formula", "filter"); a("G3-dark-img-invert", filter.indexOf("invert(1)") >= 0 && filter.indexOf("hue-rotate(180deg)") >= 0, filter); F.redraw(); var highlight = F.getHighlightPixel(), badge = F.getBadgePixel(); a("G3-highlight-and-badge-preserved", highlight[0] >= 240 && highlight[1] >= 210 && highlight[2] >= 100 && badge[0] >= 170 && badge[0] - badge[2] >= 80, { highlight: highlight, badge: badge });
      S.commitConfig({ theme: { mode: "custom", cardBackground: "#F0EFEA", gutterBackground: "#E0DFD8", inkColor: "#1446A0" } }, { reflow: false, save: false }); F.redraw(); var ink = F.getInkPixel(), customHighlight = F.getHighlightPixel(), customBadge = F.getBadgePixel(); a("G3-custom-color-and-ink-pixel", ink[2] > ink[0] && customHighlight[0] >= 240 && customBadge[0] - customBadge[2] >= 80, { ink: ink, highlight: customHighlight, badge: customBadge });
      S.applyThemePreset("warm-paper"); S.commitConfig({ layout: { columnMode: "double", columnLocked: false, autoSingleColumnWidthPx: 500, wheelFlipDebounceMs: 280 } }, { reflow: false, save: false }); F.goPage(1); var chapter = document.querySelector(".readerChapterContent"); chapter.dispatchEvent(new WheelEvent("wheel", { deltaY: 120, bubbles: true, cancelable: true })); chapter.dispatchEvent(new WheelEvent("wheel", { deltaY: 120, bubbles: true, cancelable: true })); chapter.dispatchEvent(new WheelEvent("wheel", { deltaY: 120, bubbles: true, cancelable: true })); await w(100); a("G4-wheel-debounce", F.getCurrentPage() === 2, F.getCurrentPage());
      S.commitConfig({ layout: { autoSingleColumnWidthPx: 920 } }, { reflow: false, save: false }); await req("test:resizeWindow", { value: { width: 760, height: 700 } }); await w(250); var narrow = S.getState().readerMeta.effectiveColumnMode === "single"; await req("test:resizeWindow", { value: { width: 1280, height: 860 } }); await w(250); var wide = S.getState().readerMeta.effectiveColumnMode === "double"; S.setColumnLock(true); await req("test:resizeWindow", { value: { width: 760, height: 700 } }); await w(250); var locked = S.getState().readerMeta.effectiveColumnMode === "double"; S.setColumnLock(false); await req("test:resizeWindow", { value: { width: 1280, height: 860 } }); a("G4-narrow-auto-single-and-lock", narrow && wide && locked, { narrow: narrow, wide: wide, locked: locked });
      F.enableScrollMode(true); S.commitConfig({ layout: { columnMode: "single", autoScrollSpeedPxPerSec: 180 } }, { reflow: false, save: false }); scrollTo(0, 0); S.toggleAutoScroll(); await w(350); var sy = scrollY, running = S.getState().readerMeta.autoScrolling; chapter.dispatchEvent(new WheelEvent("wheel", { deltaY: 80, bubbles: true, cancelable: true })); var afterWheel = S.getState().readerMeta.autoScrolling; F.enableScrollMode(false); a("G4-auto-scroll-and-wheel-pause", sy > 15 && running === true && afterWheel === false, { scrollY: sy, running: running, afterWheel: afterWheel });
      var zenOn = await req("test:toggleZen", {}); await w(100); var zenOnState = U.getUIState().statusBarVisible === true; var zenOff = await req("test:toggleZen", {}); await w(100); var zenOffState = U.getUIState().statusBarVisible === true; a("G4-zen-keeps-statusbar", zenOn.ok && zenOff.ok && zenOnState && zenOffState, { on: zenOnState, off: zenOffState });
      var boss = await req("test:bossKey", { hotkey: "Alt+Shift+Q" }); a("G4-bosskey-register", boss.ok === true, boss); var bossToggle = await req("test:bossKeyToggle", {}); a("G4-bosskey-hide-restore", bossToggle.ok && bossToggle.data.hiddenVisible === false && bossToggle.data.restoredVisible === true, bossToggle);
      F.goPage(3); var resumedSeen = false; function resumed(event) { if (event.data && event.data.type === "host:resumed") resumedSeen = true; } window.chrome.webview.addEventListener("message", resumed); var suspend = await req("test:suspendResume", {}); await w(100); window.chrome.webview.removeEventListener("message", resumed); a("G4-suspend-resume", suspend.ok && resumedSeen && F.getCurrentPage() === 3, { result: suspend, resumedSeen: resumedSeen, page: F.getCurrentPage() });
      var rr = F.getResizeCount(), dd = F.getCanvasDrawCount(); U.openToolbar(); var toolbarRect = U.getGeometry().toolbarRect, panels = ["layout", "font", "theme", "preset"].map(function (panel) { U.openPanel(panel); var rect = U.getGeometry().panelRect; U.closePanels(); return { panel: panel, inBounds: bounds(rect), fits: toolbarRect.left - rect.right >= -4 && toolbarRect.left - rect.right <= 24, rect: rect }; }); U.closeToolbar(); a("G5-toolbar-zero-resize-and-redraw", F.getResizeCount() === rr && F.getCanvasDrawCount() === dd && panels.every(function (panel) { return panel.inBounds && panel.fits; }), panels);
      var controls = document.querySelector(".readerControls"), controlsStyle = getComputedStyle(controls); S.triggerNativeToc(); S.triggerNativeNotes(); await w(380); a("G5-native-controls-trusted-forward", controlsStyle.opacity === "0" && controlsStyle.pointerEvents === "none" && document.querySelector(".readerCatalog.open") !== null && document.querySelector(".readerNotePanel.open") !== null && controls.style.pointerEvents === "", { catalog: document.querySelector(".readerCatalog").className, notes: document.querySelector(".readerNotePanel").className }); document.querySelector(".readerCatalog").classList.remove("open"); document.querySelector(".readerNotePanel").classList.remove("open");
      F.goPage(3); var anchor0 = W.getDiagnostics().anchorRestoreCount; S.commitConfig({ typography: { fontScalePercent: 118, lineHeight: 2.15 } }, { reflow: true, save: false }); await w(450); a("G5-anchor-dom-reflow-restore", F.getCurrentPage() === 3 && W.getDiagnostics().anchorRestoreCount > anchor0, W.getDiagnostics()); S.commitConfig({ layout: { columnMode: "double", autoSingleColumnWidthPx: 500, columnLocked: false } }, { reflow: true, save: false }); await w(200); var doubleLayout = document.getElementById("wrr-layout-style").textContent; a("G5-anchor-column-switch-double-clean", doubleLayout.indexOf("max-width:") < 0, doubleLayout); F.goPage(3); S.commitConfig({ layout: { columnMode: "single" } }, { reflow: true, save: false }); await w(450); var singleLayout = document.getElementById("wrr-layout-style").textContent; a("G5-anchor-column-switch-restore", F.getCurrentPage() === 3 && singleLayout.indexOf("max-width:") >= 0, { page: F.getCurrentPage(), layout: singleLayout }); F.enableCanvasOnlyMode(true); F.goPage(3); S.commitConfig({ typography: { fontScalePercent: 114 } }, { reflow: true, save: false }); await w(450); var canvasPage = F.getCurrentPage(); F.enableCanvasOnlyMode(false); a("G5-anchor-canvas-only-restore", canvasPage === 3, canvasPage);
      var hittest = (await req("test:hitTest", {})).data || {}; a("G5-native-hittest-snap", hittest.caption === 2 && hittest.left === 10 && hittest.right === 11 && hittest.bottom === 15 && hittest.maxButton === 9 && hittest.resizeEdgeInset >= 5 && hittest.webViewLeft >= 5 && hittest.webViewRightGap >= 5 && hittest.webViewBottomGap >= 5, hittest);
      var iframe = document.createElement("iframe"); iframe.srcdoc = "<html><body><div id='qr'>QR</div></body></html>"; document.body.appendChild(iframe); await w(150); var idoc = iframe.contentDocument; a("G5-iframe-not-polluted", !!idoc && !idoc.getElementById("wrr-theme-style") && !idoc.getElementById("wrr-layout-style") && !idoc.getElementById("wrr-paper-grain") && !idoc.getElementById("wrr-ui-root"), !!idoc); iframe.remove(); var dbl = await req("test:doubleClickCaption", {}), pin = await req("test:clickTitlebarButton", { button: "pin" }); U.closeToolbar(); var toolbarButton = await req("test:clickTitlebarButton", { button: "toolbar" }); await w(150); a("G5-native-dblclick-and-titlebar-buttons", dbl.ok && dbl.data.maximized && dbl.data.restored && pin.ok && pin.data.toggled && toolbarButton.ok && toolbarButton.data.toggled && U.getUIState().toolbarVisible === true, { doubleClick: dbl, pin: pin, toolbar: toolbarButton }); U.closeToolbar();
      S.savePreset("T5-E2E-Preset"); S.resetToOriginal(); await w(250); var resetHit = (await req("test:hitTest", {})).data || {}; a("G3-reset-to-original-clean", document.getElementById("wrr-layout-style").textContent === "" && document.getElementById("wrr-theme-style").textContent === "" && getComputedStyle(document.getElementById("wrr-paper-grain")).display === "none" && resetHit.chrome.titlebarBg === "#F3F3F3" && (S.getState().config.presets || []).some(function (preset) { return preset.name === "T5-E2E-Preset"; }), resetHit); S.applyThemePreset("warm-paper"); S.commitConfig({ typography: { lineHeight: 2.05 } }, { reflow: false, save: true }); await w(300);
      a("G5-zero-console-errors", W.getConsoleErrors().length === 0, W.getConsoleErrors()); window.__WRR_PROBE_RESULT__ = JSON.stringify({ groups: G, consoleErrors: W.getConsoleErrors() }); window.__WRR_PROBE_DONE__ = true;
    } catch (error) { a("probe-exception", false, String(error && error.stack || error)); window.__WRR_PROBE_RESULT__ = JSON.stringify({ groups: G, consoleErrors: window.__WRR__.getConsoleErrors() }); window.__WRR_PROBE_DONE__ = true; }
  }
  run();
})();
'@ | Set-Content -LiteralPath $probe1 -Encoding UTF8

  @'
(function () {
  "use strict";
  window.__WRR_PROBE_PENDING__ = true;
  setTimeout(function () {
    var state = window.__WRR__.store.getState(), config = state.config || {}, shell = state.shell || config.shell || {}, ok = (config.presets || []).some(function (preset) { return preset.name === "T5-E2E-Preset"; }) && config.typography && config.typography.lineHeight === 2.05 && shell.windowBounds && shell.windowBounds.width >= 480 && shell.windowBounds.height >= 360;
    window.__WRR_PROBE_RESULT__ = JSON.stringify({ groups: [{ name: "G4-cold-restart-restore", ok: !!ok, evidence: { presets: config.presets, lineHeight: config.typography && config.typography.lineHeight, windowBounds: shell.windowBounds } }], consoleErrors: window.__WRR__.getConsoleErrors() });
    window.__WRR_PROBE_DONE__ = true;
  }, 500);
})();
'@ | Set-Content -LiteralPath $probe2 -Encoding UTF8

  function Run([string]$probe, [string]$out) {
    $psi = [System.Diagnostics.ProcessStartInfo]::new(); $psi.FileName = $exe; $psi.WorkingDirectory = $appRoot; $psi.UseShellExecute = $false; $psi.CreateNoWindow = $true
    foreach ($argument in @('--url', $fixture, '--user-data-dir', $work, '--probe-script', $probe, '--probe-output', $out, '--probe-wait-ms', '250')) { [void]$psi.ArgumentList.Add($argument) }
    $process = [System.Diagnostics.Process]::Start($psi); $process.WaitForExit(); if ($process.ExitCode -ne 0) { throw "WeReadReader.exe failed: $($process.ExitCode)" }
    if (-not (Test-Path -LiteralPath $out)) { throw "Probe output missing: $out" }
    $probeObj = Get-Content -Raw -LiteralPath $out | ConvertFrom-Json; $sr = $probeObj.scriptResult; while ($sr -is [string]) { $sr = $sr | ConvertFrom-Json }
    if ($null -eq $sr -or $null -eq $sr.groups -or $sr.groups.Count -le 0) { throw "Probe result is empty: $out" }
    $sr.consoleErrors = @($sr.consoleErrors) + @($probeObj.consoleErrors)
    return $sr
  }

  $phase1 = Run $probe1 $out1; $phase2 = Run $probe2 $out2; $all = @($phase1.groups) + @($phase2.groups); $all | Select-Object name, ok, evidence | Format-Table -Wrap -AutoSize | Out-String | Write-Output
  $consoleErrors = @($phase1.consoleErrors) + @($phase2.consoleErrors); if ($consoleErrors.Count -gt 0) { Write-Output ("consoleErrors: " + ($consoleErrors | Out-String)); throw "consoleErrors.Count = $($consoleErrors.Count)" }
  $bad = @($all | Where-Object { -not $_.ok }); if ($bad.Count) { throw "$($bad.Count) assertions failed" }; Write-Output "PASS: $($all.Count) assertions"
} finally {
  if (Test-Path -LiteralPath $work) { Start-Sleep -Milliseconds 500; for ($i = 0; $i -lt 5; $i++) { try { Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction Stop; break } catch { if ($i -eq 4) { Write-Warning $_.Exception.Message } else { Start-Sleep -Milliseconds 500 } } } }
}

