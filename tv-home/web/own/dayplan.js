(function (root) {
  "use strict";

  var CALENDAR_BLUE = "#64d2ff";
  var INK = "#ffffff";
  var NEAR_INK = "#e6e6ea";
  var SUB = "rgba(255,255,255,0.78)";
  var BARS = ["#64d2ff", "#30d158", "#ff9f0a", "#bf5af2", "#ff375f"];
  var FREE_GAP = 45;

  function el(tag, css, text) {
    var n = document.createElement(tag);
    if (css) n.style.cssText = css;
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function minutesOf(hhmm) { return root.CouchDay.minutesOf(hhmm); }

  function viewOf(env) {
    if (env.demo) {
      var s = root.CouchDay.sample();
      return { evening: false, label: "Today", day: s.day, missing: false, loaded: true };
    }
    return root.CouchDay.view();
  }

  function nextIndex(day, evening, now) {
    if (evening) return day.length ? 0 : -1;
    var mins = now.getHours() * 60 + now.getMinutes(), idx = -1;
    day.some(function (e, i) {
      if (minutesOf(e.end) > mins) { idx = i; return true; }
      return false;
    });
    return idx;
  }

  function eventRow(e, i, next) {
    var CD = root.CouchDay;
    var row = el("div", "display:flex;align-items:stretch;gap:20px;flex:none");
    row.appendChild(el("div", "width:6px;flex:none;border-radius:3px;background:" + BARS[i % BARS.length]));
    var text = el("div", "min-width:0;display:flex;flex-direction:column");
    text.appendChild(el("div", "color:" + INK + ";font-size:28px;font-weight:650;line-height:1.2;overflow-wrap:anywhere", e.label));
    text.appendChild(el("div", "color:" + (next ? INK : NEAR_INK) + ";font-size:23px;margin-top:4px;white-space:nowrap", CD.range(e.start, e.end)));
    row.appendChild(text);
    return row;
  }

  function freeRow(untilStart) {
    return el("div", "color:" + SUB + ";font-size:23px;padding-left:26px;flex:none", "Free until " + root.CouchDay.short(untilStart));
  }

  function untilText(hhmm) {
    var CD = root.CouchDay, m = minutesOf(hhmm);
    return CD.short(hhmm) + " " + (m < 720 ? "AM" : "PM");
  }

  function entriesFor(day, next) {
    var out = [];
    day.forEach(function (e, i) {
      if (i > 0) {
        var gap = minutesOf(e.start) - minutesOf(day[i - 1].end);
        if (gap >= FREE_GAP) out.push({ el: freeRow(e.start), event: false });
      }
      out.push({ el: eventRow(e, i, i === next), event: true });
    });
    return out;
  }

  function render(root_, o, b, env) {
    var CD = root.CouchDay, v = viewOf(env);
    var node = CD.mount(root_, "cd-day");
    node.style.cssText = "box-sizing:border-box;width:100%;height:100%;padding:44px 40px 40px 44px;display:flex;flex-direction:column;overflow:hidden;text-align:left";
    var day = v.day || [];
    var head = el("div", "display:flex;justify-content:space-between;align-items:baseline;flex:none");
    head.appendChild(el("span", "color:" + CALENDAR_BLUE + ";font-size:34px;font-weight:650", v.label));
    head.appendChild(el("span", "color:" + SUB + ";font-size:23px", day.length ? day.length + (day.length === 1 ? " event" : " events") : ""));
    node.appendChild(head);
    if (v.evening) node.appendChild(el("div", "color:" + INK + ";font-size:26px;margin-top:14px;flex:none", "Done for today"));
    var list = el("div", "flex:1 1 auto;min-height:0;overflow:hidden;display:flex;flex-direction:column;gap:20px;margin-top:22px");
    node.appendChild(list);
    if (v.missing && !v.loaded) {
      list.appendChild(el("div", "color:" + SUB + ";font-size:26px;line-height:1.35", "Tomorrow's plan arrives at 8 PM"));
      return;
    }
    if (!day.length) {
      list.appendChild(el("div", "color:" + SUB + ";font-size:26px", v.evening ? "Nothing scheduled for tomorrow" : "Nothing scheduled today"));
      return;
    }
    var entries = entriesFor(day, nextIndex(day, v.evening, new Date()));
    entries.forEach(function (x) { list.appendChild(x.el); });
    var fits = function () {
      var last = list.lastElementChild, pad = parseFloat(getComputedStyle(node).paddingBottom) || 0;
      return !last || last.getBoundingClientRect().bottom <= node.getBoundingClientRect().bottom - pad + 1;
    };
    var shown = day.length;
    if (!fits()) {
      while (!fits() && entries.length) {
        var last = entries.pop();
        list.removeChild(last.el);
        if (last.event) shown -= 1;
      }
      var more = el("div", "color:" + SUB + ";font-size:23px;padding-left:26px;flex:none", "+" + (day.length - shown) + " more, until " + untilText(day[day.length - 1].end));
      list.appendChild(more);
      while (!fits() && entries.length) {
        var dropped = entries.pop();
        list.removeChild(dropped.el);
        if (dropped.event) shown -= 1;
        more.textContent = "+" + (day.length - shown) + " more, until " + untilText(day[day.length - 1].end);
      }
    }
  }

  if (root.CouchWidgets) root.CouchWidgets.define("dayplan", function (rootEl, o, b, env) {
    render(rootEl, o, b, env);
    root.CouchDay.bind(rootEl, render, [o, b, env]);
    return rootEl;
  });
})(typeof window !== "undefined" ? window : this);
