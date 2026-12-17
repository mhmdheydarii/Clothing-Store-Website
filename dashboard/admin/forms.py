import json
import re
from zoneinfo import ZoneInfo

import jdatetime
from django import forms
from django.forms import BaseInlineFormSet, inlineformset_factory
from django.utils import timezone
from django.utils.text import slugify

from accounts.models import Profile, User, UserType
from accounts.validators import validate_iranian_cellphone_number
from blog.blocks import normalize_blocks
from blog.models import BlogCategoryModel, BlogModel
from order.models import CouponModel, OrderModel
from shop.models import (
    ProductModel,
    CategoryModel,
    ImagesProductModel,
    ProductVariant,
    SizeProductModel,
    ColorProductModel,
)


# ---------------------------------------------------------------------------
# Products
# ---------------------------------------------------------------------------

class ProductAdminForm(forms.ModelForm):
    slug = forms.SlugField(
        label="نامک (slug)",
        required=False,
        allow_unicode=True,
        widget=forms.TextInput(attrs={"id": "id_slug", "placeholder": "در صورت خالی بودن از نام محصول ساخته می‌شود"}),
    )

    class Meta:
        model = ProductModel
        fields = [
            "name",
            "slug",
            "category",
            "price",
            "discount_percent",
            "brief_description",
            "description",
            "status",
        ]
        widgets = {
            "name": forms.TextInput(attrs={"id": "id_name", "placeholder": "مثلاً پیراهن مردانه"}),
            "category": forms.Select(attrs={"id": "id_category"}),
            "price": forms.NumberInput(attrs={"id": "id_price", "min": 0, "placeholder": "قیمت به تومان"}),
            "discount_percent": forms.NumberInput(attrs={"id": "id_discount_percent", "min": 0, "max": 100}),
            "brief_description": forms.Textarea(attrs={"id": "id_brief_description", "rows": 2}),
            "description": forms.Textarea(attrs={"id": "id_description", "rows": 5}),
            "status": forms.CheckboxInput(attrs={"id": "id_status"}),
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["category"].queryset = CategoryModel.objects.all()
        self.fields["category"].empty_label = "یک دسته‌بندی را انتخاب کنید"

    def clean_slug(self):
        slug = self.cleaned_data.get("slug")
        if not slug:
            slug = slugify(self.cleaned_data.get("name", ""), allow_unicode=True)
        if not slug:
            raise forms.ValidationError("نامک محصول را وارد کنید.")
        qs = ProductModel.objects.filter(slug=slug)
        if self.instance.pk:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise forms.ValidationError("این نامک قبلاً برای محصول دیگری ثبت شده است.")
        return slug

    def clean_name(self):
        name = self.cleaned_data.get("name", "").strip()
        if not name:
            raise forms.ValidationError("نام محصول را وارد کنید.")
        return name


class ProductImageForm(forms.ModelForm):
    image = forms.ImageField(
        label="تصویر",
        required=False,
        widget=forms.FileInput(attrs={"accept": "image/*"}),
    )
    is_main = forms.BooleanField(
        label="تصویر اصلی",
        required=False,
        widget=forms.CheckboxInput(attrs={"class": "image-main-checkbox"}),
    )

    class Meta:
        model = ImagesProductModel
        fields = ["image", "is_main"]

    def clean_image(self):
        image = self.cleaned_data.get("image")
        if not image and not (self.instance.pk and self.instance.image):
            raise forms.ValidationError("لطفاً یک تصویر انتخاب کنید.")
        return image


class ProductImageFormSet(BaseInlineFormSet):
    def clean(self):
        super().clean()
        if any(self.errors):
            return
        kept = 0
        main_count = 0
        for form in self.forms:
            cd = getattr(form, "cleaned_data", {})
            if not cd:
                continue
            if self.can_delete and cd.get("DELETE"):
                continue
            has_image = bool(cd.get("image")) or bool(form.instance.pk and form.instance.image)
            if not has_image:
                continue
            kept += 1
            if cd.get("is_main"):
                main_count += 1
        if kept == 0:
            raise forms.ValidationError("حداقل یک تصویر برای محصول اضافه کنید.")
        if main_count > 1:
            raise forms.ValidationError("فقط یک تصویر می‌تواند تصویر اصلی باشد.")


class ProductVariantForm(forms.ModelForm):
    new_size = forms.CharField(
        label="یا سایز جدید",
        required=False,
        widget=forms.TextInput(attrs={"placeholder": "مثلاً XL"}),
    )
    new_color = forms.CharField(
        label="یا رنگ جدید",
        required=False,
        widget=forms.TextInput(attrs={"placeholder": "مثلاً آبی"}),
    )
    new_color_code = forms.CharField(
        label="کد رنگ جدید",
        required=False,
        widget=forms.TextInput(attrs={"placeholder": "مثلاً #1e40af"}),
    )

    class Meta:
        model = ProductVariant
        fields = ["size", "color", "stock"]
        widgets = {
            "size": forms.Select(),
            "color": forms.Select(),
            "stock": forms.NumberInput(attrs={"min": 0}),
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["size"].queryset = SizeProductModel.objects.all()
        self.fields["color"].queryset = ColorProductModel.objects.all()
        self.fields["size"].empty_label = "انتخاب سایز"
        self.fields["color"].empty_label = "انتخاب رنگ"
        self.fields["size"].required = False
        self.fields["color"].required = False
        self.fields["color"].label_from_instance = (
            lambda obj: f"{obj.name} ({obj.code})" if obj.code else obj.name
        )
        if not self.is_bound and not self.instance.pk:
            self.initial.setdefault("stock", 1)

    def clean(self):
        cleaned = super().clean()
        size = cleaned.get("size")
        new_size = (cleaned.get("new_size") or "").strip()
        color = cleaned.get("color")
        new_color = (cleaned.get("new_color") or "").strip()

        if not size and not new_size:
            self.add_error("size", "سایز را انتخاب کنید یا سایز جدید را بنویسید.")
        if not color and not new_color:
            self.add_error("color", "رنگ را انتخاب کنید یا رنگ جدید را بنویسید.")

        if new_size:
            size, _ = SizeProductModel.objects.get_or_create(name=new_size)
            cleaned["size"] = size
        if new_color:
            code = (cleaned.get("new_color_code") or new_color).strip()
            color, _ = ColorProductModel.objects.get_or_create(name=new_color, defaults={"code": code})
            cleaned["color"] = color

        return cleaned


class ProductVariantFormSet(BaseInlineFormSet):
    def clean(self):
        super().clean()
        if any(self.errors):
            return
        seen = set()
        valid_rows = 0
        for form in self.forms:
            cd = getattr(form, "cleaned_data", {})
            if not cd:
                continue
            if self.can_delete and cd.get("DELETE"):
                continue
            size = cd.get("size")
            color = cd.get("color")
            if not size or not color:
                continue
            valid_rows += 1
            key = (
                size.pk if size.pk else ("new", size.name),
                color.pk if color.pk else ("new", color.name),
            )
            if key in seen:
                form.add_error(None, "این ترکیب سایز و رنگ قبلاً اضافه شده است.")
            seen.add(key)
        if valid_rows == 0 and not self.errors:
            raise forms.ValidationError("حداقل یک تنوع (سایز، رنگ و موجودی) اضافه کنید.")
        if any(form.errors for form in self.forms):
            raise forms.ValidationError("لطفاً خطاهای تنوع‌ها را برطرف کنید.")


ImageFormSet = inlineformset_factory(
    ProductModel,
    ImagesProductModel,
    form=ProductImageForm,
    formset=ProductImageFormSet,
    extra=2,
    can_delete=True,
)

VariantFormSet = inlineformset_factory(
    ProductModel,
    ProductVariant,
    form=ProductVariantForm,
    formset=ProductVariantFormSet,
    extra=1,
    can_delete=True,
)


# ---------------------------------------------------------------------------
# Categories
# ---------------------------------------------------------------------------

class CategoryForm(forms.ModelForm):
    slug = forms.SlugField(
        label="نامک (slug)",
        required=False,
        allow_unicode=True,
        widget=forms.TextInput(attrs={"placeholder": "در صورت خالی بودن از نام ساخته می‌شود"}),
    )

    class Meta:
        model = CategoryModel
        fields = ["name", "slug"]
        widgets = {
            "name": forms.TextInput(attrs={"placeholder": "مثلاً پیراهن"}),
        }

    def clean_name(self):
        name = self.cleaned_data.get("name", "").strip()
        if not name:
            raise forms.ValidationError("نام دسته‌بندی را وارد کنید.")
        return name

    def clean_slug(self):
        slug = self.cleaned_data.get("slug")
        if not slug:
            slug = slugify(self.cleaned_data.get("name", ""), allow_unicode=True)
        if not slug:
            raise forms.ValidationError("نامک دسته‌بندی را وارد کنید.")
        qs = CategoryModel.objects.filter(slug=slug)
        if self.instance.pk:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise forms.ValidationError("این نامک قبلاً برای دسته‌بندی دیگری ثبت شده است.")
        return slug


# ---------------------------------------------------------------------------
# Users
# ---------------------------------------------------------------------------

class AdminUserForm(forms.ModelForm):
    fullname = forms.CharField(label="نام و نام خانوادگی", max_length=255, required=False)
    phone_number = forms.CharField(
        label="شماره موبایل",
        max_length=12,
        required=False,
        validators=[validate_iranian_cellphone_number],
    )

    class Meta:
        model = User
        fields = ["email", "is_active", "is_verified", "type"]
        widgets = {
            "email": forms.EmailInput(attrs={"disabled": True}),
        }

    def __init__(self, *args, request_user=None, **kwargs):
        super().__init__(*args, **kwargs)
        self.request_user = request_user

        profile = getattr(self.instance, "user_profile", None) if self.instance.pk else None
        if profile:
            self.fields["fullname"].initial = profile.fullname
            self.fields["phone_number"].initial = profile.phone_number

        is_super = bool(request_user and is_super_admin(request_user))
        if not is_super:
            # Admins can not change user roles.
            self.fields.pop("type", None)

        self.fields["email"].disabled = True

    def clean(self):
        cleaned = super().clean()
        user = self.instance
        requester = self.request_user

        if requester and user.pk:
            if not is_super_admin(requester) and user.type != UserType.customer.value:
                raise forms.ValidationError("شما اجازه ویرایش این کاربر را ندارید.")
            if user.pk == requester.pk:
                new_type = cleaned.get("type")
                if new_type is not None and int(new_type) != int(user.type):
                    raise forms.ValidationError("نمی‌توانید نقش خودتان را تغییر دهید.")
                if not cleaned.get("is_active"):
                    raise forms.ValidationError("نمی‌توانید حساب خودتان را غیرفعال کنید.")
        return cleaned

    def save(self, commit=True):
        user = super().save(commit=False)
        profile, _ = Profile.objects.get_or_create(user=user, defaults={"fullname": ""})
        if "fullname" in self.cleaned_data:
            profile.fullname = (self.cleaned_data.get("fullname") or "").strip()
        if "phone_number" in self.cleaned_data:
            profile.phone_number = self.cleaned_data.get("phone_number") or None
        if commit:
            user.save()
            profile.user = user
            profile.save()
        return user


def is_super_admin(user):
    return bool(user and user.is_authenticated and (user.is_superuser or user.type == UserType.superuser.value))


# ---------------------------------------------------------------------------
# Coupons
# ---------------------------------------------------------------------------

TEHRAN_TZ = ZoneInfo("Asia/Tehran")

# Persian and Arabic-Indic digits to ASCII, so admins can type with a Persian keyboard.
DIGIT_TRANSLATION = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
JALALI_DATETIME_RE = re.compile(
    r"^(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$"
)


def format_jalali_datetime(value, fmt="%Y/%m/%d %H:%M"):
    """Show an aware datetime as Jalali date/time in Iran time."""
    local = timezone.localtime(value, TEHRAN_TZ)
    return jdatetime.datetime.fromgregorian(datetime=local).strftime(fmt)


class CouponAdminForm(forms.ModelForm):
    expiered_date = forms.CharField(
        label="تاریخ و ساعت انقضا",
        widget=forms.TextInput(attrs={
            "placeholder": "مثلاً ۱۴۰۵/۰۹/۲۵ ۱۴:۳۰",
            "autocomplete": "off",
            "dir": "ltr",
        }),
    )

    class Meta:
        model = CouponModel
        fields = ["code", "discount_percent", "max_limit_usage", "expiered_date"]
        widgets = {
            "code": forms.TextInput(attrs={"placeholder": "مثلاً SUMMER20", "autocomplete": "off"}),
            "discount_percent": forms.NumberInput(attrs={"min": 1, "max": 100}),
            "max_limit_usage": forms.NumberInput(attrs={"min": 1}),
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        if self.instance.pk and self.instance.expiered_date:
            self.initial["expiered_date"] = format_jalali_datetime(self.instance.expiered_date)

    def clean_code(self):
        code = (self.cleaned_data.get("code") or "").strip().upper()
        if not code:
            raise forms.ValidationError("کد تخفیف را وارد کنید.")
        if " " in code:
            raise forms.ValidationError("کد تخفیف نباید فاصله داشته باشد.")
        qs = CouponModel.objects.filter(code__iexact=code)
        if self.instance.pk:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise forms.ValidationError("این کد تخفیف قبلاً ثبت شده است.")
        return code

    def clean_discount_percent(self):
        value = self.cleaned_data.get("discount_percent")
        if value is None or value < 1 or value > 100:
            raise forms.ValidationError("درصد تخفیف باید بین ۱ تا ۱۰۰ باشد.")
        return value

    def clean_max_limit_usage(self):
        value = self.cleaned_data.get("max_limit_usage")
        if value is None or value < 1:
            raise forms.ValidationError("تعداد دفعات استفاده باید حداقل ۱ باشد.")
        return value

    def clean_expiered_date(self):
        raw = (self.cleaned_data.get("expiered_date") or "").strip()
        raw = raw.translate(DIGIT_TRANSLATION)
        match = JALALI_DATETIME_RE.match(raw)
        if not match:
            raise forms.ValidationError(
                "تاریخ را به شمسی وارد کنید؛ مثلاً ۱۴۰۵/۰۹/۲۵ ۱۴:۳۰"
            )
        year, month, day, hour, minute, second = match.groups()
        try:
            jalali = jdatetime.datetime(
                int(year),
                int(month),
                int(day),
                int(hour) if hour else 23,
                int(minute) if minute else 59,
                int(second) if second else 0,
            )
        except ValueError:
            raise forms.ValidationError("تاریخ شمسی وارد شده معتبر نیست.")
        # The admin types Iran local time; convert it to an aware Tehran datetime.
        value = jalali.togregorian().replace(tzinfo=TEHRAN_TZ)
        if value <= timezone.now():
            raise forms.ValidationError("تاریخ انقضا باید بعد از زمان فعلی باشد.")
        return value


# ---------------------------------------------------------------------------
# Blog posts
# ---------------------------------------------------------------------------

def split_category_names(value):
    """Split a comma/newline separated list of category names."""
    names = []
    for part in re.split(r"[,،\n]", value or ""):
        name = part.strip()[:60]
        if name and name not in names:
            names.append(name)
    return names[:10]


class BlogAdminForm(forms.ModelForm):
    slug = forms.SlugField(
        label="نامک (slug)",
        required=False,
        allow_unicode=True,
        widget=forms.TextInput(attrs={"id": "id_slug", "placeholder": "در صورت خالی بودن از عنوان ساخته می‌شود"}),
    )
    categories = forms.ModelMultipleChoiceField(
        label="دسته‌بندی‌ها",
        queryset=BlogCategoryModel.objects.all(),
        required=False,
        widget=forms.CheckboxSelectMultiple(attrs={"class": "bpe-cat-check"}),
    )
    new_categories = forms.CharField(
        label="دسته‌بندی جدید",
        required=False,
        widget=forms.TextInput(attrs={
            "id": "id_new_categories",
            "placeholder": "مثلاً راهنمای خرید، ترندها",
            "autocomplete": "off",
        }),
    )
    tags = forms.CharField(
        label="برچسب‌ها",
        required=False,
        widget=forms.TextInput(attrs={"id": "id_tags", "placeholder": "مثلاً پیراهن، استایل مردانه، تابستان"}),
    )
    published_at = forms.CharField(
        label="زمان انتشار (شمسی)",
        required=False,
        widget=forms.TextInput(attrs={
            "id": "id_published_at",
            "placeholder": "مثلاً ۱۴۰۵/۰۹/۲۵ ۱۴:۳۰",
            "autocomplete": "off",
            "dir": "ltr",
        }),
    )
    seo_title = forms.CharField(
        label="عنوان سئو",
        required=False,
        max_length=70,
        widget=forms.TextInput(attrs={"id": "id_seo_title", "placeholder": "عنوانی که در نتایج گوگل دیده می‌شود"}),
    )
    seo_description = forms.CharField(
        label="توضیح متا",
        required=False,
        max_length=160,
        widget=forms.Textarea(attrs={"id": "id_seo_description", "rows": 3, "placeholder": "توضیح کوتاه برای نتایج جست‌وجو"}),
    )
    focus_keyword = forms.CharField(
        label="کلمه کلیدی اصلی",
        required=False,
        max_length=100,
        widget=forms.TextInput(attrs={"id": "id_focus_keyword", "placeholder": "مثلاً انتخاب سایز پیراهن"}),
    )

    class Meta:
        model = BlogModel
        fields = [
            "title",
            "slug",
            "tag",
            "categories",
            "new_categories",
            "tags",
            "brief_description",
            "description",
            "image",
            "status",
            "published_at",
            "seo_title",
            "seo_description",
            "focus_keyword",
        ]
        widgets = {
            "title": forms.TextInput(attrs={"id": "id_title", "placeholder": "عنوان جذاب مطلب را بنویسید…"}),
            "tag": forms.TextInput(attrs={"id": "id_tag", "placeholder": "مثلاً راهنمای خرید"}),
            "brief_description": forms.Textarea(attrs={
                "id": "id_brief_description",
                "rows": 2,
                "placeholder": "یک یا دو جمله که در کارت مطلب و بالای مقاله دیده می‌شود…",
            }),
            "description": forms.Textarea(attrs={"id": "id_description", "rows": 4, "hidden": True}),
            "image": forms.FileInput(attrs={"id": "id_image", "accept": "image/*"}),
            "status": forms.Select(attrs={"id": "id_status"}),
        }
        labels = {
            "title": "عنوان مطلب",
            "tag": "برچسب اصلی",
            "brief_description": "توضیح کوتاه",
            "status": "وضعیت انتشار",
            "image": "تصویر شاخص",
        }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["categories"].queryset = BlogCategoryModel.objects.all()
        self.fields["categories"].label_from_instance = lambda obj: obj.name
        if self.instance.pk and self.instance.published_at:
            self.initial["published_at"] = format_jalali_datetime(self.instance.published_at)
        self.fields["tags"].initial = self.instance.tags if self.instance.pk else ""
        if not self.instance.pk:
            # A new post is published by the main button; «ذخیره پیش‌نویس» handles drafts.
            self.initial.setdefault("status", BlogModel.BlogStatusType.PUBLISHED)

    def clean_title(self):
        title = (self.cleaned_data.get("title") or "").strip()
        if not title:
            raise forms.ValidationError("عنوان مطلب را وارد کنید.")
        return title

    def clean_tag(self):
        tag = (self.cleaned_data.get("tag") or "").strip()
        if not tag:
            raise forms.ValidationError("برچسب اصلی مطلب را وارد کنید.")
        return tag

    def clean_slug(self):
        slug = self.cleaned_data.get("slug")
        if not slug:
            slug = slugify(self.cleaned_data.get("title", ""), allow_unicode=True)
        if not slug:
            raise forms.ValidationError("نامک مطلب را وارد کنید.")
        qs = BlogModel.objects.filter(slug=slug)
        if self.instance.pk:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise forms.ValidationError("این نامک قبلاً برای مطلب دیگری ثبت شده است.")
        return slug

    def clean_description(self):
        blocks = normalize_blocks(self.cleaned_data.get("description", ""))
        if not blocks:
            raise forms.ValidationError("متن مطلب را در ویرایشگر وارد کنید.")
        return json.dumps(blocks, ensure_ascii=False)

    def clean_new_categories(self):
        return split_category_names(self.cleaned_data.get("new_categories", ""))

    def clean_published_at(self):
        raw = (self.cleaned_data.get("published_at") or "").strip()
        if not raw:
            return None
        raw = raw.translate(DIGIT_TRANSLATION)
        match = JALALI_DATETIME_RE.match(raw)
        if not match:
            raise forms.ValidationError("تاریخ را به شمسی وارد کنید؛ مثلاً ۱۴۰۵/۰۹/۲۵ ۱۴:۳۰")
        year, month, day, hour, minute, second = match.groups()
        try:
            jalali = jdatetime.datetime(
                int(year), int(month), int(day),
                int(hour) if hour else 0,
                int(minute) if minute else 0,
                int(second) if second else 0,
            )
        except ValueError:
            raise forms.ValidationError("تاریخ شمسی وارد شده معتبر نیست.")
        return jalali.togregorian().replace(tzinfo=TEHRAN_TZ)

    def clean_tags(self):
        raw = (self.cleaned_data.get("tags") or "").strip()
        names = []
        for part in re.split(r"[,،]", raw):
            name = part.strip()[:50]
            if name and name not in names:
                names.append(name)
        return "، ".join(names[:20])

    def clean_seo_title(self):
        return (self.cleaned_data.get("seo_title") or "").strip()

    def clean_seo_description(self):
        return (self.cleaned_data.get("seo_description") or "").strip()

    def clean_focus_keyword(self):
        return (self.cleaned_data.get("focus_keyword") or "").strip()

    def save(self, commit=True):
        new_names = self.cleaned_data.get("new_categories") or []
        instance = super().save(commit=commit)

        def add_new_categories():
            created = []
            for name in new_names:
                category, _ = BlogCategoryModel.objects.get_or_create(name=name)
                created.append(category)
            if created:
                instance.categories.add(*created)

        if commit:
            add_new_categories()
        else:
            old_save_m2m = self.save_m2m

            def save_m2m():
                old_save_m2m()
                add_new_categories()

            self.save_m2m = save_m2m
        return instance


# ---------------------------------------------------------------------------
# Orders
# ---------------------------------------------------------------------------

class OrderStatusForm(forms.Form):
    status = forms.ChoiceField(
        label="وضعیت سفارش",
        choices=OrderModel.OrderStatusTypeModel.choices,
    )


# ---------------------------------------------------------------------------
# Admin profile
# ---------------------------------------------------------------------------

class AdminProfileForm(forms.ModelForm):
    class Meta:
        model = Profile
        fields = ["fullname", "phone_number"]
        widgets = {
            "fullname": forms.TextInput(attrs={"placeholder": "نام و نام خانوادگی"}),
            "phone_number": forms.TextInput(attrs={"placeholder": "09xxxxxxxxx"}),
        }
