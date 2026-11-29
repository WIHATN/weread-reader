(function (root) {
  "use strict";
  var errors = [], uiHandle = null, store = null, version = "T4";
  var canvasHook = null, layoutController = null, themeController = null, flipController = null;
  function recordError(error) { errors.push(String(error && error.stack ? error.stack : error)); }
  root.addEventListener("error", function (event) { recordError(event.error || event.message); });
  root.addEventListener("unhandledrejection", function (event) { recordError(event.reason); });
  function send(type, payload) { if (root.__WRR_MOCK__ && typeof root.__WRR_MOCK__.postMessage === "function") return root.__WRR_MOCK__.postMessage({ type: type, payload: payload || {} }); if (!root.chrome || !root.chrome.webview) throw new Error("HostWebBridge is unavailable."); root.chrome.webview.postMessage({ type: type, payload: payload || {} }); }
  function buildController() {
    var controller = { getState: store.getState, subscribe: store.subscribe, previewVisual: store.previewVisual, commitConfig: store.commitConfig, applyThemePreset: store.applyThemePreset, applyPreset: store.applyPreset, savePreset: store.savePreset, deletePreset: store.deletePreset, resetToOriginal: store.resetToOriginal, triggerNativeToc: flipController.triggerNativeToc, triggerNativeNotes: flipController.triggerNativeNotes, toggleAutoScroll: flipController.toggleAutoScroll, toggleAutoFlip: flipController.toggleAutoFlip, setColumnLock: flipController.setColumnLock, toggleAlwaysOnTop: store.toggleAlwaysOnTop, toggleZenMode: store.toggleZenMode, navigateShelf: store.navigateShelf, setBossKey: store.setBossKey, requestFontsRefresh: store.requestFontsRefresh, getDiagnostics: store.getDiagnostics };
    return controller;
  }
  function installUrlWatch() { var last = root.location.href, timer = null, originalPush = root.history && root.history.pushState, originalReplace = root.history && root.history.replaceState; function changed() { if (timer) root.clearTimeout(timer); timer = root.setTimeout(function () { var next = root.location.href; if (next !== last) { last = next; send("reader:urlChanged", { url: next }); if (flipController) flipController.updateMeta(); } }, 80); } if (root.history) { if (originalPush) root.history.pushState = function () { var result = originalPush.apply(this, arguments); changed(); return result; }; if (originalReplace) root.history.replaceState = function () { var result = originalReplace.apply(this, arguments); changed(); return result; }; } root.addEventListener("popstate", changed); }
  function start() {
    if (root.top !== root.self) return;
    if (!root.__WRR_SELECTORS__ || !root.__WRR_TOKENS__ || !root.__WRR_UI__ || typeof root.__WRR_UI__.mount !== "function" || !root.__WRR_ENGINE__ || typeof root.__WRR_ENGINE__.createStore !== "function") throw new Error("WeRead Reader core modules are missing.");
    var mock = !!root.__WRR_MOCK__, originalConsoleError = root.console && root.console.error;
    if (root.console && typeof originalConsoleError === "function") root.console.error = function () { errors.push(Array.prototype.slice.call(arguments).join(" ")); return originalConsoleError.apply(root.console, arguments); };
    store = root.__WRR_ENGINE__.createStore({ mockBridge: mock, onSend: function (message) { if (mock && root.__WRR_MOCK__.receive) root.__WRR_MOCK__.receive(message); } });
    canvasHook = root.__WRR_ENGINE__.installCanvasPenHook(function () { return store.getState().config; }, function () { if (store.recordCanvasRedraw) store.recordCanvasRedraw(); });
    layoutController = root.__WRR_ENGINE__.createLayoutController(store, {});
    themeController = root.__WRR_ENGINE__.createThemeController(store, {});
    flipController = root.__WRR_ENGINE__.createFlipViewportController(store, { canvasHook: canvasHook });
    var originalPreview = store.previewVisual, originalCommit = store.commitConfig;
    store.previewVisual = function (patch) { originalPreview.call(store, patch); };
    store.commitConfig = function (patch, opts) { var anchor = opts && opts.reflow ? flipController.captureAnchor() : null; originalCommit.call(store, patch, opts); if (anchor) flipController.restoreAnchor(anchor); };
    store.registerHooks({ triggerNativeToc: flipController.triggerNativeToc, triggerNativeNotes: flipController.triggerNativeNotes, toggleAutoScroll: flipController.toggleAutoScroll, toggleAutoFlip: flipController.toggleAutoFlip, setColumnLock: flipController.setColumnLock });
    store.connectBridge();
    var controller = buildController();
    function mount() { if (!uiHandle) uiHandle = root.__WRR_UI__.mount(controller); }
    if (root.document && root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", mount); else mount();
    root.addEventListener("keydown", function (event) { if (event.altKey && !event.ctrlKey && !event.metaKey && (event.key === "s" || event.key === "S")) { event.preventDefault(); if (uiHandle) uiHandle.toggleToolbar(); } });
    installUrlWatch();
    root.__WRR__ = { store: store, ui: function () { return uiHandle; }, canvasHook: canvasHook, layoutController: layoutController, themeController: themeController, flipController: flipController, getDiagnostics: store.getDiagnostics, getConsoleErrors: function () { return errors.slice(); }, version: version };
    send("web:ready", { url: root.location.href, isReaderPage: !!(root.document && root.document.querySelector(root.__WRR_SELECTORS__.chapter || ".readerChapterContent")) });
  }
  start();
})(typeof window !== "undefined" ? window : this);
