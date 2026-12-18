
document.addEventListener("DOMContentLoaded", () => {
    const widget = document.getElementById("aiChatWidget");
    if (!widget) return;

    const $ = (id) => document.getElementById(id);

    const endpoint = new URL(
        widget.dataset.endpoint || "/ai/chat/",
        window.location.origin
    );

    // Endpoint must belong to this website.
    if (endpoint.origin !== window.location.origin) return;

    const toggle = $("aiChatToggle");
    const box = $("aiChatBox");
    const closeBtn = $("aiChatClose");
    const menuBtn = $("aiMenuBtn");
    const menu = $("aiMenu");
    const clearBtn = $("aiClearBtn");
    const form = $("aiChatForm");
    const input = $("aiChatInput");
    const sendBtn = $("aiChatSend");
    const list = $("aiChatMessages");
    const chipsBox = $("aiChatSuggestions");

    const SVG_NS = "http://www.w3.org/2000/svg";

    // Separate storage for each authenticated user / guest.
    const scope = widget.dataset.chatScope || "guest";
    const STORAGE_KEY = `aiChat:v3:${scope}`;
    const STORAGE_VERSION = 3;

    const MAX_MESSAGE_LENGTH = 1000;
    const MAX_ANSWER_LENGTH = 4000;
    const MAX_TRANSCRIPT = 25;
    const MAX_PRODUCTS = 8;
    const MAX_SECTIONS = 4;
    const MAX_PRODUCTS_PER_SECTION = 5;
    const MAX_SUGGESTIONS = 5;

    const WELCOME =
        "سلام! 👋\nچه محصولی دنبال آن هستید؟ می‌توانید بودجه، کاربرد یا سلیقه‌تان را بگویید.";

    const DEFAULT_SUGGESTIONS = [
        "یک هدیه پیشنهاد بده",
        "محصولات پرفروش",
        "راهنمای انتخاب"
    ];

    const timeFmt = new Intl.DateTimeFormat("fa-IR", {
        hour: "2-digit",
        minute: "2-digit"
    });

    const priceFmt = new Intl.NumberFormat("fa-IR");

    let busy = false;
    let lastMessage = "";

    // Data used to reconstruct the visible conversation.
    let transcript = [];

    // Ask the server to drop its stored history on next message.
    let resetPending = false;

    /* ---------- Open / close ---------- */

    function setOpen(open) {
        box.classList.toggle("active", open);
        widget.classList.toggle("is-open", open);
        box.setAttribute("aria-hidden", String(!open));
        toggle.setAttribute("aria-expanded", String(open));

        if (open) {
            scrollEnd(true);
            setTimeout(() => input.focus(), 200);
        } else {
            closeMenu();
        }
    }

    toggle.addEventListener("click", () => {
        setOpen(!box.classList.contains("active"));
    });

    closeBtn.addEventListener("click", () => {
        setOpen(false);
        toggle.focus();
    });

    /* ---------- Menu ---------- */

    function closeMenu() {
        menu.hidden = true;
        menuBtn.setAttribute("aria-expanded", "false");
    }

    menuBtn.addEventListener("click", (e) => {
        e.stopPropagation();

        const willOpen = menu.hidden;
        menu.hidden = !willOpen;

        menuBtn.setAttribute("aria-expanded", String(willOpen));
    });

    document.addEventListener("click", (e) => {
        if (!menu.contains(e.target) && e.target !== menuBtn) {
            closeMenu();
        }
    });

    document.addEventListener("keydown", (e) => {
        if (e.key !== "Escape") return;

        if (!menu.hidden) {
            closeMenu();
            menuBtn.focus();
            return;
        }

        if (box.classList.contains("active")) {
            setOpen(false);
            toggle.focus();
        }
    });

    clearBtn.addEventListener("click", () => {
        closeMenu();
        resetConversation();
    });

    /* ---------- Persistence ---------- */

    function saveState() {
        try {
            const state = {
                version: STORAGE_VERSION,
                transcript: transcript.slice(-MAX_TRANSCRIPT),
                chips: getChipTexts()
            };

            sessionStorage.setItem(
                STORAGE_KEY,
                JSON.stringify(state)
            );
        } catch {
            // Storage unavailable or quota exceeded.
        }
    }

    function loadState() {
        try {
            const raw = sessionStorage.getItem(STORAGE_KEY);

            if (!raw) return null;

            const state = JSON.parse(raw);

            if (!state || state.version !== STORAGE_VERSION) {
                return null;
            }

            return state;
        } catch {
            return null;
        }
    }

    function getChipTexts() {
        return Array.from(
            chipsBox.querySelectorAll(".ai-chip")
        ).map((chip) => chip.textContent);
    }

    function clearStoredState() {
        try {
            sessionStorage.removeItem(STORAGE_KEY);
        } catch {
            // Ignore storage errors.
        }
    }

    /* ---------- Validation helpers ---------- */

    function normalizeText(value, maxLength = 1000) {
        if (typeof value !== "string") return "";

        return value.trim().slice(0, maxLength);
    }

    function safeURL(value, allowExternal = false) {
        if (typeof value !== "string" || !value.trim()) {
            return "";
        }

        try {
            const url = new URL(value, window.location.origin);

            if (!["http:", "https:"].includes(url.protocol)) {
                return "";
            }

            if (!allowExternal && url.origin !== window.location.origin) {
                return "";
            }

            return url.href;
        } catch {
            return "";
        }
    }

    function normalizeProduct(product) {
        if (!product || typeof product !== "object") {
            return null;
        }

        const rating = Number(product.rating);
        const originalPrice = Number(product.original_price);
        const discountPercent = Number(product.discount_percent);
        const reviewCount = Number(product.review_count);

        return {
            name: normalizeText(product.name, 200) || "محصول",
            description: normalizeText(product.description, 500),
            price:
                typeof product.price === "number" &&
                Number.isFinite(product.price)
                    ? product.price
                    : normalizeText(product.price, 100),
            originalPrice:
                Number.isFinite(originalPrice) && originalPrice > 0
                    ? originalPrice
                    : null,
            discountPercent:
                Number.isFinite(discountPercent) &&
                discountPercent > 0 &&
                discountPercent <= 100
                    ? Math.round(discountPercent)
                    : 0,
            currency: normalizeText(product.currency, 20) || "تومان",
            rating:
                Number.isFinite(rating) &&
                rating >= 0 &&
                rating <= 5
                    ? rating
                    : null,
            reviewCount:
                Number.isFinite(reviewCount) && reviewCount > 0
                    ? Math.floor(reviewCount)
                    : 0,
            badge: normalizeText(product.badge, 50),
            image: safeURL(product.image, true),
            url: safeURL(product.url, false)
        };
    }

    function normalizeProducts(products, limit = MAX_PRODUCTS) {
        if (!Array.isArray(products)) return [];

        return products
            .slice(0, limit)
            .map(normalizeProduct)
            .filter(Boolean);
    }

    function normalizeRecommendations(sections) {
        if (!Array.isArray(sections)) return [];

        const seenKeys = new Set();
        const result = [];

        sections.forEach((section) => {
            if (result.length >= MAX_SECTIONS) return;
            if (!section || typeof section !== "object") return;

            const key = normalizeText(section.key, 50);
            const title = normalizeText(section.title, 100);

            if (!key || !title || seenKeys.has(key)) return;

            const products = normalizeProducts(
                section.products,
                MAX_PRODUCTS_PER_SECTION
            );

            if (products.length === 0) return;

            seenKeys.add(key);
            result.push({ key, title, products });
        });

        return result;
    }

    function normalizeSuggestions(items) {
        if (!Array.isArray(items)) return [];

        return items
            .filter((item) => typeof item === "string")
            .map((item) => normalizeText(item, 100))
            .filter(Boolean)
            .slice(0, MAX_SUGGESTIONS);
    }

    /* ---------- Helpers ---------- */

    function getCSRFToken() {
        const element = form.querySelector(
            "[name=csrfmiddlewaretoken]"
        );

        if (element && element.value) {
            return element.value;
        }

        // Fallback to Django CSRF cookie.
        const cookie = document.cookie
            .split("; ")
            .find((item) => item.startsWith("csrftoken="));

        return cookie
            ? decodeURIComponent(cookie.split("=").slice(1).join("="))
            : "";
    }

    function scrollEnd(force = true) {
        const nearBottom =
            list.scrollHeight -
            list.scrollTop -
            list.clientHeight < 120;

        if (!force && !nearBottom) return;

        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                list.scrollTop = list.scrollHeight;
            });
        });
    }

    function svgIcon(id, extraClass) {
        const svg = document.createElementNS(SVG_NS, "svg");

        svg.setAttribute(
            "class",
            `ai-icon ${extraClass || ""}`.trim()
        );

        svg.setAttribute("aria-hidden", "true");

        const use = document.createElementNS(SVG_NS, "use");
        use.setAttribute("href", `#${id}`);

        svg.appendChild(use);

        return svg;
    }

    function formatPrice(price, currency) {
        if (
            typeof price === "number" &&
            Number.isFinite(price)
        ) {
            return `${priceFmt.format(price)} ${currency || "تومان"}`;
        }

        if (typeof price === "string" && price.trim()) {
            return price;
        }

        return "تماس بگیرید";
    }

    function setBusy(state) {
        busy = state;

        input.disabled = state;

        sendBtn.disabled =
            state || input.value.trim() === "";

        sendBtn.classList.toggle("is-busy", state);

        chipsBox.querySelectorAll(".ai-chip").forEach((chip) => {
            chip.disabled = state;
        });
    }

    function autoGrow() {
        input.style.height = "auto";

        input.style.height =
            `${Math.min(input.scrollHeight, 120)}px`;
    }

    function syncSendState() {
        if (!busy) {
            sendBtn.disabled = input.value.trim() === "";
        }
    }

    /* ---------- Messages ---------- */

    function createMessage(
        side,
        text,
        { error = false, persist = false } = {}
    ) {
        const row = document.createElement("div");

        row.className = `ai-row ai-row-${side}`;

        if (side === "bot") {
            const avatar = document.createElement("span");

            avatar.className = "ai-avatar";
            avatar.setAttribute("aria-hidden", "true");
            avatar.appendChild(svgIcon("ai-robot"));

            row.appendChild(avatar);
        }

        const col = document.createElement("div");
        col.className = "ai-col";

        const bubble = document.createElement("div");

        bubble.className =
            `ai-bubble ai-bubble-${side}${error ? " is-error" : ""}`;

        // Never render API content as HTML.
        bubble.textContent = text;

        col.appendChild(bubble);

        const meta = document.createElement("div");
        meta.className = "ai-meta";

        const time = document.createElement("time");
        time.textContent = timeFmt.format(new Date());

        meta.appendChild(time);

        if (side === "user") {
            meta.appendChild(svgIcon("ai-ticks", "ai-ticks"));
        }

        col.appendChild(meta);
        row.appendChild(col);
        list.appendChild(row);

        scrollEnd(true);

        if (persist) {
            transcript.push({
                role: side === "user" ? "user" : "assistant",
                content: text,
                products: [],
                recommendations: []
            });

            transcript = transcript.slice(-MAX_TRANSCRIPT);
            saveState();
        }

        return { row, col, bubble, meta };
    }

    function showTyping() {
        const { row, bubble, meta } = createMessage(
            "bot",
            "",
            { persist: false }
        );

        bubble.textContent = "";
        bubble.classList.add("ai-bubble-typing");
        bubble.setAttribute("aria-label", "در حال نوشتن پاسخ");

        const dots = document.createElement("span");
        dots.className = "ai-typing";

        for (let i = 0; i < 3; i++) {
            dots.appendChild(document.createElement("i"));
        }

        bubble.appendChild(dots);
        meta.remove();

        return row;
    }

    function showError(message) {
        const { row, col, meta } = createMessage(
            "bot",
            message,
            { error: true, persist: false }
        );

        meta.remove();

        const retry = document.createElement("button");

        retry.type = "button";
        retry.className = "ai-retry";
        retry.textContent = "تلاش مجدد";

        retry.addEventListener("click", () => {
            row.remove();

            if (lastMessage) {
                sendMessage(lastMessage);
            }
        });

        col.appendChild(retry);
    }

    /* ---------- Product cards ---------- */

    function buildProductCard(product) {
        const card = document.createElement("article");
        card.className = "ai-product";

        const media = document.createElement("div");
        media.className = "ai-product-media";

        if (product.image) {
            const img = document.createElement("img");

            img.src = product.image;
            img.alt = product.name;
            img.loading = "lazy";
            img.decoding = "async";
            img.referrerPolicy = "no-referrer";

            img.addEventListener("error", () => {
                img.remove();
                media.classList.add("is-empty");
                media.appendChild(svgIcon("ai-robot"));
            });

            media.appendChild(img);
        } else {
            media.classList.add("is-empty");
            media.appendChild(svgIcon("ai-robot"));
        }

        if (product.badge) {
            const badge = document.createElement("span");

            badge.className = "ai-product-badge";
            badge.textContent = product.badge;

            media.appendChild(badge);
        }

        if (product.discountPercent > 0) {
            const discount = document.createElement("span");

            discount.className = "ai-product-discount";
            discount.textContent = `${priceFmt.format(product.discountPercent)}٪`;
            discount.setAttribute("aria-label", "تخفیف");

            media.appendChild(discount);
        }

        const body = document.createElement("div");
        body.className = "ai-product-body";

        const name = document.createElement("h4");

        name.className = "ai-product-name";
        name.textContent = product.name;

        body.appendChild(name);

        if (product.description) {
            const desc = document.createElement("p");

            desc.className = "ai-product-desc";
            desc.textContent = product.description;

            body.appendChild(desc);
        }

        const meta = document.createElement("div");
        meta.className = "ai-product-meta";

        const price = document.createElement("span");

        price.className = "ai-product-price";
        price.textContent = formatPrice(
            product.price,
            product.currency
        );

        meta.appendChild(price);

        if (product.rating !== null) {
            const rating = document.createElement("span");

            rating.className = "ai-product-rating";
            rating.textContent = `★ ${product.rating.toFixed(1)}`;

            if (product.reviewCount > 0) {
                const count = document.createElement("span");

                count.className = "ai-product-rating-count";
                count.textContent = `(${priceFmt.format(product.reviewCount)})`;
                rating.title = `${priceFmt.format(product.reviewCount)} نظر ثبت‌شده`;
                rating.appendChild(count);
            }

            meta.appendChild(rating);
        }

        body.appendChild(meta);

        if (
            product.originalPrice !== null &&
            product.discountPercent > 0 &&
            product.originalPrice > product.price
        ) {
            const oldPrice = document.createElement("span");

            oldPrice.className = "ai-product-old";
            oldPrice.textContent = `${priceFmt.format(product.originalPrice)} ${product.currency}`;

            body.appendChild(oldPrice);
        }

        if (product.url) {
            const link = document.createElement("a");

            link.className = "ai-product-link";
            link.href = product.url;
            link.textContent = "مشاهده محصول";

            body.appendChild(link);
        }

        card.appendChild(media);
        card.appendChild(body);

        return card;
    }

    function renderProducts(products, persist = false) {
        const validProducts = normalizeProducts(products);

        if (validProducts.length === 0) return;

        const wrap = document.createElement("div");
        wrap.className = "ai-products-wrap";

        const track = document.createElement("div");
        track.className = "ai-products";

        const fragment = document.createDocumentFragment();

        validProducts.forEach((product) => {
            fragment.appendChild(buildProductCard(product));
        });

        track.appendChild(fragment);
        wrap.appendChild(track);

        list.appendChild(wrap);

        if (persist) {
            const lastEntry = transcript[transcript.length - 1];

            if (lastEntry && lastEntry.role === "assistant") {
                lastEntry.products = validProducts;
                saveState();
            }
        }

        scrollEnd();
    }

    function renderRecommendations(sections, products = [], persist = false) {
        const validSections = normalizeRecommendations(sections);

        if (validSections.length > 0) {
            const wrap = document.createElement("div");
            wrap.className = "ai-recs";

            validSections.forEach((section) => {
                const block = document.createElement("section");
                block.className = "ai-rec";

                const head = document.createElement("div");
                head.className = "ai-rec-head";

                const dot = document.createElement("span");
                dot.className = "ai-rec-dot";
                dot.setAttribute("aria-hidden", "true");

                const title = document.createElement("h4");
                title.className = "ai-rec-title";
                title.textContent = section.title;

                const count = document.createElement("span");
                count.className = "ai-rec-count";
                count.textContent = `${priceFmt.format(section.products.length)} محصول`;

                head.appendChild(dot);
                head.appendChild(title);
                head.appendChild(count);
                block.appendChild(head);

                const track = document.createElement("div");
                track.className = "ai-products";

                const fragment = document.createDocumentFragment();

                section.products.forEach((product) => {
                    fragment.appendChild(buildProductCard(product));
                });

                track.appendChild(fragment);
                block.appendChild(track);
                wrap.appendChild(block);
            });

            list.appendChild(wrap);

            if (persist) {
                const lastEntry = transcript[transcript.length - 1];

                if (lastEntry && lastEntry.role === "assistant") {
                    lastEntry.recommendations = validSections;
                    lastEntry.products = [];
                    saveState();
                }
            }

            scrollEnd();
            return;
        }

        renderProducts(products, persist);
    }

    /* ---------- Suggestions ---------- */

    function renderChips(items) {
        chipsBox.innerHTML = "";

        const valid = normalizeSuggestions(items);

        if (valid.length === 0) {
            chipsBox.hidden = true;
            return;
        }

        const fragment = document.createDocumentFragment();

        valid.forEach((text) => {
            const chip = document.createElement("button");

            chip.type = "button";
            chip.className = "ai-chip";
            chip.textContent = text;
            chip.disabled = busy;

            chip.addEventListener("click", () => {
                sendMessage(text);
            });

            fragment.appendChild(chip);
        });

        chipsBox.appendChild(fragment);
        chipsBox.hidden = false;
    }

    /* ---------- Conversation ---------- */

    function resetConversation() {
        lastMessage = "";
        resetPending = true;
        transcript = [];

        list.innerHTML = "";

        createMessage("bot", WELCOME);

        renderChips(DEFAULT_SUGGESTIONS);

        saveState();
    }

    function restoreConversation() {
        const state = loadState();

        if (!state || !Array.isArray(state.transcript)) {
            resetConversation();
            return;
        }

        transcript = state.transcript
            .filter((item) => {
                return (
                    item &&
                    typeof item === "object" &&
                    ["user", "assistant"].includes(item.role) &&
                    typeof item.content === "string" &&
                    item.content.length <= MAX_ANSWER_LENGTH
                );
            })
            .slice(-MAX_TRANSCRIPT)
            .map((item) => ({
                role: item.role,
                content: item.content,
                products:
                    item.role === "assistant"
                        ? normalizeProducts(item.products)
                        : [],
                recommendations:
                    item.role === "assistant"
                        ? normalizeRecommendations(item.recommendations)
                        : []
            }));

        if (transcript.length === 0) {
            resetConversation();
            return;
        }

        list.innerHTML = "";

        transcript.forEach((item) => {
            createMessage(
                item.role === "user" ? "user" : "bot",
                item.content,
                { persist: false }
            );

            if (
                item.role === "assistant" &&
                (item.recommendations.length || item.products.length)
            ) {
                renderRecommendations(
                    item.recommendations,
                    item.products
                );
            }
        });

        renderChips(
            Array.isArray(state.chips)
                ? state.chips
                : []
        );

        list.scrollTop = list.scrollHeight;

        // Rewrite only validated structured data.
        saveState();
    }

    /* ---------- Send message ---------- */

    async function sendMessage(text) {
        const message = normalizeText(
            text,
            MAX_MESSAGE_LENGTH
        );

        if (!message || busy) return;

        lastMessage = message;

        setBusy(true);
        chipsBox.hidden = true;

        // Temporary bubble. It enters persistent history only
        // after the API successfully responds.
        const userMessage = createMessage(
            "user",
            message,
            { persist: false }
        );

        input.value = "";
        autoGrow();

        const typingRow = showTyping();

        try {
            const response = await fetch(endpoint.href, {
                method: "POST",

                credentials: "same-origin",
                mode: "same-origin",
                cache: "no-store",

                headers: {
                    "Content-Type": "application/json",
                    "Accept": "application/json",
                    "X-CSRFToken": getCSRFToken()
                },

                body: JSON.stringify({
                    message: message,
                    reset: resetPending
                })
            });

            let data = {};

            try {
                data = await response.json();
            } catch {
                data = {};
            }

            typingRow.remove();

            if (!response.ok) {
                throw new Error(
                    typeof data.error === "string"
                        ? data.error
                        : "خطا در دریافت پاسخ. لطفاً دوباره تلاش کنید."
                );
            }

            if (
                typeof data.answer !== "string" ||
                !data.answer.trim() ||
                data.answer.length > MAX_ANSWER_LENGTH
            ) {
                throw new Error("پاسخ دریافتی معتبر نیست.");
            }

            const answer = data.answer.trim();
            const products = normalizeProducts(data.products);
            const recommendations = normalizeRecommendations(
                data.recommendations
            );

            resetPending = false;

            transcript.push(
                {
                    role: "user",
                    content: message,
                    products: [],
                    recommendations: []
                },
                {
                    role: "assistant",
                    content: answer,
                    products: recommendations.length ? [] : products,
                    recommendations: recommendations
                }
            );

            transcript = transcript.slice(-MAX_TRANSCRIPT);

            createMessage("bot", answer);

            renderRecommendations(recommendations, products);

            renderChips(data.suggestions);

            saveState();

        } catch (error) {
            typingRow.remove();

            // Do not retain a failed message as successful history.
            userMessage.row.remove();

            const isNetworkError = error instanceof TypeError;

            showError(
                isNetworkError
                    ? "اتصال برقرار نشد. اینترنت خود را بررسی کنید."
                    : error.message || "مشکلی پیش آمد."
            );

        } finally {
            setBusy(false);
            syncSendState();
        }
    }

    /* ---------- Clear on external navigation ---------- */

    document.addEventListener("click", (e) => {
        const link = e.target.closest("a[href]");

        if (!link) return;

        // New tabs should not clear the current tab's conversation.
        if (
            link.target === "_blank" ||
            e.ctrlKey ||
            e.metaKey ||
            e.shiftKey ||
            e.altKey ||
            e.button !== 0
        ) {
            return;
        }

        try {
            const destination = new URL(
                link.href,
                window.location.origin
            );

            if (destination.origin !== window.location.origin) {
                clearStoredState();
                transcript = [];
            }
        } catch {
            // Ignore invalid URLs.
        }
    }, true);

    /* ---------- Input ---------- */

    form.addEventListener("submit", (e) => {
        e.preventDefault();
        sendMessage(input.value);
    });

    input.addEventListener("keydown", (e) => {
        if (
            e.key === "Enter" &&
            !e.shiftKey &&
            !e.isComposing
        ) {
            e.preventDefault();
            form.requestSubmit();
        }
    });

    input.addEventListener("input", () => {
        autoGrow();
        syncSendState();
    });

    /* ---------- Start ---------- */

    syncSendState();
    restoreConversation();
});
