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
    const roots = document.querySelectorAll(".catalog-page");
    if (!roots.length) return;

    roots.forEach((root) => {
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
    });
    const root = roots[0];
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
    const nameInput = document.getElementById("id_name") || document.getElementById("id_title");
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
     استودیوی وبلاگ: ویرایشگر بلوکی، پیش‌نمایش و ذخیره خودکار
  --------------------------------------------------------- */

  function initAdminBlogEditor() {
    const form = document.getElementById("blog-editor-form");
    if (!form) return;

    const canvas = document.getElementById("bpe-canvas");
    const toolbar = document.getElementById("bpe-toolbar");
    const dataEl = document.getElementById("blog-editor-data");
    const hiddenInput = document.getElementById("id_description");
    const saveStateEl = document.getElementById("bpe-save-state");
    const saveTextEl = document.getElementById("bpe-save-text");
    const csrfInput = form.querySelector('input[name="csrfmiddlewaretoken"]');
    const csrf = csrfInput ? csrfInput.value : getCookie("csrftoken");
    const uploadUrl = form.dataset.uploadUrl || "";
    const autosaveUrl = form.dataset.autosaveUrl || "";
    const editUrlPattern = form.dataset.editUrl || "";

    const titleInput = document.getElementById("id_title");
    const briefInput = document.getElementById("id_brief_description");
    const slugInput = document.getElementById("id_slug");
    const tagInput = document.getElementById("id_tag");
    const tagsInput = document.getElementById("id_tags");
    const newCategoriesInput = document.getElementById("id_new_categories");
    const statusInput = document.getElementById("id_status");
    const publishedAtInput = document.getElementById("id_published_at");
    const seoTitleInput = document.getElementById("id_seo_title");
    const seoDescInput = document.getElementById("id_seo_description");
    const keywordInput = document.getElementById("id_focus_keyword");
    const imageInput = document.getElementById("id_image");

    let postId = form.dataset.postId ? Number(form.dataset.postId) : null;
    let blocks = [];
    try {
      const parsed = JSON.parse(dataEl ? dataEl.textContent : "[]");
      if (Array.isArray(parsed)) blocks = parsed;
    } catch (error) {
      blocks = [];
    }
    ensureIds(blocks);

    let activeId = null;
    let dirty = false;
    let saving = false;
    let submitting = false;
    let autosaveTimer = null;
    let previewTimer = null;
    let previewOpen = false;
    let previewFrame = null;
    let stagedImageUrls = [];
    let dragId = null;
    let filePickHandler = null;

    /* ---------- Helpers ---------- */

    const uid = () => "b" + Math.random().toString(36).slice(2, 10);
    const faDigits = (value) => String(value).replace(/\d/g, (digit) => FA_DIGITS[Number(digit)]);
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
    const esc = (value) =>
      String(value ?? "").replace(/[&<>"']/g, (char) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
      }[char]));

    const safeUrl = (raw, allowMailto = false) => {
      const url = String(raw ?? "").trim();
      if (!url) return "";
      if (/[\u0000-\u001f\u007f"'<>`\\]/.test(url)) return "";
      if (url.startsWith("//")) return "";
      const lower = url.toLowerCase();
      if (lower.startsWith("http://") || lower.startsWith("https://") || (lower.startsWith("/") && !lower.startsWith("//"))) return url;
      if (allowMailto && (lower.startsWith("mailto:") || lower.startsWith("tel:"))) return url;
      return "";
    };

    const RICH_TAGS = new Set(["STRONG", "B", "EM", "I", "U", "S", "STRIKE", "DEL", "MARK", "SPAN", "A", "BR", "CODE", "SUB", "SUP", "UL", "OL", "LI", "P"]);
    const DROP_TAGS = new Set(["SCRIPT", "STYLE", "IFRAME", "OBJECT", "EMBED", "NOSCRIPT", "TEMPLATE", "SVG", "MATH"]);
    const COLOR_RE = /^(#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(\s*,\s*(0|1|0?\.\d+))?\s*\)|transparent|[a-z]{3,20})$/i;

    function sanitizeRich(html) {
      const tpl = document.createElement("template");
      tpl.innerHTML = String(html ?? "");

      const walk = (node) => {
        Array.from(node.childNodes).forEach((child) => {
          if (child.nodeType === 8) {
            child.remove();
            return;
          }
          if (child.nodeType !== 1) return;
          const tag = child.tagName;
          if (DROP_TAGS.has(tag)) {
            child.remove();
            return;
          }
          if (!RICH_TAGS.has(tag)) {
            walk(child);
            const frag = document.createDocumentFragment();
            while (child.firstChild) frag.appendChild(child.firstChild);
            child.replaceWith(frag);
            return;
          }
          Array.from(child.attributes).forEach((attr) => {
            const name = attr.name.toLowerCase();
            if (tag === "A" && name === "href") {
              const url = safeUrl(attr.value, true);
              if (url) child.setAttribute("href", url);
              else child.removeAttribute("href");
            } else if (tag === "A" && name === "title") {
              // allowed
            } else if (tag === "A" && name === "target" && attr.value === "_blank") {
              child.setAttribute("rel", "noopener noreferrer nofollow");
            } else if ((tag === "SPAN" || tag === "MARK") && name === "style") {
              const kept = attr.value
                .split(";")
                .map((decl) => decl.trim())
                .filter(Boolean)
                .filter((decl) => {
                  const idx = decl.indexOf(":");
                  if (idx < 0) return false;
                  const prop = decl.slice(0, idx).trim().toLowerCase();
                  const val = decl.slice(idx + 1).trim();
                  if (prop === "color" || prop === "background-color") return COLOR_RE.test(val);
                  if (prop === "font-weight") return /^(bold|bolder|[1-9]00)$/.test(val);
                  if (prop === "font-style") return /^(italic|oblique)$/.test(val);
                  if (prop === "text-decoration" || prop === "text-decoration-line") return /^(none|underline|line-through)(\s+(underline|line-through))?$/.test(val);
                  return false;
                });
              if (kept.length) child.setAttribute("style", kept.join("; "));
              else child.removeAttribute("style");
            } else {
              child.removeAttribute(attr.name);
            }
          });
          walk(child);
        });
      };

      walk(tpl.content);
      return tpl.innerHTML;
    }

    function videoEmbed(raw) {
      const url = safeUrl(raw, false);
      if (!url) return null;
      const lower = url.toLowerCase();
      if (/\.(mp4|webm)(\?.*)?$/.test(lower)) return { kind: "file", src: url };
      let match = lower.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([a-z0-9_-]{6,20})/);
      if (match) return { kind: "iframe", src: `https://www.youtube-nocookie.com/embed/${match[1]}` };
      match = url.match(/aparat\.com\/(?:v|video)\/([A-Za-z0-9_-]{4,30})/);
      if (match) return { kind: "iframe", src: `https://www.aparat.com/video/video/embed/videohash/${match[1]}/vt/frame` };
      match = lower.match(/vimeo\.com\/(?:video\/)?(\d{5,15})/);
      if (match) return { kind: "iframe", src: `https://player.vimeo.com/video/${match[1]}` };
      return { kind: "link", src: url };
    }

    const TONES = [
      ["info", "اطلاع‌رسانی"], ["tip", "نکته"], ["success", "موفقیت"],
      ["warning", "هشدار"], ["danger", "خطا"],
    ];
    const LANGUAGES = [
      ["text", "متن"], ["html", "HTML"], ["css", "CSS"], ["javascript", "JavaScript"],
      ["python", "Python"], ["django", "Django"], ["sql", "SQL"], ["bash", "Bash"], ["json", "JSON"],
    ];

    const ICONS = {
      grip: '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/></svg>',
      up: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 15l6-6 6 6"/></svg>',
      down: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>',
      copy: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h10"/></svg>',
      trash: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
      image: '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="8.5" cy="9.5" r="1.6"/><path d="M21 16l-5-5-9 9"/></svg>',
    };

    function ensureIds(list) {
      if (!Array.isArray(list)) return;
      list.forEach((block) => {
        if (!block.id) block.id = uid();
        if (block.type === "columns" && Array.isArray(block.columns)) {
          block.columns.forEach((col) => {
            if (!Array.isArray(col.blocks)) col.blocks = [];
            ensureIds(col.blocks);
          });
        }
      });
    }

    function regenerateIds(block) {
      block.id = uid();
      if (block.type === "columns" && Array.isArray(block.columns)) {
        block.columns.forEach((col) => (col.blocks || []).forEach(regenerateIds));
      }
      return block;
    }

    function findInList(list, id, parent = null, colIndex = null) {
      if (!Array.isArray(list)) return null;
      for (let i = 0; i < list.length; i += 1) {
        const block = list[i];
        if (block.id === id) return { block, list, index: i, parent, colIndex };
        if (block.type === "columns" && Array.isArray(block.columns)) {
          for (let c = 0; c < block.columns.length; c += 1) {
            const found = findInList(block.columns[c].blocks || [], id, block, c);
            if (found) return found;
          }
        }
      }
      return null;
    }

    const activeEntry = () => (activeId ? findInList(blocks, activeId) : null);
    const activeBlock = () => (activeEntry() ? activeEntry().block : null);
    const isRich = (block) => Boolean(block && ["paragraph", "heading", "quote", "callout"].includes(block.type));

    function makeBlock(type) {
      const base = { id: uid(), type };
      switch (type) {
        case "paragraph": return { ...base, html: "", align: "right" };
        case "heading": return { ...base, level: 2, html: "", align: "right" };
        case "quote": return { ...base, html: "", cite: "", align: "right" };
        case "callout": return { ...base, tone: "info", title: "نکته", html: "" };
        case "image": return { ...base, url: "", alt: "", caption: "", align: "center", width: 100 };
        case "gallery": return { ...base, images: [], columns: 2 };
        case "table": return { ...base, headers: ["عنوان ۱", "عنوان ۲"], rows: [["", ""]] };
        case "button": return { ...base, text: "مشاهده محصولات", url: "", style: "primary", align: "right", new_tab: false };
        case "video": return { ...base, url: "", caption: "" };
        case "code": return { ...base, language: "text", code: "" };
        case "separator": return { ...base };
        case "columns": return { ...base, columns: [{ blocks: [] }, { blocks: [] }], ratios: [1, 1] };
        default: return { ...base, html: "", align: "right" };
      }
    }

    /* ---------- Small DOM helpers ---------- */

    function node(tag, className, text) {
      const el = document.createElement(tag);
      if (className) el.className = className;
      if (typeof text === "string") el.textContent = text;
      return el;
    }

    function optionsHtml(options, selected) {
      return options
        .map(([value, label]) => `<option value="${esc(value)}"${String(value) === String(selected) ? " selected" : ""}>${esc(label)}</option>`)
        .join("");
    }

    function inputEl(attrs) {
      const el = document.createElement("input");
      el.type = "text";
      el.className = "bpe-input";
      Object.entries(attrs || {}).forEach(([key, value]) => {
        if (key === "dataset") Object.entries(value).forEach(([d, v]) => (el.dataset[d] = v));
        else if (key in el) el[key] = value;
        else el.setAttribute(key, value);
      });
      return el;
    }

    function selectEl(options, selected, attrs) {
      const el = document.createElement("select");
      el.className = "bpe-select";
      el.innerHTML = optionsHtml(options, selected);
      Object.entries(attrs || {}).forEach(([key, value]) => {
        if (key === "dataset") Object.entries(value).forEach(([d, v]) => (el.dataset[d] = v));
        else if (key in el) el[key] = value;
        else el.setAttribute(key, value);
      });
      return el;
    }

    function editableEl(tag, className, html, placeholder) {
      const el = document.createElement(tag);
      el.className = `bpe-editable ${className || ""}`.trim();
      el.contentEditable = "true";
      el.dir = "rtl";
      el.dataset.field = "html";
      el.dataset.placeholder = placeholder || "";
      el.innerHTML = sanitizeRich(html || "");
      return el;
    }

    const alignCls = (align) => ("bp-align-" + (["right", "center", "left"].includes(align) ? align : "right"));

    /* ---------- Render blocks in the canvas ---------- */

    function blockTools(block, ctx) {
      const tools = node("div", "bpe-block-tools");
      const disabledUp = ctx.index <= 0;
      const disabledDown = ctx.index >= ctx.list.length - 1;
      tools.innerHTML = `
        <button type="button" class="bpe-tool bpe-drag" data-act="drag" draggable="true" title="برای جابه‌جایی بکشید" aria-label="جابه‌جایی بلوک">${ICONS.grip}</button>
        <button type="button" class="bpe-tool" data-act="up" title="انتقال به بالا" aria-label="انتقال به بالا"${disabledUp ? " disabled" : ""}>${ICONS.up}</button>
        <button type="button" class="bpe-tool" data-act="down" title="انتقال به پایین" aria-label="انتقال به پایین"${disabledDown ? " disabled" : ""}>${ICONS.down}</button>
        <button type="button" class="bpe-tool" data-act="duplicate" title="تکثیر بلوک" aria-label="تکثیر بلوک">${ICONS.copy}</button>
        <button type="button" class="bpe-tool bpe-tool-danger" data-act="delete" title="حذف بلوک" aria-label="حذف بلوک">${ICONS.trash}</button>`;
      return tools;
    }

    function renderBlock(block, ctx) {
      const wrap = node("div", `bpe-block bpe-type-${block.type}${block.id === activeId ? " is-active" : ""}`);
      wrap.dataset.id = block.id;
      wrap.dataset.type = block.type;
      if (block.align) wrap.dataset.align = block.align;
      wrap.appendChild(blockTools(block, ctx));
      const inner = node("div", "bpe-block-inner");
      renderBlockBody(block, inner, ctx);
      wrap.appendChild(inner);
      return wrap;
    }

    function renderBlockBody(block, inner, ctx) {
      switch (block.type) {
        case "paragraph": {
          inner.appendChild(editableEl("div", "bpe-p", block.html, "متن خود را بنویسید…"));
          break;
        }
        case "heading": {
          const level = [2, 3, 4].includes(Number(block.level)) ? Number(block.level) : 2;
          const tag = `h${level}`;
          inner.appendChild(editableEl(tag, `bpe-h bpe-h${level}`, block.html, "تیتر را بنویسید…"));
          break;
        }
        case "quote": {
          const quote = node("blockquote", `bpe-quote ${alignCls(block.align)}`);
          quote.appendChild(editableEl("div", "bpe-quote-text", block.html, "متن نقل‌قول…"));
          quote.appendChild(inputEl({
            placeholder: "نام گوینده (اختیاری)", value: block.cite || "", dataset: { field: "cite" }, "aria-label": "نام گوینده",
          }));
          inner.appendChild(quote);
          break;
        }
        case "callout": {
          const tone = ["info", "tip", "success", "warning", "danger"].includes(block.tone) ? block.tone : "info";
          const box = node("div", `bpe-callout bpe-callout-${tone}`);
          const head = node("div", "bpe-callout-head");
          head.appendChild(selectEl(TONES, tone, { dataset: { field: "tone" }, "aria-label": "نوع کادر" }));
          head.appendChild(inputEl({
            placeholder: "عنوان کادر", value: block.title || "", dataset: { field: "title" }, "aria-label": "عنوان کادر",
          }));
          box.appendChild(head);
          box.appendChild(editableEl("div", "bpe-callout-body", block.html, "متن کادر برجسته را بنویسید…"));
          inner.appendChild(box);
          break;
        }
        case "image": {
          const fig = node("figure", `bpe-figure bpe-img-align-${["right", "center", "left", "full"].includes(block.align) ? block.align : "center"}`);
          fig.style.setProperty("--w", `${block.width || 100}%`);
          if (block.url) {
            const img = node("img");
            img.src = safeUrl(block.url, false) || "";
            img.alt = block.alt || "";
            img.draggable = false;
            fig.appendChild(img);
            const handle = node("span", "bpe-resize-handle");
            handle.dataset.act = "resize";
            handle.title = "برای تغییر اندازه بکشید";
            fig.appendChild(handle);
          } else {
            const empty = node("div", "bpe-img-empty");
            empty.innerHTML = `<span class="bpe-empty-icon">${ICONS.image}</span><span>تصویری انتخاب نشده است</span>`;
            const pick = node("button", "bpe-mini-btn", "انتخاب تصویر");
            pick.type = "button";
            pick.dataset.act = "pick-image";
            empty.appendChild(pick);
            fig.appendChild(empty);
          }
          inner.appendChild(fig);

          const controls = node("div", "bpe-img-controls");
          const alignGroup = node("div", "bpe-seg");
          [["right", "راست"], ["center", "وسط"], ["left", "چپ"], ["full", "تمام‌عرض"]].forEach(([value, label]) => {
            const btn = node("button", `bpe-seg-btn${(block.align || "center") === value ? " is-active" : ""}`, label);
            btn.type = "button";
            btn.dataset.act = "img-align";
            btn.dataset.value = value;
            alignGroup.appendChild(btn);
          });
          controls.appendChild(alignGroup);

          const sizeGroup = node("label", "bpe-size");
          sizeGroup.appendChild(node("span", "", "اندازه"));
          const range = document.createElement("input");
          range.type = "range";
          range.min = "25";
          range.max = "100";
          range.step = "5";
          range.value = String(block.width || 100);
          range.dataset.field = "width";
          range.setAttribute("aria-label", "اندازه تصویر");
          sizeGroup.appendChild(range);
          const widthVal = node("b", "bpe-width-val", `${faDigits(block.width || 100)}٪`);
          sizeGroup.appendChild(widthVal);
          controls.appendChild(sizeGroup);

          const pickBtn = node("button", "bpe-mini-btn", "تغییر فایل");
          pickBtn.type = "button";
          pickBtn.dataset.act = "pick-image";
          controls.appendChild(pickBtn);
          const linkBtn = node("button", "bpe-mini-btn", "لینک تصویر");
          linkBtn.type = "button";
          linkBtn.dataset.act = "link-image";
          controls.appendChild(linkBtn);
          inner.appendChild(controls);

          const fields = node("div", "bpe-two-fields");
          fields.appendChild(inputEl({ placeholder: "متن جایگزین (alt) برای دسترس‌پذیری", value: block.alt || "", dataset: { field: "alt" }, "aria-label": "متن جایگزین" }));
          fields.appendChild(inputEl({ placeholder: "توضیح تصویر (اختیاری)", value: block.caption || "", dataset: { field: "caption" }, "aria-label": "توضیح تصویر" }));
          inner.appendChild(fields);
          break;
        }
        case "gallery": {
          const cols = clamp(Number(block.columns) || 2, 2, 4);
          const grid = node("div", "bpe-gallery-grid");
          grid.style.setProperty("--cols", String(cols));
          (block.images || []).forEach((image, index) => {
            const item = node("figure", "bpe-gallery-item");
            const img = node("img");
            img.src = safeUrl(image.url, false) || "";
            img.alt = image.caption || "";
            img.draggable = false;
            item.appendChild(img);
            const remove = node("button", "bpe-gallery-remove", "×");
            remove.type = "button";
            remove.dataset.act = "gallery-remove";
            remove.dataset.index = String(index);
            remove.title = "حذف تصویر";
            remove.setAttribute("aria-label", "حذف تصویر");
            item.appendChild(remove);
            item.appendChild(inputEl({
              placeholder: "توضیح تصویر…", value: image.caption || "",
              dataset: { field: "gallery-caption", index: String(index) }, "aria-label": "توضیح تصویر",
            }));
            grid.appendChild(item);
          });
          if (!block.images || !block.images.length) {
            const empty = node("div", "bpe-img-empty bpe-gallery-empty");
            empty.innerHTML = `<span class="bpe-empty-icon">${ICONS.image}</span><span>تصویری در گالری نیست</span>`;
            grid.appendChild(empty);
          }
          inner.appendChild(grid);

          const controls = node("div", "bpe-inline-controls");
          const addBtn = node("button", "bpe-mini-btn", "افزودن تصویر");
          addBtn.type = "button";
          addBtn.dataset.act = "gallery-pick";
          controls.appendChild(addBtn);
          const linkBtn = node("button", "bpe-mini-btn", "افزودن با لینک");
          linkBtn.type = "button";
          linkBtn.dataset.act = "gallery-link";
          controls.appendChild(linkBtn);
          controls.appendChild(selectEl([[2, "۲ ستون"], [3, "۳ ستون"], [4, "۴ ستون"]], cols, { dataset: { field: "columns" }, "aria-label": "تعداد ستون‌ها" }));
          inner.appendChild(controls);
          break;
        }
        case "table": {
          const headers = Array.isArray(block.headers) && block.headers.length ? block.headers : ["عنوان ۱", "عنوان ۲"];
          const rows = Array.isArray(block.rows) ? block.rows : [];
          const wrap = node("div", "bpe-table-wrap");
          const table = node("table", "bpe-table");
          const thead = document.createElement("thead");
          const headRow = document.createElement("tr");
          headers.forEach((cell, col) => {
            const th = node("th", "bpe-cell", cell);
            th.contentEditable = "true";
            th.dataset.cell = "h";
            th.dataset.col = String(col);
            th.dataset.placeholder = "عنوان";
            headRow.appendChild(th);
          });
          thead.appendChild(headRow);
          table.appendChild(thead);
          const tbody = document.createElement("tbody");
          rows.forEach((row, r) => {
            const tr = document.createElement("tr");
            headers.forEach((_, c) => {
              const td = node("td", "bpe-cell", row[c] ?? "");
              td.contentEditable = "true";
              td.dataset.cell = "r";
              td.dataset.row = String(r);
              td.dataset.col = String(c);
              td.dataset.placeholder = "…";
              tr.appendChild(td);
            });
            tbody.appendChild(tr);
          });
          table.appendChild(tbody);
          wrap.appendChild(table);
          inner.appendChild(wrap);

          const controls = node("div", "bpe-inline-controls");
          [["table-row", "افزودن ردیف"], ["table-col", "افزودن ستون"], ["table-del-col", "حذف ستون آخر"]].forEach(([act, label]) => {
            const btn = node("button", `bpe-mini-btn${act === "table-del-col" ? " bpe-mini-danger" : ""}`, label);
            btn.type = "button";
            btn.dataset.act = act;
            controls.appendChild(btn);
          });
          const hint = node("span", "bpe-inline-hint", "برای ویرایش، روی خانه‌ها کلیک کنید.");
          controls.appendChild(hint);
          inner.appendChild(controls);
          break;
        }
        case "button": {
          const row = node("div", `bpe-btn-preview-row ${alignCls(block.align)}`);
          const demo = node("a", `bpe-btn-demo bpe-style-${["primary", "outline", "soft"].includes(block.style) ? block.style : "primary"}`, block.text || "دکمه");
          demo.href = safeUrl(block.url, true) || "#";
          demo.tabIndex = -1;
          row.appendChild(demo);
          inner.appendChild(row);

          const grid = node("div", "bpe-two-fields bpe-two-fields-3");
          grid.appendChild(inputEl({ placeholder: "متن دکمه", value: block.text || "", dataset: { field: "text" }, "aria-label": "متن دکمه" }));
          grid.appendChild(inputEl({ placeholder: "نشانی لینک (https://… یا /shop/)", value: block.url || "", dataset: { field: "url" }, "aria-label": "نشانی لینک" }));
          grid.appendChild(selectEl([["primary", "اصلی (پررنگ)"], ["outline", "دور خط‌دار"], ["soft", "ملایم"]], block.style || "primary", { dataset: { field: "style" }, "aria-label": "سبک دکمه" }));
          grid.appendChild(selectEl([["right", "راست‌چین"], ["center", "وسط‌چین"], ["left", "چپ‌چین"]], block.align || "right", { dataset: { field: "align" }, "aria-label": "تراز دکمه" }));
          inner.appendChild(grid);

          const check = node("label", "bpe-check");
          const cb = document.createElement("input");
          cb.type = "checkbox";
          cb.checked = Boolean(block.new_tab);
          cb.dataset.field = "new_tab";
          check.appendChild(cb);
          check.appendChild(node("span", "", "باز شدن لینک در تب جدید"));
          inner.appendChild(check);
          break;
        }
        case "video": {
          const box = node("div", "bpe-video-box");
          renderVideoPreview(block, box);
          inner.appendChild(box);
          const fields = node("div", "bpe-two-fields");
          fields.appendChild(inputEl({
            placeholder: "لینک یوتیوب، آپارات، ویمیو یا فایل mp4", value: block.url || "",
            dataset: { field: "url" }, "aria-label": "نشانی ویدیو", dir: "ltr",
          }));
          fields.appendChild(inputEl({ placeholder: "توضیح ویدیو (اختیاری)", value: block.caption || "", dataset: { field: "caption" }, "aria-label": "توضیح ویدیو" }));
          inner.appendChild(fields);
          const hint = node("span", "bpe-inline-hint", "بعد از وارد کردن لینک، کادر را ترک کنید تا پیش‌نمایش ساخته شود.");
          inner.appendChild(hint);
          break;
        }
        case "code": {
          const head = node("div", "bpe-code-head");
          head.appendChild(selectEl(LANGUAGES, block.language || "text", { dataset: { field: "language" }, "aria-label": "زبان کد" }));
          head.appendChild(node("span", "bpe-code-hint", "کد به‌صورت امن و فقط‌خواندنی در سایت نمایش داده می‌شود."));
          inner.appendChild(head);
          const area = document.createElement("textarea");
          area.className = "bpe-code-input";
          area.dir = "ltr";
          area.spellcheck = false;
          area.rows = 5;
          area.placeholder = "کد را اینجا بنویسید…";
          area.dataset.field = "code";
          area.setAttribute("aria-label", "کد");
          area.value = block.code || "";
          inner.appendChild(area);
          break;
        }
        case "separator": {
          const sep = node("div", "bpe-sep-preview");
          sep.innerHTML = '<span></span><b>جداکننده</b><span></span>';
          inner.appendChild(sep);
          break;
        }
        case "columns": {
          const count = Array.isArray(block.columns) ? block.columns.length : 2;
          const controls = node("div", "bpe-col-controls");
          controls.appendChild(selectEl([[2, "۲ ستون"], [3, "۳ ستون"]], count, { dataset: { field: "column-count" }, "aria-label": "تعداد ستون‌ها" }));
          const ratioOptions = count === 3
            ? [["1,1,1", "مساوی"], ["2,1,1", "ستون راست پهن‌تر"], ["1,2,1", "ستون وسط پهن‌تر"], ["1,1,2", "ستون چپ پهن‌تر"]]
            : [["1,1", "مساوی"], ["2,1", "ستون راست پهن‌تر"], ["1,2", "ستون چپ پهن‌تر"]];
          controls.appendChild(selectEl(ratioOptions, (block.ratios || []).join(","), { dataset: { field: "ratios" }, "aria-label": "عرض ستون‌ها" }));
          controls.appendChild(node("span", "bpe-inline-hint", "در هر ستون می‌توانید متن، تصویر، دکمه و… بگذارید."));
          inner.appendChild(controls);

          const colsWrap = node("div", "bpe-columns");
          const ratios = (block.ratios || []).slice(0, count);
          while (ratios.length < count) ratios.push(1);
          colsWrap.style.gridTemplateColumns = ratios.map((r) => `${clamp(Number(r) || 1, 1, 3)}fr`).join(" ");
          block.columns.forEach((col, colIndex) => {
            const colEl = node("div", "bpe-col");
            colEl.appendChild(node("span", "bpe-col-label", `ستون ${faDigits(colIndex + 1)}`));
            const list = col.blocks || (col.blocks = []);
            list.forEach((child, childIndex) => {
              colEl.appendChild(renderBlock(child, { parent: block, colIndex, list, index: childIndex }));
            });
            if (!list.length) colEl.appendChild(node("div", "bpe-col-empty", "این ستون خالی است. یک بلوک اضافه کنید."));
            const add = selectEl(
              [["", "افزودن بلوک…"], ["paragraph", "متن"], ["heading", "تیتر"], ["image", "تصویر"], ["button", "دکمه"], ["quote", "نقل‌قول"], ["callout", "کادر برجسته"], ["code", "کد"], ["separator", "جداکننده"]],
              "",
              { className: "bpe-select bpe-col-add", dataset: { col: String(colIndex) }, "aria-label": "افزودن بلوک به ستون" }
            );
            colEl.appendChild(add);
            colsWrap.appendChild(colEl);
          });
          inner.appendChild(colsWrap);
          break;
        }
        default:
          inner.appendChild(editableEl("div", "bpe-p", block.html || "", "متن خود را بنویسید…"));
      }
    }

    function renderVideoPreview(block, box) {
      box.innerHTML = "";
      const embed = videoEmbed(block.url);
      if (!embed) {
        box.appendChild(node("div", "bpe-video-empty", "ویدیوی خود را اینجا قرار دهید؛ یوتیوب، آپارات، ویمیو یا فایل mp4."));
        return;
      }
      if (embed.kind === "iframe") {
        const frame = node("div", "bpe-video-frame");
        const iframe = document.createElement("iframe");
        iframe.src = embed.src;
        iframe.title = "پیش‌نمایش ویدیو";
        iframe.loading = "lazy";
        iframe.setAttribute("allowfullscreen", "");
        iframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
        frame.appendChild(iframe);
        box.appendChild(frame);
      } else if (embed.kind === "file") {
        const video = document.createElement("video");
        video.src = embed.src;
        video.controls = true;
        video.preload = "metadata";
        box.appendChild(video);
      } else {
        box.appendChild(node("div", "bpe-video-empty", "این لینک قابل پخش مستقیم نیست و به‌صورت دکمه «مشاهده ویدیو» نمایش داده می‌شود."));
      }
    }

    function renderCanvas() {
      canvas.innerHTML = "";
      if (!blocks.length) {
        const empty = node("div", "bpe-empty-state");
        empty.innerHTML = `
          <div class="bpe-empty-art">
            <svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v14H4z"/><path d="M8 9h8M8 13h8M8 16h5"/></svg>
          </div>
          <strong>نوشتن مطلب را شروع کنید</strong>
          <p>یک بلوک اضافه کنید و محتوای خود را بسازید. متن، تصویر، ویدیو و هر چیز دیگری را می‌توانید آزادانه بچینید.</p>
          <div class="bpe-empty-actions">
            <button type="button" class="bpe-btn bpe-btn-primary bpe-btn-sm" data-quick="paragraph">شروع با متن</button>
            <button type="button" class="bpe-btn bpe-btn-ghost bpe-btn-sm" data-quick="heading">افزودن تیتر</button>
            <button type="button" class="bpe-btn bpe-btn-ghost bpe-btn-sm" data-quick="image">افزودن تصویر</button>
          </div>`;
        canvas.appendChild(empty);
      } else {
        blocks.forEach((block, index) => {
          canvas.appendChild(renderBlock(block, { parent: null, colIndex: null, list: blocks, index }));
        });
      }
      syncHidden();
      updateToolbarState();
      updatePreview();
    }

    function syncHidden() {
      if (hiddenInput) hiddenInput.value = JSON.stringify(blocks);
    }

    /* ---------- Selection, focus, toolbar ---------- */

    function focusBlock(id, where = "end") {
      if (!id) return;
      const wrap = canvas.querySelector(`.bpe-block[data-id="${id}"]`);
      if (!wrap) return;
      const target = wrap.querySelector(".bpe-block-inner [contenteditable='true']") || wrap.querySelector(".bpe-block-inner input, .bpe-block-inner textarea, .bpe-block-inner select");
      if (!target) return;
      target.focus({ preventScroll: false });
      if (target.isContentEditable) {
        const range = document.createRange();
        range.selectNodeContents(target);
        range.collapse(where === "start");
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
      }
    }

    function updateToolbarState() {
      const block = activeBlock();
      const rich = isRich(block);
      toolbar.classList.toggle("is-disabled", !rich);
      toolbar.querySelectorAll("[data-needs-rich], [data-needs-block]").forEach((group) => {
        group.classList.toggle("is-off", !rich);
      });
      const hint = document.getElementById("bpe-tb-hint");
      if (hint) {
        hint.textContent = rich
          ? (block.type === "callout" ? "کادر برجسته فعال است." : "بلوک متنی فعال است.")
          : "برای قالب‌بندی، روی یک بلوک متنی کلیک کنید.";
      }
      if (!rich) return;

      const states = { bold: "bold", italic: "italic", underline: "underline", strikeThrough: "strikeThrough", insertUnorderedList: "insertUnorderedList", insertOrderedList: "insertOrderedList" };
      toolbar.querySelectorAll("[data-cmd]").forEach((btn) => {
        const cmd = btn.dataset.cmd;
        let on = false;
        if (states[cmd]) {
          try { on = document.queryCommandState(states[cmd]); } catch (error) { on = false; }
        }
        btn.classList.toggle("is-active", Boolean(on));
      });
      toolbar.querySelectorAll("[data-block]").forEach((btn) => {
        const value = btn.dataset.block;
        let on = false;
        if (value === "paragraph") on = block.type === "paragraph";
        else if (value === "quote") on = block.type === "quote";
        else if (value === "callout") on = block.type === "callout";
        else on = block.type === "heading" && Number(block.level) === Number(value.slice(1));
        btn.classList.toggle("is-active", on);
      });
      toolbar.querySelectorAll("[data-align]").forEach((btn) => {
        btn.classList.toggle("is-active", (block.align || "right") === btn.dataset.align);
      });
    }

    function closePalettes() {
      toolbar.querySelectorAll(".bpe-palette").forEach((palette) => (palette.hidden = true));
    }

    function afterFormat() {
      const entry = activeEntry();
      if (!entry) return;
      const wrap = canvas.querySelector(`.bpe-block[data-id="${entry.block.id}"]`);
      const ed = wrap ? wrap.querySelector("[contenteditable='true']") : null;
      if (ed) entry.block.html = ed.innerHTML;
      markDirty();
      updateToolbarState();
    }

    function applyFormatCommand(cmd) {
      const block = activeBlock();
      if (!isRich(block)) {
        showToast("اول روی یک بلوک متنی کلیک کنید.", true);
        return;
      }
      if (cmd === "link") {
        applyLink();
        return;
      }
      if (cmd === "clear") {
        try {
          document.execCommand("styleWithCSS", false, true);
          document.execCommand("removeFormat", false, null);
          document.execCommand("hiliteColor", false, "transparent");
        } catch (error) { /* ignore */ }
        afterFormat();
        return;
      }
      if (cmd === "inlineCode") {
        const sel = window.getSelection();
        if (!sel || !sel.rangeCount || sel.isCollapsed) {
          showToast("برای کد درون‌خطی، یک متن را انتخاب کنید.", true);
          return;
        }
        const text = sel.toString();
        try { document.execCommand("insertHTML", false, `<code>${esc(text)}</code>`); } catch (error) { /* ignore */ }
        afterFormat();
        return;
      }
      try {
        document.execCommand("styleWithCSS", false, true);
        document.execCommand(cmd, false, null);
      } catch (error) { /* ignore */ }
      afterFormat();
    }

    function applyColor(color) {
      const block = activeBlock();
      if (!isRich(block)) {
        showToast("اول روی یک بلوک متنی کلیک کنید.", true);
        return;
      }
      const palette = document.querySelector('.bpe-palette:not([hidden])');
      const isHighlight = palette && palette.id === "bpe-palette-highlight";
      try {
        document.execCommand("styleWithCSS", false, true);
        document.execCommand(isHighlight ? "hiliteColor" : "foreColor", false, color);
      } catch (error) { /* ignore */ }
      afterFormat();
    }

    function applyLink() {
      const block = activeBlock();
      if (!isRich(block)) return;
      const sel = window.getSelection();
      const savedRange = sel && sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
      const url = window.prompt("نشانی لینک را وارد کنید (https://… یا /shop/):", "https://");
      if (url === null) return;
      const safe = safeUrl(url, true);
      if (!safe) {
        showToast("نشانی لینک باید با https://، http://، mailto: یا / شروع شود.", true);
        return;
      }
      const entry = activeEntry();
      const wrap = canvas.querySelector(`.bpe-block[data-id="${entry.block.id}"]`);
      const ed = wrap ? wrap.querySelector("[contenteditable='true']") : null;
      if (ed) ed.focus();
      if (savedRange) {
        const range = document.createRange();
        range.setStart(savedRange.startContainer, savedRange.startOffset);
        range.setEnd(savedRange.endContainer, savedRange.endOffset);
        sel.removeAllRanges();
        sel.addRange(range);
      }
      if (savedRange && !savedRange.collapsed) {
        try { document.execCommand("createLink", false, safe); } catch (error) { /* ignore */ }
      } else {
        const text = window.prompt("متن لینک:", safe);
        if (text === null) return;
        try { document.execCommand("insertHTML", false, `<a href="${esc(safe)}">${esc(text || safe)}</a>`); } catch (error) { /* ignore */ }
      }
      afterFormat();
    }

    function convertBlock(type) {
      const entry = activeEntry();
      if (!entry) {
        showToast("اول روی یک بلوک متنی کلیک کنید.", true);
        return;
      }
      const block = entry.block;
      if (!isRich(block)) return;
      const html = block.html || "";
      const align = block.align || "right";
      if (type === "paragraph") {
        entry.block = { id: block.id, type: "paragraph", html, align };
      } else if (type === "quote") {
        entry.block = { id: block.id, type: "quote", html, cite: block.cite || "", align };
      } else if (type === "callout") {
        entry.block = { id: block.id, type: "callout", html, tone: block.tone || "info", title: block.title || "نکته" };
      } else if (/^h[234]$/.test(type)) {
        entry.block = { id: block.id, type: "heading", level: Number(type.slice(1)), html, align };
      } else {
        return;
      }
      entry.list.splice(entry.index, 1, entry.block);
      activeId = entry.block.id;
      renderCanvas();
      focusBlock(activeId, "end");
      markDirty();
    }

    /* ---------- Block actions ---------- */

    function hasBlockContent(block) {
      if (!block) return false;
      switch (block.type) {
        case "paragraph":
        case "quote":
          return Boolean((block.html || "").replace(/<[^>]*>/g, "").trim() || (block.cite || "").trim());
        case "heading":
        case "callout":
          return Boolean((block.html || "").replace(/<[^>]*>/g, "").trim() || (block.title || "").trim());
        case "image": return Boolean(block.url);
        case "gallery": return Array.isArray(block.images) && block.images.length > 0;
        case "table": return (block.rows || []).some((row) => (row || []).some((cell) => String(cell || "").trim()));
        case "button": return Boolean((block.url || "").trim());
        case "video": return Boolean((block.url || "").trim());
        case "code": return Boolean((block.code || "").trim());
        case "separator": return false;
        case "columns": return (block.columns || []).some((col) => (col.blocks || []).some(hasBlockContent));
        default: return false;
      }
    }

    function hasSavableContent() {
      return Boolean((titleInput && titleInput.value.trim()) || blocks.some(hasBlockContent));
    }

    function insertAtTop(block) {
      let index = blocks.length;
      const entry = activeEntry();
      if (entry) {
        if (entry.parent) {
          const parentIndex = blocks.indexOf(entry.parent);
          if (parentIndex > -1) index = parentIndex + 1;
        } else {
          index = entry.index + 1;
        }
      }
      blocks.splice(index, 0, block);
      activeId = block.id;
      renderCanvas();
      if (isRich(block)) focusBlock(block.id, "start");
      markDirty();
    }

    function addTopBlock(type) {
      if (type === "image") {
        pickFiles(false, async (files) => {
          if (!files.length) return;
          const url = await uploadImage(files[0]);
          if (!url) return;
          const block = makeBlock("image");
          block.url = url;
          insertAtTop(block);
        });
        return;
      }
      if (type === "gallery") {
        pickFiles(true, async (files) => {
          if (!files.length) return;
          const images = [];
          for (const file of files) {
            const url = await uploadImage(file);
            if (url) images.push({ url, caption: "" });
          }
          if (!images.length) return;
          const block = makeBlock("gallery");
          block.images = images;
          insertAtTop(block);
        });
        return;
      }
      insertAtTop(makeBlock(type));
    }

    function moveBlock(entry, direction) {
      const target = entry.index + direction;
      if (target < 0 || target >= entry.list.length) return;
      const [moved] = entry.list.splice(entry.index, 1);
      entry.list.splice(target, 0, moved);
      activeId = moved.id;
      renderCanvas();
      markDirty();
    }

    function duplicateBlock(entry) {
      const clone = regenerateIds(JSON.parse(JSON.stringify(entry.block)));
      entry.list.splice(entry.index + 1, 0, clone);
      activeId = clone.id;
      renderCanvas();
      markDirty();
    }

    function deleteBlock(entry) {
      const label = entry.block.type === "separator" ? "جداکننده" : "این بلوک";
      if (!window.confirm(`${label} حذف شود؟`)) return;
      entry.list.splice(entry.index, 1);
      activeId = null;
      renderCanvas();
      markDirty();
    }

    function updateButtonPreview(wrap, block) {
      const row = wrap.querySelector(".bpe-btn-preview-row");
      const demo = wrap.querySelector(".bpe-btn-demo");
      if (!row || !demo) return;
      row.className = `bpe-btn-preview-row ${alignCls(block.align)}`;
      demo.className = `bpe-btn-demo bpe-style-${["primary", "outline", "soft"].includes(block.style) ? block.style : "primary"}`;
      demo.textContent = block.text || "دکمه";
      demo.href = safeUrl(block.url, true) || "#";
    }

    /* ---------- Field events inside the canvas ---------- */

    function onFieldEvent(target, type) {
      const wrap = target.closest(".bpe-block");
      if (!wrap) return;
      const entry = findInList(blocks, wrap.dataset.id);
      if (!entry) return;
      const block = entry.block;

      if (target.dataset.cell) {
        if (type !== "input") return;
        if (target.dataset.cell === "h") {
          const col = Number(target.dataset.col);
          block.headers[col] = target.textContent;
        } else {
          const r = Number(target.dataset.row);
          const c = Number(target.dataset.col);
          if (block.rows[r]) block.rows[r][c] = target.textContent;
        }
        markDirty();
        return;
      }

      const field = target.dataset.field;
      if (!field) return;

      if (field === "html") {
        if (type !== "input") return;
        block.html = target.innerHTML;
        markDirty();
        return;
      }

      if (block.type === "video" && field === "url") {
        if (type !== "change") return;
        block.url = target.value.trim();
        renderCanvas();
        markDirty();
        return;
      }

      switch (field) {
        case "width": {
          block.width = clamp(Number(target.value) || 100, 25, 100);
          const fig = wrap.querySelector(".bpe-figure");
          if (fig) fig.style.setProperty("--w", `${block.width}%`);
          const val = wrap.querySelector(".bpe-width-val");
          if (val) val.textContent = `${faDigits(block.width)}٪`;
          break;
        }
        case "alt": {
          block.alt = target.value;
          const img = wrap.querySelector(".bpe-figure img");
          if (img) img.alt = target.value;
          break;
        }
        case "gallery-caption": {
          const image = (block.images || [])[Number(target.dataset.index)];
          if (image) image.caption = target.value;
          break;
        }
        case "columns": {
          block.columns = clamp(Number(target.value) || 2, 2, 4);
          const grid = wrap.querySelector(".bpe-gallery-grid");
          if (grid) grid.style.setProperty("--cols", String(block.columns));
          break;
        }
        case "tone": {
          block.tone = target.value;
          const box = wrap.querySelector(".bpe-callout");
          if (box) box.className = `bpe-callout bpe-callout-${target.value}`;
          break;
        }
        case "style":
        case "align":
        case "text":
        case "url":
        case "new_tab": {
          if (block.type === "button") {
            block[field] = field === "new_tab" ? target.checked : target.value;
            updateButtonPreview(wrap, block);
          } else {
            block[field] = target.value;
          }
          break;
        }
        case "language":
          block.language = target.value;
          break;
        case "column-count": {
          const count = clamp(Number(target.value) || 2, 2, 3);
          const cols = block.columns || (block.columns = []);
          while (cols.length < count) cols.push({ blocks: [] });
          if (cols.length > count) cols.length = count;
          const ratios = (block.ratios || []).slice(0, count);
          while (ratios.length < count) ratios.push(1);
          block.ratios = ratios;
          renderCanvas();
          markDirty();
          return;
        }
        case "ratios": {
          block.ratios = String(target.value).split(",").map((n) => clamp(parseInt(n, 10) || 1, 1, 3));
          const colsWrap = wrap.querySelector(".bpe-columns");
          if (colsWrap) colsWrap.style.gridTemplateColumns = block.ratios.map((r) => `${r}fr`).join(" ");
          break;
        }
        default:
          block[field] = target.value;
      }
      markDirty();
    }

    /* ---------- File uploads ---------- */

    const fileInput = document.createElement("input");
    fileInput.type = "file";
    fileInput.accept = "image/*";
    fileInput.hidden = true;
    form.appendChild(fileInput);
    fileInput.addEventListener("change", async () => {
      const files = Array.from(fileInput.files || []);
      const handler = filePickHandler;
      filePickHandler = null;
      fileInput.value = "";
      if (handler) await handler(files);
    });

    function pickFiles(multiple, handler) {
      fileInput.multiple = Boolean(multiple);
      filePickHandler = handler;
      fileInput.click();
    }

    async function uploadImage(file) {
      if (!file) return "";
      if (!file.type || !file.type.startsWith("image/")) {
        showToast("فقط فایل تصویری مجاز است.", true);
        return "";
      }
      if (file.size > 8 * 1024 * 1024) {
        showToast("حجم تصویر نباید بیشتر از ۸ مگابایت باشد.", true);
        return "";
      }
      setSaveState("saving", "در حال بارگذاری تصویر…");
      const data = new FormData();
      data.append("image", file);
      try {
        const response = await fetch(uploadUrl, {
          method: "POST",
          headers: { "X-CSRFToken": csrf, "X-Requested-With": "XMLHttpRequest" },
          body: data,
          credentials: "same-origin",
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || !result.ok || !result.url) {
          throw new Error(result.error || "بارگذاری تصویر انجام نشد.");
        }
        setSaveState(dirty ? "dirty" : "saved", dirty ? "تغییرات ذخیره نشده" : "تصویر بارگذاری شد");
        return result.url;
      } catch (error) {
        showToast(error.message || "بارگذاری تصویر انجام نشد.", true);
        setSaveState("error", "بارگذاری تصویر ناموفق بود");
        return "";
      }
    }

    async function handleDroppedFiles(fileList) {
      const files = Array.from(fileList || []).filter((file) => file.type && file.type.startsWith("image/"));
      if (!files.length) return;
      for (const file of files) {
        const url = await uploadImage(file);
        if (url) {
          const block = makeBlock("image");
          block.url = url;
          blocks.push(block);
          activeId = block.id;
        }
      }
      renderCanvas();
      markDirty();
    }

    /* ---------- Canvas events ---------- */

    canvas.addEventListener("click", async (event) => {
      const quick = event.target.closest("[data-quick]");
      if (quick) {
        addTopBlock(quick.dataset.quick);
        return;
      }
      if (event.target.closest(".bpe-btn-demo")) {
        event.preventDefault();
        return;
      }
      const addSelect = event.target.closest(".bpe-col-add");
      if (addSelect) return;
      const btn = event.target.closest("[data-act]");
      if (!btn) return;
      const wrap = btn.closest(".bpe-block");
      if (!wrap) return;
      const entry = findInList(blocks, wrap.dataset.id);
      if (!entry) return;
      const block = entry.block;
      activeId = block.id;
      const act = btn.dataset.act;
      if (act === "resize" || act === "drag") return;

      switch (act) {
        case "up": moveBlock(entry, -1); break;
        case "down": moveBlock(entry, 1); break;
        case "duplicate": duplicateBlock(entry); break;
        case "delete": deleteBlock(entry); break;
        case "img-align": {
          block.align = btn.dataset.value;
          activeId = block.id;
          renderCanvas();
          markDirty();
          break;
        }
        case "pick-image": {
          pickFiles(false, async (files) => {
            if (!files.length) return;
            const url = await uploadImage(files[0]);
            if (!url) return;
            block.url = url;
            activeId = block.id;
            renderCanvas();
            markDirty();
          });
          break;
        }
        case "link-image": {
          const url = window.prompt("نشانی تصویر (https://… یا /media/…):", block.url || "");
          if (url === null) return;
          const safe = safeUrl(url, false);
          if (!safe) {
            showToast("نشانی تصویر باید با https://، http:// یا / شروع شود.", true);
            return;
          }
          block.url = safe;
          activeId = block.id;
          renderCanvas();
          markDirty();
          break;
        }
        case "gallery-pick": {
          pickFiles(true, async (files) => {
            if (!files.length) return;
            const added = [];
            for (const file of files) {
              const url = await uploadImage(file);
              if (url) added.push({ url, caption: "" });
            }
            if (!added.length) return;
            if (!Array.isArray(block.images)) block.images = [];
            block.images.push(...added);
            activeId = block.id;
            renderCanvas();
            markDirty();
          });
          break;
        }
        case "gallery-link": {
          const url = window.prompt("نشانی تصویر (https://… یا /media/…):", "https://");
          if (url === null) return;
          const safe = safeUrl(url, false);
          if (!safe) {
            showToast("نشانی تصویر باید با https://، http:// یا / شروع شود.", true);
            return;
          }
          if (!Array.isArray(block.images)) block.images = [];
          block.images.push({ url: safe, caption: "" });
          activeId = block.id;
          renderCanvas();
          markDirty();
          break;
        }
        case "gallery-remove": {
          block.images.splice(Number(btn.dataset.index), 1);
          activeId = block.id;
          renderCanvas();
          markDirty();
          break;
        }
        case "table-row": {
          block.rows.push(block.headers.map(() => ""));
          activeId = block.id;
          renderCanvas();
          markDirty();
          break;
        }
        case "table-col": {
          if (block.headers.length >= 6) {
            showToast("حداکثر ۶ ستون برای جدول مجاز است.", true);
            break;
          }
          block.headers.push(`ستون ${faDigits(block.headers.length + 1)}`);
          block.rows.forEach((row) => row.push(""));
          activeId = block.id;
          renderCanvas();
          markDirty();
          break;
        }
        case "table-del-col": {
          if (block.headers.length <= 1) {
            showToast("جدول باید حداقل یک ستون داشته باشد.", true);
            break;
          }
          block.headers.pop();
          block.rows.forEach((row) => row.pop());
          activeId = block.id;
          renderCanvas();
          markDirty();
          break;
        }
        default: break;
      }
    });

    canvas.addEventListener("input", (event) => onFieldEvent(event.target, "input"));
    canvas.addEventListener("change", (event) => {
      const target = event.target;
      if (target.classList && target.classList.contains("bpe-col-add")) {
        const wrap = target.closest(".bpe-block");
        const entry = wrap ? findInList(blocks, wrap.dataset.id) : null;
        const type = target.value;
        if (entry && entry.block.type === "columns" && type) {
          const col = entry.block.columns[Number(target.dataset.col)];
          if (col) {
            if (!Array.isArray(col.blocks)) col.blocks = [];
            const child = makeBlock(type);
            col.blocks.push(child);
            activeId = child.id;
            renderCanvas();
            focusBlock(child.id);
            markDirty();
          }
        }
        return;
      }
      onFieldEvent(target, "change");
    });

    canvas.addEventListener("focusin", (event) => {
      const wrap = event.target.closest(".bpe-block");
      if (!wrap) return;
      if (activeId !== wrap.dataset.id) {
        activeId = wrap.dataset.id;
        canvas.querySelectorAll(".bpe-block.is-active").forEach((el) => el.classList.remove("is-active"));
        wrap.classList.add("is-active");
      }
      updateToolbarState();
    });

    document.addEventListener("selectionchange", () => {
      if (document.activeElement && canvas.contains(document.activeElement)) updateToolbarState();
    });

    canvas.addEventListener("paste", (event) => {
      const target = event.target.closest("[contenteditable='true']");
      if (!target) return;
      event.preventDefault();
      const text = (event.clipboardData || window.clipboardData).getData("text/plain") || "";
      try { document.execCommand("insertText", false, text); } catch (error) { target.textContent += text; }
    });

    canvas.addEventListener("keydown", (event) => {
      if (event.isComposing) return;
      const cell = event.target.closest(".bpe-cell");
      if (cell) {
        if (event.key === "Enter") event.preventDefault();
        return;
      }
      const target = event.target.closest(".bpe-editable");
      if (!target) return;
      const wrap = target.closest(".bpe-block");
      const entry = wrap ? findInList(blocks, wrap.dataset.id) : null;
      if (!entry) return;

      if (event.key === "Enter" && event.shiftKey) {
        event.preventDefault();
        try { document.execCommand("insertLineBreak", false, null); } catch (error) { /* ignore */ }
        return;
      }

      if (event.key === "Enter" && !event.ctrlKey && !event.metaKey) {
        const sel = window.getSelection();
        if (!sel || !sel.rangeCount) return;
        const range = sel.getRangeAt(0);
        const startEl = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
        if (startEl && startEl.closest("li") && target.contains(startEl)) return; // let the browser add a list item
        event.preventDefault();
        splitRichBlock(entry, target, range);
        return;
      }

      if (event.key === "Backspace" && !event.ctrlKey && !event.metaKey) {
        const sel = window.getSelection();
        if (!sel || !sel.isCollapsed) return;
        const plain = target.textContent.replace(/\u200c/g, "").trim();
        const hasOnlyBreak = target.innerHTML.replace(/<br\s*\/?>/gi, "").trim() === "";
        if (!plain && hasOnlyBreak && (entry.list.length > 1 || entry.parent)) {
          event.preventDefault();
          const previous = entry.list[entry.index - 1];
          entry.list.splice(entry.index, 1);
          activeId = previous ? previous.id : null;
          renderCanvas();
          if (previous) focusBlock(previous.id, "end");
          markDirty();
        }
      }
    });

    function splitRichBlock(entry, editable, range) {
      const tailRange = document.createRange();
      tailRange.selectNodeContents(editable);
      try { tailRange.setStart(range.endContainer, range.endOffset); } catch (error) { return; }
      const fragment = tailRange.extractContents();
      const holder = document.createElement("div");
      holder.appendChild(fragment);
      const afterHtml = holder.innerHTML;
      const beforeHtml = editable.innerHTML;
      entry.block.html = beforeHtml;
      const next = makeBlock("paragraph");
      next.html = afterHtml;
      entry.list.splice(entry.index + 1, 0, next);
      activeId = next.id;
      renderCanvas();
      focusBlock(next.id, "start");
      markDirty();
    }

    /* ---------- Drag and drop ---------- */

    canvas.addEventListener("dragstart", (event) => {
      const handle = event.target.closest(".bpe-drag");
      if (!handle) return;
      const wrap = handle.closest(".bpe-block");
      if (!wrap) return;
      dragId = wrap.dataset.id;
      event.dataTransfer.effectAllowed = "move";
      try { event.dataTransfer.setData("text/plain", dragId); } catch (error) { /* ignore */ }
      wrap.classList.add("is-dragging");
    });

    canvas.addEventListener("dragend", () => {
      dragId = null;
      canvas.querySelectorAll(".is-dragging, .is-drop-before, .is-drop-after").forEach((el) => {
        el.classList.remove("is-dragging", "is-drop-before", "is-drop-after");
      });
    });

    canvas.addEventListener("dragover", (event) => {
      const types = event.dataTransfer ? Array.from(event.dataTransfer.types || []) : [];
      if (types.includes("Files")) {
        event.preventDefault();
        return;
      }
      const wrap = event.target.closest(".bpe-block");
      if (!wrap || !dragId) return;
      const source = findInList(blocks, dragId);
      const target = findInList(blocks, wrap.dataset.id);
      if (!source || !target || source.list !== target.list || source.block.id === target.block.id) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = "move";
      const rect = wrap.getBoundingClientRect();
      const before = event.clientY < rect.top + rect.height / 2;
      canvas.querySelectorAll(".is-drop-before, .is-drop-after").forEach((el) => el.classList.remove("is-drop-before", "is-drop-after"));
      wrap.classList.add(before ? "is-drop-before" : "is-drop-after");
    });

    canvas.addEventListener("drop", (event) => {
      const types = event.dataTransfer ? Array.from(event.dataTransfer.types || []) : [];
      if (types.includes("Files")) {
        event.preventDefault();
        handleDroppedFiles(event.dataTransfer.files);
        return;
      }
      const wrap = event.target.closest(".bpe-block");
      if (!wrap || !dragId) return;
      event.preventDefault();
      const source = findInList(blocks, dragId);
      const target = findInList(blocks, wrap.dataset.id);
      if (!source || !target || source.list !== target.list || source.block.id === target.block.id) return;
      const rect = wrap.getBoundingClientRect();
      const placeAfter = event.clientY >= rect.top + rect.height / 2;
      const moved = source.block;
      source.list.splice(source.index, 1);
      const targetAfter = findInList(blocks, wrap.dataset.id);
      if (!targetAfter) return;
      const targetIndex = targetAfter.index + (placeAfter ? 1 : 0);
      source.list.splice(targetIndex, 0, moved);
      dragId = null;
      activeId = moved.id;
      renderCanvas();
      markDirty();
    });

    /* ---------- Image resize handle ---------- */

    canvas.addEventListener("pointerdown", (event) => {
      const handle = event.target.closest(".bpe-resize-handle");
      if (!handle) return;
      const wrap = handle.closest(".bpe-block");
      const entry = wrap ? findInList(blocks, wrap.dataset.id) : null;
      if (!entry) return;
      const fig = wrap.querySelector(".bpe-figure");
      const holder = wrap.querySelector(".bpe-block-inner") || wrap;
      const startX = event.clientX;
      const startWidth = Number(entry.block.width) || 100;
      const holderWidth = holder.getBoundingClientRect().width || 600;
      event.preventDefault();
      try { handle.setPointerCapture(event.pointerId); } catch (error) { /* ignore */ }

      const onMove = (moveEvent) => {
        const delta = ((startX - moveEvent.clientX) / holderWidth) * 100;
        const next = clamp(Math.round((startWidth + delta) / 5) * 5, 25, 100);
        entry.block.width = next;
        if (fig) fig.style.setProperty("--w", `${next}%`);
        const val = wrap.querySelector(".bpe-width-val");
        if (val) val.textContent = `${faDigits(next)}٪`;
        const range = wrap.querySelector('input[data-field="width"]');
        if (range) range.value = String(next);
      };
      const onUp = () => {
        handle.removeEventListener("pointermove", onMove);
        handle.removeEventListener("pointerup", onUp);
        handle.removeEventListener("pointercancel", onUp);
        markDirty();
      };
      handle.addEventListener("pointermove", onMove);
      handle.addEventListener("pointerup", onUp);
      handle.addEventListener("pointercancel", onUp);
    });

    /* ---------- Toolbar events ---------- */

    toolbar.addEventListener("mousedown", (event) => {
      if (event.target.closest("button")) event.preventDefault();
    });

    toolbar.addEventListener("click", (event) => {
      const popBtn = event.target.closest("[data-pop]");
      if (popBtn) {
        const palette = document.getElementById(popBtn.dataset.pop === "text-color" ? "bpe-palette-text" : "bpe-palette-highlight");
        const willShow = palette && palette.hidden;
        closePalettes();
        if (palette && willShow) palette.hidden = false;
        return;
      }
      const colorBtn = event.target.closest("[data-color]");
      if (colorBtn) {
        applyColor(colorBtn.dataset.color);
        closePalettes();
        return;
      }
      const cmdBtn = event.target.closest("[data-cmd]");
      if (cmdBtn) {
        applyFormatCommand(cmdBtn.dataset.cmd);
        return;
      }
      const blockBtn = event.target.closest("[data-block]");
      if (blockBtn) {
        convertBlock(blockBtn.dataset.block);
        return;
      }
      const alignBtn = event.target.closest("[data-align]");
      if (alignBtn) {
        const entry = activeEntry();
        if (!entry || !isRich(entry.block)) {
          showToast("اول روی یک بلوک متنی کلیک کنید.", true);
          return;
        }
        entry.block.align = alignBtn.dataset.align;
        renderCanvas();
        focusBlock(entry.block.id, "end");
        markDirty();
      }
    });

    document.addEventListener("click", (event) => {
      if (!event.target.closest(".bpe-tb-pop")) closePalettes();
    });

    /* ---------- Add-block library ---------- */

    document.getElementById("bpe-add-grid")?.addEventListener("click", (event) => {
      const btn = event.target.closest("[data-add]");
      if (!btn) return;
      addTopBlock(btn.dataset.add);
    });

    /* ---------- Sidebar fields, counters, SEO preview ---------- */

    const valueOf = (input) => (input ? input.value.trim() : "");

    function updateSideMeta() {
      const briefLen = briefInput ? briefInput.value.length : 0;
      const briefCount = document.getElementById("bpe-brief-count");
      if (briefCount) briefCount.textContent = faDigits(briefLen);

      const seoTitleLen = seoTitleInput ? seoTitleInput.value.length : 0;
      const seoDescLen = seoDescInput ? seoDescInput.value.length : 0;
      const seoTitleCount = document.getElementById("bpe-seo-title-count");
      const seoDescCount = document.getElementById("bpe-seo-desc-count");
      if (seoTitleCount) {
        seoTitleCount.textContent = `${faDigits(seoTitleLen)}/${faDigits(70)}`;
        seoTitleCount.classList.toggle("is-over", seoTitleLen > 70);
      }
      if (seoDescCount) {
        seoDescCount.textContent = `${faDigits(seoDescLen)}/${faDigits(160)}`;
        seoDescCount.classList.toggle("is-over", seoDescLen > 160);
      }

      const previewTitle = document.getElementById("bpe-seo-preview-title");
      const previewDesc = document.getElementById("bpe-seo-preview-desc");
      const previewUrl = document.getElementById("bpe-seo-url");
      if (previewTitle) previewTitle.textContent = valueOf(seoTitleInput) || valueOf(titleInput) || "عنوان مطلب در نتایج گوگل";
      if (previewDesc) previewDesc.textContent = valueOf(seoDescInput) || valueOf(briefInput) || "توضیح متا اینجا نمایش داده می‌شود.";
      const slugValue = slugInput && slugInput.value.trim() ? slugInput.value.trim() : "نامک-مطلب";
      if (previewUrl) previewUrl.textContent = `/blog/post/${slugValue}/detail/`;

      updatePublishNote();
    }

    function updatePublishNote() {
      const note = document.getElementById("bpe-publish-note");
      const text = document.getElementById("bpe-publish-note-text");
      if (!note || !text) return;
      const status = statusInput ? statusInput.value : "draft";
      const when = publishedAtInput ? publishedAtInput.value.trim() : "";
      let kind = "draft";
      let label = "";
      if (status === "published") {
        if (when) {
          kind = "scheduled";
          label = `مطلب در زمان «${when}» به‌صورت خودکار روی سایت می‌رود (اگر این زمان در آینده باشد).`;
        } else {
          kind = "live";
          label = "مطلب فوراً در سایت منتشر می‌شود.";
        }
      } else if (status === "draft") {
        label = "این مطلب پیش‌نویس است و در سایت دیده نمی‌شود.";
      } else if (status === "pending") {
        kind = "pending";
        label = "این مطلب در انتظار بررسی است و هنوز در سایت دیده نمی‌شود.";
      } else {
        kind = "rejected";
        label = "این مطلب رد شده و در سایت نمایش داده نمی‌شود.";
      }
      note.className = `bpe-publish-note is-${kind}`;
      text.textContent = label;
    }

    function setSaveState(kind, text) {
      if (!saveStateEl || !saveTextEl) return;
      saveStateEl.className = `bpe-save-state is-${kind || "idle"}`;
      saveTextEl.textContent = text || "";
    }

    function scheduleAutosave() {
      window.clearTimeout(autosaveTimer);
      if (!autosaveUrl) return;
      autosaveTimer = window.setTimeout(() => autosave(), 4000);
    }

    function markDirty() {
      dirty = true;
      syncHidden();
      setSaveState("dirty", "تغییرات ذخیره نشده");
      updatePreview();
      scheduleAutosave();
    }

    function buildPayload() {
      const categoryIds = Array.from(form.querySelectorAll('input[name="categories"]:checked'))
        .map((input) => Number(input.value))
        .filter((value) => Number.isFinite(value));
      return {
        post_id: postId || null,
        title: valueOf(titleInput),
        slug: valueOf(slugInput),
        tag: valueOf(tagInput),
        brief_description: valueOf(briefInput),
        tags: valueOf(tagsInput),
        description: blocks,
        categories: categoryIds,
        new_categories: valueOf(newCategoriesInput),
        seo_title: valueOf(seoTitleInput),
        seo_description: valueOf(seoDescInput),
        focus_keyword: valueOf(keywordInput),
      };
    }

    async function autosave() {
      if (saving || !dirty || !hasSavableContent()) return;
      const payload = buildPayload();
      const snapshot = JSON.stringify(payload);
      saving = true;
      window.clearTimeout(autosaveTimer);
      setSaveState("saving", "در حال ذخیره خودکار…");
      try {
        const response = await fetch(autosaveUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-CSRFToken": csrf,
            "X-Requested-With": "XMLHttpRequest",
          },
          credentials: "same-origin",
          body: JSON.stringify(payload),
        });
        const result = await response.json().catch(() => ({}));
        if (!response.ok || !result.ok) throw new Error(result.error || "ذخیره خودکار انجام نشد.");
        if (!postId && result.id) {
          postId = Number(result.id);
          const editUrl = editUrlPattern.replace(/\/0\/edit\/?$/, `/${result.id}/edit/`);
          form.action = editUrl;
          form.dataset.postId = String(postId);
          if (result.edit_url) window.history.replaceState({ postId }, "", result.edit_url);
        }
        const stillDirty = JSON.stringify(buildPayload()) !== snapshot;
        dirty = stillDirty;
        if (!stillDirty) {
          setSaveState("saved", `ذخیره خودکار · ${result.saved_at || ""}`.trim());
        } else {
          setSaveState("dirty", "تغییرات ذخیره نشده");
          scheduleAutosave();
        }
      } catch (error) {
        setSaveState("error", "ذخیره خودکار ناموفق بود");
        showToast(error.message || "ذخیره خودکار انجام نشد.", true);
      } finally {
        saving = false;
      }
    }

    window.setInterval(() => {
      if (dirty && !saving && !submitting) autosave();
    }, 20000);

    form.addEventListener("input", (event) => {
      if (canvas.contains(event.target)) return;
      if (event.target === hiddenInput) return;
      updateSideMeta();
      markDirty();
    });

    form.addEventListener("change", (event) => {
      if (canvas.contains(event.target)) return;
      if (event.target === hiddenInput) return;
      updateSideMeta();
      markDirty();
    });

    form.addEventListener("submit", () => {
      submitting = true;
      window.clearTimeout(autosaveTimer);
      syncHidden();
    });

    window.addEventListener("beforeunload", (event) => {
      if (dirty && !submitting) {
        event.preventDefault();
        event.returnValue = "";
      }
    });

    /* ---------- Live preview ---------- */

    const previewOverlay = document.createElement("div");
    previewOverlay.className = "bpe-preview-overlay";
    previewOverlay.hidden = true;
    previewOverlay.dataset.device = "desktop";
    previewOverlay.innerHTML = `
      <div class="bpe-preview-shell" role="dialog" aria-modal="true" aria-label="پیش‌نمایش زنده مطلب">
        <div class="bpe-preview-top">
          <div class="bpe-preview-title">
            <span class="bpe-preview-badge">پیش‌نمایش زنده</span>
            <strong>نمای صفحه مطلب</strong>
          </div>
          <div class="bpe-preview-devices" role="group" aria-label="اندازه نمایش">
            <button type="button" data-device="desktop" class="is-active">دسکتاپ</button>
            <button type="button" data-device="tablet">تبلت</button>
            <button type="button" data-device="mobile">موبایل</button>
          </div>
          <button type="button" class="bpe-preview-close" aria-label="بستن پیش‌نمایش">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
            بستن
          </button>
        </div>
        <div class="bpe-preview-stage" id="bpe-preview-stage">
          <article class="bpe-preview-article" id="bpe-preview-article">
            <div class="bpe-preview-head">
              <span class="bpe-pv-tag" id="bpe-pv-tag"></span>
              <h1 id="bpe-pv-title"></h1>
              <p id="bpe-pv-brief"></p>
            </div>
            <div class="bpe-pv-cover" id="bpe-pv-cover" hidden></div>
            <div class="article-body bp-article-body" id="bpe-pv-body"></div>
            <div class="bpe-pv-footer">پایان پیش‌نمایش · این صفحه فقط برای شما نمایش داده می‌شود.</div>
          </article>
        </div>
      </div>`;
    document.body.appendChild(previewOverlay);

    const previewBody = previewOverlay.querySelector("#bpe-pv-body");
    const previewStage = previewOverlay.querySelector("#bpe-preview-stage");

    function featuredPreviewUrl() {
      const img = form.querySelector(".image-row .ap-image-preview-img");
      if (img && !img.hidden && img.getAttribute("src")) return img.getAttribute("src");
      return "";
    }

    function previewRich(tag, className, html) {
      const el = document.createElement(tag);
      el.className = className;
      el.innerHTML = sanitizeRich(html || "");
      return el;
    }

    function buildPreviewBlock(block) {
      switch (block.type) {
        case "paragraph": {
          if (!(block.html || "").replace(/<[^>]*>/g, "").trim() && !(block.html || "").includes("<br")) return null;
          return previewRich("p", `bp-p ${alignCls(block.align)}`, block.html);
        }
        case "heading": {
          const level = [2, 3, 4].includes(Number(block.level)) ? Number(block.level) : 2;
          return previewRich(`h${level}`, `bp-heading bp-h${level} ${alignCls(block.align)}`, block.html);
        }
        case "quote": {
          const quote = previewRich("blockquote", `bp-quote ${alignCls(block.align)}`, block.html);
          if (block.cite) quote.appendChild(node("cite", "", block.cite));
          return quote;
        }
        case "callout": {
          const tone = ["info", "tip", "success", "warning", "danger"].includes(block.tone) ? block.tone : "info";
          const box = node("div", `bp-callout bp-callout-${tone}`);
          if (block.title) box.appendChild(node("div", "bp-callout-title", block.title));
          box.appendChild(previewRich("div", "bp-callout-body", block.html));
          return box;
        }
        case "image": {
          const fig = node("figure", `bp-figure bp-img-align-${["right", "center", "left", "full"].includes(block.align) ? block.align : "center"}`);
          fig.style.setProperty("--bp-w", `${clamp(Number(block.width) || 100, 25, 100)}%`);
          const url = safeUrl(block.url, false);
          if (url) {
            const img = node("img");
            img.src = url;
            img.alt = block.alt || "";
            img.loading = "lazy";
            fig.appendChild(img);
          } else {
            fig.appendChild(node("div", "bp-image-empty", "تصویر انتخاب نشده است"));
          }
          if (block.caption) fig.appendChild(node("figcaption", "", block.caption));
          return fig;
        }
        case "gallery": {
          const images = (block.images || []).filter((image) => safeUrl(image.url, false));
          if (!images.length) return null;
          const cols = clamp(Number(block.columns) || 2, 2, 4);
          const wrap = node("div", `bp-gallery bp-gallery-${cols}`);
          wrap.style.setProperty("--bp-cols", String(cols));
          images.forEach((image) => {
            const fig = node("figure", "bp-gallery-item");
            const img = node("img");
            img.src = safeUrl(image.url, false);
            img.alt = image.caption || "";
            img.loading = "lazy";
            fig.appendChild(img);
            if (image.caption) fig.appendChild(node("figcaption", "", image.caption));
            wrap.appendChild(fig);
          });
          return wrap;
        }
        case "table": {
          const wrap = node("div", "bp-table-wrap");
          const table = node("table", "bp-table");
          const thead = document.createElement("thead");
          const headRow = document.createElement("tr");
          (block.headers || []).forEach((cell) => headRow.appendChild(node("th", "", cell)));
          thead.appendChild(headRow);
          table.appendChild(thead);
          const tbody = document.createElement("tbody");
          (block.rows || []).forEach((row) => {
            const tr = document.createElement("tr");
            (block.headers || []).forEach((_, col) => tr.appendChild(node("td", "", row[col] ?? "")));
            tbody.appendChild(tr);
          });
          table.appendChild(tbody);
          wrap.appendChild(table);
          return wrap;
        }
        case "button": {
          const row = node("div", `bp-button-row ${alignCls(block.align)}`);
          const link = node("a", `bp-btn bp-btn-${["primary", "outline", "soft"].includes(block.style) ? block.style : "primary"}`, block.text || "دکمه");
          link.href = safeUrl(block.url, true) || "#";
          if (block.new_tab) {
            link.target = "_blank";
            link.rel = "noopener noreferrer nofollow";
          }
          row.appendChild(link);
          return row;
        }
        case "video": {
          const embed = videoEmbed(block.url);
          if (!embed) return node("div", "bp-video bp-video-empty", "نشانی ویدیو را وارد کنید");
          const fig = node("figure", "bp-video");
          if (embed.kind === "iframe") {
            const frame = node("div", "bp-video-frame");
            const iframe = document.createElement("iframe");
            iframe.src = embed.src;
            iframe.title = "ویدیو";
            iframe.loading = "lazy";
            iframe.setAttribute("allow", "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture");
            iframe.setAttribute("allowfullscreen", "");
            iframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
            frame.appendChild(iframe);
            fig.appendChild(frame);
          } else if (embed.kind === "file") {
            const video = document.createElement("video");
            video.src = embed.src;
            video.controls = true;
            video.preload = "metadata";
            fig.appendChild(video);
          } else {
            const row = node("div", "bp-button-row bp-align-center");
            const link = node("a", "bp-btn bp-btn-outline", "مشاهده ویدیو");
            link.href = embed.src;
            link.target = "_blank";
            link.rel = "noopener noreferrer nofollow";
            row.appendChild(link);
            return row;
          }
          if (block.caption) fig.appendChild(node("figcaption", "bp-video-caption", block.caption));
          return fig;
        }
        case "code": {
          const wrap = node("div", "bp-code-wrap");
          const head = node("div", "bp-code-head");
          head.appendChild(node("span", "", block.language || "text"));
          wrap.appendChild(head);
          const pre = node("pre", "bp-code");
          pre.dir = "ltr";
          pre.appendChild(node("code", "", block.code || ""));
          wrap.appendChild(pre);
          return wrap;
        }
        case "separator":
          return node("hr", "bp-sep");
        case "columns": {
          const columns = Array.isArray(block.columns) ? block.columns : [];
          const ratios = (block.ratios || []).slice(0, columns.length);
          while (ratios.length < columns.length) ratios.push(1);
          const wrap = node("div", "bp-columns");
          wrap.style.gridTemplateColumns = ratios.map((r) => `${clamp(Number(r) || 1, 1, 3)}fr`).join(" ");
          columns.forEach((col) => {
            const colEl = node("div", "bp-col");
            (col.blocks || []).forEach((child) => {
              const rendered = buildPreviewBlock(child);
              if (rendered) colEl.appendChild(rendered);
            });
            wrap.appendChild(colEl);
          });
          return wrap;
        }
        default:
          return null;
      }
    }

    function renderPreview() {
      if (!previewOpen) return;
      const title = valueOf(titleInput) || "عنوان مطلب شما";
      const brief = valueOf(briefInput);
      const tag = valueOf(tagInput) || "وبلاگ";
      const checkedCats = Array.from(form.querySelectorAll('input[name="categories"]:checked'))
        .map((input) => {
          const label = input.closest("label");
          const span = label ? label.querySelector("span") : null;
          return span ? span.textContent.trim() : "";
        })
        .filter(Boolean);
      previewOverlay.querySelector("#bpe-pv-tag").textContent = [tag, ...checkedCats.slice(0, 2)].join(" · ") + " · پیش‌نمایش";
      previewOverlay.querySelector("#bpe-pv-title").textContent = title;
      const briefEl = previewOverlay.querySelector("#bpe-pv-brief");
      briefEl.textContent = brief;
      briefEl.hidden = !brief;

      const cover = previewOverlay.querySelector("#bpe-pv-cover");
      const coverUrl = featuredPreviewUrl();
      cover.innerHTML = "";
      cover.hidden = !coverUrl;
      if (coverUrl) {
        const img = node("img");
        img.src = coverUrl;
        img.alt = title;
        cover.appendChild(img);
      }

      previewBody.innerHTML = "";
      let rendered = 0;
      blocks.forEach((block) => {
        const el = buildPreviewBlock(block);
        if (el) {
          previewBody.appendChild(el);
          rendered += 1;
        }
      });
      if (!rendered) previewBody.appendChild(node("div", "bpe-pv-empty", "هنوز محتوایی برای نمایش نیست. یک بلوک اضافه کنید و شروع به نوشتن کنید."));
      previewStage.scrollTop = 0;
    }

    function updatePreview() {
      if (!previewOpen) return;
      window.clearTimeout(previewTimer);
      previewTimer = window.setTimeout(renderPreview, 90);
    }

    function openPreview() {
      previewOpen = true;
      previewOverlay.hidden = false;
      document.body.classList.add("bpe-preview-open");
      renderPreview();
      const closeBtn = previewOverlay.querySelector(".bpe-preview-close");
      if (closeBtn) closeBtn.focus();
    }

    function closePreview() {
      previewOpen = false;
      previewOverlay.hidden = true;
      document.body.classList.remove("bpe-preview-open");
      const btn = document.getElementById("bpe-preview-btn");
      if (btn) btn.focus();
    }

    document.getElementById("bpe-preview-btn")?.addEventListener("click", openPreview);
    previewOverlay.querySelector(".bpe-preview-close")?.addEventListener("click", closePreview);
    previewOverlay.addEventListener("click", (event) => {
      if (event.target === previewOverlay) closePreview();
    });
    previewOverlay.querySelectorAll("[data-device]").forEach((btn) => {
      btn.addEventListener("click", () => {
        previewOverlay.dataset.device = btn.dataset.device;
        previewOverlay.querySelectorAll("[data-device]").forEach((other) => other.classList.toggle("is-active", other === btn));
      });
    });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      if (!previewOverlay.hidden) {
        closePreview();
        return;
      }
      closePalettes();
    });

    /* ---------- Init ---------- */

    // Move categories + SEO cards below the editor so the side column stays balanced.
    const layoutEl = form.querySelector(".bpe-layout");
    const sideEl = form.querySelector(".bpe-side");
    if (layoutEl && sideEl) {
      const sideCards = Array.from(sideEl.children).filter((el) => el.classList.contains("bpe-side-card"));
      if (sideCards.length >= 4) {
        const bottomEl = node("div", "bpe-bottom");
        bottomEl.appendChild(sideCards[2]);
        bottomEl.appendChild(sideCards[3]);
        layoutEl.insertAdjacentElement("afterend", bottomEl);
      }
    }

    try {
      document.execCommand("styleWithCSS", false, true);
      document.execCommand("defaultParagraphSeparator", false, "p");
    } catch (error) { /* ignore */ }

    updateSideMeta();
    renderCanvas();
    setSaveState("idle", form.dataset.lastSaved ? `آخرین ذخیره: ${form.dataset.lastSaved}` : "آماده برای نوشتن");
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
    initAdminBlogEditor();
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
