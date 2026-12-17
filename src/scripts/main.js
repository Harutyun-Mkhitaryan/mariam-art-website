/* Mariam-Art — site behaviour.
   No dependencies. Every feature degrades to plain HTML if this file fails. */
(function () {
  "use strict";

  var configNode = document.getElementById("site-config");
  var cfg = {};
  try {
    cfg = JSON.parse(configNode ? configNode.textContent || "{}" : "{}");
  } catch (e) {
    cfg = {};
  }
  var t = cfg.t || {};
  var root = document.documentElement;
  var on = function (el, ev, fn, opt) {
    if (el) el.addEventListener(ev, fn, opt || false);
  };
  var $ = function (s, c) {
    return (c || document).querySelector(s);
  };
  var $$ = function (s, c) {
    return Array.prototype.slice.call((c || document).querySelectorAll(s));
  };

  /* ------------------------------------------------------------- theme */
  function currentTheme() {
    var set = root.getAttribute("data-theme");
    if (set === "light" || set === "dark") return set;
    return window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }

  function applyTheme(name) {
    name = name === "light" ? "light" : "dark";
    root.setAttribute("data-theme", name);
    try {
      localStorage.setItem("mariam-art-theme", name);
    } catch (e) {}
    var meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", name === "light" ? "#F7F2E9" : "#100F0D");
    $$("[data-theme-toggle]").forEach(function (b) {
      b.setAttribute(
        "aria-label",
        name === "light" ? t.themeDark || "Dark" : t.themeLight || "Light",
      );
      b.setAttribute("aria-pressed", String(name === "light"));
    });
  }

  $$("[data-theme-toggle]").forEach(function (btn) {
    on(btn, "click", function () {
      applyTheme(currentTheme() === "light" ? "dark" : "light");
    });
  });
  applyTheme(currentTheme());

  /* --------------------------------------------- contact subject deep link */
  var subject = new URLSearchParams(location.search).get("subject");
  var subjectField = $("[data-subject-field]");
  if (subject && subjectField) subjectField.value = subject.slice(0, 160);

  /* -------------------------------------------------------- sticky header */
  var header = $("[data-header]");
  if (header) {
    var stuck = false;
    var onScroll = function () {
      var next = window.scrollY > 24;
      if (next !== stuck) {
        stuck = next;
        header.classList.toggle("is-stuck", stuck);
      }
    };
    on(window, "scroll", onScroll, { passive: true });
    onScroll();
  }

  /* ------------------------------------------------------- mobile drawer */
  var drawer = $("[data-drawer]");
  var burger = $("[data-drawer-open]");
  var drawerClose = $("[data-drawer-close]");
  var searchOverlay = $("[data-search]");
  var drawerBackground = $$("body > .skip-link, body > header, body > main, body > footer");
  var drawerInert = [];
  var drawerOverflow = "";

  function setDrawer(open) {
    if (!drawer || (drawer.getAttribute("data-open") === "true") === open) return;
    drawer.setAttribute("data-open", String(open));
    if (burger) burger.setAttribute("aria-expanded", String(open));
    if (open) {
      drawerOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      drawer.setAttribute("aria-hidden", "false");
      drawer.inert = false;
      drawerInert = drawerBackground.map(function (el) {
        return el.inert;
      });
      if (drawerClose) drawerClose.focus({ preventScroll: true });
      drawerBackground.forEach(function (el) {
        el.inert = true;
      });
    } else {
      document.body.style.overflow = drawerOverflow;
      drawerBackground.forEach(function (el, i) {
        el.inert = drawerInert[i];
      });
      if (burger) burger.focus({ preventScroll: true });
      drawer.inert = true;
      drawer.setAttribute("aria-hidden", "true");
    }
  }

  on(burger, "click", function () {
    setDrawer(true);
  });
  on(drawerClose, "click", function () {
    setDrawer(false);
  });
  if (drawer)
    $$("a", drawer).forEach(function (a) {
      on(a, "click", function () {
        setDrawer(false);
      });
    });

  on(document, "keydown", function (event) {
    if (event.defaultPrevented || !drawer || drawer.getAttribute("data-open") !== "true") return;
    if (searchOverlay && searchOverlay.getAttribute("data-open") === "true") return;

    if (event.key === "Escape") {
      event.preventDefault();
      setDrawer(false);
      return;
    }
    if (event.key !== "Tab") return;
    var focusables = $$("a[href], button:not([disabled])", drawer).filter(function (el) {
      return el.getClientRects().length > 0;
    });
    var first = focusables[0];
    var last = focusables[focusables.length - 1];
    if (!first) return;

    var focus = document.activeElement;
    if (!drawer.contains(focus) || (event.shiftKey ? focus === first : focus === last)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  });

  /* ------------------------------------------------------- reveal on scroll */
  var revealables = $$(".reveal");
  if (revealables.length && "IntersectionObserver" in window) {
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (e) {
          if (e.isIntersecting) {
            e.target.classList.add("is-in");
            io.unobserve(e.target);
          }
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.05 },
    );
    revealables.forEach(function (el) {
      io.observe(el);
    });
  } else {
    revealables.forEach(function (el) {
      el.classList.add("is-in");
    });
  }

  /* ---------------------------------------------------------- gallery filter */
  var refreshGallery = function () {};
  var storageKey = "mariam-art-saved";
  function readSaved() {
    try {
      var list = JSON.parse(localStorage.getItem(storageKey) || "[]");
      return new Set(Array.isArray(list) ? list : []);
    } catch {
      return new Set();
    }
  }
  var saved = readSaved();
  function updateSaved() {
    $$("[data-save]").forEach(function (b) {
      b.setAttribute("aria-pressed", String(saved.has(b.dataset.save)));
    });
    $$(".saved-link").forEach(function (a) {
      a.classList.toggle("has-saved", saved.size > 0);
    });
  }
  updateSaved();
  $$("[data-save]").forEach(function (b) {
    on(b, "click", function () {
      var id = b.dataset.save;
      if (saved.has(id)) saved.delete(id);
      else saved.add(id);
      try {
        localStorage.setItem(storageKey, JSON.stringify(Array.from(saved)));
      } catch {}
      updateSaved();
      if (refreshGallery()) {
        var nextSave = $("[data-card]:not([hidden]) [data-save]", gallery);
        (nextSave || $("button", empty))?.focus({ preventScroll: true });
      }
    });
  });
  function refreshSaved() {
    saved = readSaved();
    updateSaved();
    refreshGallery();
  }
  on(window, "storage", function (e) {
    if (e.key === storageKey || !e.key) refreshSaved();
  });
  on(window, "pageshow", function (e) {
    if (e.persisted) refreshSaved();
  });
  $$("a.lang__item").forEach(function (link) {
    on(link, "click", function () {
      try {
        localStorage.setItem("ma-lang", link.lang);
      } catch {}
    });
  });
  var topButton = $("[data-top]");
  on(
    window,
    "scroll",
    function () {
      if (topButton) topButton.hidden = window.scrollY < 1100;
    },
    { passive: true },
  );
  on(topButton, "click", function () {
    window.scrollTo(0, 0);
    $(".header .logo")?.focus({ preventScroll: true });
  });
  var gallery = $("[data-gallery]");
  if (gallery) {
    var categorySelect = $("[data-category-select]");
    var display = $("[data-exhibit]");
    var noResults = $("[data-empty-text]");
    var originalEmpty = noResults.textContent;
    var cards = $$("[data-card]", gallery);
    var counter = $("[data-gallery-counter]");
    var empty = $("[data-gallery-empty]");
    var sortSel = $("[data-gallery-sort]");
    var total = cards.length;
    var filters = $$(".filters [data-filter]");
    var filterRail = $(".filters");

    function readState() {
      var p = new URLSearchParams(location.search);
      var sort = p.get("s");
      var cat = p.get("c");
      var known = filters.some(function (b) {
        return b.getAttribute("data-filter") === cat;
      });
      return {
        show: p.get("view") === "show",
        index: Math.max(0, parseInt(p.get("i"), 10) || 0),
        cat: known ? cat : "all",
        sort: sort === "title" ? "title" : "featured",
      };
    }

    function apply(state, push) {
      var shown = 0;
      cards.forEach(function (card) {
        var match = state.cat === "all" || card.getAttribute("data-category") === state.cat;
        if (state.cat === "saved") match = saved.has(card.dataset.slug);
        card.hidden = !match;
        if (match) shown++;
      });

      var parent = gallery;
      var visible = cards.filter(function (c) {
        return !c.hidden;
      });
      visible.sort(function (a, b) {
        if (state.sort === "title") {
          return (a.getAttribute("data-title") || "").localeCompare(
            b.getAttribute("data-title") || "",
            cfg.locale,
          );
        }
        return +a.getAttribute("data-order") - +b.getAttribute("data-order");
      });
      visible.forEach(function (c) {
        parent.appendChild(c);
      });

      state.index = shown ? state.index % shown : 0;
      categorySelect.value = state.cat;
      $("[data-total]").textContent = shown;
      gallery.classList.toggle("exhibition", state.show);
      display.hidden = !state.show || !shown;
      $("[data-position]").textContent = state.index + 1 + " / " + shown;
      noResults.textContent = state.cat === "saved" ? t.v5.empty : originalEmpty;
      $$("[data-mode]").forEach(function (b) {
        b.setAttribute("aria-pressed", String((b.dataset.mode === "show") === state.show));
      });
      visible.forEach(function (c, i) {
        c.hidden = state.show && i !== state.index;
        var img = $("img", c);
        if (img) {
          if (!img.dataset.original) img.dataset.original = img.srcset;
          img.srcset = state.show && !c.hidden ? "" : img.dataset.original;
        }
      });
      var selected;
      filters.forEach(function (b) {
        var isSelected = b.getAttribute("data-filter") === state.cat;
        b.setAttribute("aria-pressed", String(isSelected));
        if (isSelected) selected = b;
      });
      if (selected && filterRail && filterRail.scrollWidth > filterRail.clientWidth) {
        var rail = filterRail.getBoundingClientRect();
        var chip = selected.getBoundingClientRect();
        if (chip.left < rail.left) filterRail.scrollLeft += chip.left - rail.left;
        else if (chip.right > rail.right) filterRail.scrollLeft += chip.right - rail.right;
      }
      if (sortSel) sortSel.value = state.sort;
      if (counter) {
        counter.textContent = (t.counter || "{shown} / {total}")
          .replace("{shown}", shown)
          .replace("{total}", total);
      }
      if (empty) empty.hidden = shown !== 0;

      if (push) {
        var q = new URLSearchParams();
        if (state.show) {
          q.set("view", "show");
          if (state.index) q.set("i", state.index);
        }
        if (state.cat !== "all") q.set("c", state.cat);
        if (state.sort !== "featured") q.set("s", state.sort);
        var url = location.pathname + (q.toString() ? "?" + q : "");
        history.replaceState(null, "", url);
      }
    }

    $$("[data-filter]").forEach(function (btn) {
      on(btn, "click", function () {
        var s = readState();
        s.index = 0;
        s.cat = btn.getAttribute("data-filter");
        apply(s, true);
      });
    });
    on(sortSel, "change", function () {
      var s = readState();
      s.index = 0;
      s.sort = sortSel.value;
      apply(s, true);
    });
    refreshGallery = function () {
      if (readState().cat !== "saved") return false;
      apply(readState(), false);
      return true;
    };
    on(categorySelect, "change", function () {
      var state = readState();
      state.index = 0;
      state.cat = categorySelect.value;
      apply(state, true);
    });
    $$("[data-mode]").forEach(function (b) {
      on(b, "click", function () {
        var state = readState();
        state.show = b.dataset.mode === "show";
        state.index = 0;
        apply(state, true);
      });
    });
    function advance(delta) {
      var state = readState(),
        n = Number($("[data-total]").textContent);
      if (!state.show || !n) return;
      state.index = (state.index + delta + n) % n;
      apply(state, true);
    }
    $$("[data-step]").forEach(function (b) {
      on(b, "click", function () {
        advance(Number(b.dataset.step));
      });
    });
    on(document, "keydown", function (e) {
      if (
        display.hidden ||
        e.defaultPrevented ||
        e.target.closest("select,input,textarea") ||
        gallery.closest("[inert]") ||
        $('[data-open="true"]')
      )
        return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        advance(e.key === "ArrowRight" ? 1 : -1);
      }
    });
    var touch;
    on(
      gallery,
      "touchstart",
      function (e) {
        touch = e.touches.length === 1 ? e.touches[0] : null;
      },
      { passive: true },
    );
    on(
      gallery,
      "touchend",
      function (e) {
        if (!touch || display.hidden) return;
        var dx = e.changedTouches[0].clientX - touch.clientX,
          dy = e.changedTouches[0].clientY - touch.clientY;
        if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.5) advance(dx < 0 ? 1 : -1);
        touch = null;
      },
      { passive: true },
    );
    apply(readState(), false);
    on(gallery, "click", function (e) {
      var card = e.target.closest("[data-card]");
      if (!card || !e.target.closest("a")) return;
      try {
        sessionStorage.setItem(
          "ma-return",
          JSON.stringify({
            from: location.pathname + location.search,
            to: $("a", card).pathname,
            slug: card.dataset.slug,
          }),
        );
      } catch {}
    });
    var targetId = location.hash.slice(1);
    var target = cards.find(function (c) {
      return c.dataset.slug === targetId && !c.hidden;
    });
    if (target)
      requestAnimationFrame(function () {
        target.scrollIntoView({ block: "center" });
      });
  }
  var back = $("[data-back-gallery]");
  if (back) {
    try {
      var previous = JSON.parse(sessionStorage.getItem("ma-return"));
      if (previous && previous.to === location.pathname) {
        var source = new URL(previous.from, location.origin);
        if (source.origin === location.origin && source.pathname === back.pathname)
          back.href = source.href + "#" + encodeURIComponent(previous.slug);
      }
    } catch {}
  }

  /* -------------------------------------------------------------- lightbox */
  var lightbox = $("[data-lightbox]");
  if (lightbox) {
    var lbImg = $("img", lightbox);
    var lastFocus = null;

    var lightboxBackground = $$("body > .skip-link, body > header, body > main, body > footer");
    var lightboxInert = [];
    var lightboxOverflow = "";
    function openLb(src, alt, trigger) {
      if (!src) return;
      lastFocus = trigger || document.activeElement;
      lightboxOverflow = document.body.style.overflow;
      lightboxInert = lightboxBackground.map(function (el) {
        return el.inert;
      });
      lightbox.classList.remove("is-large");
      lbImg.src = src;
      lbImg.alt = alt || "";
      lbImg.title = t.v5.zoom;
      lightbox.setAttribute("data-open", "true");
      lightbox.setAttribute("aria-hidden", "false");
      lightbox.inert = false;
      document.body.style.overflow = "hidden";
      var c = $("[data-lightbox-close]", lightbox);
      if (c) c.focus({ preventScroll: true });
      lightboxBackground.forEach(function (el) {
        el.inert = true;
      });
    }
    on(lbImg, "click", function (e) {
      var box = lbImg.getBoundingClientRect();
      var x = (e.clientX - box.left) / box.width,
        y = (e.clientY - box.top) / box.height;
      if (lightbox.classList.toggle("is-large")) {
        lightbox.scrollLeft = x * lbImg.clientWidth - lightbox.clientWidth / 2;
        lightbox.scrollTop = y * lbImg.clientHeight - lightbox.clientHeight / 2;
      }
    });
    function closeLb() {
      lightbox.classList.remove("is-large");
      lightbox.setAttribute("data-open", "false");
      document.body.style.overflow = lightboxOverflow;
      lightboxBackground.forEach(function (el, i) {
        el.inert = lightboxInert[i];
      });
      if (lastFocus) lastFocus.focus({ preventScroll: true });
      lightbox.inert = true;
      lightbox.setAttribute("aria-hidden", "true");
    }
    $$("[data-zoom]").forEach(function (b) {
      on(b, "click", function () {
        openLb(b.getAttribute("data-zoom"), b.getAttribute("data-zoom-alt"), b);
      });
    });
    on($("[data-lightbox-close]", lightbox), "click", closeLb);
    on(lightbox, "click", function (e) {
      if (e.target === lightbox) closeLb();
    });
    on(document, "keydown", function (e) {
      if (e.defaultPrevented || lightbox.getAttribute("data-open") !== "true") return;
      if (e.key === "Escape") {
        e.preventDefault();
        closeLb();
      } else if (e.key === "+" || e.key === "-" || e.key === "=") {
        e.preventDefault();
        lightbox.classList.toggle("is-large", e.key !== "-");
      } else if (e.key === "Tab") {
        e.preventDefault();
        $("[data-lightbox-close]", lightbox)?.focus();
      }
    });
  }

  /* -------------------------------------------------------- artwork gallery */
  var mainShot = $("[data-main-shot]");
  if (mainShot) {
    $$("[data-thumb]").forEach(function (btn) {
      on(btn, "click", function () {
        var src = btn.getAttribute("data-thumb");
        var img = $("img", btn);
        mainShot.src = src;
        if (img) mainShot.alt = img.alt;
        $$("[data-thumb]").forEach(function (b) {
          b.setAttribute("aria-current", String(b === btn));
        });
        var zoom = $("[data-zoom]");
        if (zoom) {
          zoom.setAttribute("data-zoom", src);
          if (img) zoom.setAttribute("data-zoom-alt", img.alt);
        }
      });
    });
    on(mainShot, "click", function () {
      $("[data-zoom]")?.click();
    });
    var swipeStart = null;
    mainShot.addEventListener(
      "touchstart",
      function (event) {
        var touch = event.changedTouches[0];
        swipeStart = { x: touch.clientX, y: touch.clientY };
      },
      { passive: true },
    );
    mainShot.addEventListener(
      "touchend",
      function (event) {
        if (!swipeStart) return;
        var touch = event.changedTouches[0];
        var dx = touch.clientX - swipeStart.x;
        var dy = touch.clientY - swipeStart.y;
        swipeStart = null;
        if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return;
        var thumbs = $$("[data-thumb]");
        if (thumbs.length < 2) return;
        var current = thumbs.findIndex(function (button) {
          return button.getAttribute("aria-current") === "true";
        });
        var next = (current + (dx < 0 ? 1 : -1) + thumbs.length) % thumbs.length;
        thumbs[next].click();
      },
      { passive: true },
    );
  }

  /* -------------------------------------------------------------- share */
  $$("[data-share]").forEach(function (btn) {
    var control = btn.closest("[data-share-control]");
    var menu = control && $("[data-share-menu]", control);
    var note = $("[data-share-note]");
    var noteTimer;

    if (!control || !menu) return;

    var setOpen = function (open, moveFocus) {
      menu.hidden = !open;
      btn.setAttribute("aria-expanded", String(open));
      control.setAttribute("data-open", String(open));
      if (open && moveFocus) {
        var firstAction = $("[data-share-copy]", menu);
        if (firstAction) firstAction.focus();
      }
    };

    var showNote = function (message) {
      if (!note) return;
      window.clearTimeout(noteTimer);
      note.textContent = message;
      note.hidden = false;
      noteTimer = window.setTimeout(function () {
        note.hidden = true;
      }, 2800);
    };

    var copyFallback = function (value) {
      var field = document.createElement("textarea");
      field.value = value;
      field.setAttribute("readonly", "");
      field.style.position = "fixed";
      field.style.opacity = "0";
      document.body.appendChild(field);
      field.select();
      var copied = false;
      try {
        copied = document.execCommand("copy");
      } catch (e) {}
      field.remove();
      return copied;
    };

    var copyLink = function () {
      var value = location.href;
      var copied = function () {
        setOpen(false);
        showNote(t.linkCopied || "Link copied");
      };
      var failed = function () {
        if (copyFallback(value)) copied();
        else showNote(t.linkCopyFailed || "Could not copy the link.");
      };

      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(value).then(copied, failed);
      } else {
        failed();
      }
    };

    on(btn, "click", function () {
      var desktop = window.matchMedia("(min-width: 768px) and (pointer: fine)").matches;
      if (desktop || !navigator.share) {
        setOpen(menu.hidden, menu.hidden);
        return;
      }

      navigator.share({ title: document.title, url: location.href }).catch(function (error) {
        if (!error || error.name !== "AbortError") setOpen(true, true);
      });
    });

    on($("[data-share-copy]", menu), "click", copyLink);
    $$("a", menu).forEach(function (link) {
      on(link, "click", function () {
        setOpen(false);
      });
    });

    on(document, "click", function (event) {
      if (!control.contains(event.target)) setOpen(false);
    });
    on(document, "keydown", function (event) {
      if (event.key === "Escape" && !menu.hidden) {
        setOpen(false);
        btn.focus();
      }
    });
  });

  /* ------------------------------------------------------------ contact form */
  var form = $("[data-contact-form]");
  if (form) {
    var status = $("[data-form-status]", form);
    var submit = $("[data-form-submit]", form);
    var submitLabel = submit ? submit.textContent : "";
    var isSubmitting = false;

    var validators = {
      name: function (v) {
        return v.trim().length >= 2;
      },
      email: function (v) {
        return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
      },
      message: function (v) {
        return v.trim().length >= 5;
      },
    };

    function validateField(input) {
      var key = input.getAttribute("data-validate");
      if (!key || !validators[key]) return true;
      var ok = validators[key](input.value);
      var wrap = input.closest(".field");
      if (wrap) wrap.setAttribute("data-invalid", String(!ok));
      input.setAttribute("aria-invalid", String(!ok));
      return ok;
    }

    $$("[data-validate]", form).forEach(function (input) {
      on(input, "blur", function () {
        validateField(input);
      });
      on(input, "input", function () {
        var wrap = input.closest(".field");
        if (wrap && wrap.getAttribute("data-invalid") === "true") validateField(input);
      });
    });

    var counterEl = $("[data-char-count]", form);
    var messageEl = $('[name="message"]', form);
    if (counterEl && messageEl) {
      var max = messageEl.getAttribute("maxlength") || 1000;
      var updateCount = function () {
        counterEl.textContent = messageEl.value.length + " / " + max;
      };
      on(messageEl, "input", updateCount);
      updateCount();
    }

    on(form, "submit", function (e) {
      e.preventDefault();
      if (isSubmitting) return;
      var ok = true;
      $$("[data-validate]", form).forEach(function (i) {
        if (!validateField(i)) ok = false;
      });
      if (!ok) {
        var bad = $('[aria-invalid="true"]', form);
        if (bad) bad.focus();
        return;
      }

      var honey = $('[name="botcheck"]', form);
      // Checkboxes have the default value "on" even when unchecked. Use their
      // checked state so the empty honeypot never drops genuine submissions.
      if (honey && (honey.type === "checkbox" ? honey.checked : String(honey.value || "").trim()))
        return;

      var key = form.getAttribute("data-access-key") || "";
      if (!key || key.indexOf("YOUR-") === 0) {
        showStatus(
          "error",
          t.errorTitle || "Not configured",
          "Web3Forms access key is missing — add it to site.config.json.",
        );
        return;
      }

      isSubmitting = true;
      if (submit) {
        submit.disabled = true;
        submit.textContent = t.sending || "Sending…";
      }
      var data = new FormData(form);

      fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { Accept: "application/json" },
        body: data,
      })
        .then(function (response) {
          return response.text().then(function (body) {
            var json = null;
            try {
              json = JSON.parse(body);
            } catch (e) {}
            return { ok: response.ok, status: response.status, json: json };
          });
        })
        .then(function (result) {
          var json = result.json;
          if (result.ok && json && json.success) {
            showStatus("success", t.successTitle || "Thank you.", t.successBody || "");
            form.reset();
            if (counterEl && messageEl)
              counterEl.textContent = "0 / " + (messageEl.getAttribute("maxlength") || 1000);
          } else {
            var detail =
              json && typeof json.message === "string" ? json.message : t.errorBody || "";
            console.warn(
              "[Mariam-Art] Web3Forms rejected the contact form:",
              result.status,
              detail,
            );
            showStatus("error", t.errorTitle || "That did not go through.", detail);
          }
        })
        .catch(function (error) {
          console.warn(
            "[Mariam-Art] Contact form request failed:",
            error && error.message ? error.message : error,
          );
          showStatus("error", t.errorTitle || "That did not go through.", t.errorBody || "");
        })
        .then(function () {
          isSubmitting = false;
          if (submit) {
            submit.disabled = false;
            submit.textContent = submitLabel;
          }
        });
    });

    function showStatus(state, title, body) {
      if (!status) return;
      status.setAttribute("data-state", state);
      status.replaceChildren();
      status.setAttribute("role", state === "error" ? "alert" : "status");

      var icon = document.createElement("span");
      icon.className = "form__status-icon";
      icon.setAttribute("aria-hidden", "true");
      var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("viewBox", "0 0 24 24");
      svg.setAttribute("fill", "none");
      svg.setAttribute("stroke", "currentColor");
      svg.setAttribute("stroke-width", "1.8");
      svg.setAttribute("stroke-linecap", "round");
      svg.setAttribute("stroke-linejoin", "round");
      if (state === "success") {
        var check = document.createElementNS("http://www.w3.org/2000/svg", "path");
        check.setAttribute("d", "m5 12.5 4.2 4.2L19 7");
        svg.appendChild(check);
      } else {
        var circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
        circle.setAttribute("cx", "12");
        circle.setAttribute("cy", "12");
        circle.setAttribute("r", "9");
        var mark = document.createElementNS("http://www.w3.org/2000/svg", "path");
        mark.setAttribute("d", "M12 8v5m0 3h.01");
        svg.appendChild(circle);
        svg.appendChild(mark);
      }
      icon.appendChild(svg);

      var copy = document.createElement("div");
      var h = document.createElement("p");
      h.className = "h4";
      h.textContent = title;
      copy.appendChild(h);
      if (body) {
        var p = document.createElement("p");
        p.className = "body-sm mt-xs";
        p.textContent = body;
        copy.appendChild(p);
      }
      status.appendChild(icon);
      status.appendChild(copy);
      status.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }

  /* ------------------------------------------------- newsletter (same endpoint) */
  var news = $("[data-newsletter]");
  if (news) {
    on(news, "submit", function (e) {
      e.preventDefault();
      var input = $('input[type="email"]', news);
      var note = $("[data-newsletter-note]", news);
      if (!input || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(input.value.trim())) {
        if (note) {
          note.hidden = false;
          note.textContent = t.errEmail || "Check the email address.";
        }
        input && input.focus();
        return;
      }
      var key = news.getAttribute("data-access-key") || "";
      if (!key || key.indexOf("YOUR-") === 0) {
        if (note) {
          note.hidden = false;
          note.textContent = "Web3Forms key missing.";
        }
        return;
      }
      var data = new FormData(news);
      fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { Accept: "application/json" },
        body: data,
      })
        .then(function (r) {
          return r.json();
        })
        .then(function (j) {
          if (note) {
            note.hidden = false;
            note.textContent =
              j && j.success ? t.successTitle || "Thank you." : t.errorTitle || "Try again.";
          }
          if (j && j.success) news.reset();
        })
        .catch(function () {
          if (note) {
            note.hidden = false;
            note.textContent = t.errorTitle || "Try again.";
          }
        });
    });
  }

  /* ------------------------------------------------------- year in footer */
  /* Scoped to its own attribute: [data-year] also lives on gallery cards,
     and writing textContent there would wipe their markup. */
  $$("[data-copyright-year]").forEach(function (el) {
    el.textContent = el.textContent.replace("{year}", new Date().getFullYear());
  });
})();
