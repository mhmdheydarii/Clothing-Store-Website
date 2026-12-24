document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll(".captcha-wrapper").forEach(wrapper => {
        const refreshButton = wrapper.querySelector(".captcha-refresh");

        const keyInput = wrapper.querySelector(
            'input[name="captcha_0"]'
        );

        const answerInput = wrapper.querySelector(
            'input[name="captcha_1"]'
        );

        const captchaImage = wrapper.querySelector("img");

        if (!refreshButton || !keyInput || !answerInput || !captchaImage) return;

        refreshButton.addEventListener("click", async () => {
            refreshButton.disabled = true;

            try {
                const response = await fetch(
                    refreshButton.dataset.refreshUrl || "/captcha/refresh/",
                    {
                        method: "GET",
                        headers: {
                            "X-Requested-With": "XMLHttpRequest"
                        },
                        credentials: "same-origin"
                    }
                );

                if (!response.ok) {
                    throw new Error("Captcha refresh failed");
                }

                const data = await response.json();

                // Update CAPTCHA key
                keyInput.value = data.key;

                // Update CAPTCHA image
                captchaImage.src = data.image_url;

                // Clear previous answer
                answerInput.value = "";
                answerInput.focus();

            } catch (error) {
                console.error("Captcha error:", error);
            } finally {
                refreshButton.disabled = false;
            }
        });
    });
});
