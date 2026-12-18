from django import template
from shop.models import ProductModel

register = template.Library()


@register.inclusion_tag("includes/shop/latest_products.html", takes_context=True)
def show_latest_products(context):
    request = context.get("request")
    latest_products = (
        ProductModel.objects.filter(status=True)
        .select_related("category")
        .prefetch_related(
            "product_images", "product_variants__size", "product_variants__color"
        )[:4]
    )

    return {"request": request, "latest_products": latest_products}


@register.inclusion_tag("includes/shop/discounted_products.html", takes_context=True)
def show_discounted_products(context):
    request = context.get("request")
    discounted_products = (
        ProductModel.objects.filter(status=True, discount_percent__gte=50)
        .select_related("category")
        .prefetch_related(
            "product_images", "product_variants__size", "product_variants__color"
        ).order_by("-discount_percent")[:4]
    )

    return {"request": request, "discounted_products": discounted_products}


@register.inclusion_tag("includes/shop/similar_products.html", takes_context=True)
def show_similar_products(context, product):
    request = context.get("request")
    similar_products = (
        ProductModel.objects.filter(status=True, category=product.category)
        .exclude(id=product.id)
        .select_related("category")
        .prefetch_related(
            "product_images", 
            "product_variants__size", 
            "product_variants__color"
        )[:4]
    )
    return {"request": request, "similar_products": similar_products}
