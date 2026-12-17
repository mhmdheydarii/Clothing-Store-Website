from django.db import models
from django.utils import timezone
from django.utils.text import slugify

# Create your models here.


class BlogCategoryModel(models.Model):
    name = models.CharField(max_length=100, unique=True)
    slug = models.SlugField(allow_unicode=True, unique=True, blank=True)

    class Meta:
        ordering = ["name"]
        verbose_name = "دسته‌بندی وبلاگ"
        verbose_name_plural = "دسته‌بندی‌های وبلاگ"

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        if not self.slug:
            base = slugify(self.name, allow_unicode=True)[:90] or "category"
            slug = base
            index = 2
            while BlogCategoryModel.objects.filter(slug=slug).exclude(pk=self.pk).exists():
                slug = f"{base}-{index}"
                index += 1
            self.slug = slug
        super().save(*args, **kwargs)


class BlogModel(models.Model):
    title = models.CharField(max_length=255)
    slug = models.SlugField(allow_unicode=True, unique=True, null=True)
    brief_description = models.CharField(max_length=500)
    description = models.TextField()
    image = models.ImageField(upload_to="blog/images")
    tag = models.CharField(max_length=255)
    tags = models.CharField(max_length=500, blank=True, default="")
    categories = models.ManyToManyField(BlogCategoryModel, blank=True, related_name="posts")

    class BlogStatusType(models.TextChoices):
        DRAFT = "draft", "پیش‌نویس"
        PENDING = "pending", "در انتظار"
        PUBLISHED = "published", "منتشر شده"
        REJECTED = "rejected", "رد شده"

    status = models.CharField(max_length=255, choices=BlogStatusType.choices, default=BlogStatusType.PENDING)
    published_at = models.DateTimeField(null=True, blank=True, db_index=True)

    # SEO
    seo_title = models.CharField(max_length=200, blank=True, default="")
    seo_description = models.CharField(max_length=300, blank=True, default="")
    focus_keyword = models.CharField(max_length=100, blank=True, default="")

    created_date = models.DateTimeField(auto_now_add=True)
    updated_date = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.title

    @property
    def is_live(self):
        """Published and not waiting for a scheduled time."""
        if self.status != self.BlogStatusType.PUBLISHED:
            return False
        return self.published_at is None or self.published_at <= timezone.now()

    @property
    def is_scheduled(self):
        return (
            self.status == self.BlogStatusType.PUBLISHED
            and self.published_at is not None
            and self.published_at > timezone.now()
        )

    class Meta:
        ordering = ["-created_date"]
