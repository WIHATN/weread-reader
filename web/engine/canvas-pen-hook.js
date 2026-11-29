(function (root) {
  "use strict";
  var engine = root.__WRR_ENGINE__ = root.__WRR_ENGINE__ || {};
  engine.installCanvasPenHook = function (getConfig, onDraw) {
    if (engine.__canvasPenHookInstalled) return engine.__canvasPenHookApi;
    var proto = root.CanvasRenderingContext2D && root.CanvasRenderingContext2D.prototype;
    if (!proto) return null;
    var originalFont = Object.getOwnPropertyDescriptor(proto, "font"), fillText = proto.fillText, strokeText = proto.strokeText, clearRect = proto.clearRect;
    var anchor = "", pageText = "", drawCounter = 0;
    function cfg() { return getConfig ? (getConfig() || {}) : {}; }
    function clean(value) { return String(value == null ? "" : value).replace(/[\s\u200B-\u200D\uFEFF]+/g, ""); }
    function escFont(value) { return String(value == null ? "" : value).replace(/\\/g, "\\\\").replace(/'/g, "\\'"); }
    function parseHexLum(hex) {
      var s=String(hex||"").trim().toLowerCase(),h,r,g,b;
      if(!/^#[0-9a-f]{3,8}$/.test(s))return 0;
      h=s.length===4?s.replace(/([0-9a-f])/g,"$1$1"):s;
      r=parseInt(h.substr(1,2),16);g=parseInt(h.substr(3,2),16);b=parseInt(h.substr(5,2),16);
      return (0.2126*r+0.7152*g+0.0722*b)/255;
    }
    function inkColor(value) {
      if (typeof value !== "string") return false;
      var s=value.trim().toLowerCase().replace(/\s/g,""), r,g,b,m,h;
      if (/^rgba\(/.test(s)) { m=s.match(/^rgba\((\d+(?:\.\d+)?),(\d+(?:\.\d+)?),(\d+(?:\.\d+)?),(\d*\.?\d+)\)$/); if(!m||+m[4]<0.85)return false; r=+m[1];g=+m[2];b=+m[3]; }
      else if (/^rgb\(/.test(s)) { m=s.match(/^rgb\((\d+(?:\.\d+)?),(\d+(?:\.\d+)?),(\d+(?:\.\d+)?)\)$/); if(!m)return false; r=+m[1];g=+m[2];b=+m[3]; }
      else if (/^#[0-9a-f]{3,8}$/.test(s)) { h=s.length===4?s.replace(/([0-9a-f])/g,"$1$1"):s; r=parseInt(h.substr(1,2),16);g=parseInt(h.substr(3,2),16);b=parseInt(h.substr(5,2),16); if(h.length===9&&parseInt(h.substr(7,2),16)/255<0.85)return false; }
      else return false;
      if(Math.max(r,g,b)-Math.min(r,g,b)>=55)return false;
      var lum=(0.2126*r+0.7152*g+0.0722*b)/255, theme=cfg().theme||{}, ink=String(theme.inkColor||"").toLowerCase().replace(/\s/g,""), inkLum=parseHexLum(ink);
      if(inkLum<=0.5)return lum<0.40||(lum>0.62&&lum<0.95);
      return lum<0.40||lum>0.62;
    }
    function fontStack(font) {
      var c=cfg(),t=c.typography||{};
      if((c.theme||{}).mode==="original")return font;
      if(!t.zhFont&&!t.enFont&&!t.headingFont)return font;
      var m=String(font||"").trim().match(/^(.*?)\b([0-9.]+)(px|pt|em|rem)(?:\s*\/\s*(\S+))?\s+(.+)$/i); if(!m)return font;
      var prefix=m[1].trim(),size=parseFloat(m[2]),unit=m[3],lineHeightPart=m[4]?"/"+m[4]:"",family=m[5],parts=[];
      if((size>=22||family.indexOf("__WRR_HEADING__")>=0)&&t.headingFont)parts.push("'__WRR_HEADING__'","'"+escFont(t.headingFont)+"'"); if(t.enFont)parts.push("'__WRR_EN__'"); if(t.zhFont)parts.push("'__WRR_ZH__'");
      if(t.zhFont)parts.push("'"+escFont(t.zhFont)+"'"); if(t.enFont)parts.push("'"+escFont(t.enFont)+"'"); parts.push(family,"Microsoft YaHei","Segoe UI","sans-serif");
      return (prefix?prefix+" ":"")+size+unit+lineHeightPart+" "+parts.join(", ");
    }
    if(originalFont)Object.defineProperty(proto,"font",{configurable:true,get:originalFont.get,set:function(v){originalFont.set.call(this,fontStack(v));}});
    function paint(method,self,args){
      var c=cfg(),theme=c.theme||{},t=c.typography||{},text=clean(args[0]); if(text){if(anchor.length<32)anchor=(anchor+text).slice(0,32);pageText=(pageText+text).slice(0,2000);}
      if(theme.mode==="original"){method.apply(self,args);drawCounter++;if(typeof onDraw==="function")onDraw();return;}
      var raw=self.fillStyle,active=theme.inkColor,replace=active&&inkColor(raw)&&!/^(none|transparent)$/i.test(active),weight=Number(t.strokeWeight||0);
      if(!replace&&weight<=0){method.apply(self,args);drawCounter++;if(typeof onDraw==="function")onDraw();return;}
      self.save(); try{if(replace)self.fillStyle=active;if(weight>0&&replace&&strokeText){var sizeMatch=String(self.font||"").match(/\b([0-9.]+)(?:px|pt|em|rem)\b/i),size=sizeMatch?parseFloat(sizeMatch[1]):16;self.lineWidth=Math.max(0.1,size*weight*0.035);self.lineJoin="round";self.strokeStyle=active;strokeText.apply(self,args);}method.apply(self,args);}finally{self.restore();}
      drawCounter++;if(typeof onDraw==="function")onDraw();
    }
    proto.fillText=function(){paint(fillText,this,arguments);};
    proto.clearRect=function(x,y,w,h){if(this.canvas&&Math.abs(w)>=this.canvas.width*0.5&&Math.abs(h)>=this.canvas.height*0.5){anchor="";pageText="";}return clearRect.apply(this,arguments);};
    engine.__canvasPenHookInstalled=true; engine.__canvasPenHookApi={getCurrentCanvasAnchorText:function(){return anchor;},getCurrentPageText:function(){return pageText;},getDrawCounter:function(){return drawCounter;}}; return engine.__canvasPenHookApi;
  };
})(typeof window!=="undefined"?window:globalThis);
