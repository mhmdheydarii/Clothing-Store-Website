from django.db.models import Q
from django.shortcuts import render
from django.utils import timezone
from django.views.generic import TemplateView, ListView, DetailView

from .models import BlogModel

# Create your views here.


def published_posts():
    """Posts that are published and whose scheduled time has arrived."""
    return (
        BlogModel.objects.filter(status=BlogModel.BlogStatusType.PUBLISHED)
        .filter(Q(published_at__isnull=True) | Q(published_at__lte=timezone.now()))
        .prefetch_related("categories")
    )


class BlogPostsListView(ListView):
    template_name = "blog/blog.html"
    queryset = published_posts()
    paginate_by = 9


class BlogPostDetailView(DetailView):
    template_name = "blog/blog-post.html"
    queryset = published_posts()
