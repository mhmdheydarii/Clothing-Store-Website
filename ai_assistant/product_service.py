import re

from decimal import Decimal, InvalidOperation

from django.db.models import (
    Q,
    F,
    Value,
    BigIntegerField,
    DecimalField,
    ExpressionWrapper,
    OuterRef,
    Prefetch,
    Subquery,
    Sum,
    Count,
)
from django.db.models.functions import Coalesce, Floor
from django.urls import reverse
from django.utils.html import strip_tags

from order.models import OrderItemModel, OrderModel
from review.models import ReviewModel
from shop.models import (
    ProductModel,
    ProductVariant,
    ImagesProductModel,
)


MAX_LIMIT = 5
MAX_TEXT_LENGTH = 100
MAX_TOKENS = 6
MAX_DESCRIPTION_LENGTH = 300

SORT_MODES = (
    "relevance",
    "top_rated",
    "budget",
    "on_sale",
    "best_seller",
)


def to_persian_digits(value):
    return str(value).translate(str.maketrans("0123456789", "۰۱۲۳۴۵۶۷۸۹"))


def clean_text(value):
    if not isinstance(value, str):
        return ""

    return " ".join(strip_tags(value).split())


def token_filter(token):
    return (
        Q(name__icontains=token)
        | Q(brief_description__icontains=token)
        | Q(category__name__icontains=token)
        | Q(product_variants__size__name__icontains=token)
        | Q(product_variants__color__name__icontains=token)
    )


def sanitize_filters(query=None, category=None, max_price=None, size=None, color=None):
    text_params = {
        "query": query,
        "category": category,
        "size": size,
        "color": color,
    }

    for field, value in text_params.items():
        if value is not None:
            if not isinstance(value, str) or len(value) > MAX_TEXT_LENGTH:
                raise ValueError(f"Invalid {field}")

            text_params[field] = " ".join(value.split()) or None

    if max_price is not None:
        if isinstance(max_price, bool):
            raise ValueError("Invalid maximum price")

        try:
            max_price = Decimal(str(max_price))
        except (InvalidOperation, ValueError):
            raise ValueError("Invalid maximum price")

        if not max_price.is_finite() or max_price < 0:
            raise ValueError("Invalid maximum price")

    return {
        **text_params,
        "max_price": max_price,
    }


def sold_subquery():
    return Subquery(
        OrderItemModel.objects.filter(
            product_variant__product=OuterRef("pk"),
            order__status=OrderModel.OrderStatusTypeModel.PAID,
        )
        .values("product_variant__product")
        .annotate(total=Sum("quantity"))
        .values("total")[:1],
        output_field=BigIntegerField(),
    )


def review_subquery():
    return Subquery(
        ReviewModel.objects.filter(
            product=OuterRef("pk"),
            status=ReviewModel.ReviewStatus.ACCEPTED.value,
        )
        .values("product")
        .annotate(total=Count("id"))
        .values("total")[:1],
        output_field=BigIntegerField(),
    )


def base_products(filters, result_limit=MAX_LIMIT):
    query = filters["query"]
    category = filters["category"]
    size = filters["size"]
    color = filters["color"]
    max_price = filters["max_price"]

    variant_filters = Q(stock__gt=0)

    if size:
        variant_filters &= Q(size__name__iexact=size)

    if color:
        variant_filters &= Q(color__name__iexact=color)

    variants = ProductVariant.objects.filter(
        variant_filters
    ).select_related(
        "size",
        "color",
    )

    images = ImagesProductModel.objects.exclude(
        image=""
    ).order_by(
        "-is_main",
        "display_order",
        "id",
    )

    products = ProductModel.objects.filter(
        status=True,
        product_variants__in=variants,
    ).select_related(
        "category",
    ).prefetch_related(
        Prefetch(
            "product_variants",
            queryset=variants,
            to_attr="available_variants",
        ),
        Prefetch(
            "product_images",
            queryset=images,
            to_attr="chat_images",
        ),
    )

    # Search by product information with word matching
    if query:
        tokens = re.findall(r"\w+", query)[:MAX_TOKENS]

        if tokens:
            all_tokens = Q()
            any_token = Q()

            for token in tokens:
                condition = token_filter(token)
                all_tokens &= condition
                any_token |= condition

            exact_products = products.filter(all_tokens)

            if exact_products.exists():
                products = exact_products
            else:
                products = products.filter(any_token)

    if category:
        products = products.filter(
            category__name__icontains=category
        )

    # Calculate final price consistently with get_price()
    products = products.annotate(
        final_price=Floor(
            ExpressionWrapper(
                F("price") * (
                    Value(100) - F("discount_percent")
                ) / Value(100),
                output_field=DecimalField(
                    max_digits=12,
                    decimal_places=2,
                ),
            )
        ),
        review_count=Coalesce(
            review_subquery(),
            Value(0, output_field=BigIntegerField()),
        ),
        sold_count=Coalesce(
            sold_subquery(),
            Value(0, output_field=BigIntegerField()),
        ),
    ).distinct()

    if max_price is not None:
        products = products.filter(final_price__lte=max_price)

    return products


