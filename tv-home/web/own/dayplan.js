(function (root) {
  "use strict";

  var CALENDAR_BLUE = "#8fdcff";
  var INK = "#ffffff";
  var NEAR_INK = "rgba(255,255,255,0.94)";
  var SUB = "rgba(255,255,255,0.8)";
  var FREE_GAP = 45;
  var HUG_MIN = 280;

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

  function clockOf(m) {
    var h = Math.floor(m / 60), mi = m % 60;
    return ((h % 12) || 12) + ":" + (mi < 10 ? "0" : "") + mi;
  }

  function rangeTo(start, end) {
    var a = minutesOf(start), b = minutesOf(end);
    if (!isFinite(a) || !isFinite(b)) return "";
    var sa = a < 720 ? "AM" : "PM", sb = b < 720 ? "AM" : "PM";
    return clockOf(a) + (sa === sb ? "" : " " + sa) + " to " + clockOf(b) + " " + sb;
  }

  function eventRow(e, next) {
    var row = el("div", "display:flex;align-items:stretch;flex:none;margin-top:14px");
    row.appendChild(el("div", "width:6px;flex:none;border-radius:3px;margin-right:18px;background:" + CALENDAR_BLUE));
    var text = el("div", "min-width:0;flex:1;display:flex;flex-direction:column");
    text.appendChild(el("div", "color:" + INK + ";font-size:29px;line-height:36px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis", e.label));
    text.appendChild(el("div", "color:" + (next ? INK : NEAR_INK) + ";font-size:25px;line-height:30px;font-weight:" + (next ? 700 : 500) + ";white-space:nowrap", rangeTo(e.start, e.end)));
    row.appendChild(text);
    return row;
  }

  function noteRow(text) {
    return el("div", "color:" + NEAR_INK + ";font-size:25px;line-height:30px;font-weight:500;margin:14px 0 0 24px;flex:none", text);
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
        if (gap >= FREE_GAP && out.every(function (x) { return x.event; })) out.push({ el: noteRow("Free until " + root.CouchDay.short(e.start)), event: false });
      }
      out.push({ el: eventRow(e, i === next), event: true });
    });
    return out;
  }

  function render(root_, o, b, env) {
    root_.style.height = b.h + "px";
    root.CouchDay.hug(root_, draw(root_, b, env), b, HUG_MIN);
  }

  function draw(root_, b, env) {
    var CD = root.CouchDay, v = viewOf(env);
    root_.style.padding = "0";
    var node = CD.mount(root_, "cd-day");
    node.style.cssText = "box-sizing:border-box;width:100%;height:100%;padding:24px 28px 22px;display:flex;flex-direction:column;overflow:hidden;text-align:left";
    var day = v.day || [];
    var head = el("div", "display:flex;justify-content:space-between;align-items:baseline;flex:none;margin-bottom:8px");
    head.appendChild(el("span", "color:" + CALENDAR_BLUE + ";font-size:28px;line-height:34px;font-weight:700", v.label));
    head.appendChild(el("span", "color:" + SUB + ";font-size:24px;font-weight:500", day.length ? day.length + (day.length === 1 ? " event" : " events") : ""));
    node.appendChild(head);
    if (v.evening) node.appendChild(el("div", "color:" + INK + ";font-size:25px;line-height:30px;font-weight:500;flex:none", "Done for today"));
    var list = el("div", "flex:1 1 auto;min-height:0;overflow:hidden;display:flex;flex-direction:column");
    node.appendChild(list);
    if (v.missing && !v.loaded) {
      list.appendChild(el("div", "color:" + SUB + ";font-size:25px;line-height:1.35;margin-top:14px", "Tomorrow's plan arrives at 8 PM"));
      return node;
    }
    if (!day.length) {
      list.appendChild(el("div", "color:" + SUB + ";font-size:25px;margin-top:14px", v.evening ? "Nothing scheduled for tomorrow" : "Nothing scheduled today"));
      return node;
    }
    var entries = entriesFor(day, nextIndex(day, v.evening, new Date()));
    entries.forEach(function (x) { list.appendChild(x.el); });
    var fits = function () {
      var last = list.lastElementChild;
      return !last || last.getBoundingClientRect().bottom <= list.getBoundingClientRect().bottom + 1;
    };
    var shown = day.length;
    if (!fits()) {
      var more = noteRow("");
      var say = function () { more.textContent = "+" + (day.length - shown) + " more, until " + untilText(day[day.length - 1].end); };
      do {
        var last = entries.pop();
        list.removeChild(last.el);
        if (last.event) shown -= 1;
        say();
        if (!more.parentNode) list.appendChild(more);
      } while (!fits() && entries.length);
    }
    return node;
  }

  if (root.CouchWidgets) root.CouchWidgets.define("dayplan", function (rootEl, o, b, env) {
    render(rootEl, o, b, env);
    root.CouchDay.bind(rootEl, render, [o, b, env]);
    return rootEl;
  });
})(typeof window !== "undefined" ? window : this);
