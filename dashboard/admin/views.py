import json
import re
import uuid
from io import BytesIO

from PIL import Image
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.db.models import Q, Sum, Count, F, DecimalField, ExpressionWrapper, Prefetch
from django.db.models.deletion import ProtectedError
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.urls import reverse, reverse_lazy
from django.contrib import messages
from django.contrib.auth.mixins import LoginRequiredMixin
from django.contrib.messages.views import SuccessMessageMixin
from django.core.exceptions import PermissionDenied
from django.utils import timezone
from django.utils.http import url_has_allowed_host_and_scheme
from django.utils.text import slugify
from django.views import View
from django.views.generic import ListView, UpdateView

from accounts.models import User, UserType
from blog.blocks import editor_blocks, normalize_blocks
from blog.models import BlogCategoryModel, BlogModel
from dashboard.permissions import AdminRequiredMixin, UserAdminPermission
from order.models import CouponModel, OrderModel, OrderItemModel
from review.models import ReviewModel
from shop.models import ProductModel, CategoryModel, ImagesProductModel

from .forms import (
    ProductAdminForm,
    ImageFormSet,
    VariantFormSet,
    CategoryForm,
    CouponAdminForm,
    BlogAdminForm,
    format_jalali_datetime,
    AdminUserForm,
    OrderStatusForm,
    AdminProfileForm,
    is_super_admin,
    split_category_names,
)


def _safe_next(request, fallback_name):
    """Return a safe in-site redirect target, or the fallback URL."""
    next_url = request.POST.get("next", "")
    if next_url and url_has_allowed_host_and_scheme(
        next_url, allowed_hosts={request.get_host()}, require_https=request.is_secure()
    ):
        return next_url
    return reverse_lazy(fallback_name)


def _paginate_query_string(request):
    """Return the current GET query without the page number."""
    params = request.GET.copy()
    params.pop("page", None)
    return params.urlencode()


# ---------------------------------------------------------------------------
# Home
# ---------------------------------------------------------------------------

class AdminHomeView(AdminRequiredMixin, View):
    template_name = "dashboard/admin/home.html"

    def get(self, request):
        paid = OrderModel.OrderStatusTypeModel.PAID
        paid_orders = OrderModel.objects.filter(status=paid)

        recent_orders = list(
            paid_orders.select_related("user", "user__user_profile")
            .annotate(items_count=Count("order_items"))
            .order_by("-created_date")[:8]
        )
        for order in recent_orders:
            profile = getattr(order.user, "user_profile", None)
            name = order.fullname or (profile.fullname if profile else "") or order.user.email
            order.customer_name = name.strip() or order.user.email
            order.customer_initial = order.customer_name[:1].upper()

        context = {
            "paid_orders_count": paid_orders.count(),
            "recent_orders": recent_orders,
            "revenue": paid_orders.aggregate(total=Sum("total_price"))["total"] or 0,
            "products_count": ProductModel.objects.count(),
            "pending_reviews_count": ReviewModel.objects.filter(
                status=ReviewModel.ReviewStatus.PENDING
            ).count(),
            "active_users_count": User.objects.filter(is_active=True).count(),
        }
        return render(request, self.template_name, context)


class AdminProfileView(AdminRequiredMixin, SuccessMessageMixin, UpdateView):
    form_class = AdminProfileForm
    template_name = "dashboard/admin/profile.html"
    success_message = "اطلاعات حساب با موفقیت بروزرسانی شد."
    success_url = reverse_lazy("dashboard:admin:profile")

    def get_object(self, queryset=None):
        from accounts.models import Profile

        profile, _ = Profile.objects.get_or_create(
            user=self.request.user, defaults={"fullname": self.request.user.email}
        )
        return profile

    def form_invalid(self, form):
        messages.error(self.request, "مشکلی در بروزرسانی اطلاعات به وجود آمد.")
        return super().form_invalid(form)


# ---------------------------------------------------------------------------
# Products
# ---------------------------------------------------------------------------

