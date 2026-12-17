from django.contrib import admin
from .models import BlogCategoryModel, BlogModel

# Register your models here.


@admin.register(BlogCategoryModel)
class BlogCategoryAdmin(admin.ModelAdmin):
    list_display = ["name", "slug"]
    prepopulated_fields = {"slug": ("name",)}


@admin.register(BlogModel)
class BlogAdmin(admin.ModelAdmin):
    list_display = ["title", "status", "published_at", "created_date", "updated_date"]
    filter_horizontal = ["categories"]
