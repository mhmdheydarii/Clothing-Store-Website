from django import template
from django.db.models import Q
from django.utils import timezone

from blog.blocks import render_blocks
from blog.models import BlogModel

register = template.Library()


def _live_posts():
    return (
        BlogModel.objects.filter(status=BlogModel.BlogStatusType.PUBLISHED)
        .filter(Q(published_at__isnull=True) | Q(published_at__lte=timezone.now()))
    )


@register.simple_tag
def render_blog_content(post):
    """Render the block editor JSON (or legacy plain text) as safe HTML."""
    return render_blocks(getattr(post, "description", ""))


@register.inclusion_tag("includes/blog/similar_posts.html", takes_context=True)
def show_similar_posts(context, post):
    request = context.get("request")
    similar_posts = _live_posts().exclude(id=post.id)[:3]
    return {"request": request, "similar_posts": similar_posts}


@register.inclusion_tag("includes/blog/latest_posts.html", takes_context=True)
def show_latest_posts(context):
    request = context.get("request")
    latest_posts = _live_posts()[:3]
    return {"request": request, "latest_posts": latest_posts}
