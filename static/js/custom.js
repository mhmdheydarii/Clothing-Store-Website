
function formatPriceInToman(element) {
    if (!element) return;

    const normalizeDigits = (value) =>
        String(value).replace(/[۰-۹٠-٩]/g, (digit) => {
            const code = digit.charCodeAt(0);

            return String(
                code >= 0x06F0 && code <= 0x06F9
                    ? code - 0x06F0
                    : code - 0x0660
            );
        });

    // اولویت با قیمت خام ذخیره‌شده در data-price است.
    const rawValue =
        element.dataset.price ??
        element.dataset.rawPrice ??
        element.textContent;

    const normalized = normalizeDigits(rawValue);
    const rawPrice = normalized.replace(/[^\d]/g, "");

    // اگر قیمت معتبر نبود، محتوای عنصر را تغییر نده.
    if (!rawPrice) return;

    // نگهداری قیمت خام برای جلوگیری از فرمت چندباره
    element.dataset.rawPrice = rawPrice;

    const formatter = new Intl.NumberFormat("fa-IR");
    element.textContent = `${formatter.format(Number(rawPrice))} تومان`;
}

document.addEventListener("DOMContentLoaded", function () {
    document.querySelectorAll(".formatted-price").forEach(element => {
        formatPriceInToman(element);
    });
});


document.addEventListener("DOMContentLoaded", function () {
    let priceElements = document.querySelectorAll('.formatted-price');
    priceElements.forEach(element => formatPriceInToman(element));
});

function changePage(page_number) {
    let current_url_params = new URLSearchParams(window.location.search)
    current_url_params.set("page", page_number)
    let new_url = window.location.pathname + "?" + current_url_params.toString()
    window.location.href = new_url
}

// تامبنیل گالری
document.querySelectorAll("[data-img]").forEach(img => {
    img.addEventListener("click", () => {
        document.getElementById("gallery-main-img").src = img.dataset.img;
        document.querySelectorAll("[data-img]").forEach(i => i.classList.remove("active"));
        img.classList.add("active");
    });
});

// تب‌ها
document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
        document.querySelectorAll(".tab-btn").forEach(b => b.classList.remove("active"));
        document.querySelectorAll(".tab-panel").forEach(p => p.classList.remove("active"));
        btn.classList.add("active");
        document.querySelector(`[data-panel="${btn.dataset.tab}"]`).classList.add("active");
    });
});

function closePopup() {
    document.getElementById('popup-overlay').style.display = 'none';
}