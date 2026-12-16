(() => {
  "use strict";

  const FA_DIGITS = "۰۱۲۳۴۵۶۷۸۹";
  const numberFormatter = new Intl.NumberFormat("fa-IR");

  const toPersian = (value) =>
    String(value).replace(/\d/g, (digit) => FA_DIGITS[Number(digit)]);

  const formatNumber = (value) => numberFormatter.format(Number(value) || 0);

  /* ---------------------------------------------------------
     Toast مشترک
  --------------------------------------------------------- */

  let toastTimer = null;

  function showToast(message, isError = false) {
    let toast = document.getElementById("toast") || document.querySelector(".cp-toast");

    if (!toast) {
      toast = document.createElement("div");
      toast.className = "cp-toast";
      toast.setAttribute("role", "status");
      toast.setAttribute("aria-live", "polite");
      document.body.appendChild(toast);
    }

    toast.textContent = message;
    toast.classList.toggle("is-error", Boolean(isError));
    toast.classList.add("show", "is-visible");

    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.classList.remove("show", "is-visible");
    }, 2600);
  }

  /* ---------------------------------------------------------
     CSRF و شمارنده سبد خرید
  --------------------------------------------------------- */

  function getCookie(name) {
    const prefix = `${name}=`;
    const cookie = document.cookie
      .split(";")
      .map((item) => item.trim())
      .find((item) => item.startsWith(prefix));

    return cookie ? decodeURIComponent(cookie.slice(prefix.length)) : "";
  }

  function getCsrfToken(form) {
    const input = form?.querySelector('input[name="csrfmiddlewaretoken"]');
    return input?.value || getCookie("csrftoken");
  }

  function updateCartCount(count) {
    if (typeof count === "undefined" || count === null) return;

    const badge = document.getElementById("cart-count");
    if (!badge) return;

    badge.textContent = toPersian(count);
    badge.hidden = Number(count) === 0;
  }

  /* ---------------------------------------------------------
     هدر، جست‌وجو و منوی موبایل
  --------------------------------------------------------- */

  function initHeader() {
    const searchBar = document.getElementById("search-bar");
    const searchToggle = document.getElementById("search-toggle");
    const searchClose = document.getElementById("search-close");
    const searchInput = document.getElementById("search-input");

    if (searchBar && searchToggle) {
      searchToggle.addEventListener("click", () => {
        const isOpen = searchBar.classList.toggle("open");
        searchToggle.setAttribute("aria-expanded", String(isOpen));

        if (isOpen) searchInput?.focus();
      });

      searchClose?.addEventListener("click", () => {
        searchBar.classList.remove("open");
        searchToggle.setAttribute("aria-expanded", "false");
      });

      // جست‌وجو توسط فرم HTML و action تعریف‌شده در قالب Django انجام می‌شود.
      searchInput?.addEventListener("keydown", (event) => {
        if (event.key === "Escape") {
          searchBar.classList.remove("open");
          searchToggle.setAttribute("aria-expanded", "false");
        }
      });
    }

    const hamburger = document.getElementById("hamburger");
    const mainNav = document.getElementById("main-nav");

    if (hamburger && mainNav) {
      hamburger.addEventListener("click", () => {
        const isOpen = hamburger.classList.toggle("open");
        mainNav.classList.toggle("open", isOpen);
        hamburger.setAttribute("aria-expanded", String(isOpen));
      });

      mainNav.querySelectorAll("a").forEach((link) => {
        link.addEventListener("click", () => {
          hamburger.classList.remove("open");
          mainNav.classList.remove("open");
          hamburger.setAttribute("aria-expanded", "false");
        });
      });
    }

    // لینک حساب کاربری به URL واقعی تعریف‌شده در قالب Django متکی است.
  }

  /* ---------------------------------------------------------
     المان تزئینی نوار اندازه‌گیری
  --------------------------------------------------------- */

  function buildTape() {
    const group = document.querySelector(".tape-ticks");
    if (!group) return;

    let markup = "";

    for (let index = 0; index <= 60; index += 1) {
      const x = index * 20;
      const isMajor = index % 5 === 0;

      markup += `<line x1="${x}" y1="0" x2="${x}" y2="${isMajor ? 16 : 9}"></line>`;

      if (isMajor) {
        markup += `<text x="${x + 3}" y="26" font-size="9" fill="var(--ink)" opacity=".35" font-family="Vazirmatn">${index}</text>`;
      }
    }

    group.innerHTML = markup;
  }

  /* ---------------------------------------------------------
     ویرایش اطلاعات پروفایل
  --------------------------------------------------------- */

  function initProfileEdit() {
    const editToggle = document.getElementById("profile-edit-toggle");
    const cancelButton = document.getElementById("profile-cancel-btn");
    const formActions = document.getElementById("profile-form-actions");
    const profileForm = document.getElementById("profile-form");

    if (!editToggle || !profileForm) return;

    const inputs = Array.from(profileForm.querySelectorAll("input"));
    let originalValues = [];

    function setEditable(editable) {
      inputs.forEach((input) => {
        if (input.id !== "email") input.disabled = !editable;
      });

      if (formActions) formActions.hidden = !editable;
      editToggle.hidden = editable;

      if (editable) {
        originalValues = inputs.map((input) => input.value);
        inputs.find((input) => input.id !== "email" && !input.disabled)?.focus();
      }
    }

    editToggle.addEventListener("click", () => setEditable(true));

    cancelButton?.addEventListener("click", () => {
      inputs.forEach((input, index) => {
        input.value = originalValues[index] ?? input.value;
      });

      setEditable(false);
    });
  }

  /* ---------------------------------------------------------
     مودال افزودن و ویرایش آدرس
  --------------------------------------------------------- */

  function initAddressModal() {
    const addButton = document.getElementById("add-address-btn");
    const overlay = document.getElementById("address-modal-overlay");
    const modalTitle = document.getElementById("address-modal-title");
    const closeButton = document.getElementById("address-modal-close");
    const cancelButton = document.getElementById("address-modal-cancel");
    const addressForm = document.getElementById("address-form");
    const addressIdField = document.getElementById("address_id");

    if (!overlay || !addressForm) return;

    const fieldMap = {
      title: "title",
      receiver: "receiver_name",
      phone: "phone_number",
      province: "province",
      city: "city",
      full: "full_address",
      postal: "postal_code",
    };

    function openModal(isEdit = false, data = {}) {
      overlay.classList.add("open");

      if (modalTitle) {
        modalTitle.textContent = isEdit ? "ویرایش آدرس" : "افزودن آدرس جدید";
      }

      if (isEdit) {
        if (addressIdField) addressIdField.value = data.id || "";

        Object.entries(fieldMap).forEach(([dataKey, fieldName]) => {
          const field = addressForm.elements.namedItem(fieldName);
          if (field) field.value = data[dataKey] || "";
        });

        if (addressForm.dataset.editAction && data.id) {
          addressForm.action = addressForm.dataset.editAction.replace("0", data.id);
        }
      } else {
        addressForm.reset();
        if (addressIdField) addressIdField.value = "";
        if (addressForm.dataset.createAction) {
          addressForm.action = addressForm.dataset.createAction;
        }
      }
    }

    function closeModal() {
      overlay.classList.remove("open");
    }

    addButton?.addEventListener("click", () => openModal(false));
    closeButton?.addEventListener("click", closeModal);
    cancelButton?.addEventListener("click", closeModal);

    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) closeModal();
    });

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && overlay.classList.contains("open")) {
        closeModal();
      }
    });

    document.querySelectorAll(".edit-address-btn").forEach((button) => {
      button.addEventListener("click", () => {
        openModal(true, {
          id: button.dataset.id,
          title: button.dataset.title,
          receiver: button.dataset.receiver,
          phone: button.dataset.phone,
          province: button.dataset.province,
          city: button.dataset.city,
          full: button.dataset.full,
          postal: button.dataset.postal,
        });
      });
    });
  }

  /* ---------------------------------------------------------
     دیدگاه‌های محصول
  --------------------------------------------------------- */

  function initReviews() {
    const root = document.getElementById("rvReviews");
    if (!root) return;

    root.classList.add("rv--js");

    const toFa = (value) =>
      String(value).replace(/\d/g, (digit) => FA_DIGITS[Number(digit)]).replace(".", "٫");

    const reduceMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;

    function countUp(element) {
      const target = Number.parseFloat(String(element.dataset.count).replace(",", ".")) || 0;

      if (reduceMotion) {
        element.textContent = toFa(target.toFixed(1));
        return;
      }

      const duration = 1100;
      const startedAt = performance.now();

      function step(now) {
        const progress = Math.min((now - startedAt) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);

        element.textContent = toFa((target * eased).toFixed(1));

        if (progress < 1) requestAnimationFrame(step);
      }

      requestAnimationFrame(step);
    }

    function buildRatingBars() {
      const box = root.querySelector("#rvBars");
      if (!box) return;

      const items = root.querySelectorAll(".rv__item");
      const counts = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
      const total = items.length;

      items.forEach((item) => {
        const rate = Number(item.dataset.rate);
        if (Object.prototype.hasOwnProperty.call(counts, rate)) counts[rate] += 1;
      });

      box.innerHTML = [5, 4, 3, 2, 1].map((star) => {
        const percentage = total ? (counts[star] / total) * 100 : 0;

        return `
          <div class="rv__bar">
            <span class="rv__bar-label">${toFa(star)} ستاره</span>
            <div class="rv__bar-track">
              <div class="rv__bar-fill" data-w="${percentage}"></div>
            </div>
            <span class="rv__bar-num">${toFa(counts[star])}</span>
          </div>
        `;
      }).join("");
    }

    let summaryStarted = false;

    function startSummary() {
      if (summaryStarted) return;
      summaryStarted = true;

      const average = root.querySelector(".rv__avg");
      if (average) countUp(average);

      requestAnimationFrame(() => {
        root.querySelectorAll(".rv__bar-fill").forEach((fill) => {
          fill.style.width = `${fill.dataset.w}%`;
        });
      });
    }

    buildRatingBars();

    const revealElements = root.querySelectorAll(".rv__reveal, .rv__summary, .rv__item");

    if ("IntersectionObserver" in window && !reduceMotion) {
      const observer = new IntersectionObserver((entries, currentObserver) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;

          entry.target.classList.add("is-in");

          if (entry.target.classList.contains("rv__summary")) {
            startSummary();
          }

          currentObserver.unobserve(entry.target);
        });
      }, { threshold: 0.15 });

      revealElements.forEach((element) => observer.observe(element));
    } else {
      revealElements.forEach((element) => element.classList.add("is-in"));
      startSummary();
    }

    const rateWrap = root.querySelector("#rvRate");
    const rateError = root.querySelector("#rvRateError");
    const form = root.querySelector("#rvForm");

    const currentRate = () => {
      const checked = rateWrap?.querySelector(".rv__radio:checked");
      return checked ? Number(checked.value) : 0;
    };

    function paintStars(value) {
      rateWrap?.querySelectorAll(".rv__star-btn").forEach((label) => {
        label.classList.toggle("is-on", Number(label.dataset.value) <= value);
      });
    }

    function popStar(label) {
      label.classList.remove("pop");
      void label.offsetWidth;
      label.classList.add("pop");
    }

    if (rateWrap) {
      rateWrap.querySelectorAll(".rv__star-btn").forEach((label) => {
        label.addEventListener("mouseenter", () => {
          paintStars(Number(label.dataset.value));
        });

        label.addEventListener("click", () => popStar(label));
      });

      rateWrap.querySelectorAll(".rv__radio").forEach((input) => {
        input.addEventListener("change", () => {
          paintStars(currentRate());
          if (rateError) rateError.textContent = "";
        });
      });

      rateWrap.addEventListener("mouseleave", () => paintStars(currentRate()));
      paintStars(currentRate());
    }

    if (!form || !rateWrap) return;

    const MIN_LENGTH = 10;
    const textField = form.querySelector("#rvText");
    const counter = form.querySelector("#rvCount");
    const textError = form.querySelector("#rvTextError");
    const submitButton = form.querySelector("#rvSubmit");

    if (!textField || !submitButton) return;

    textField.addEventListener("input", () => {
      if (counter) counter.textContent = toFa(textField.value.length);

      if (textField.value.trim().length >= MIN_LENGTH) {
        if (textError) textError.textContent = "";
        textField.classList.remove("is-invalid");
      }
    });

    form.addEventListener("submit", (event) => {
      let valid = true;
      let firstInvalid = null;

      if (!currentRate()) {
        if (rateError) rateError.textContent = "لطفاً امتیاز خود را انتخاب کنید.";
        valid = false;
        firstInvalid = rateWrap.querySelector(".rv__star-btn");
      }

      if (textField.value.trim().length < MIN_LENGTH) {
        if (textError) {
          textError.textContent = `متن دیدگاه باید حداقل ${toFa(MIN_LENGTH)} کاراکتر باشد.`;
        }

        textField.classList.add("is-invalid");
        valid = false;
        firstInvalid ||= textField;
      }

      if (!valid) {
        event.preventDefault();
        firstInvalid?.focus();
        return;
      }

      submitButton.classList.add("is-loading");
      submitButton.disabled = true;
    });

    window.addEventListener("pageshow", () => {
      submitButton.classList.remove("is-loading");
      submitButton.disabled = false;
    });
  }

  /* ---------------------------------------------------------
     کاتالوگ: قیمت، اعداد، مرتب‌سازی، صفحه‌بندی و فیلتر موبایل
  --------------------------------------------------------- */

  function initCatalog() {
    const root = document.querySelector(".catalog-page");
    if (!root) return;

    const priceUnit = root.dataset.priceUnit || "toman";

    function formatPrice(raw) {
      const normalized = String(raw ?? "").replace(/[^\d.]/g, "");
      const number = Number(normalized);

      if (!Number.isFinite(number)) return formatNumber(0);

      const toman = priceUnit === "rial" ? number / 10 : number;
      return formatNumber(Math.round(toman));
    }

    root.querySelectorAll("[data-price]").forEach((element) => {
      element.textContent = formatPrice(element.dataset.price);
    });

    root.querySelectorAll("[data-num]").forEach((element) => {
      element.childNodes.forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          node.nodeValue = toPersian(node.nodeValue);
        }
      });
    });

    const sortSelect = document.getElementById("cpSort");
    sortSelect?.addEventListener("change", () => {
      sortSelect.form?.requestSubmit();
    });

    root.querySelectorAll(".cp-pagination a[data-page]").forEach((link) => {
      const url = new URL(window.location.href);
      url.searchParams.set("page", link.dataset.page);
      link.href = `${url.pathname}${url.search}`;
    });

    const sidebar = document.getElementById("cpSidebar");
    const toggle = document.getElementById("cpFilterToggle");
    const closeButton = document.getElementById("cpFilterClose");
    const overlay = document.getElementById("cpOverlay");

    if (!sidebar || !toggle || !overlay) return;

    function setDrawerOpen(open) {
      sidebar.classList.toggle("is-open", open);
      overlay.hidden = !open;
      toggle.setAttribute("aria-expanded", String(open));
      document.body.style.overflow = open ? "hidden" : "";

      if (open) closeButton?.focus();
    }

    toggle.addEventListener("click", () => setDrawerOpen(true));
    overlay.addEventListener("click", () => setDrawerOpen(false));
    closeButton?.addEventListener("click", () => setDrawerOpen(false));

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && sidebar.classList.contains("is-open")) {
        setDrawerOpen(false);
        toggle.focus();
      }
    });

    const mediaQuery = window.matchMedia("(min-width: 901px)");
    const onBreakpointChange = (event) => {
      if (event.matches) setDrawerOpen(false);
    };

    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener("change", onBreakpointChange);
    } else {
      mediaQuery.addListener(onBreakpointChange);
    }
  }

  /* ---------------------------------------------------------
     افزودن AJAX محصول به سبد خرید Django
  --------------------------------------------------------- */

  function initAjaxCart() {
    document.querySelectorAll("form[data-add-to-cart]").forEach((form) => {
      form.addEventListener("submit", async (event) => {
        const button = form.querySelector('button[type="submit"]');

        // اگر دکمه submit وجود نداشته باشد، فرم با رفتار پیش‌فرض خودش ارسال می‌شود.
        if (!button) return;

        event.preventDefault();
        if (button.disabled) return;

        const label = button.querySelector(".cp-add-label");
        const originalText = label?.textContent || "";

        button.disabled = true;

        try {
          const response = await fetch(form.action, {
            method: "POST",
            headers: {
              "X-CSRFToken": getCsrfToken(form),
              "X-Requested-With": "XMLHttpRequest",
              "Accept": "application/json",
            },
            body: new FormData(form),
            credentials: "same-origin",
          });

          const data = await response.json().catch(() => ({}));

          if (!response.ok || data.success === false) {
            throw new Error(data.message || "خطا در افزودن محصول به سبد خرید.");
          }

          button.classList.add("is-added");
          if (label) label.textContent = "افزوده شد";

          showToast(data.message || "به سبد خرید اضافه شد.");
          updateCartCount(data.cart_count);

          window.setTimeout(() => {
            button.classList.remove("is-added");
            if (label) label.textContent = originalText;
          }, 1800);
        } catch (error) {
          showToast(error.message || "مشکلی پیش آمد؛ دوباره تلاش کنید.", true);
        } finally {
          button.disabled = false;
        }
      });
    });
  }

  /* ---------------------------------------------------------
     راه‌اندازی
  --------------------------------------------------------- */

  function init() {
    initHeader();
    buildTape();
    initProfileEdit();
    initAddressModal();
    initReviews();
    initCatalog();
    initAjaxCart();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }

  // فقط APIهای عمومی موردنیاز؛ بدون نگهداری داده‌های فروشگاه در localStorage.
  window.Lebasto = Object.freeze({
    showToast,
    updateCartCount,
    formatNumber,
  });
})();
