(function (root) {
  "use strict";

  var engine = root.__WRR_ENGINE__ || {};

  function isObject(value) {
    return value !== null && typeof value === "object";
  }

  function deepClone(value) {
    var copy;
    var key;
    var i;
    if (!isObject(value)) return value;
    if (Object.prototype.toString.call(value) === "[object Array]") {
      copy = [];
      for (i = 0; i < value.length; i += 1) copy.push(deepClone(value[i]));
      return copy;
    }
    copy = {};
    for (key in value) {
      if (Object.prototype.hasOwnProperty.call(value, key)) copy[key] = deepClone(value[key]);
    }
    return copy;
  }

  function merge(target, patch) {
    var key;
    var value;
    if (!isObject(patch)) return patch;
    for (key in patch) {
      if (!Object.prototype.hasOwnProperty.call(patch, key)) continue;
      value = patch[key];
      if (isObject(value) && Object.prototype.toString.call(value) !== "[object Array]") {
        if (!isObject(target[key]) || Object.prototype.toString.call(target[key]) === "[object Array]") target[key] = {};
        merge(target[key], value);
      } else {
        target[key] = deepClone(value);
      }
    }
    return target;
  }

  function fallbackConfig() {
    return {
      activePresetId: "warm-paper",
      typography: { zhFont: "LXGW WenKai", enFont: "Georgia", headingFont: "Source Han Serif SC", fontScalePercent: 100, strokeWeight: 0.25, lineHeight: 1.85, paragraphSpacingEm: 0.9, firstLineIndentEm: 2.0 },
      layout: { columnMode: "single", columnLocked: false, autoSingleColumnWidthPx: 920, maxLineWidthEm: 36, marginTopPx: 28, marginBottomPx: 28, marginHorizontalPx: 48, columnGapPx: 48, wheelFlipDebounceMs: 280, edgeClickFlip: true, autoScrollSpeedPxPerSec: 0, autoFlipIntervalSec: 0, zenHideChrome: false, miniStatusBar: true, statusBarClock: true },
      theme: { mode: "preset", presetId: "warm-paper", cardBackground: "#F6F1E3", gutterBackground: "#EAE3D2", inkColor: "#26211C", paperGrainOpacity: 0.08, warmthOverlayOpacity: 0.05, invertDarkImages: true, harmonizeWeReadChrome: true },
      shell: { alwaysOnTop: false, bossKey: "Alt+Q", suspendAfterHiddenSec: 60, windowBounds: { x: 160, y: 90, width: 1280, height: 860, maximized: false }, lastReaderUrl: "https://weread.qq.com/" },
      presets: []
    };
  }

  function createStore(options) {
    options = options || {};
    var tokens = root.__WRR_TOKENS__ || {};
    var config = deepClone(options.config || tokens.defaultConfig || fallbackConfig());
    var state = {
      config: config,
      fonts: deepClone(options.fonts || []),
      shellState: deepClone(options.shellState || { alwaysOnTop: false, zenMode: false, maximized: false, suspended: false }),
      readerMeta: deepClone(options.readerMeta || { isReaderPage: false, chapterTitle: "", progressText: "", progressPercent: 0, effectiveColumnMode: "single", columnLocked: !!(config.layout && config.layout.columnLocked), autoScrolling: false, autoFlipping: false, nativeTocAvailable: false, nativeNotesAvailable: false })
    };
    var listeners = [];
    var bridgeConnected = false;
    var bridgeHandler = null;
    var mockMessages = [];
    var diagnostics = { engineResizeCount: 0, canvasRedrawCount: 0, anchorRestoreCount: 0 };

    if (!state.config.layout) state.config.layout = {};
    if (typeof state.config.layout.columnLocked !== "boolean") state.config.layout.columnLocked = false;
    state.readerMeta.columnLocked = !!state.config.layout.columnLocked;
    if (!state.readerMeta.effectiveColumnMode) state.readerMeta.effectiveColumnMode = state.config.layout.columnMode || "single";

    function snapshot() {
      return deepClone(state);
    }

    function emit(eventName, detail) {
      var current = snapshot();
      var copy = listeners.slice();
      var i;
      for (i = 0; i < copy.length; i += 1) copy[i](eventName, current, detail);
    }

    function subscribe(listener) {
      if (typeof listener !== "function") throw new TypeError("subscribe requires a function");
      listeners.push(listener);
      return function () {
        var index = listeners.indexOf(listener);
        if (index >= 0) listeners.splice(index, 1);
      };
    }

    function sendToHost(type, payload) {
      var envelope = { type: type, payload: payload || {} };
      if (options.mockBridge) {
        mockMessages.push(deepClone(envelope));
        if (typeof options.onSend === "function") options.onSend(deepClone(envelope));
        return envelope;
      }
      if (!root.chrome || !root.chrome.webview || typeof root.chrome.webview.postMessage !== "function") throw new Error("HostWebBridge is unavailable. WebView2 chrome.webview is required.");
      root.chrome.webview.postMessage(envelope);
      return envelope;
    }

    function dispatchHostMessage(message) {
      var data = message;
      var payload;
      if (typeof data === "string") data = JSON.parse(data);
      if (!data || typeof data.type !== "string") throw new Error("HostWebBridge message must contain a type.");
      payload = data.payload || {};
      if (data.type === "host:init") {
        if (payload.config) state.config = deepClone(payload.config);
        state.fonts = deepClone(payload.fonts || []);
        state.shellState = deepClone(payload.shellState || state.shellState);
        state.readerMeta.columnLocked = !!(state.config.layout && state.config.layout.columnLocked);
        emit("state:changed", { source: "host:init" });
        emit("fonts:changed", { source: "host:init" });
        emit("shell:changed", { source: "host:init" });
      } else if (data.type === "host:fontsUpdated") {
        state.fonts = deepClone(payload.fonts || []);
        emit("fonts:changed", payload);
      } else if (data.type === "host:shellState") {
        state.shellState = merge(state.shellState, payload);
        if (typeof payload.alwaysOnTop === "boolean" && state.config.shell) state.config.shell.alwaysOnTop = payload.alwaysOnTop;
        if (typeof payload.bossKey === "string" && payload.bossKey && state.config.shell) state.config.shell.bossKey = payload.bossKey;
        emit("shell:changed", payload);
      } else if (data.type === "host:command") {
        if (payload.command === "toggleToolbar" || payload.command === "openPanel" || payload.command === "closePanels") emit("command:" + payload.command, payload);
        else if (payload.command === "toggleZen" || payload.command === "navigateShelf") emit("command:" + payload.command, payload);
      } else if (data.type === "host:resumed") {
        emit("state:changed", payload);
      }
    }

    function connectBridge() {
      if (bridgeConnected) return true;
      if (options.mockBridge) {
        bridgeConnected = true;
        return true;
      }
      if (!root.chrome || !root.chrome.webview || typeof root.chrome.webview.addEventListener !== "function") throw new Error("HostWebBridge is unavailable. window.chrome.webview is required before connectBridge().");
      bridgeHandler = function (event) { dispatchHostMessage(event && event.data !== undefined ? event.data : event); };
      root.chrome.webview.addEventListener("message", bridgeHandler);
      bridgeConnected = true;
      return true;
    }

    function applyConfig(patch, optionsForCommit) {
      optionsForCommit = optionsForCommit || {};
      if (!patch || typeof patch !== "object") throw new TypeError("Configuration patch must be an object");
      merge(state.config, patch);
      if (state.config.layout && typeof state.config.layout.columnLocked === "boolean") state.readerMeta.columnLocked = state.config.layout.columnLocked;
      emit("state:changed", { reflow: !!optionsForCommit.reflow, reason: optionsForCommit.reason || "" });
      if (optionsForCommit.save !== false) sendToHost("config:save", { config: deepClone(state.config) });
    }

    function previewVisual(patch) {
      applyConfig(patch, { reflow: false, save: false });
    }

    function commitConfig(patch, commitOptions) {
      applyConfig(patch, { reflow: !!(commitOptions && commitOptions.reflow), save: !(commitOptions && commitOptions.save === false), reason: commitOptions && commitOptions.reason ? commitOptions.reason : "" });
    }

    function getThemePreset(themeId) {
      var preset = null;
      var i;
      if (typeof tokens.getThemePreset === "function") preset = tokens.getThemePreset(themeId);
      if (!preset && options.themePresets) {
        for (i = 0; i < options.themePresets.length; i += 1) if (options.themePresets[i].id === themeId) preset = options.themePresets[i];
      }
      return preset;
    }

    function applyThemePreset(themeId) {
      var preset = getThemePreset(themeId);
      if (!preset) throw new Error("Unknown theme preset: " + themeId);
      commitConfig({ activePresetId: themeId, theme: { mode: "preset", presetId: themeId, cardBackground: preset.cardBackground, gutterBackground: preset.gutterBackground, inkColor: preset.inkColor, paperGrainOpacity: preset.paperGrainOpacity, warmthOverlayOpacity: preset.warmthOverlayOpacity, invertDarkImages: preset.invertDarkImages, harmonizeWeReadChrome: !!(state.config.theme && state.config.theme.harmonizeWeReadChrome) } }, { reflow: false, save: true });
    }

    function findPreset(presetId) {
      var list = state.config.presets || [];
      var i;
      for (i = 0; i < list.length; i += 1) if (list[i].id === presetId) return list[i];
      return null;
    }

    function applyPreset(presetId) {
      var preset = findPreset(presetId);
      if (!preset) throw new Error("Unknown configuration preset: " + presetId);
      store.commitConfig({ activePresetId: presetId, typography: deepClone(preset.typography || {}), layout: deepClone(preset.layout || {}), theme: deepClone(preset.theme || {}) }, { reflow: true, save: true, reason: "applyPreset" });
    }

    function savePreset(name, overwriteId) {
      var trimmed = String(name || "").replace(/^\s+|\s+$/g, "");
      var list = deepClone(state.config.presets || []);
      createStore.presetSequence = (createStore.presetSequence || 0) + 1;
      var id = overwriteId || "preset-" + new Date().getTime() + "-" + createStore.presetSequence;
      var item = { id: id, name: trimmed, builtIn: false, typography: deepClone(state.config.typography), layout: deepClone(state.config.layout), theme: deepClone(state.config.theme) };
      var found = false;
      var i;
      if (!trimmed) throw new Error("Preset name is required.");
      for (i = 0; i < list.length; i += 1) {
        if (list[i].id === id) {
          if (list[i].builtIn && overwriteId) throw new Error("Built-in presets cannot be overwritten.");
          list[i] = item;
          found = true;
          break;
        }
      }
      if (!found) list.push(item);
      commitConfig({ activePresetId: id, presets: list }, { reflow: false, save: true });
      return id;
    }

    function deletePreset(presetId) {
      var list = state.config.presets || [];
      var next = [];
      var removed = false;
      var i;
      for (i = 0; i < list.length; i += 1) {
        if (list[i].id === presetId) {
          if (list[i].builtIn) throw new Error("Built-in presets cannot be deleted.");
          removed = true;
        } else next.push(deepClone(list[i]));
      }
      if (!removed) throw new Error("Unknown configuration preset: " + presetId);
      commitConfig({ activePresetId: state.config.activePresetId === presetId ? "" : state.config.activePresetId, presets: next }, { reflow: false, save: true });
    }

    function resetToOriginal() {
      var original = deepClone(options.originalConfig || tokens.defaultConfig || fallbackConfig());
      store.commitConfig({ activePresetId: original.activePresetId, typography: original.typography, layout: original.layout, theme: merge(original.theme || {}, { mode: "original" }) }, { reflow: true, save: true, reason: "resetToOriginal" });
    }

    function setReaderMeta(patch) {
      if (!patch || typeof patch !== "object") throw new TypeError("Reader metadata patch must be an object");
      merge(state.readerMeta, patch);
      emit("readerMeta:changed", patch);
    }

    function recordAnchorRestore() { diagnostics.anchorRestoreCount += 1; }
    function recordCanvasRedraw() { diagnostics.canvasRedrawCount += 1; }
    function registerHooks(hooks) {
      hooks = hooks || {};
      if (typeof hooks.triggerNativeToc === "function") store.triggerNativeToc = hooks.triggerNativeToc;
      if (typeof hooks.triggerNativeNotes === "function") store.triggerNativeNotes = hooks.triggerNativeNotes;
      if (typeof hooks.toggleAutoScroll === "function") store.toggleAutoScroll = hooks.toggleAutoScroll;
      if (typeof hooks.toggleAutoFlip === "function") store.toggleAutoFlip = hooks.toggleAutoFlip;
      if (typeof hooks.setColumnLock === "function") store.setColumnLock = hooks.setColumnLock;
    }

    function findNativeButton(kind) {
      var selectors = root.__WRR_SELECTORS__ || {};
      var candidates = selectors.native && selectors.native[kind];
      var i;
      var node;
      if (!root.document || !candidates) return null;
      candidates = Array.isArray(candidates) ? candidates : [candidates];
      for (i = 0; i < candidates.length; i += 1) {
        node = root.document.querySelector(candidates[i]);
        if (node) return node;
      }
      return null;
    }

    function triggerNative(kind, label) {
      var button = findNativeButton(kind);
      if (!button || typeof button.click !== "function") return { ok: false, reason: label + " button is unavailable." };
      button.click();
      return { ok: true };
    }

    var store = {
      getState: function () { return snapshot(); },
      subscribe: subscribe,
      sendToHost: sendToHost,
      connectBridge: connectBridge,
      dispatchHostMessage: dispatchHostMessage,
      patchConfig: function (patch) { applyConfig(patch, { reflow: false, save: false }); },
      previewVisual: previewVisual,
      commitConfig: commitConfig,
      applyThemePreset: applyThemePreset,
      applyPreset: applyPreset,
      savePreset: savePreset,
      deletePreset: deletePreset,
      resetToOriginal: resetToOriginal,
      triggerNativeToc: function () { return triggerNative("tocButton", "Table of contents"); },
      triggerNativeNotes: function () { return triggerNative("notesButton", "Notes"); },
      toggleAutoScroll: function () { state.readerMeta.autoScrolling = !state.readerMeta.autoScrolling; emit("readerMeta:changed"); },
      toggleAutoFlip: function () { state.readerMeta.autoFlipping = !state.readerMeta.autoFlipping; emit("readerMeta:changed"); },
      setColumnLock: function (locked) { commitConfig({ layout: { columnLocked: !!locked } }, { reflow: false, save: true }); },
      toggleAlwaysOnTop: function () { sendToHost("shell:action", { action: "toggleAlwaysOnTop" }); },
      toggleZenMode: function () { sendToHost("shell:action", { action: "toggleZen" }); },
      navigateShelf: function () { sendToHost("shell:action", { action: "navigateShelf" }); },
      setBossKey: function (hotkey) { sendToHost("shell:action", { action: "setBossKey", value: hotkey }); },
      requestFontsRefresh: function () { sendToHost("fonts:requestRefresh", {}); },
      getDiagnostics: function () { return deepClone(diagnostics); },
      recordEngineResize: function () { diagnostics.engineResizeCount += 1; },
      setReaderMeta: setReaderMeta,
      recordAnchorRestore: recordAnchorRestore,
      recordCanvasRedraw: recordCanvasRedraw,
      registerHooks: registerHooks,
      getMockMessages: function () { return deepClone(mockMessages); }
    };

    engine.createStore = createStore;
    return store;
  }

  engine.createStore = createStore;
  root.__WRR_ENGINE__ = engine;
})(typeof window !== "undefined" ? window : globalThis);