class ProductListView(AdminRequiredMixin, ListView):
    template_name = "dashboard/admin/product-list.html"
    context_object_name = "products"
    paginate_by = 10

    def get_queryset(self):
        qs = (
            ProductModel.objects.select_related("category")
            .annotate(stock=Sum("product_variants__stock"), images_count=Count("product_images", distinct=True))
            .order_by("-created_date")
        )
        q = self.request.GET.get("q", "").strip()
        if q:
            qs = qs.filter(Q(name__icontains=q) | Q(slug__icontains=q))

        status = self.request.GET.get("status", "")
        if status == "active":
            qs = qs.filter(status=True)
        elif status == "inactive":
            qs = qs.filter(status=False)

        category = self.request.GET.get("category", "")
        if category.isdigit():
            qs = qs.filter(category_id=int(category))

        return qs

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        context["categories"] = CategoryModel.objects.all()
        context["q"] = self.request.GET.get("q", "").strip()
        context["status"] = self.request.GET.get("status", "")
        context["category"] = self.request.GET.get("category", "")
        context["query_string"] = _paginate_query_string(self.request)
        return context


class ProductFormMixin(AdminRequiredMixin):
    """Shared GET/POST logic for add and edit product pages."""

    template_name = "dashboard/admin/product-add.html"

    def get_product(self, **kwargs):
        raise NotImplementedError

    def get_context(self, request, product, product_form, image_formset, variant_formset):
        return {
            "form": product_form,
            "product_form": product_form,
            "image_formset": image_formset,
            "variant_formset": variant_formset,
            "product": product,
            "is_edit": bool(product.pk),
        }

    def get(self, request, *args, **kwargs):
        product = self.get_product(**kwargs)
        product_form = ProductAdminForm(instance=product)
        image_formset = ImageFormSet(instance=product, prefix="images")
        variant_formset = VariantFormSet(instance=product, prefix="variants")
        return render(
            request,
            self.template_name,
            self.get_context(request, product, product_form, image_formset, variant_formset),
        )

    def post(self, request, *args, **kwargs):
        product = self.get_product(**kwargs)
        product_form = ProductAdminForm(request.POST, request.FILES, instance=product)
        image_formset = ImageFormSet(request.POST, request.FILES, instance=product, prefix="images")
        variant_formset = VariantFormSet(request.POST, instance=product, prefix="variants")

        product_valid = product_form.is_valid()
        images_valid = image_formset.is_valid()
        variants_valid = variant_formset.is_valid()

        if product_valid and images_valid and variants_valid:
            product = product_form.save()
            self._save_images(image_formset, product)
            self._save_variants(variant_formset, product)

            if self.is_edit:
                messages.success(request, f"محصول «{product.name}» با موفقیت بروزرسانی شد.")
            else:
                messages.success(request, f"محصول «{product.name}» با موفقیت اضافه شد.")
            return redirect("dashboard:admin:products")

        messages.error(request, "مشکلی در ثبت محصول به وجود آمد. خطاها را بررسی کنید.")
        return render(
            request,
            self.template_name,
            self.get_context(request, product, product_form, image_formset, variant_formset),
        )

    def _save_images(self, formset, product):
        kept = []
        for form in formset.forms:
            cd = getattr(form, "cleaned_data", {})
            if not cd:
                continue
            if cd.get("DELETE"):
                if form.instance.pk:
                    if form.instance.image:
                        form.instance.image.delete(save=False)
                    form.instance.delete()
                continue
            has_image = bool(cd.get("image")) or bool(form.instance.pk and form.instance.image)
            if not has_image:
                continue
            img = form.save(commit=False)
            img.product = product
            kept.append(img)

        main_image = next((img for img in kept if img.is_main), kept[0] if kept else None)
        for order, img in enumerate(kept, start=1):
            img.is_main = (img == main_image)
            img.display_order = order
            img.save()

    def _save_variants(self, formset, product):
        for form in formset.forms:
            cd = getattr(form, "cleaned_data", {})
            if not cd:
                continue
            if cd.get("DELETE"):
                if form.instance.pk:
                    form.instance.delete()
                continue
            size = cd.get("size")
            color = cd.get("color")
            if not size or not color:
                continue
            variant = form.save(commit=False)
            variant.product = product
            variant.save()


class ProductCreateView(ProductFormMixin, View):
    is_edit = False

    def get_product(self, **kwargs):
        return ProductModel()


class ProductUpdateView(ProductFormMixin, View):
    is_edit = True

    def get_product(self, **kwargs):
        return get_object_or_404(ProductModel, pk=kwargs["pk"])


class ProductDeleteView(AdminRequiredMixin, View):
    http_method_names = ["post"]

    def post(self, request, pk):
        product = get_object_or_404(ProductModel, pk=pk)
        name = product.name
        for image in product.product_images.all():
            if image.image:
                image.image.delete(save=False)
        product.delete()
        messages.success(request, f"محصول «{name}» حذف شد.")
        return redirect("dashboard:admin:products")


