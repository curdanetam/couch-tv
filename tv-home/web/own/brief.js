(function (root) {
  "use strict";

  var AMBER = "#f5b84a";
  var INK = "#ffffff";
  var SUB = "rgba(255,255,255,0.78)";
  var DASH = "–";

  function el(tag, css, text) {
    var n = document.createElement(tag);
    if (css) n.style.cssText = css;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function viewOf(env) {
    if (env.demo) {
      var s = root.CouchDay.sample();
      return { evening: false, label: "Today", summary: s.summary, todos: s.todos, missing: false, edition: "morning" };
    }
    return root.CouchDay.view();
  }

  function head(v) {
    var top = el("div", "display:flex;justify-content:space-between;align-items:baseline");
    top.appendChild(el("span", "color:" + AMBER + ";font-size:30px;font-weight:650", "Muse"));
    top.appendChild(el("span", "color:" + SUB + ";font-size:23px", v.label));
    return top;
  }

  function todoRows(todos) {
    var n = todos.length, wrap = el("div", "display:flex;flex-direction:column");
    todos.forEach(function (t, i) {
      var small = i >= Math.max(3, n - 2);
      var row = el("div", "display:flex;align-items:baseline;gap:18px;margin-top:" + (i ? 14 : 0) + "px");
      row.className = "cd-brief-row";
      row.appendChild(el("span", "color:" + SUB + ";font-size:" + (small ? 23 : 26) + "px;flex:none", DASH));
      row.appendChild(el("span", "color:" + INK + ";font-size:" + (small ? 23 : 26) + "px;min-width:0;overflow-wrap:anywhere", t.text));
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
    while (overflows(node) && size > 22) {
      size -= 1;
      summary.style.fontSize = size + "px";
    }
    var rows = [].slice.call(node.querySelectorAll(".cd-brief-row"));
    var gap = 14;
    while (overflows(node) && gap > 4) {
      gap -= 2;
      rows.forEach(function (r, i) { r.style.marginTop = i ? gap + "px" : "0px"; });
    }
  }

  function render(root_, o, b, env) {
    var CD = root.CouchDay, v = viewOf(env);
    var node = CD.mount(root_, "cd-brief");
    node.style.cssText = "box-sizing:border-box;width:100%;height:100%;padding:44px 48px;display:flex;flex-direction:column;overflow:hidden;text-align:left";
    node.appendChild(head(v));
    if (v.evening) node.appendChild(el("div", "color:" + SUB + ";font-size:23px;margin-top:4px", v.edition === "evening" ? "Evening edition" : "Tomorrow's plan"));
    var missing = v.missing === true;
    var quiet = missing || v.summary === CD.NO_BRIEF;
    var summary = el("div", "color:" + (quiet ? SUB : INK) + ";font-size:28px;line-height:1.35;margin-top:22px", v.summary);
    node.appendChild(summary);
    node.appendChild(el("div", "height:1px;background:rgba(255,255,255,0.22);margin:26px 0 22px;flex:none"));
    var todos = missing ? [] : v.todos;
    var count = el("div", "display:flex;justify-content:space-between;align-items:baseline;flex:none");
    count.appendChild(el("span", "color:" + SUB + ";font-size:23px", "To-dos"));
    count.appendChild(el("span", "color:" + SUB + ";font-size:23px", missing ? "" : String(todos.length)));
    node.appendChild(count);
    if (!todos.length) node.appendChild(el("div", "color:" + SUB + ";font-size:23px;margin-top:14px", missing ? "" : "Nothing open"));
    else node.appendChild(todoRows(todos));
    fit(node, summary);
  }

  if (root.CouchWidgets) root.CouchWidgets.define("brief", function (rootEl, o, b, env) {
    render(rootEl, o, b, env);
    root.CouchDay.bind(rootEl, render, [o, b, env]);
    return rootEl;
  });
})(typeof window !== "undefined" ? window : this);
