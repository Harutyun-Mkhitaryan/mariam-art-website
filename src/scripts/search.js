/* Mariam-Art — site-wide search.
   Loads a per-language JSON index built at compile time, scores matches with a
   small typo-tolerant matcher, groups results and drives an accessible overlay.
   Opens with the header button, ⌘K / Ctrl+K, or the "/" key. */
(function () {
  "use strict";

  var configNode = document.getElementById("site-config");
  var cfg = {};
  try {
    cfg = JSON.parse(configNode ? configNode.textContent || "{}" : "{}");
  } catch (e) {
    cfg = {};
  }
  var t = (cfg.t && cfg.t.search) || {};
  var $ = function (s, c) {
    return (c || document).querySelector(s);
  };
  var $$ = function (s, c) {
    return Array.prototype.slice.call((c || document).querySelectorAll(s));
  };

  var overlay = $("[data-search]");
  if (!overlay) return;

  var input = $("[data-search-input]", overlay);
  var list = $("[data-search-options]", overlay);
  var messageSlot = $("[data-search-message]", overlay);
  var closeBtn = $("[data-search-close]", overlay);
  var count = $("[data-search-count]", overlay);
  var background = $$("body > .skip-link, body > header, body > main, body > footer, body > [data-drawer]");
  var index = null;
  var loading = false;
  var active = -1;
  var items = [];
  var lastFocus = null;
  var previousInert = [];
  var previousOverflow = "";
  var debounce;

  /* ------------------------------------------------------------ normalising */
  // Keep offsets when highlighting. Armenian և, եւ and եվ are searchable alike.
  function fold(s, withOffsets) {
    var source = String(s || "");
    var value = "";
    var offsets = withOffsets ? [] : null;
    var clusters = source.matchAll(/\P{M}\p{M}*|\p{M}+/gu);
    for (var chunk of clusters) {
      var normalized = chunk[0]
        .toLowerCase()
        .normalize("NFD")
        .replace(/\p{M}/gu, "")
        .replace(/և/g, "եվ")
        .replace(/[ՙ՚՛՜՝՞։«»"'`’‚„]/g, "");
      for (var i = 0; i < normalized.length; i++) {
        var c = normalized[i];
        if (/\s/.test(c)) {
          if (!value || value.endsWith(" ")) continue;
          c = " ";
        }
        value += c;
        if (offsets) offsets.push([chunk.index, chunk.index + chunk[0].length]);
      }
    }
    value = value.trimEnd().replace(/եւ/g, "եվ");
    return offsets ? { value: value, offsets: offsets } : value;
  }

  /* Levenshtein capped at 2 — enough for a one-letter slip, cheap to run. */
  function near(a, b) {
    if (a === b) return 0;
    if (Math.abs(a.length - b.length) > 2) return 99;
    var prev = [],
      cur = [],
      i,
      j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur[0] = i;
      var best = i;
      for (j = 1; j <= b.length; j++) {
        cur[j] = Math.min(
          prev[j] + 1,
          cur[j - 1] + 1,
          prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1),
        );
        if (cur[j] < best) best = cur[j];
      }
      if (best > 2) return 99;
      prev = cur.slice();
    }
    return prev[b.length];
  }

  function scoreEntry(entry, terms) {
    var title = entry._t || (entry._t = fold(entry.title));
    var body =
      entry._b ||
      (entry._b = fold(
        [entry.title, entry.subtitle, entry.text, (entry.tags || []).join(" ")].join(" "),
      ));
    var words = entry._w || (entry._w = body.split(" "));
    var total = 0;

    for (var i = 0; i < terms.length; i++) {
      var term = terms[i],
        best = 0;
      if (title.indexOf(term) === 0) best = 120;
      else if (title.indexOf(term) > -1) best = 90;
      else if (body.indexOf(term) > -1) best = 55;
      else {
        for (var w = 0; w < words.length; w++) {
          if (words[w].length < 3) continue;
          var d = near(term, words[w]);
          if (d <= 2) {
            best = Math.max(best, d === 1 ? 34 : 20);
          }
        }
      }
      if (!best) return 0; // every term must land somewhere
      total += best;
    }
    return total + (entry.weight || 0);
  }

  function highlight(text, terms) {
    if (!text) return "";
    var frag = document.createDocumentFragment();
    var mapping = fold(text, true);
    if (typeof mapping === "string") return document.createTextNode(text);
    var folded = mapping.value;
    var marks = [];
    terms.forEach(function (term) {
      var from = 0,
        at;
      while ((at = folded.indexOf(term, from)) > -1) {
        marks.push([mapping.offsets[at][0], mapping.offsets[at + term.length - 1][1]]);
        from = at + term.length;
      }
    });
    if (!marks.length) {
      frag.appendChild(document.createTextNode(text));
      return frag;
    }
    marks.sort(function (a, b) {
      return a[0] - b[0];
    });
    var merged = [marks[0]];
    marks.slice(1).forEach(function (m) {
      var last = merged[merged.length - 1];
      if (m[0] <= last[1]) last[1] = Math.max(last[1], m[1]);
      else merged.push(m);
    });
    var cursor = 0;
    merged.forEach(function (m) {
      if (m[0] > cursor) frag.appendChild(document.createTextNode(text.slice(cursor, m[0])));
      var el = document.createElement("mark");
      el.textContent = text.slice(m[0], m[1]);
      frag.appendChild(el);
      cursor = m[1];
    });
    if (cursor < text.length) frag.appendChild(document.createTextNode(text.slice(cursor)));
    return frag;
  }

  /* ----------------------------------------------------------------- index */
  function loadIndex() {
    if (index) return Promise.resolve(index);
    if (loading) return loading;
    loading = fetch(cfg.searchIndex, { credentials: "same-origin" })
      .then(function (r) {
        if (!r.ok) throw new Error("Search index unavailable");
        return r.json();
      })
      .then(function (json) {
        if (!Array.isArray(json.entries)) throw new Error("Invalid search index");
        index = json.entries;
        return index;
      })
      .finally(function () { loading = false; });
    return loading;
  }

  /* --------------------------------------------------------------- render */
  function resetSelection(expanded) {
    active = -1;
    input.removeAttribute("aria-activedescendant");
    input.setAttribute("aria-expanded", String(expanded));
    list.hidden = !expanded;
  }

  function message(main, sub, retry) {
    list.innerHTML = "";
    messageSlot.replaceChildren();
    if (count) count.textContent = "";
    var box = document.createElement("div");
    box.className = "search__empty";
    var p = document.createElement("p");
    p.className = "body";
    p.setAttribute("role", "status");
    p.textContent = main;
    box.appendChild(p);
    if (sub) {
      var s = document.createElement("p");
      s.className = "caption mt-xs";
      s.textContent = sub;
      box.appendChild(s);
    }
    if (retry) {
      var button = document.createElement("button");
      button.className = "btn mt-sm";
      button.type = "button";
      button.textContent = t.retry || "Try again";
      button.addEventListener("click", retry);
      box.appendChild(button);
    }
    messageSlot.appendChild(box);
    items = [];
    resetSelection(false);
  }

  function render(results, terms) {
    list.innerHTML = "";
    messageSlot.replaceChildren();
    items = [];
    if (!results.length) return;

    var order = ["work", "category", "page", "faq"];
    var labels = {
      work: t.groupWorks || "Works",
      category: t.groupCategories || "Categories",
      page: t.groupPages || "Pages",
      faq: t.groupFaq || "Questions",
    };
    var grouped = {};
    results.forEach(function (r) {
      (grouped[r.type] = grouped[r.type] || []).push(r);
    });

    order.forEach(function (type) {
      var group = grouped[type];
      if (!group || !group.length) return;
      var head = document.createElement("p");
      head.className = "search__group-title";
      head.textContent = labels[type] || type;
      head.setAttribute("aria-hidden", "true");
      var section = document.createElement("div");
      section.setAttribute("role", "group");
      section.setAttribute("aria-label", labels[type] || type);
      section.appendChild(head);
      list.appendChild(section);

      group.forEach(function (entry) {
        var a = document.createElement("a");
        a.className = "search__item";
        a.href = entry.url;
        a.setAttribute("role", "option");
        a.id = "site-search-option-" + items.length;
        a.setAttribute("aria-selected", "false");

        if (entry.image) {
          var img = document.createElement("img");
          img.className = "search__thumb";
          img.src = entry.image;
          img.alt = "";
          img.loading = "lazy";
          img.width = 52;
          img.height = 40;
          a.appendChild(img);
        }
        var box = document.createElement("span");
        var title = document.createElement("span");
        title.className = "search__item-title";
        title.appendChild(highlight(entry.title, terms));
        box.appendChild(title);
        if (entry.subtitle) {
          var sub = document.createElement("span");
          sub.className = "search__item-sub";
          sub.style.display = "block";
          sub.appendChild(highlight(entry.subtitle, terms));
          box.appendChild(sub);
        }
        a.appendChild(box);
        section.appendChild(a);
        items.push(a);
      });
    });
    resetSelection(true);
  }

  function run(query) {
    var q = fold(query);
    if (!q) {
      message(t.start || "Start typing to search.");
      return;
    }
    var terms = q.split(" ").filter(function (x) {
      return x.length > 1;
    });
    if (!terms.length) {
      message(t.start || "Start typing to search.");
      return;
    }

    loadIndex().then(function (entries) {
      if (overlay.getAttribute("data-open") !== "true" || query !== input.value) return;
      var scored = [];
      entries.forEach(function (e) {
        var s = scoreEntry(e, terms);
        if (s > 0) scored.push({ e: e, s: s });
      });
      scored.sort(function (a, b) {
        return b.s - a.s;
      });
      var results = scored.slice(0, 24).map(function (x) {
        return x.e;
      });
      if (!results.length) {
        message(
          (t.empty || 'Nothing found for "{query}".').replace("{query}", query),
          t.emptyHint || "",
        );
        return;
      }
      render(results, terms);
      if (count) {
        count.textContent =
          results.length === 1
            ? t.resultsOne || "1 result"
            : (t.resultsMany || "{n} results").replace("{n}", results.length);
      }
    }).catch(function () {
      if (overlay.getAttribute("data-open") !== "true" || query !== input.value) return;
      message(t.unavailable || "Search is unavailable right now.", "", function () {
        input.focus();
        run(input.value);
      });
    });
  }

  /* ---------------------------------------------------------------- open */
  function open(seed, trigger) {
    if (overlay.getAttribute("data-open") === "true") return;
    lastFocus = trigger || document.activeElement;
    previousOverflow = document.body.style.overflow;
    previousInert = background.map(function (el) { return el.inert; });
    overlay.setAttribute("data-open", "true");
    overlay.setAttribute("aria-hidden", "false");
    overlay.inert = false;
    document.body.style.overflow = "hidden";
    if (typeof seed === "string") input.value = seed;
    input.focus({ preventScroll: true });
    input.select();
    background.forEach(function (el) { el.inert = true; });
    if (input.value) run(input.value);
    else message(t.start || "Start typing to search.");
  }

  function close() {
    if (overlay.getAttribute("data-open") !== "true") return;
    clearTimeout(debounce);
    overlay.setAttribute("data-open", "false");
    resetSelection(false);
    // Restore the exact prior state, including an open drawer's scroll lock.
    document.body.style.overflow = previousOverflow;
    background.forEach(function (el, i) { el.inert = previousInert[i]; });
    var fallback = $$("header [data-search-open]").find(function (el) {
      return !el.closest("[inert]") && el.getClientRects().length > 0;
    });
    var target = lastFocus && lastFocus !== document.body && lastFocus.isConnected && lastFocus.getClientRects().length
      ? lastFocus
      : fallback;
    if (target) target.focus({ preventScroll: true });
    overlay.inert = true;
    overlay.setAttribute("aria-hidden", "true");
  }

  function move(step) {
    if (!items.length) return;
    if (active > -1) {
      items[active].removeAttribute("data-active");
      items[active].setAttribute("aria-selected", "false");
    }
    active = active < 0 && step < 0 ? items.length - 1 : (active + step + items.length) % items.length;
    var el = items[active];
    el.setAttribute("data-active", "true");
    el.setAttribute("aria-selected", "true");
    input.setAttribute("aria-activedescendant", el.id);
    el.scrollIntoView({ block: "nearest" });
  }

  $$("[data-search-open]").forEach(function (b) {
    b.addEventListener("click", function (e) {
      e.preventDefault();
      open(undefined, b);
    });
  });
  if (closeBtn) closeBtn.addEventListener("click", close);
  overlay.addEventListener("click", function (e) {
    if (e.target === overlay) close();
  });

  list.addEventListener("click", function (e) {
    if (e.target.closest("a.search__item")) close();
  });

  input.addEventListener("input", function () {
    clearTimeout(debounce);
    // Prevent Enter from opening a selection from the previous query.
    items = [];
    resetSelection(false);
    messageSlot.replaceChildren();
    if (count) count.textContent = "";
    var v = input.value;
    if (index || !v.trim()) {
      run(v);
      return;
    }
    debounce = setTimeout(function () {
      run(v);
    }, 110);
  });

  input.addEventListener("keydown", function (e) {
    if (e.isComposing) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      move(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      move(-1);
    } else if (e.key === "Enter" && active > -1) {
      e.preventDefault();
      items[active].click();
    }
  });

  document.addEventListener("keydown", function (e) {
    var isOpen = overlay.getAttribute("data-open") === "true";
    if (isOpen && e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      close();
      return;
    }
    if ($('[data-lightbox][data-open="true"]')) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      isOpen ? close() : open();
      return;
    }
    if (isOpen) return;
    var tag = (e.target && e.target.tagName) || "";
    if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(tag) && !e.target.isContentEditable) {
      e.preventDefault();
      open("");
    }
  }, true);

  /* keep focus inside the overlay while it is open */
  overlay.addEventListener("keydown", function (e) {
    if (e.key !== "Tab") return;
    var focusables = $$("a[href], button, input", overlay).filter(function (el) {
      return el.getClientRects().length > 0;
    });
    if (!focusables.length) return;
    var first = focusables[0],
      last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  /* deep link: /gallery/?q=leaf opens the overlay pre-filled */
  var qp = new URLSearchParams(location.search).get("q");
  if (qp) open(qp);
})();