class ProductToggleStatusView(AdminRequiredMixin, View):
    http_method_names = ["post"]

    def post(self, request, pk):
        product = get_object_or_404(ProductModel, pk=pk)
        product.status = not product.status
        product.save(update_fields=["status"])
        state = "فعال" if product.status else "غیرفعال"
        messages.success(request, f"محصول «{product.name}» {state} شد.")
        return redirect(_safe_next(request, "dashboard:admin:products"))


# ---------------------------------------------------------------------------
# Categories
# ---------------------------------------------------------------------------

class CategoryListView(AdminRequiredMixin, ListView):
    template_name = "dashboard/admin/category-list.html"
    context_object_name = "categories"
    paginate_by = 15

    def get_queryset(self):
        qs = CategoryModel.objects.annotate(products_count=Count("category_products")).order_by("-created_date")
        q = self.request.GET.get("q", "").strip()
        if q:
            qs = qs.filter(Q(name__icontains=q) | Q(slug__icontains=q))
        return qs

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        context["q"] = self.request.GET.get("q", "").strip()
        context["query_string"] = _paginate_query_string(self.request)
        return context


class CategoryCreateView(AdminRequiredMixin, SuccessMessageMixin, View):
    template_name = "dashboard/admin/category-form.html"
    success_message = "دسته‌بندی با موفقیت اضافه شد."

    def get(self, request):
        return render(request, self.template_name, {"form": CategoryForm(), "is_edit": False})

    def post(self, request):
        form = CategoryForm(request.POST)
        if form.is_valid():
            form.save()
            messages.success(request, self.success_message)
            return redirect("dashboard:admin:categories")
        messages.error(request, "مشکلی در ثبت دسته‌بندی به وجود آمد.")
        return render(request, self.template_name, {"form": form, "is_edit": False})


class CategoryUpdateView(AdminRequiredMixin, SuccessMessageMixin, UpdateView):
    form_class = CategoryForm
    template_name = "dashboard/admin/category-form.html"
    success_url = reverse_lazy("dashboard:admin:categories")
    success_message = "دسته‌بندی با موفقیت بروزرسانی شد."

    def get_queryset(self):
        return CategoryModel.objects.all()

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        context["is_edit"] = True
        return context

    def form_invalid(self, form):
        messages.error(self.request, "مشکلی در بروزرسانی دسته‌بندی به وجود آمد.")
        return super().form_invalid(form)


class CategoryDeleteView(AdminRequiredMixin, View):
    http_method_names = ["post"]

    def post(self, request, pk):
        category = get_object_or_404(CategoryModel, pk=pk)
        name = category.name
        try:
            category.delete()
            messages.success(request, f"دسته‌بندی «{name}» حذف شد.")
        except ProtectedError:
            messages.error(
                request,
                f"دسته‌بندی «{name}» محصول دارد و قابل حذف نیست. اول محصول‌های آن را جابه‌جا یا حذف کنید.",
            )
        return redirect("dashboard:admin:categories")


# ---------------------------------------------------------------------------
# Blog posts
# ---------------------------------------------------------------------------

class BlogListView(AdminRequiredMixin, ListView):
    template_name = "dashboard/admin/blog-list.html"
    context_object_name = "posts"
    paginate_by = 10

    def get_queryset(self):
        qs = BlogModel.objects.all().order_by("-created_date")
        q = self.request.GET.get("q", "").strip()
        if q:
            qs = qs.filter(
                Q(title__icontains=q) | Q(tag__icontains=q) | Q(brief_description__icontains=q)
            )
        status = self.request.GET.get("status", "")
        if status in dict(BlogModel.BlogStatusType.choices):
            qs = qs.filter(status=status)
        return qs

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        context["q"] = self.request.GET.get("q", "").strip()
        context["status"] = self.request.GET.get("status", "")
        context["statuses"] = BlogModel.BlogStatusType.choices
        context["query_string"] = _paginate_query_string(self.request)
        return context


ALLOWED_IMAGE_FORMATS = {"JPEG": "jpg", "PNG": "png", "GIF": "gif", "WEBP": "webp"}
MAX_IMAGE_BYTES = 8 * 1024 * 1024
MAX_IMAGE_PIXELS = 40_000_000


