(function (root) {
  "use strict";
  var engine = root.__WRR_ENGINE__ = root.__WRR_ENGINE__ || {};
  engine.createFlipViewportController = function (store, options) {
    options = options || {};
    var doc = root.document;
    var wheelTimer = null;
    var autoScrollFrame = null;
    var autoFlipTimer = null;
    var metaTimer = null;
    var autoScrollOn = false;
    var autoFlipOn = false;
    var resizeInternal = false;
    var hideStyle = null;
    var hideStylePending = false;
    var lastWidth = root.innerWidth || 0;
    var restoreToken = 0, columnToggleBusy = false, downX = 0, downY = 0, scrollMetaTimer = null, lastRequestedColumnMode = null;

    function state() { return store.getState(); }
    function config() { return state().config || {}; }
    function layout() { return config().layout || {}; }
    function selectors() { return root.__WRR_SELECTORS__ || {}; }
    function native() { return selectors().native || {}; }
    function q(selector) { return doc && selector ? doc.querySelector(selector) : null; }
    function visible(node) { if (!node) return false; var s = root.getComputedStyle ? root.getComputedStyle(node) : null; return !(s && (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) === 0)) && !!(node.offsetWidth || node.offsetHeight || node.getClientRects && node.getClientRects().length); }
    function clean(value) { return String(value == null ? "" : value).replace(/[\s\u200B-\u200D\uFEFF]+/g, ""); }
    function paragraphs() { var s = selectors(), list = []; if (!doc) return list; try { list = Array.prototype.slice.call(doc.querySelectorAll((s.paragraphs && s.paragraphs.render) || ".readerChapterContent .renderTargetContent p")); if (!list.length) list = Array.prototype.slice.call(doc.querySelectorAll((s.paragraphs && s.paragraphs.measurement) || ".readerChapterContent .preRenderContent p")); } catch (e) {} return list; }
    function ensureHideStyle() {
      if (!doc) return null;
      if (hideStyle && hideStyle.parentNode) return hideStyle;
      hideStyle = doc.getElementById("wrr-hide-native-controls") || doc.createElement("style");
      hideStyle.id = "wrr-hide-native-controls";
      var parent = doc.head || doc.documentElement;
      if (parent && !hideStyle.parentNode) parent.appendChild(hideStyle);
      return hideStyle;
    }
    function syncNativeVisibility() {
      var style = ensureHideStyle();
      if (!style || !style.parentNode) {
        if (!hideStylePending && doc && doc.addEventListener) {
          hideStylePending = true;
          doc.addEventListener("DOMContentLoaded", function () { hideStylePending = false; syncNativeVisibility(); }, { once: true });
        }
        return;
      }
      style.textContent = config().theme && config().theme.mode === "original" ? "" : ".readerControls{opacity:0 !important;pointer-events:none !important;}";
    }
    function findButton(kind) { var list = native()[kind] || []; var i, node; if (typeof list === "string") return q(list); for (i = 0; i < list.length; i += 1) { node = q(list[i]); if (node) return node; } return null; }
    function sendTrustedClick(button) {
      var rect = button.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      var controls = q(".readerControls");
      var oldButton = button.style.getPropertyValue("pointer-events"), oldButtonPri = button.style.getPropertyPriority("pointer-events");
      var oldControls = controls ? controls.style.getPropertyValue("pointer-events") : "", oldControlsPri = controls ? controls.style.getPropertyPriority("pointer-events") : "";
      if (controls) controls.style.setProperty("pointer-events", "auto", "important");
      button.style.setProperty("pointer-events", "auto", "important");
      store.sendToHost("shell:action", { action: "trustedClick", value: { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 } });
      root.setTimeout(function () {
        if (oldButton) button.style.setProperty("pointer-events", oldButton, oldButtonPri); else button.style.removeProperty("pointer-events");
        if (controls) { if (oldControls) controls.style.setProperty("pointer-events", oldControls, oldControlsPri); else controls.style.removeProperty("pointer-events"); }
      }, 180);
    }
    function trigger(kind, panelKey) {
      var button = findButton(kind);
      if (!button || typeof button.click !== "function") return { ok: false, reason: "button-not-found" };
      var wasVisible = visible(q(native()[panelKey] || ""));
      button.click();
      root.setTimeout(function () { if (visible(q(native()[panelKey] || "")) === wasVisible && root.chrome && root.chrome.webview) sendTrustedClick(button); }, 80);
      return { ok: true };
    }
    function nextPage(forward) { var button = q(forward ? (native().nextPage || ".renderTarget_pager_button_right") : (native().previousPage || ".renderTarget_pager_button:not(.renderTarget_pager_button_right)")); if (button && typeof button.click === "function") { button.click(); return true; } if (doc) { var ev = new root.KeyboardEvent("keydown", { key: forward ? "ArrowRight" : "ArrowLeft", code: forward ? "ArrowRight" : "ArrowLeft", bubbles: true }); doc.dispatchEvent(ev); return true; } return false; }
    function inUi(target) { while (target && target !== doc.body && target !== doc.documentElement) { if (target.id === "wrr-ui-root" || (target.matches && (target.matches(".readerCatalog") || target.matches(".readerNotePanel")))) return true; if (root.getComputedStyle && target.nodeType === 1) { var style = root.getComputedStyle(target); if (style && (style.overflowY === "auto" || style.overflowY === "scroll" || style.overflow === "auto" || style.overflow === "scroll") && target.scrollHeight > target.clientHeight + 2) return true; } target = target.parentNode; } return false; }
    function isDouble() { var l = layout(), effective = state().readerMeta.effectiveColumnMode; if (effective === "single" || effective === "double") return effective === "double"; return l.columnMode === "double" || !!q(".wr_horizontalReader"); }
    function onWheel(event) { if (!state().readerMeta.isReaderPage) return; if (inUi(event.target)) return; if (autoScrollOn) setAutoScroll(false); if (!isDouble()) return; if (wheelTimer) { event.preventDefault(); return; } nextPage(event.deltaY > 0); wheelTimer = root.setTimeout(function () { wheelTimer = null; }, Number(layout().wheelFlipDebounceMs || 280)); event.preventDefault(); }
    function onClick(event) { if (!state().readerMeta.isReaderPage) return; if (!layout().edgeClickFlip || !doc || inUi(event.target) || (event.target.closest && event.target.closest("button,a,input,textarea,select"))) return; if (Math.hypot(event.clientX-downX,event.clientY-downY)>6) return; if (visible(q(native().catalogPanel)) || visible(q(native().notesPanel))) return; if (root.getSelection && root.getSelection().toString().length) return; if (!isDouble()) return; var width=root.innerWidth||0; if(event.clientX<Math.max(48,width*0.12)){event.preventDefault();nextPage(false);}else if(event.clientX>width-Math.max(48,width*0.12)){event.preventDefault();nextPage(true);} }
    function setEffective(mode, userTriggered) { if(doc&&doc.documentElement)doc.documentElement.setAttribute("data-wrr-effective-column",mode); store.setReaderMeta({effectiveColumnMode:mode}); var target=mode==="double", actual=!!q(".wr_horizontalReader"),button=userTriggered?findButton("columnToggle"):null; if(userTriggered&&state().readerMeta.isReaderPage&&button&&target!==actual&&!columnToggleBusy){columnToggleBusy=true;try{button.click();}finally{root.setTimeout(function(){var next=findButton("columnToggle");columnToggleBusy=false;if(!!q(".wr_horizontalReader")!==target&&root.chrome&&root.chrome.webview&&next)sendTrustedClick(next);},80);}} }
    function onResize() { var width=root.innerWidth||0,changed=width!==lastWidth; lastWidth=width; if(resizeInternal||layout().columnMode!=="double"||layout().columnLocked||!changed)return; setEffective(width<Number(layout().autoSingleColumnWidthPx||920)?"single":"double",true); }
    function captureAnchor() { var list = paragraphs(), i, rect, p, anchor = { scrollY: root.scrollY || 0, scrollHeight: doc && doc.documentElement ? doc.documentElement.scrollHeight : 0, index: -1, text: "", topOffset: 0, canvasText: "" }; for (i = 0; i < list.length; i += 1) { p = list[i]; rect = p.getBoundingClientRect(); if (rect.height > 0 && rect.bottom > 8 && rect.top < (root.innerHeight || 0) - 8) { anchor.index = i; anchor.text = clean(p.textContent).slice(0, 24); anchor.topOffset = rect.top; break; } } if (options.canvasHook) { if (typeof options.canvasHook.getCurrentCanvasAnchorText === "function") anchor.canvasText = clean(options.canvasHook.getCurrentCanvasAnchorText()); } return anchor; }
    function waitFrame(done) { root.requestAnimationFrame(function(){root.setTimeout(done,50);}); }
    function isVisibleParagraph(el) { return visible(el) && el.getBoundingClientRect().height > 0; }
    function restoreAnchor(anchor) { var myToken=++restoreToken;if(!anchor||(!anchor.text&&!anchor.canvasText))return;waitFrame(function(){if(myToken!==restoreToken)return;var list=paragraphs(),i,p,text,found=false,steps=0,lastPage="",same=0;function scan(){var current=paragraphs(),j,ct="";for(j=0;j<current.length;j++){ct+=clean(current[j].textContent);if(isVisibleParagraph(current[j])&&anchor.text&&clean(current[j].textContent).indexOf(anchor.text)>=0){p=current[j];found=true;break;}}if(!found&&anchor.canvasText&&options.canvasHook&&options.canvasHook.getCurrentPageText)found=clean(options.canvasHook.getCurrentPageText()).indexOf(anchor.canvasText.slice(0,12))>=0;return ct||clean(options.canvasHook&&options.canvasHook.getCurrentPageText?options.canvasHook.getCurrentPageText():"");}for(i=0;i<list.length;i++){text=clean(list[i].textContent);if(isVisibleParagraph(list[i])&&anchor.text&&text.indexOf(anchor.text)>=0){p=list[i];found=true;break;}}if(!found&&anchor.canvasText&&options.canvasHook&&options.canvasHook.getCurrentPageText)found=clean(options.canvasHook.getCurrentPageText()).indexOf(anchor.canvasText.slice(0,12))>=0;function pageStep(){if(myToken!==restoreToken)return;if(found||steps>=40||same>=2){if(found&&p&&doc.documentElement.scrollHeight>(root.innerHeight||0)+20)root.scrollTo(0,Math.max(0,(root.scrollY||0)+p.getBoundingClientRect().top-anchor.topOffset));if(found)store.recordAnchorRestore();return;}steps++;var lastDraw=options.canvasHook&&options.canvasHook.getDrawCounter?options.canvasHook.getDrawCounter():0;nextPage(true);var start=Date.now();function ready(){if(myToken!==restoreToken)return;var nowDraw=options.canvasHook&&options.canvasHook.getDrawCounter?options.canvasHook.getDrawCounter():lastDraw;if(nowDraw!==lastDraw||Date.now()-start>=260){var sig=scan();if(sig===lastPage)same++;else{same=0;lastPage=sig;}pageStep();}else root.setTimeout(ready,20);}ready();}pageStep();}); }
    function updateMeta() { var s=selectors(),titleNode=q(".readerTopBar_title_chapter")||q(".readerTopBar_title"),progress=null,ps=s.progress||[],i,percent=0,text="";for(i=0;i<ps.length;i++){progress=q(ps[i]);if(progress)break;}text=progress?String(progress.textContent||"").trim():"";var chapter=titleNode?String(titleNode.textContent||"").trim():(doc?String(doc.title||""):""),scrollHeight=doc&&doc.documentElement?doc.documentElement.scrollHeight:0;if(!text&&scrollHeight>(root.innerHeight||0)){percent=Math.round(((root.scrollY||0)/(scrollHeight-(root.innerHeight||0)))*100);text=percent+"%";}else{var m=text.match(/(\d+(?:\.\d+)?)\s*%/);if(m)percent=Number(m[1]);}store.setReaderMeta({isReaderPage:!!q(".readerChapterContent"),chapterTitle:chapter,progressText:text,progressPercent:percent,nativeTocAvailable:!!findButton("tocButton"),nativeNotesAvailable:!!findButton("notesButton")});}
    function setAutoScroll(on) { if(autoScrollFrame){root.cancelAnimationFrame(autoScrollFrame);autoScrollFrame=null;} autoScrollOn=!!on;if(autoScrollOn&&Number(layout().autoScrollSpeedPxPerSec||0)<=0){autoScrollOn=false;return;}store.setReaderMeta({autoScrolling:autoScrollOn});if(autoScrollOn){var last=null,speed=Number(layout().autoScrollSpeedPxPerSec||0);function tick(now){if(!autoScrollOn)return;if(last!==null){var dy=speed*(now-last)/1000;if(root.scrollBy)root.scrollBy(0,dy);else if(doc.scrollingElement)doc.scrollingElement.scrollTop+=dy;}last=now;autoScrollFrame=root.requestAnimationFrame(tick);}autoScrollFrame=root.requestAnimationFrame(tick);}}
    function setAutoFlip(on) { autoFlipOn = !!on; if (autoFlipTimer) { root.clearInterval(autoFlipTimer); autoFlipTimer = null; } store.setReaderMeta({ autoFlipping: autoFlipOn }); if (autoFlipOn) autoFlipTimer = root.setInterval(function () { if (isDouble()) nextPage(true); }, Math.max(1, Number(layout().autoFlipIntervalSec || 1)) * 1000); }
    function toggleAutoScroll() { setAutoScroll(!autoScrollOn); }
    function toggleAutoFlip() { setAutoFlip(!autoFlipOn); }
    function setColumnLock(locked) { lastWidth=root.innerWidth||0;store.commitConfig({layout:{columnLocked:!!locked}},{reflow:false,save:true});setEffective(layout().columnMode==="double"&&!locked&&(root.innerWidth||0)<Number(layout().autoSingleColumnWidthPx||920)?"single":layout().columnMode||"single"); }
    function onKey(event) { var tag=event.target&&String(event.target.tagName||"").toLowerCase(),r=state().readerMeta;if(event.key===" "&&r.isReaderPage&&!isDouble()&&(autoScrollOn||Number(layout().autoScrollSpeedPxPerSec||0)>0)&&tag!=="input"&&tag!=="textarea"&&tag!=="select"&&tag!=="button"&&!(event.target&&event.target.isContentEditable)&&!inUi(event.target)){event.preventDefault();toggleAutoScroll();} }
    function start() { syncNativeVisibility(); var initialMode=q(".wr_horizontalReader")?"double":"single"; lastRequestedColumnMode=layout().columnMode; store.subscribe(function(ev){if(ev==="state:changed"){syncNativeVisibility(); var requested=layout().columnMode, changed=requested!==lastRequestedColumnMode; lastRequestedColumnMode=requested; setEffective(requested==="double"&&!layout().columnLocked&&(root.innerWidth||0)<Number(layout().autoSingleColumnWidthPx||920)?"single":requested||initialMode,changed);}}); setEffective(initialMode,false); if(root.addEventListener){root.addEventListener("wheel",onWheel,{passive:false});root.addEventListener("click",onClick,true);root.addEventListener("resize",onResize);root.addEventListener("keydown",onKey);root.addEventListener("mousedown",function(e){downX=e.clientX||0;downY=e.clientY||0;if(autoScrollOn)setAutoScroll(false);});root.addEventListener("scroll",function(){if(scrollMetaTimer)return;scrollMetaTimer=root.setTimeout(function(){scrollMetaTimer=null;updateMeta();},120);},{passive:true});}if(doc&&root.MutationObserver)new root.MutationObserver(function(){if(metaTimer)root.clearTimeout(metaTimer);metaTimer=root.setTimeout(updateMeta,80);}).observe(doc.documentElement||doc,{childList:true,subtree:true,characterData:true});updateMeta();}
    start();
    return { captureAnchor: captureAnchor, restoreAnchor: restoreAnchor, triggerNativeToc: function () { return trigger("tocButton", "catalogPanel"); }, triggerNativeNotes: function () { return trigger("notesButton", "notesPanel"); }, toggleAutoScroll: toggleAutoScroll, toggleAutoFlip: toggleAutoFlip, setColumnLock: setColumnLock, updateMeta: updateMeta, setAutoScroll: setAutoScroll, setAutoFlip: setAutoFlip };
  };
})(typeof window !== "undefined" ? window : globalThis);



