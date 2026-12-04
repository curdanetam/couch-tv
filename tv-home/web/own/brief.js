(function (root) {
  "use strict";

  var AMBER = "#ffd9a8";
  var INK = "#ffffff";
  var SUB = "rgba(255,255,255,0.8)";
  var DASH = "–";
  var HUG_MIN = 280;
  var SPARKLE = "M11.017 2.814a1 1 0 0 1 1.966 0l1.051 5.558a2 2 0 0 0 1.594 1.594l5.558 1.051a1 1 0 0 1 0 1.966l-5.558 1.051a2 2 0 0 0-1.594 1.594l-1.051 5.558a1 1 0 0 1-1.966 0l-1.051-5.558a2 2 0 0 0-1.594-1.594l-5.558-1.051a1 1 0 0 1 0-1.966l5.558-1.051a2 2 0 0 0 1.594-1.594zM20 2v4m2-2h-4";
  var NS = "http://www.w3.org/2000/svg";

  function el(tag, css, text) {
    var n = document.createElement(tag);
    if (css) n.style.cssText = css;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function sparkle(size, colour) {
    var s = document.createElementNS(NS, "svg");
    s.setAttribute("viewBox", "0 0 24 24");
    s.style.cssText = "width:" + size + "px;height:" + size + "px;flex:none";
    var p = document.createElementNS(NS, "path");
    p.setAttribute("d", SPARKLE);
    p.setAttribute("fill", "none");
    p.setAttribute("stroke", colour);
    p.setAttribute("stroke-width", "2");
    p.setAttribute("stroke-linecap", "round");
    p.setAttribute("stroke-linejoin", "round");
    s.appendChild(p);
    return s;
  }

  function viewOf(env) {
    if (env.demo) {
      var s = root.CouchDay.sample();
      return { evening: false, label: "Today", summary: s.summary, todos: s.todos, missing: false, edition: "morning" };
    }
    return root.CouchDay.view();
  }

  function head(v) {
    var top = el("div", "display:flex;justify-content:space-between;align-items:center;flex:none");
    var mark = el("div", "display:flex;align-items:center;gap:12px");
    mark.appendChild(sparkle(30, AMBER));
    mark.appendChild(el("span", "color:" + AMBER + ";font-size:26px;line-height:34px;font-weight:700", "Muse"));
    top.appendChild(mark);
    if (v.evening) top.appendChild(el("span", "color:" + SUB + ";font-size:24px;font-weight:500", v.label));
    return top;
  }

  function todoRows(todos) {
    var wrap = el("div", "display:flex;flex-direction:column;flex:none");
    todos.forEach(function (t, i) {
      var small = i >= 3, size = small ? 25 : 27;
      var row = el("div", "display:flex;align-items:center;gap:16px;white-space:nowrap;font-weight:500;font-size:" + size + "px;line-height:" + (small ? 38 : 42) + "px");
      row.className = "cd-brief-row";
      row.appendChild(el("span", "color:" + SUB + ";flex:none;width:22px;text-align:center", DASH));
      row.appendChild(el("span", "color:" + INK + ";min-width:0;overflow:hidden;text-overflow:ellipsis", t.text));
      wrap.appendChild(row);
    });
    return wrap;
  }

  function overflows(node) {
    var last = node.lastElementChild;
    if (!last) return false;
    var pad = parseFloat(getComputedStyle(node).paddingBottom) || 0;
    return last.getBoundingClientRect().bottom > node.getBoundingClientRect().bottom - pad + 1;
  }

  function fit(node, summary) {
    var size = 28;
    while (overflows(node) && size > 23) {
      size -= 1;
      summary.style.fontSize = size + "px";
      summary.style.lineHeight = Math.round(size * 1.36) + "px";
    }
    var rows = [].slice.call(node.querySelectorAll(".cd-brief-row"));
    var lh = 42;
    while (overflows(node) && lh > 32) {
      lh -= 2;
      rows.forEach(function (r) { r.style.lineHeight = lh + "px"; });
    }
    if (!overflows(node)) return;
    var line = parseFloat(summary.style.lineHeight) || 38;
    var spare = node.getBoundingClientRect().bottom - (parseFloat(getComputedStyle(node).paddingBottom) || 0) - node.lastElementChild.getBoundingClientRect().bottom;
    var lines = Math.max(3, Math.floor((summary.getBoundingClientRect().height + spare) / line));
    summary.style.cssText += ";display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:" + lines + ";overflow:hidden;max-height:" + lines * line + "px";
    var more = null, hidden = 0;
    while (overflows(node) && rows.length) {
      var gone = rows.pop();
      gone.parentNode.removeChild(gone);
      hidden += 1;
      if (!more) {
        more = el("div", "color:" + SUB + ";font-size:24px;line-height:" + lh + "px;font-weight:500;padding-left:38px");
        node.lastElementChild.appendChild(more);
      }
      more.textContent = "+" + hidden + " more";
    }
  }

  function render(root_, o, b, env) {
    var CD = root.CouchDay, v = viewOf(env);
    root_.style.padding = "0";
    root_.style.height = b.h + "px";
    var node = CD.mount(root_, "cd-brief");
    node.style.cssText = "box-sizing:border-box;width:100%;height:100%;padding:26px 32px 24px;display:flex;flex-direction:column;overflow:hidden;text-align:left";
    node.appendChild(head(v));
    var missing = v.missing === true;
    var quiet = missing || v.summary === CD.NO_BRIEF;
    var summary = el("div", "color:" + (quiet ? SUB : INK) + ";font-size:28px;line-height:38px;font-weight:450;margin-top:10px;flex:none", v.summary);
    node.appendChild(summary);
    node.appendChild(el("div", "height:1.5px;background:rgba(255,255,255,0.14);margin:20px 0 14px;flex:none"));
    var todos = missing ? [] : v.todos;
    var count = el("div", "display:flex;justify-content:space-between;align-items:baseline;flex:none;margin-bottom:2px;font-size:24px;line-height:30px;font-weight:500;color:" + SUB);
    count.appendChild(el("span", "", "To-dos"));
    count.appendChild(el("span", "", missing ? "" : String(todos.length)));
    node.appendChild(count);
    if (!todos.length) node.appendChild(el("div", "color:" + SUB + ";font-size:24px;margin-top:10px", missing ? "" : "Nothing open"));
    else node.appendChild(todoRows(todos));
    fit(node, summary);
    CD.hug(root_, node, b, HUG_MIN);
  }

  if (root.CouchWidgets) root.CouchWidgets.define("brief", function (rootEl, o, b, env) {
    render(rootEl, o, b, env);
    root.CouchDay.bind(rootEl, render, [o, b, env]);
    return rootEl;
  });
})(typeof window !== "undefined" ? window : this);