def _read_valid_image(uploaded):
    """Validate an uploaded image. Return (extension, bytes) or (None, error)."""
    if not uploaded:
        return None, "فایلی انتخاب نشده است."
    if uploaded.size > MAX_IMAGE_BYTES:
        return None, "حجم تصویر نباید بیشتر از ۸ مگابایت باشد."
    data = uploaded.read()
    if not data:
        return None, "فایل تصویر خالی است."
    try:
        image = Image.open(BytesIO(data))
        width, height = image.size
        if width * height > MAX_IMAGE_PIXELS:
            return None, "ابعاد تصویر بیش از حد بزرگ است."
        image.verify()
        fmt = image.format
    except Exception:
        return None, "فایل انتخاب‌شده یک تصویر معتبر نیست."
    ext = ALLOWED_IMAGE_FORMATS.get(fmt or "")
    if not ext:
        return None, "فقط تصویر JPG، PNG، GIF و WebP پذیرفته می‌شود."
    return ext, data


def _public_storage_url(name):
    url = default_storage.url(name)
    if url.startswith(("http://", "https://", "/")):
        return url
    return "/" + url.lstrip("/")


def _media_url(filefield):
    """Absolute-path URL for a model image field (safe for admin sub-pages)."""
    if not filefield:
        return ""
    try:
        url = filefield.url
    except ValueError:
        return ""
    if url.startswith(("http://", "https://", "/")):
        return url
    return "/" + url.lstrip("/")


def _unique_post_slug(base, post_pk=None):
    base = slugify(base or "", allow_unicode=True)[:230] or "post"
    candidate = base
    index = 2
    qs = BlogModel.objects.all()
    if post_pk:
        qs = qs.exclude(pk=post_pk)
    while qs.filter(slug=candidate).exists():
        candidate = f"{base}-{index}"
        index += 1
    return candidate


def _payload_from_post(request):
    return {
        "title": request.POST.get("title", ""),
        "slug": request.POST.get("slug", ""),
        "tag": request.POST.get("tag", ""),
        "brief_description": request.POST.get("brief_description", ""),
        "tags": request.POST.get("tags", ""),
        "description": request.POST.get("description", "[]"),
        "categories": request.POST.getlist("categories"),
        "new_categories": request.POST.get("new_categories", ""),
        "seo_title": request.POST.get("seo_title", ""),
        "seo_description": request.POST.get("seo_description", ""),
        "focus_keyword": request.POST.get("focus_keyword", ""),
    }


def _save_draft(payload, post=None, files=None):
    """Create or update a draft from editor/autosave data.

    Published fields (status, publish time) stay unchanged for existing posts.
    New posts start as drafts and do not need a cover image yet.
    """
    if not isinstance(payload, dict):
        payload = {}
    created = post is None
    if created:
        post = BlogModel(status=BlogModel.BlogStatusType.DRAFT, title="مطلب بدون عنوان", tag="", brief_description="")

    def value(key, max_len):
        raw = payload.get(key, "")
        return (str(raw) if raw is not None else "").strip()[:max_len]

    old_image = "" if created else (post.image.name if post.image else "")
    title = value("title", 255)
    if title:
        post.title = title
    post.tag = value("tag", 255)
    post.brief_description = value("brief_description", 500)
    post.tags = value("tags", 500)
    post.seo_title = value("seo_title", 200)
    post.seo_description = value("seo_description", 300)
    post.focus_keyword = value("focus_keyword", 100)
    post.description = json.dumps(normalize_blocks(payload.get("description", [])), ensure_ascii=False)

    raw_slug = value("slug", 255)
    base = raw_slug or ("" if created else post.slug) or post.title
    post.slug = _unique_post_slug(base, None if created else post.pk)

    new_image = _read_valid_image(files.get("image")) if files and files.get("image") else (None, "")
    if new_image[0]:
        ext, data = new_image
        post.image.save(f"cover-{uuid.uuid4().hex[:12]}.{ext}", ContentFile(data), save=False)

    post.save()

    if old_image and post.image and post.image.name != old_image:
        if not BlogModel.objects.filter(image=old_image).exists():
            default_storage.delete(old_image)

    category_ids = payload.get("categories") or []
    categories = []
    if isinstance(category_ids, list):
        ids = [int(item) for item in category_ids if str(item).isdigit()]
        if ids:
            categories = list(BlogCategoryModel.objects.filter(pk__in=ids))
    post.categories.set(categories)

    new_categories = payload.get("new_categories") or ""
    if not isinstance(new_categories, str):
        new_categories = ""
    for name in split_category_names(new_categories):
        category, _ = BlogCategoryModel.objects.get_or_create(name=name)
        post.categories.add(category)
    return post


