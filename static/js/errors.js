/* =========================================================
   پیراهن‌کده — errors.js
   مشترک بین صفحات ۴۰۰ / ۴۰۳ / ۴۰۴ / ۵۰۰
   ========================================================= */
(function () {
  "use strict";

  /* ---------- منوی موبایل ---------- */
  const hamburger = document.getElementById("hamburger");
  const mainNav = document.getElementById("main-nav");
  if (hamburger && mainNav) {
    hamburger.addEventListener("click", function () {
      hamburger.classList.toggle("open");
      mainNav.classList.toggle("open");
    });
  }

  /* ---------- نوار متر خیاطی (عنصر امضای سایت) ---------- */
  const ticks = document.querySelector(".tape-ticks");
  if (ticks) {
    const NS = "http://www.w3.org/2000/svg";
    for (let i = 0; i <= 60; i++) {
      const x = i * 20;
      const tall = i % 5 === 0;
      const line = document.createElementNS(NS, "line");
      line.setAttribute("x1", x);
      line.setAttribute("y1", 0);
      line.setAttribute("x2", x);
      line.setAttribute("y2", tall ? 16 : 9);
      ticks.appendChild(line);
      if (tall) {
        const t = document.createElementNS(NS, "text");
        t.setAttribute("x", x + 3);
        t.setAttribute("y", 26);
        t.setAttribute("font-size", 9);
        t.setAttribute("fill", "var(--ink)");
        t.setAttribute("opacity", ".35");
        t.setAttribute("font-family", "Vazirmatn");
        t.textContent = i;
        ticks.appendChild(t);
      }
    }
  }

  /* ---------- جستجو (فقط صفحهٔ ۴۰۴) ---------- */
  const searchForm = document.getElementById("error-search-form");
  if (searchForm) {
    searchForm.addEventListener("submit", function (e) {
      e.preventDefault();
      const q = searchForm.querySelector("input").value.trim();
      if (q) window.location.href = "/products/?q=" + encodeURIComponent(q);
    });
  }

  /* ---------- دکمهٔ بازگشت به صفحهٔ قبل ---------- */
  document.querySelectorAll("[data-go-back]").forEach(function (btn) {
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      if (window.history.length > 1) window.history.back();
      else window.location.href = "/";
    });
  });

  /* ---------- شمارش معکوس تلاش مجدد (فقط صفحهٔ ۵۰۰) ---------- */
  const countEl = document.getElementById("retry-count");
  const retryBtn = document.getElementById("retry-btn");
  if (countEl) {
    let seconds = parseInt(countEl.textContent, 10) || 30;
    const timer = setInterval(function () {
      seconds -= 1;
      countEl.textContent = seconds.toLocaleString("fa-IR");
      if (seconds <= 0) {
        clearInterval(timer);
        window.location.reload();
      }
    }, 1000);
    if (retryBtn) {
      retryBtn.addEventListener("click", function (e) {
        e.preventDefault();
        clearInterval(timer);
        window.location.reload();
      });
    }
  }
})();
