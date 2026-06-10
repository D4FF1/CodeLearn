/* ==========================================================================
   CodeLearn — Interactive Code Playground
   Enhances every .code-block on a lesson page with Run / Edit / Reset.
   - HTML / CSS  -> rendered in a sandboxed <iframe> preview
   - JS          -> executed in a sandboxed <iframe>, console output captured
   - everything else (Terminal, SQL, configs, React/JSX, Vue, ...) -> the Run
     button is disabled with an explanatory tooltip, but the code stays
     editable and copyable.
   It also makes the accordion height self-adjusting so long lessons and the
   preview panel are never clipped/overlapping.
   ========================================================================== */
(function () {
  "use strict";

  if (window.__codelabInit) return;
  window.__codelabInit = true;

  /* ---- console message routing (sandboxed iframes -> output panels) ---- */
  var consoleChannels = Object.create(null);
  var tokenSeq = 0;

  window.addEventListener("message", function (e) {
    var d = e.data;
    if (!d || d.__codelab !== true || !d.token) return;
    var ch = consoleChannels[d.token];
    if (!ch) return;

    if (d.done) {
      ch.done = true;
      /* small grace period so async output (setTimeout/fetch) can still arrive */
      setTimeout(function () {
        removePlaceholder(ch);
        if (ch.count === 0 && !ch.emptyShown) {
          ch.emptyShown = true;
          appendConsoleLine(ch.pre, "log", "// selesai \u2014 tidak ada output console.");
        }
        refreshLessonHeight(ch.pre);
      }, 600);
      return;
    }

    removePlaceholder(ch);
    ch.count++;
    appendConsoleLine(ch.pre, d.level, d.text);
    refreshLessonHeight(ch.pre);
  });

  function removePlaceholder(ch) {
    if (ch.placeholder && ch.placeholder.parentNode) {
      ch.placeholder.parentNode.removeChild(ch.placeholder);
    }
    ch.placeholder = null;
  }

  function appendConsoleLine(consoleEl, level, text) {
    var line = document.createElement("span");
    line.className = "cl-line";
    if (level === "error") line.classList.add("cl-error");
    else if (level === "warn") line.classList.add("cl-warn");
    else if (level === "info") line.classList.add("cl-info");
    line.textContent = text;
    consoleEl.appendChild(line);
    consoleEl.scrollTop = consoleEl.scrollHeight;
  }

  /* ---- helpers --------------------------------------------------------- */
  function detectMode(rawLang) {
    var l = (rawLang || "").toLowerCase();
    if (/jsx|react|vue|tsx|typescript/.test(l)) return "unsupported";
    if (/html/.test(l)) return "html";
    if (/css/.test(l)) return "css";
    if (/^js\b/.test(l) || /\bjavascript\b/.test(l) || /\.js\b/.test(l)) return "js";
    return "unsupported";
  }

  function refreshLessonHeight(node) {
    var body = node.closest ? node.closest(".lesson-body") : null;
    if (!body) return;
    var card = body.closest(".lesson-card");
    if (card && card.classList.contains("open")) {
      body.style.maxHeight = body.scrollHeight + "px";
    }
  }

  var DEMO_MARKUP =
    '<h1>Judul Contoh</h1>' +
    '<p>Paragraf contoh untuk melihat efek CSS. <a href="#">sebuah tautan</a></p>' +
    '<button>Tombol</button>' +
    '<div class="box card container item">.box / .card / .container</div>' +
    '<ul><li>Item satu</li><li>Item dua</li></ul>';

  function buildPreviewDoc(mode, code) {
    if (mode === "html") return code;
    if (mode === "css") {
      return (
        "<!doctype html><html><head><meta charset='utf-8'><style>" +
        "body{font-family:system-ui,Arial,sans-serif;margin:16px;color:#111}" +
        "</style><style>" + code + "</style></head><body>" + DEMO_MARKUP + "</body></html>"
      );
    }
    return "";
  }

  function buildJsDoc(code, token) {
    var runner =
      "(function(){var T=" + JSON.stringify(token) + ";" +
      "function ser(v){try{if(typeof v==='string')return v;" +
      "if(v instanceof Error)return v.name+': '+v.message;" +
      "return JSON.stringify(v,null,0)}catch(e){return String(v)}}" +
      "function send(level,args){parent.postMessage({__codelab:true,token:T,level:level," +
      "text:Array.prototype.map.call(args,ser).join(' ')},'*');}" +
      "['log','info','warn','error','debug'].forEach(function(m){var o=console[m]?console[m].bind(console):function(){};" +
      "console[m]=function(){send(m==='debug'?'log':m,arguments);o.apply(console,arguments);};});" +
      "window.onerror=function(msg,src,line){send('error',[msg+(line?(' (baris '+line+')'):'')]);return true;};" +
      "window.addEventListener('unhandledrejection',function(ev){send('error',['Unhandled promise: '+ev.reason]);});" +
      "try{\n" + code + "\n}catch(e){send('error',[e.name+': '+e.message]);}" +
      "parent.postMessage({__codelab:true,token:T,done:true},'*');" +
      "})();";
    return "<!doctype html><html><head><meta charset='utf-8'></head><body><script>" +
      runner + "<\/script></body></html>";
  }

  /* ---- enhance a single code block ------------------------------------- */
  function enhance(block) {
    if (block.__codelabReady) return;
    block.__codelabReady = true;

    var header = block.querySelector(".code-header");
    var content = block.querySelector(".code-content");
    var codeEl = content ? content.querySelector("code, pre") : null;
    if (!header || !content || !codeEl) return;

    var langEl = header.querySelector(".code-lang");
    var mode = detectMode(langEl ? langEl.textContent : "");
    var originalCode = codeEl.textContent;

    /* editor (hidden until "Edit") */
    var editor = document.createElement("textarea");
    editor.className = "code-editor";
    editor.spellcheck = false;
    editor.value = originalCode;
    content.parentNode.insertBefore(editor, content.nextSibling);

    /* output panel */
    var output = document.createElement("div");
    output.className = "code-output";
    output.innerHTML =
      '<div class="code-output-head"><span class="code-output-title">Output</span>' +
      '<button type="button" class="code-output-close" aria-label="Tutup output">&times;</button></div>' +
      '<div class="code-output-body"></div>';
    block.appendChild(output);
    var outputBody = output.querySelector(".code-output-body");
    output.querySelector(".code-output-close").addEventListener("click", function () {
      output.classList.remove("is-open");
      refreshLessonHeight(output);
    });

    /* buttons */
    var actions = document.createElement("span");
    actions.className = "code-actions";

    var runBtn = document.createElement("button");
    runBtn.type = "button";
    runBtn.className = "code-btn code-run";
    runBtn.textContent = "Jalankan";

    var editBtn = document.createElement("button");
    editBtn.type = "button";
    editBtn.className = "code-btn code-edit";
    editBtn.textContent = "Edit";

    var resetBtn = document.createElement("button");
    resetBtn.type = "button";
    resetBtn.className = "code-btn code-reset";
    resetBtn.textContent = "Reset";

    if (mode === "unsupported") {
      runBtn.disabled = true;
      runBtn.title = "Contoh ini tidak bisa dijalankan langsung di browser (mis. Terminal, SQL, Node.js, React/JSX). Anda tetap bisa Edit & Salin.";
    } else {
      runBtn.title = "Jalankan kode ini";
    }

    actions.appendChild(runBtn);
    actions.appendChild(editBtn);
    actions.appendChild(resetBtn);

    /* keep the existing "Salin" button, append our actions next to it */
    var copyBtn = header.querySelector(".code-copy");
    if (copyBtn) {
      actions.appendChild(copyBtn);
    }
    header.appendChild(actions);

    /* ---- behaviours ---- */
    editBtn.addEventListener("click", function () {
      var editing = block.classList.toggle("is-editing");
      editBtn.textContent = editing ? "Selesai" : "Edit";
      if (editing) {
        editor.style.height = Math.max(160, editor.scrollHeight) + "px";
        editor.focus();
      }
      refreshLessonHeight(block);
    });

    resetBtn.addEventListener("click", function () {
      editor.value = originalCode;
      output.classList.remove("is-open");
      outputBody.innerHTML = "";
      if (block.classList.contains("is-editing")) {
        editor.style.height = Math.max(160, editor.scrollHeight) + "px";
      }
      refreshLessonHeight(block);
    });

    runBtn.addEventListener("click", function () {
      if (mode === "unsupported") return;
      var code = editor.value;
      output.classList.add("is-open");
      outputBody.innerHTML = "";

      if (mode === "js") {
        var token = "clt_" + (++tokenSeq);
        var pre = document.createElement("pre");
        pre.className = "code-console";
        var placeholder = document.createElement("span");
        placeholder.className = "cl-line cl-muted";
        placeholder.textContent = "// menjalankan… (output console di bawah)";
        pre.appendChild(placeholder);
        outputBody.appendChild(pre);
        consoleChannels[token] = { pre: pre, placeholder: placeholder, count: 0 };

        var jframe = document.createElement("iframe");
        jframe.setAttribute("sandbox", "allow-scripts allow-modals");
        jframe.style.display = "none";
        outputBody.appendChild(jframe);
        jframe.srcdoc = buildJsDoc(code, token);
      } else {
        var frame = document.createElement("iframe");
        frame.setAttribute("sandbox", "allow-scripts allow-modals allow-forms allow-popups");
        frame.setAttribute("title", "Preview");
        frame.srcdoc = buildPreviewDoc(mode, code);
        outputBody.appendChild(frame);
      }
      refreshLessonHeight(output);
    });
  }

  /* ---- "Coba Sendiri" multi-file playground (.try-container) ----------- */
  function initTryContainer(container) {
    if (container.dataset.clTry) return;
    container.dataset.clTry = "1";

    var tabs = container.querySelectorAll(".try-tab");
    var wraps = container.querySelectorAll(".try-editor-wrap");
    tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        tabs.forEach(function (t) { t.classList.remove("active"); });
        wraps.forEach(function (w) { w.classList.remove("active"); });
        tab.classList.add("active");
        var w = container.querySelector(".try-editor-wrap[data-lang='" + tab.dataset.lang + "']");
        if (w) w.classList.add("active");
      });
    });

    var ta = function (lang) {
      return container.querySelector(".try-editor-wrap[data-lang='" + lang + "'] textarea");
    };
    var def = { html: ta("html") && ta("html").value, css: ta("css") && ta("css").value, js: ta("js") && ta("js").value };
    var iframe = container.querySelector("iframe");

    var run = function () {
      if (!iframe) return;
      var html = ta("html") ? ta("html").value : "";
      var css = ta("css") ? ta("css").value : "";
      var js = ta("js") ? ta("js").value : "";
      var doc = iframe.contentDocument || (iframe.contentWindow && iframe.contentWindow.document);
      if (!doc) return;
      doc.open();
      doc.write(
        "<!DOCTYPE html><html><head><meta charset='UTF-8'><style>" + css +
        "</style></head><body>" + html + "<scr" + "ipt>try{" + js +
        "}catch(e){document.body.insertAdjacentHTML('beforeend','<pre style=\"color:#c00\">'+e+'</pre>');}<\/scr" + "ipt></body></html>"
      );
      doc.close();
      refreshLessonHeight(container);
    };

    var runBtn = container.querySelector(".try-run");
    var resetBtn = container.querySelector(".try-reset");
    if (runBtn) runBtn.addEventListener("click", run);
    if (resetBtn) {
      resetBtn.addEventListener("click", function () {
        if (ta("html")) ta("html").value = def.html || "";
        if (ta("css")) ta("css").value = def.css || "";
        if (ta("js")) ta("js").value = def.js || "";
        run();
      });
    }
    run();
  }

  function setupTrySections() {
    document.querySelectorAll(".try-container").forEach(initTryContainer);
    document.querySelectorAll(".try-btn").forEach(function (btn) {
      btn.addEventListener("click", function () {
        // the inline onclick toggles .open; recalc height after that runs
        setTimeout(function () { refreshLessonHeight(btn); }, 0);
        setTimeout(function () { refreshLessonHeight(btn); }, 350);
      });
    });
  }

  /* ---- accordion: self-adjusting height (no clipping/overlap) ---------- */
  function setupAccordion() {
    document.querySelectorAll(".lesson-card").forEach(function (card) {
      var body = card.querySelector(".lesson-body");
      if (!body) return;
      var sync = function () {
        body.style.maxHeight = card.classList.contains("open")
          ? body.scrollHeight + "px"
          : "0px";
      };
      new MutationObserver(sync).observe(card, {
        attributes: true,
        attributeFilter: ["class"]
      });
      if (card.classList.contains("open")) {
        requestAnimationFrame(sync);
        setTimeout(sync, 400);
      }
    });
  }

  function init() {
    document.querySelectorAll(".code-block").forEach(enhance);
    setupTrySections();
    setupAccordion();
    // recalc once everything (fonts/images) settled
    window.addEventListener("load", function () {
      document.querySelectorAll(".lesson-card.open .lesson-body").forEach(function (b) {
        b.style.maxHeight = b.scrollHeight + "px";
      });
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