def _editor_context(form, post, is_edit):
    raw = form.data.get("description", "") if form.is_bound else (post.description if post.pk else "")
    blocks = editor_blocks(raw) if raw else []
    return {
        "form": form,
        "post": post,
        "is_edit": is_edit,
        "editor_blocks": blocks,
        "cover_url": _media_url(post.image) if post.pk and post.image else "",
        "last_saved": format_jalali_datetime(post.updated_date) if post.pk else "",
        "block_tones": [
            ("info", "اطلاع‌رسانی"), ("tip", "نکته"), ("success", "موفقیت"),
            ("warning", "هشدار"), ("danger", "خطا"),
        ],
    }


class BlogFormMixin(AdminRequiredMixin):
    template_name = "dashboard/admin/blog-form.html"

    def get_context(self, request, form, post, is_edit):
        return _editor_context(form, post, is_edit)


class BlogCreateView(BlogFormMixin, View):
    def get(self, request):
        form = BlogAdminForm()
        return render(request, self.template_name, self.get_context(request, form, BlogModel(), False))

    def post(self, request):
        if "save_draft" in request.POST:
            post = _save_draft(_payload_from_post(request), files=request.FILES)
            messages.success(request, f"پیش‌نویس «{post.title}» ذخیره شد. هر وقت آماده بودید آن را منتشر کنید.")
            return redirect("dashboard:admin:blog-edit", pk=post.pk)
        form = BlogAdminForm(request.POST, request.FILES)
        if form.is_valid():
            post = form.save()
            messages.success(request, f"مطلب «{post.title}» با موفقیت ساخته شد.")
            return redirect("dashboard:admin:blogs")
        messages.error(request, "مشکلی در ثبت مطلب به وجود آمد. خطاها را بررسی کنید.")
        return render(request, self.template_name, self.get_context(request, form, BlogModel(), False))


class BlogUpdateView(BlogFormMixin, View):
    def get(self, request, pk):
        post = get_object_or_404(BlogModel, pk=pk)
        form = BlogAdminForm(instance=post)
        return render(request, self.template_name, self.get_context(request, form, post, True))

    def post(self, request, pk):
        post = get_object_or_404(BlogModel, pk=pk)
        if "save_draft" in request.POST:
            post = _save_draft(_payload_from_post(request), post=post, files=request.FILES)
            messages.success(request, f"پیش‌نویس «{post.title}» ذخیره شد.")
            return redirect("dashboard:admin:blog-edit", pk=post.pk)
        old_image = post.image.name if post.image else ""
        form = BlogAdminForm(request.POST, request.FILES, instance=post)
        if form.is_valid():
            post = form.save()
            new_image = post.image.name if post.image else ""
            if old_image and old_image != new_image and post.image:
                # The old cover file is no longer used by this post.
                if not BlogModel.objects.filter(image=old_image).exists():
                    default_storage.delete(old_image)
            messages.success(request, f"مطلب «{post.title}» بروزرسانی شد.")
            return redirect("dashboard:admin:blogs")
        messages.error(request, "مشکلی در بروزرسانی مطلب به وجود آمد. خطاها را بررسی کنید.")
        return render(request, self.template_name, self.get_context(request, form, post, True))


class BlogAutosaveView(AdminRequiredMixin, View):
    """JSON endpoint for autosave. Creates a draft on the first save."""

    http_method_names = ["post"]

    def post(self, request):
        try:
            payload = json.loads(request.body.decode("utf-8") or "{}")
        except (ValueError, UnicodeDecodeError):
            return JsonResponse({"ok": False, "error": "داده ارسال‌شده نامعتبر است."}, status=400)
        if not isinstance(payload, dict):
            return JsonResponse({"ok": False, "error": "داده ارسال‌شده نامعتبر است."}, status=400)

        post = None
        post_id = payload.get("post_id")
        if post_id:
            try:
                post = BlogModel.objects.get(pk=int(post_id))
            except (BlogModel.DoesNotExist, TypeError, ValueError):
                return JsonResponse({"ok": False, "error": "مطلب پیدا نشد."}, status=404)

        post = _save_draft(payload, post=post)
        return JsonResponse({
            "ok": True,
            "id": post.pk,
            "edit_url": reverse("dashboard:admin:blog-edit", kwargs={"pk": post.pk}),
            "title": post.title,
            "saved_at": format_jalali_datetime(timezone.now(), "%H:%M"),
            "is_draft": post.status == BlogModel.BlogStatusType.DRAFT,
        })