def serialize_products(products, limit):
    results = []

    for product in products[:limit]:
        # Main image is first because of queryset ordering
        image_url = None

        if product.chat_images:
            try:
                image_url = product.chat_images[0].image.url
            except ValueError:
                image_url = None

            if image_url and not image_url.startswith(
                ("http://", "https://", "/")
            ):
                image_url = f"/{image_url}"

        rating = None

        if product.avg_rate and product.avg_rate > 0:
            rating = min(round(float(product.avg_rate), 1), 5.0)

        badge = ""

        if product.discount_percent > 0:
            badge = f"{to_persian_digits(product.discount_percent)}٪ تخفیف"
        elif rating and rating >= 4.5:
            badge = "محبوب"

        results.append({
            "id": product.id,
            "name": product.name,
            "slug": product.slug,
            "category": product.category.name,
            "description": clean_text(
                product.brief_description
            )[:MAX_DESCRIPTION_LENGTH],
            "price": product.get_price(),
            "original_price": int(product.price),
            "discount_percent": product.discount_percent,
            "rating": rating,
            "review_count": int(product.review_count or 0),
            "sold_count": int(product.sold_count or 0),
            "badge": badge,
            "image": image_url,
            "url": reverse(
                "shop:product-detail",
                kwargs={"slug": product.slug},
            ),
            "variants": [
                {
                    "size": variant.size.name,
                    "color": variant.color.name,
                    "stock": variant.stock,
                }
                for variant in product.available_variants
            ],
        })

    return results


def search_products(
    query=None,
    category=None,
    max_price=None,
    size=None,
    color=None,
    limit=5,
    sort="relevance",
):
    # Validate limit
    if isinstance(limit, bool) or not isinstance(limit, int):
        raise ValueError("Invalid limit")

    limit = max(1, min(limit, MAX_LIMIT))

    filters = sanitize_filters(
        query=query,
        category=category,
        max_price=max_price,
        size=size,
        color=color,
    )

    if sort not in SORT_MODES:
        raise ValueError("Invalid sort")

    products = base_products(filters, result_limit=limit)

    if sort == "top_rated":
        products = products.filter(avg_rate__gt=0).order_by(
            "-avg_rate",
            "-review_count",
            "-sold_count",
            "-created_date",
        )
    elif sort == "budget":
        products = products.order_by(
            "final_price",
            "-avg_rate",
            "-sold_count",
            "-created_date",
        )
    elif sort == "on_sale":
        products = products.filter(discount_percent__gt=0).order_by(
            "-discount_percent",
            "-avg_rate",
            "-sold_count",
            "-created_date",
        )
    elif sort == "best_seller":
        products = products.filter(sold_count__gt=0).order_by(
            "-sold_count",
            "-avg_rate",
            "-created_date",
        )
    else:
        products = products.order_by(
            "-avg_rate",
            "-sold_count",
            "-review_count",
            "-created_date",
        )

    return serialize_products(products, limit)



def build_recommendations(
    query=None,
    category=None,
    max_price=None,
    size=None,
    color=None,
    limit=5,
):
    if isinstance(limit, bool) or not isinstance(limit, int):
        raise ValueError("Invalid limit")

    limit = max(1, min(limit, MAX_LIMIT))

    filters = sanitize_filters(
        query=query,
        category=category,
        max_price=max_price,
        size=size,
        color=color,
    )

    products = base_products(filters)

    products = products.order_by(
        "-avg_rate",
        "-sold_count",
        "-review_count",
        "-created_date",
    )

    return serialize_products(products, limit)
