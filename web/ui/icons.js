/*
 * WeRead Reader — inline line icons.
 * One stroke system: viewBox 0 0 20 20, 1.5px stroke, round caps/joins, no fill, no emoji.
 * Mounts window.__WRR_UI__.icons: { <name>: "<svg…>", render(name, size), names }.
 */
(function (global) {
  "use strict";

  var UI = (global.__WRR_UI__ = global.__WRR_UI__ || {});

  var PATHS = {
    // Toolbar
    toc: '<path d="M7.5 5.5h9M7.5 10h9M7.5 14.5h9"/><path d="M3.75 5.5h.5M3.75 10h.5M3.75 14.5h.5"/>',
    notes: '<path d="M12.6 4.1a1.6 1.6 0 0 1 2.3 2.3l-7.3 7.3-3.1.8.8-3.1z"/><path d="M11.2 5.5l2.3 2.3"/><path d="M10 16.25h6"/>',
    layout: '<path d="M3.5 6h7M15.5 6h1M3.5 14h1M9.5 14h7"/><circle cx="13" cy="6" r="2"/><circle cx="7" cy="14" r="2"/>',
    font: '<path d="M3 15.5 7 4.5l4 11"/><path d="M4.5 11.5h5"/><circle cx="14.25" cy="12.75" r="2.5"/><path d="M16.75 10v5.5"/>',
    theme: '<path d="M10 3.5a6.5 6.5 0 1 0 0 13c.9 0 1.5-.6 1.5-1.4 0-.4-.15-.7-.4-1-.25-.3-.4-.6-.4-1 0-.8.6-1.4 1.4-1.4h1.6a2.8 2.8 0 0 0 2.8-2.8c0-3-2.9-5.4-6.5-5.4z"/><circle cx="6.75" cy="9.25" r=".6"/><circle cx="9" cy="6.5" r=".6"/><circle cx="12.5" cy="7" r=".6"/>',
    preset: '<path d="M10 3 17 6.75 10 10.5 3 6.75z"/><path d="M3 10.25 10 14l7-3.75"/><path d="M3 13.5 10 17.25l7-3.75"/>',
    pin: '<path d="M11.6 3.5l4.9 4.9-1.7.6-2.8 2.8.3 2.9-1.1 1.1-6.9-6.9 1.1-1.1 2.9.3L11 5.2z"/><path d="M7.7 12.3l-3.9 3.9"/>',
    fullscreen: '<path d="M4 8V4h4M12 4h4v4M16 12v4h-4M8 16H4v-4"/>',
    fullscreenExit: '<path d="M8 4v4H4M16 8h-4V4M12 16v-4h4M4 12h4v4"/>',
    toolbar: '<rect x="3.5" y="3.5" width="13" height="13" rx="1.5"/><path d="M12.5 3.5v13"/>',
    shelf: '<path d="M3 16.5h14"/><path d="M5 16.5v-11h2.5v11M9.25 16.5v-9h2.5v9"/><path d="M13 8.2l2.4-.6 2.1 8.6"/>',

    // Generic actions
    close: '<path d="M5.5 5.5l9 9M14.5 5.5l-9 9"/>',
    plus: '<path d="M10 4.5v11M4.5 10h11"/>',
    minus: '<path d="M4.5 10h11"/>',
    check: '<path d="M4.5 10.5l3.5 3.5 7.5-8"/>',
    chevronDown: '<path d="M6 8l4 4 4-4"/>',
    chevronUp: '<path d="M6 12l4-4 4 4"/>',
    chevronRight: '<path d="M8 6l4 4-4 4"/>',
    chevronLeft: '<path d="M12 6l-4 4 4 4"/>',
    search: '<circle cx="8.75" cy="8.75" r="4.75"/><path d="M12.25 12.25l4 4"/>',
    save: '<path d="M4 4.5a1 1 0 0 1 1-1h8l3 3v9a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z"/><path d="M7 3.5v3.5h5V3.5M6.5 16.5v-5h7v5"/>',
    trash: '<path d="M4 6h12M8 6V4.5h4V6M5.5 6l.8 10h7.4l.8-10"/><path d="M8.5 9v4.5M11.5 9v4.5"/>',
    refresh: '<path d="M15.5 10a5.5 5.5 0 1 1-1.6-3.9"/><path d="M16 3.5V7h-3.5"/>',
    reset: '<path d="M4 4.5V8h3.5"/><path d="M4.6 8A6 6 0 1 1 4 11"/>',
    edit: '<path d="M12.6 4.1a1.6 1.6 0 0 1 2.3 2.3l-8.2 8.2-3.2.9.9-3.2z"/>',
    info: '<circle cx="10" cy="10" r="6.5"/><path d="M10 9v4.5"/><path d="M10 6.5v.25"/>',
    clock: '<circle cx="10" cy="10" r="6.5"/><path d="M10 6.5V10l2.5 1.5"/>',
    keyboard: '<rect x="2.5" y="5" width="15" height="10" rx="1.5"/><path d="M5.5 8h.5M8.5 8h.5M11.5 8h.5M14.5 8h.5M6.5 12h7"/>',

    // Typography & layout diagrams
    fontSmaller: '<path d="M3 15l3.25-8.5L9.5 15"/><path d="M4.2 12h4.1"/><path d="M12.5 10.5h5"/>',
    fontLarger: '<path d="M2.5 16 6.75 4.5 11 16"/><path d="M4.1 12.25h5.3"/><path d="M12.5 10.5h5M15 8v5"/>',
    lineSpacing: '<path d="M8 5h9M8 10h9M8 15h9"/><path d="M4 3.5v13M2.5 5 4 3.5 5.5 5M2.5 15 4 16.5 5.5 15"/>',
    lineSpacingTight: '<path d="M4 5.5h12M4 8.5h12M4 11.5h12M4 14.5h8"/>',
    lineSpacingLoose: '<path d="M4 4.5h12M4 10h12M4 15.5h8"/>',
    paragraphSpacing: '<path d="M4 4h12M4 7h12M4 13h12M4 16h12"/><path d="M10 8.75v2.5"/>',
    indent: '<path d="M9 5h8M4 10h13M4 15h13"/><path d="M3.5 3.5 6 5l-2.5 1.5"/>',
    margins: '<rect x="3.5" y="3.5" width="13" height="13" rx="1.5"/><path d="M7 7h6v6H7z"/>',
    lineWidth: '<path d="M6 10h8"/><path d="M4 6v8M16 6v8"/><path d="M7.5 8.5 6 10l1.5 1.5M12.5 8.5 14 10l-1.5 1.5"/>',
    columnSingle: '<rect x="3.5" y="3.5" width="13" height="13" rx="1.5"/><path d="M7 7.5h6M7 10h6M7 12.5h6"/>',
    columnDouble: '<rect x="3.5" y="3.5" width="13" height="13" rx="1.5"/><path d="M10 3.5v13"/><path d="M5.75 7.5h2.5M5.75 10h2.5M5.75 12.5h2.5M11.75 7.5h2.5M11.75 10h2.5M11.75 12.5h2.5"/>',
    columnGap: '<path d="M3.5 4v12M16.5 4v12"/><path d="M7 10h6"/><path d="M8.5 8.5 7 10l1.5 1.5M11.5 8.5 13 10l-1.5 1.5"/>',
    lock: '<rect x="4.5" y="9" width="11" height="7.5" rx="1.5"/><path d="M7 9V6.5a3 3 0 0 1 6 0V9"/>',
    unlock: '<rect x="4.5" y="9" width="11" height="7.5" rx="1.5"/><path d="M7 9V6.5a3 3 0 0 1 5.8-1.1"/>',
    autoScroll: '<path d="M6.5 4h7M6.5 7h7"/><path d="M10 9.5v7M7 13.5l3 3 3-3"/>',
    autoFlip: '<circle cx="10" cy="11" r="5.5"/><path d="M10 8v3l2 1.5M8 3h4"/>',
    wheel: '<rect x="6" y="3" width="8" height="14" rx="4"/><path d="M10 6v2.5"/>',
    pointerClick: '<path d="M7 3.5v2M3.5 7h2M4.5 4.5 6 6"/><path d="M8.5 8.5l7 2.5-3 1.2-1.2 3z"/>',
    statusBar: '<rect x="3.5" y="3.5" width="13" height="13" rx="1.5"/><path d="M3.5 13h13M6 15h3M13 15h1"/>',

    // Paper & color
    paperGrain: '<rect x="3.5" y="3.5" width="13" height="13" rx="1.5"/><path d="M7 7h.25M11 6.5h.25M13.5 9h.25M8.5 10.5h.25M6.5 13.5h.25M11.5 12.5h.25"/>',
    warmth: '<circle cx="10" cy="10" r="3"/><path d="M10 3v1.5M10 15.5V17M3 10h1.5M15.5 10H17M5.05 5.05l1.06 1.06M13.89 13.89l1.06 1.06M5.05 14.95l1.06-1.06M13.89 6.11l1.06-1.06"/>',
    invertImage: '<rect x="3.5" y="4" width="13" height="12" rx="1.5"/><path d="M10 4v12"/><path d="M5.5 13l2.25-3 2.25 3M12.5 8.5h2"/>',
    colorPick: '<path d="M13.4 3.9a1.9 1.9 0 0 1 2.7 2.7l-1.6 1.6-2.7-2.7z"/><path d="M11.8 5.5l2.7 2.7-6.8 6.8H5v-2.7z"/>',

    // Caption buttons (prototype titlebar)
    winMinimize: '<path d="M5 10h10"/>',
    winMaximize: '<rect x="5" y="5" width="10" height="10" rx="1"/>',
    winRestore: '<rect x="5" y="7" width="8" height="8" rx="1"/><path d="M7 7V6a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1h-1"/>'
  };

  function render(name, size) {
    var body = PATHS[name];
    if (!body) throw new Error("[WRR icons] unknown icon: " + name);
    var s = size || 20;
    return (
      '<svg class="wrr-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" width="' + s + '" height="' + s +
      '" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"' +
      ' aria-hidden="true" focusable="false">' + body + "</svg>"
    );
  }

  var icons = {};
  Object.keys(PATHS).forEach(function (name) {
    icons[name] = render(name, 20);
  });
  icons.render = render;
  icons.names = Object.keys(PATHS);

  UI.icons = Object.freeze(icons);
})(window);