class BlogImageUploadView(AdminRequiredMixin, View):
    """Upload an image from the block editor and return its URL."""

    http_method_names = ["post"]

    def post(self, request):
        ext, data = _read_valid_image(request.FILES.get("image"))
        if not ext:
            return JsonResponse({"ok": False, "error": data}, status=400)
        name = f"blog/content/{timezone.now():%Y/%m}/{uuid.uuid4().hex[:16]}.{ext}"
        saved = default_storage.save(name, ContentFile(data))
        return JsonResponse({"ok": True, "url": _public_storage_url(saved)})


class BlogDeleteView(AdminRequiredMixin, View):
    http_method_names = ["post"]

    def post(self, request, pk):
        post = get_object_or_404(BlogModel, pk=pk)
        title = post.title
        image_name = post.image.name if post.image else ""
        post.delete()
        if image_name:
            from django.core.files.storage import default_storage

            if not BlogModel.objects.filter(image=image_name).exists():
                default_storage.delete(image_name)
        messages.success(request, f"مطلب «{title}» حذف شد.")
        return redirect("dashboard:admin:blogs")


# ---------------------------------------------------------------------------
# Coupons
# ---------------------------------------------------------------------------

class CouponListView(AdminRequiredMixin, ListView):
    template_name = "dashboard/admin/coupon-list.html"
    context_object_name = "coupons"
    paginate_by = 12

    def get_queryset(self):
        qs = CouponModel.objects.annotate(used_count=Count("used_by")).order_by("-created_date")
        q = self.request.GET.get("q", "").strip()
        if q:
            qs = qs.filter(code__icontains=q)

        state = self.request.GET.get("state", "")
        now = timezone.now()
        if state == "active":
            qs = qs.filter(expiered_date__gt=now, used_count__lt=F("max_limit_usage"))
        elif state == "expired":
            qs = qs.filter(expiered_date__lte=now)
        elif state == "finished":
            qs = qs.filter(expiered_date__gt=now, used_count__gte=F("max_limit_usage"))
        return qs

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        context["q"] = self.request.GET.get("q", "").strip()
        context["state"] = self.request.GET.get("state", "")
        context["now"] = timezone.now()
        context["query_string"] = _paginate_query_string(self.request)
        for coupon in context["coupons"]:
            coupon.expiry_jalali = format_jalali_datetime(
                coupon.expiered_date, "%Y/%m/%d - %H:%M"
            )
        return context


class CouponFormMixin(AdminRequiredMixin):
    template_name = "dashboard/admin/coupon-form.html"

    def get_context(self, request, form, coupon, is_edit):
        used_users = coupon.used_by.select_related("user_profile").order_by("-created_date") if coupon.pk else []
        return {"form": form, "coupon": coupon, "is_edit": is_edit, "used_users": used_users}


class CouponCreateView(CouponFormMixin, View):
    def get(self, request):
        form = CouponAdminForm()
        return render(request, self.template_name, self.get_context(request, form, CouponModel(), False))

    def post(self, request):
        form = CouponAdminForm(request.POST)
        if form.is_valid():
            coupon = form.save()
            messages.success(request, f"کد تخفیف «{coupon.code}» با موفقیت ساخته شد.")
            return redirect("dashboard:admin:coupons")
        messages.error(request, "مشکلی در ثبت کد تخفیف به وجود آمد. خطاها را بررسی کنید.")
        return render(request, self.template_name, self.get_context(request, form, CouponModel(), False))


class CouponUpdateView(CouponFormMixin, View):
    def get(self, request, pk):
        coupon = get_object_or_404(CouponModel, pk=pk)
        form = CouponAdminForm(instance=coupon)
        return render(request, self.template_name, self.get_context(request, form, coupon, True))

    def post(self, request, pk):
        coupon = get_object_or_404(CouponModel, pk=pk)
        form = CouponAdminForm(request.POST, instance=coupon)
        if form.is_valid():
            coupon = form.save()
            messages.success(request, f"کد تخفیف «{coupon.code}» بروزرسانی شد.")
            return redirect("dashboard:admin:coupons")
        messages.error(request, "مشکلی در بروزرسانی کد تخفیف به وجود آمد. خطاها را بررسی کنید.")
        return render(request, self.template_name, self.get_context(request, form, coupon, True))


