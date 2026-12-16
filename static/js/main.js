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
     پنل مدیریت: افزودن/ویرایش محصول، پیش‌نمایش قیمت و ردیف‌ها
  --------------------------------------------------------- */

  function initAdminProduct() {
    const page = document.querySelector(".ap-page");
    if (!page) return;

    const toNumber = (value) => {
      const n = parseInt(String(value || "").replace(/[^\d]/g, ""), 10);
      return Number.isNaN(n) ? 0 : n;
    };

    /*slug auto-fill*/
    const nameInput = document.getElementById("id_name");
    const slugInput = document.getElementById("id_slug");

    const makeSlug = (text) =>
      String(text || "")
        .trim()
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s-]/gu, "")
        .replace(/\s+/g, "-");

    if (nameInput && slugInput) {
      let slugTouched = slugInput.value.trim() !== "";
      slugInput.addEventListener("input", () => {
        slugTouched = slugInput.value.trim() !== "";
      });
      nameInput.addEventListener("input", () => {
        if (!slugTouched) slugInput.value = makeSlug(nameInput.value);
      });
    }

    /*price preview*/
    const pricePreview = document.getElementById("ap-price-preview-value");
    const oldPricePreview = document.getElementById("ap-old-price-value");
    const priceInput = document.getElementById("id_price");
    const discountInput = document.getElementById("id_discount_percent");

    const updatePricePreview = () => {
      if (!pricePreview) return;
      const price = toNumber(priceInput ? priceInput.value : 0);
      const discount = Math.min(100, Math.max(0, toNumber(discountInput ? discountInput.value : 0)));
      const finalPrice = Math.round(price - (price * discount) / 100);

      pricePreview.textContent = `${formatNumber(finalPrice)} تومان`;
      if (oldPricePreview) {
        oldPricePreview.textContent = discount > 0 ? `${formatNumber(price)} تومان` : "";
        oldPricePreview.hidden = discount === 0;
      }
      pricePreview.classList.add("ap-bump");
      window.setTimeout(() => pricePreview.classList.remove("ap-bump"), 180);
    };

    [priceInput, discountInput].forEach((input) => {
      if (input) input.addEventListener("input", updatePricePreview);
    });
    updatePricePreview();

    /*image preview*/
    const updateImagePreview = (input) => {
      const row = input.closest(".formset-row");
      if (!row) return;
      const preview = row.querySelector(".ap-image-preview");
      const img = row.querySelector(".ap-image-preview-img");
      const fileName = row.querySelector(".ap-file-name");
      const file = input.files && input.files[0];

      if (file) {
        if (img.src && img.src.indexOf("blob:") === 0) URL.revokeObjectURL(img.src);
        img.src = URL.createObjectURL(file);
        img.hidden = false;
        preview.classList.add("has-image");
        if (fileName) fileName.textContent = file.name;
      } else {
        img.hidden = true;
        img.removeAttribute("src");
        preview.classList.remove("has-image");
        if (fileName) fileName.textContent = "";
      }
    };

    const syncMainRows = () => {
      page.querySelectorAll(".image-row").forEach((row) => {
        const checkbox = row.querySelector(".image-main-checkbox");
        row.classList.toggle("ap-main-row", Boolean(checkbox && checkbox.checked));
      });
    };

    const renumberVariants = () => {
      page.querySelectorAll("#variants-rows .variant-row").forEach((row, index) => {
        const badge = row.querySelector(".ap-row-badge-text");
        if (badge) badge.textContent = `تنوع ${toPersian(index + 1)}`;
      });
    };

    /*add row from template*/
    page.querySelectorAll("[data-add-row]").forEach((button) => {
      button.addEventListener("click", () => {
        const prefix = button.getAttribute("data-add-row");
        const rows = document.getElementById(`${prefix}-rows`);
        const template = document.getElementById(`${prefix}-empty-form`);
        const totalInput = document.getElementById(`id_${prefix}-TOTAL_FORMS`);
        if (!rows || !template || !totalInput) return;
        const index = parseInt(totalInput.value, 10);

        const html = template.innerHTML.replace(/__prefix__/g, index);
        const helper = document.createElement("div");
        helper.innerHTML = html.trim();
        const row = helper.firstElementChild;
        row.classList.add("ap-row-enter");
        rows.appendChild(row);
        totalInput.value = index + 1;

        row.addEventListener("animationend", () => row.classList.remove("ap-row-enter"), { once: true });
        if (prefix === "variants") renumberVariants();
        syncMainRows();
      });
    });

    /*change events — image previews, main image, color swatch*/
    page.addEventListener("change", (event) => {
      const target = event.target;

      if (target.matches(".image-row input[type='file']")) {
        updateImagePreview(target);
      }

      if (target.matches(".image-main-checkbox")) {
        if (target.checked) {
          page.querySelectorAll(".image-main-checkbox").forEach((checkbox) => {
            if (checkbox !== target) checkbox.checked = false;
          });
        }
        syncMainRows();
      }

      if (target.matches(".ap-color-code input")) {
        const swatch = target.closest(".ap-new-fields")?.querySelector(".ap-swatch");
        const value = target.value.trim();
        if (swatch) {
          swatch.style.background = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value) ? value : "#f0f0f2";
        }
      }
    });

    page.addEventListener("input", (event) => {
      const target = event.target;
      if (!target.matches(".ap-color-code input")) return;
      const swatch = target.closest(".ap-new-fields")?.querySelector(".ap-swatch");
      const value = target.value.trim();
      if (swatch) {
        swatch.style.background = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value) ? value : "#f0f0f2";
      }
    });

    /*click events — remove row, stock stepper*/
    page.addEventListener("click", (event) => {
      const removeBtn = event.target.closest(".row-remove-btn");
      if (removeBtn) {
        const row = removeBtn.closest(".formset-row");
        if (!row) return;
        const deleteInput = row.querySelector('input[type="checkbox"][name$="-DELETE"]');

        row.classList.add("ap-row-leave");
        const finish = () => {
          if (deleteInput) {
            deleteInput.checked = true;
            row.classList.add("is-removed");
          } else {
            const parent = row.parentElement;
            row.remove();
            if (parent && parent.id === "variants-rows") renumberVariants();
          }
          syncMainRows();
        };
        row.addEventListener("animationend", finish, { once: true });
        window.setTimeout(finish, 250);
        return;
      }

      const stepBtn = event.target.closest(".ap-step-btn");
      if (stepBtn) {
        const input = stepBtn.closest(".ap-stock")?.querySelector("input");
        if (!input) return;
        const step = parseInt(stepBtn.getAttribute("data-step"), 10) || 0;
        input.value = Math.max(0, toNumber(input.value) + step);
      }
    });

    /*steps scroll-spy*/
    const steps = Array.from(page.querySelectorAll(".ap-step"));
    const sections = [];
    steps.forEach((step) => {
      const id = (step.getAttribute("href") || "").replace("#", "");
      const section = document.getElementById(id);
      if (section) sections.push({ step, section });
    });

    if (sections.length && "IntersectionObserver" in window) {
      const observer = new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          sections.forEach((item) => item.step.classList.toggle("active", item.section === entry.target));
        });
      }, { rootMargin: "-30% 0px -60% 0px" });
      sections.forEach((item) => observer.observe(item.section));
    }
    steps[0]?.classList.add("active");

    syncMainRows();
    renumberVariants();
  }

  /* ---------------------------------------------------------
     پنل مدیریت: مودال تایید برای حذف و تغییر وضعیت
  --------------------------------------------------------- */

  function initAdminConfirm() {
    if (!document.querySelector("form[data-confirm]")) return;

    const overlay = document.createElement("div");
    overlay.className = "adm-confirm-overlay";
    overlay.innerHTML = `
      <div class="adm-confirm-box" role="dialog" aria-modal="true" aria-labelledby="admConfirmTitle">
        <div class="adm-confirm-icon">!</div>
        <h3 id="admConfirmTitle">تایید عملیات</h3>
        <p id="admConfirmText"></p>
        <div class="adm-confirm-actions">
          <button type="button" class="adm-btn adm-btn-ghost" data-confirm-cancel>انصراف</button>
          <button type="button" class="adm-btn adm-btn-danger" data-confirm-ok>بله، انجام بده</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);

    const textEl = overlay.querySelector("#admConfirmText");
    const okButton = overlay.querySelector("[data-confirm-ok]");
    const cancelButton = overlay.querySelector("[data-confirm-cancel]");
    let pendingForm = null;

    const close = () => {
      overlay.classList.remove("open");
      pendingForm = null;
    };

    document.addEventListener("submit", (event) => {
      const form = event.target;
      if (!form.matches || !form.matches("form[data-confirm]")) return;
      if (form.dataset.confirmed === "1") return;
      event.preventDefault();
      pendingForm = form;
      textEl.textContent = form.dataset.confirm || "آیا مطمئن هستید؟";
      overlay.classList.add("open");
      okButton.focus();
    });

    okButton.addEventListener("click", () => {
      const form = pendingForm;
      close();
      if (form) {
        form.dataset.confirmed = "1";
        form.submit();
      }
    });

    cancelButton.addEventListener("click", close);
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) close();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && overlay.classList.contains("open")) close();
    });
  }

  /* ---------------------------------------------------------
     جزئیات سفارش: کپی اطلاعات درگاه پرداخت
  --------------------------------------------------------- */

  function initAdminCopy() {
    const buttons = document.querySelectorAll("[data-copy]");
    if (!buttons.length) return;

    buttons.forEach((button) => {
      button.addEventListener("click", async () => {
        const text = button.getAttribute("data-copy") || "";
        let ok = false;

        try {
          if (navigator.clipboard && window.isSecureContext) {
            await navigator.clipboard.writeText(text);
            ok = true;
          }
        } catch (error) {
          ok = false;
        }

        if (!ok) {
          const area = document.createElement("textarea");
          area.value = text;
          area.setAttribute("readonly", "");
          area.style.position = "fixed";
          area.style.opacity = "0";
          document.body.appendChild(area);
          area.select();
          try {
            ok = document.execCommand("copy");
          } catch (error) {
            ok = false;
          }
          area.remove();
        }

        showToast(ok ? "اطلاعات کپی شد." : "کپی انجام نشد.", !ok);
      });
    });
  }

  /* ---------------------------------------------------------
     پیشخوان مدیریت: شمارش انیمیشنی آمار
  --------------------------------------------------------- */

  function initAdminStats() {
    const nodes = document.querySelectorAll("[data-count]");
    if (!nodes.length) return;

    const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let formatter;
    try {
      formatter = new Intl.NumberFormat("fa-IR");
    } catch (error) {
      formatter = null;
    }
    const format = (value) => (formatter ? formatter.format(value) : String(value));

    nodes.forEach((node) => {
      const target = parseFloat(node.dataset.count) || 0;
      if (reduceMotion || target <= 0) {
        node.textContent = format(target);
        return;
      }
      const duration = 900;
      let startTime = null;
      const step = (timestamp) => {
        if (startTime === null) startTime = timestamp;
        const progress = Math.min((timestamp - startTime) / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        node.textContent = format(Math.round(target * eased));
        if (progress < 1) window.requestAnimationFrame(step);
      };
      window.requestAnimationFrame(step);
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
    initAdminProduct();
    initAdminConfirm();
    initAdminCopy();
    initAdminStats();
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
