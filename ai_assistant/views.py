import json
import logging

from django.core.cache import cache
from django.http import JsonResponse
from django.utils.decorators import method_decorator
from django.views import View
from django.views.decorators.csrf import csrf_protect

from .services import build_suggestions, generate_response


logger = logging.getLogger(__name__)

MAX_BODY_BYTES = 4000
MAX_MESSAGE_LENGTH = 1000
MAX_ANSWER_LENGTH = 4000
MAX_HISTORY_MESSAGES = 8
MAX_STORED_ANSWER_LENGTH = 2000
RATE_LIMIT = 15
RATE_WINDOW = 60
SESSION_HISTORY_KEY = "ai_chat_history"
MAX_SECTIONS = 4
MAX_PRODUCTS_PER_SECTION = 5


def clean_products(products, limit=None):
    if not isinstance(products, list):
        return []

    cleaned = [
        product
        for product in products
        if isinstance(product, dict)
    ]

    if limit is not None:
        return cleaned[:limit]

    return cleaned


def clean_recommendations(recommendations):
    if not isinstance(recommendations, list):
        return []

    cleaned = []
    seen_keys = set()

    for section in recommendations:
        if len(cleaned) >= MAX_SECTIONS:
            break

        if not isinstance(section, dict):
            continue

        key = section.get("key")
        title = section.get("title")

        if (
            not isinstance(key, str)
            or not key.strip()
            or not isinstance(title, str)
            or not title.strip()
            or key in seen_keys
        ):
            continue

        products = clean_products(
            section.get("products"),
            limit=MAX_PRODUCTS_PER_SECTION,
        )

        if not products:
            continue

        seen_keys.add(key)
        cleaned.append({
            "key": key.strip()[:50],
            "title": title.strip()[:100],
            "products": products,
        })

    return cleaned


def error_response(message, status):
    return JsonResponse({"error": message}, status=status)


def is_rate_limited(ip):
    key = f"ai_chat_rate:{ip}"

    try:
        if cache.add(key, 1, RATE_WINDOW):
            return False

        return cache.incr(key) > RATE_LIMIT
    except ValueError:
        cache.set(key, 1, RATE_WINDOW)
        return False


def load_history(request):
    raw = request.session.get(SESSION_HISTORY_KEY, [])
    history = []

    if not isinstance(raw, list):
        return history

    for item in raw[-MAX_HISTORY_MESSAGES:]:
        if not isinstance(item, dict):
            continue

        role = item.get("role")
        content = item.get("content")

        if (
            role in ("user", "assistant")
            and isinstance(content, str)
            and content.strip()
        ):
            history.append({
                "role": role,
                "content": content[:MAX_STORED_ANSWER_LENGTH],
            })

    return history


# Create your views here.
@method_decorator(csrf_protect, name="dispatch")
class ChatView(View):
    http_method_names = ["post"]

    def post(self, request, *args, **kwargs):
        response = self.handle_chat(request)
        response["Cache-Control"] = "no-store"
        response["X-Content-Type-Options"] = "nosniff"

        if response.status_code == 429:
            response["Retry-After"] = str(RATE_WINDOW)

        return response

    def handle_chat(self, request):
        client_ip = request.META.get("REMOTE_ADDR", "unknown")

        if is_rate_limited(client_ip):
            return error_response(
                "تعداد پیام‌ها زیاد است. چند لحظه صبر کنید.",
                429,
            )

        content_type = request.META.get("CONTENT_TYPE", "")
        content_type = content_type.split(";")[0].strip().lower()

        if content_type != "application/json":
            return error_response("درخواست نامعتبر است.", 415)

        try:
            content_length = int(request.META.get("CONTENT_LENGTH") or 0)
        except ValueError:
            return error_response("درخواست نامعتبر است.", 400)

        if content_length > MAX_BODY_BYTES or len(request.body) > MAX_BODY_BYTES:
            return error_response("درخواست بیش از حد بزرگ است.", 413)

        try:
            data = json.loads(request.body)
        except (json.JSONDecodeError, UnicodeDecodeError):
            return error_response("درخواست نامعتبر است.", 400)

        if not isinstance(data, dict):
            return error_response("درخواست نامعتبر است.", 400)

        message = data.get("message")

        if (
            not isinstance(message, str)
            or not message.strip()
            or len(message) > MAX_MESSAGE_LENGTH
        ):
            return error_response("پیام نامعتبر است.", 400)

        message = message.strip()

        # History is stored on the server; client history is ignored.
        if data.get("reset") is True:
            history = []
        else:
            history = load_history(request)

        messages = [
            *history,
            {"role": "user", "content": message},
        ][-MAX_HISTORY_MESSAGES:]

        try:
            result = generate_response(messages)
        except Exception:
            logger.exception("AI assistant request failed")
            return error_response("خطا در ارتباط با دستیار هوشمند.", 503)

        answer = result.get("answer")

        if not isinstance(answer, str) or not answer.strip():
            answer = "متوجه نشدم. لطفاً سوال خود را واضح‌تر بنویسید."

        answer = answer.strip()[:MAX_ANSWER_LENGTH]

        recommendations = clean_recommendations(
            result.get("recommendations")
        )
        products = clean_products(result.get("products"))

        if not products and recommendations:
            products = []
            seen_ids = set()

            for section in recommendations:
                for product in section["products"]:
                    product_id = product.get("id")

                    if product_id in seen_ids:
                        continue

                    seen_ids.add(product_id)
                    products.append(product)

        new_history = [
            *history,
            {"role": "user", "content": message},
            {
                "role": "assistant",
                "content": answer[:MAX_STORED_ANSWER_LENGTH],
            },
        ]

        request.session[SESSION_HISTORY_KEY] = new_history[-MAX_HISTORY_MESSAGES:]

        return JsonResponse({
            "answer": answer,
            "products": products,
            "recommendations": recommendations,
            "suggestions": build_suggestions(products),
        })