class CouponDeleteView(AdminRequiredMixin, View):
    http_method_names = ["post"]

    def post(self, request, pk):
        coupon = get_object_or_404(CouponModel, pk=pk)
        code = coupon.code
        try:
            coupon.delete()
            messages.success(request, f"کد تخفیف «{code}» حذف شد.")
        except ProtectedError:
            messages.error(
                request,
                f"کد تخفیف «{code}» در سفارش‌ها استفاده شده و قابل حذف نیست.",
            )
        return redirect("dashboard:admin:coupons")


# ---------------------------------------------------------------------------
# Users
# ---------------------------------------------------------------------------

class UserListView(AdminRequiredMixin, ListView):
    template_name = "dashboard/admin/user-list.html"
    context_object_name = "users"
    paginate_by = 12

    def get_queryset(self):
        qs = User.objects.select_related("user_profile").annotate(orders_count=Count("orders")).order_by("-created_date")
        q = self.request.GET.get("q", "").strip()
        if q:
            qs = qs.filter(
                Q(email__icontains=q)
                | Q(user_profile__fullname__icontains=q)
                | Q(user_profile__phone_number__icontains=q)
            )
        user_type = self.request.GET.get("type", "")
        if user_type.isdigit():
            qs = qs.filter(type=int(user_type))
        return qs

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        context["q"] = self.request.GET.get("q", "").strip()
        context["type"] = self.request.GET.get("type", "")
        context["user_types"] = UserType.choices
        context["query_string"] = _paginate_query_string(self.request)
        return context


class UserUpdateView(AdminRequiredMixin, View):
    template_name = "dashboard/admin/user-form.html"

    def _get_target(self, request, pk):
        target = get_object_or_404(User, pk=pk)
        if not is_super_admin(request.user) and target.type != UserType.customer.value:
            raise PermissionDenied("شما اجازه ویرایش این کاربر را ندارید.")
        return target

    def get(self, request, pk):
        target = self._get_target(request, pk)
        form = AdminUserForm(instance=target, request_user=request.user)
        return render(request, self.template_name, {"form": form, "target": target})

    def post(self, request, pk):
        target = self._get_target(request, pk)
        form = AdminUserForm(request.POST, instance=target, request_user=request.user)
        if form.is_valid():
            form.save()
            messages.success(request, f"اطلاعات کاربر «{target.email}» بروزرسانی شد.")
            return redirect("dashboard:admin:users")
        messages.error(request, "مشکلی در بروزرسانی کاربر به وجود آمد.")
        return render(request, self.template_name, {"form": form, "target": target})


class UserToggleActiveView(AdminRequiredMixin, View):
    http_method_names = ["post"]

    def post(self, request, pk):
        target = get_object_or_404(User, pk=pk)

        if target.pk == request.user.pk:
            messages.error(request, "نمی‌توانید حساب خودتان را غیرفعال کنید.")
            return redirect("dashboard:admin:users")
        if target.type == UserType.superuser.value:
            messages.error(request, "حساب مدیر کل را نمی‌توان غیرفعال کرد.")
            return redirect("dashboard:admin:users")
        if not is_super_admin(request.user) and target.type != UserType.customer.value:
            raise PermissionDenied("شما اجازه تغییر این کاربر را ندارید.")

        target.is_active = not target.is_active
        target.save(update_fields=["is_active"])
        state = "فعال" if target.is_active else "غیرفعال"
        messages.success(request, f"حساب «{target.email}» {state} شد.")
        return redirect(_safe_next(request, "dashboard:admin:users"))


# ---------------------------------------------------------------------------
# Orders
# ---------------------------------------------------------------------------

class OrderListView(AdminRequiredMixin, ListView):
    template_name = "dashboard/admin/order-list.html"
    context_object_name = "orders"
    paginate_by = 12

    def get_queryset(self):
        qs = OrderModel.objects.select_related("user").annotate(items_count=Count("order_items")).order_by("-created_date")
        q = self.request.GET.get("q", "").strip()
        if q:
            filter_q = (
                Q(user__email__icontains=q)
                | Q(fullname__icontains=q)
                | Q(phone_number__icontains=q)
            )
            if q.isdigit():
                filter_q |= Q(pk=int(q))
            qs = qs.filter(filter_q)
        status = self.request.GET.get("status", "")
        if status in dict(OrderModel.OrderStatusTypeModel.choices):
            qs = qs.filter(status=status)
        return qs

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        context["q"] = self.request.GET.get("q", "").strip()
        context["status"] = self.request.GET.get("status", "")
        context["statuses"] = OrderModel.OrderStatusTypeModel.choices
        context["query_string"] = _paginate_query_string(self.request)
        return context


