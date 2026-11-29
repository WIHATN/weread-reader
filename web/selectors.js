(function (root) {
  "use strict";
  var selectors = {
    chapter: ".readerChapterContent",
    paragraphs: { measurement: ".readerChapterContent .preRenderContent p", render: ".readerChapterContent .renderTargetContent p" },
    containers: { measurement: ".readerChapterContent .preRenderContent", render: ".readerChapterContent .renderTargetContent", canvas: ".wr_canvasContainer canvas", canvasContainer: ".wr_canvasContainer" },
    surfaces: ["body", ".wr_horizontalReader", ".wr_horizontalReader_app_content", ".readerChapterContent", ".app_content.app_content_in_reader", ".readerTopBar", ".renderTargetContainer"],
    native: { rightToolbar: ".readerControls", toolbarItem: ".readerControls_item", tocButton: ".readerControls_item.catalog", catalogPanel: ".readerCatalog", notesButton: ".readerControls_item.wr_note", notesPanel: ".readerNotePanel", columnToggle: [".readerControls_item.isHorizontalReader", ".readerControls_item.isNormalReader"], nextPage: ".renderTarget_pager_button_right", previousPage: ".renderTarget_pager_button:not(.renderTarget_pager_button_right)" },
    progress: [".readerFooter_progress", ".readerTopBar_progress", ".readerProgress"],
    harmonize: { bars: [".readerTopBar"], panels: [".readerCatalog", ".readerNotePanel"], menus: [".readerControls"], promos: [] }
  };
  selectors.measurementParagraph = selectors.paragraphs.measurement;
  selectors.renderParagraph = selectors.paragraphs.render;
  selectors.preRenderContainer = selectors.containers.measurement;
  selectors.canvasContainer = selectors.containers.canvas;
  function freeze(value) { var key; if (!value || typeof value !== "object" || Object.isFrozen(value)) return value; for (key in value) if (Object.prototype.hasOwnProperty.call(value, key)) freeze(value[key]); return Object.freeze(value); }
  root.__WRR_SELECTORS__ = freeze(selectors);
})(typeof window !== "undefined" ? window : globalThis);
