from django.shortcuts import render
from django.views.generic import ListView, DetailView
from django.db.models import Prefetch
from django.core.exceptions import FieldError
from .models import (
    ProductModel,
    ProductVariant,
    CategoryModel,
    SizeProductModel,
    ColorProductModel,
)
from review.models import ReviewModel

# Create your views here.


class ProductsView(ListView):
    template_name = "shop/products.html"
    paginate_by = 8

    allowed_sort_fields = {
        "newest": "-created_date",
        "oldest": "created_date",
        "cheapest": "price",
        "expensive": "-price",
    }

    def get_queryset(self):
        queryset = (
            ProductModel.objects.filter(status=True)
            .select_related("category")
            .prefetch_related(
                "product_images", 
                "product_variants__size", 
                "product_variants__color"
            )
        )
        if search := self.request.GET.get("q"):
            queryset = queryset.filter(name__icontains=search)
        if category := self.request.GET.get("category"):
            queryset = queryset.filter(category__slug=category)
        if sort := self.request.GET.get("sort"):
            queryset = self.allowed_sort_fields.get(sort, "-created_date")
        return queryset

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        context["categories"] = CategoryModel.objects.all()
        return context


class ProductDetailView(DetailView):
    queryset = (
        ProductModel.objects.filter(status=True)
        .select_related("category")
        .prefetch_related(
            "product_images", 
            "product_variants__size", 
            "product_variants__color"
        )
    )
    template_name = "shop/product.html"

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        product = context["object"]

        context["review"] = ReviewModel.objects.filter(
            product=product, status=ReviewModel.ReviewStatus.ACCEPTED.value
        )

        if self.request.user.is_authenticated:
            context["has_reviewed"] = ReviewModel.objects.filter(
                product=product, user=self.request.user
            ).exists()
        else:
            context["has_reviewed"] = False

        context["sizes"] = SizeProductModel.objects.filter(
            size_products__product=product
        ).distinct()
        context["colors"] = ColorProductModel.objects.filter(
            color_products__product=product
        ).distinct()

        size = self.request.GET.get("size")
        color = self.request.GET.get("color")

        try:
            if size and color:
                context["variant"] = ProductVariant.objects.get(
                    product=product,
                    size_id=size,
                    color_id=color,
                    stock__gt=0
                )
            else:
                context["variant"] = None
        except ProductVariant.DoesNotExist:
            context["variant"] = None
        return context