class OrderDetailView(AdminRequiredMixin, View):
    template_name = "dashboard/admin/order-detail.html"

    def get(self, request, pk):
        order = get_object_or_404(
            OrderModel.objects.select_related("user", "coupon", "payment"), pk=pk
        )
        items = list(
            order.order_items.select_related(
                "product_variant__product",
                "product_variant__size",
                "product_variant__color",
            ).prefetch_related("product_variant__product__product_images")
        )
        order.created_jalali = format_jalali_datetime(order.created_date, "%Y/%m/%d - %H:%M")
        if order.payment:
            order.payment.created_jalali = format_jalali_datetime(order.payment.created_date, "%Y/%m/%d - %H:%M")
        items_total = 0
        total_quantity = 0
        for item in items:
            item.line_total = item.price * item.quantity
            items_total += item.line_total
            total_quantity += item.quantity
            variant = item.product_variant
            item.main_image = None
            item.color_code = ""
            if variant:
                images = list(variant.product.product_images.all())
                main = next((img for img in images if img.is_main), images[0] if images else None)
                if main:
                    item.main_image = main.image.url
                # Only pass a plain hex value to the template style attribute.
                code = (variant.color.code or "").strip()
                if re.fullmatch(r"#[0-9a-fA-F]{3,8}", code):
                    item.color_code = code
        discount_amount = max(items_total - order.total_price, 0)
        return render(
            request,
            self.template_name,
            {
                "order": order,
                "items": items,
                "items_total": items_total,
                "total_quantity": total_quantity,
                "discount_amount": discount_amount,
                "status_form": OrderStatusForm(initial={"status": order.status}),
            },
        )


class OrderStatusUpdateView(AdminRequiredMixin, View):
    http_method_names = ["post"]

    def post(self, request, pk):
        order = get_object_or_404(OrderModel, pk=pk)
        form = OrderStatusForm(request.POST)
        if form.is_valid():
            order.status = form.cleaned_data["status"]
            order.save(update_fields=["status"])
            messages.success(request, f"وضعیت سفارش #{order.pk} بروزرسانی شد.")
        else:
            messages.error(request, "وضعیت سفارش نامعتبر است.")
        return redirect("dashboard:admin:order-detail", pk=order.pk)


# ---------------------------------------------------------------------------
# Reviews
# ---------------------------------------------------------------------------

class ReviewListView(AdminRequiredMixin, ListView):
    template_name = "dashboard/admin/review-list.html"
    context_object_name = "reviews"
    paginate_by = 12

    def get_queryset(self):
        qs = ReviewModel.objects.select_related("user", "product").order_by("-created_date")
        q = self.request.GET.get("q", "").strip()
        if q:
            qs = qs.filter(
                Q(description__icontains=q)
                | Q(product__name__icontains=q)
                | Q(user__email__icontains=q)
            )
        status = self.request.GET.get("status", "")
        if status in dict(ReviewModel.ReviewStatus.choices):
            qs = qs.filter(status=status)
        return qs

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        context["q"] = self.request.GET.get("q", "").strip()
        context["status"] = self.request.GET.get("status", "")
        context["statuses"] = ReviewModel.ReviewStatus.choices
        context["query_string"] = _paginate_query_string(self.request)
        return context


class ReviewModerateView(AdminRequiredMixin, View):
    http_method_names = ["post"]

    def post(self, request, pk, action):
        actions = {
            "approve": (ReviewModel.ReviewStatus.ACCEPTED.value, "دیدگاه تایید شد."),
            "reject": (ReviewModel.ReviewStatus.REJECTED.value, "دیدگاه رد شد."),
        }
        if action not in actions:
            messages.error(request, "عملیات نامعتبر است.")
            return redirect("dashboard:admin:reviews")
        review = get_object_or_404(ReviewModel, pk=pk)
        new_status, text = actions[action]
        review.status = new_status
        review.save()
        messages.success(request, text)
        return redirect(_safe_next(request, "dashboard:admin:reviews"))
