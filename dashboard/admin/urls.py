from django.urls import path
from . import views

app_name = "admin"

urlpatterns = [
    path("", views.AdminHomeView.as_view(), name="home"),
    path("profile/", views.AdminProfileView.as_view(), name="profile"),

    # Products
    path("products/", views.ProductListView.as_view(), name="products"),
    path("product/add/", views.ProductCreateView.as_view(), name="product-add"),
    path("product/<int:pk>/edit/", views.ProductUpdateView.as_view(), name="product-edit"),
    path("product/<int:pk>/delete/", views.ProductDeleteView.as_view(), name="product-delete"),
    path("product/<int:pk>/toggle/", views.ProductToggleStatusView.as_view(), name="product-toggle"),

    # Categories
    path("categories/", views.CategoryListView.as_view(), name="categories"),
    path("category/add/", views.CategoryCreateView.as_view(), name="category-add"),
    path("category/<int:pk>/edit/", views.CategoryUpdateView.as_view(), name="category-edit"),
    path("category/<int:pk>/delete/", views.CategoryDeleteView.as_view(), name="category-delete"),

    # Blog posts
    path("blogs/", views.BlogListView.as_view(), name="blogs"),
    path("blog/add/", views.BlogCreateView.as_view(), name="blog-add"),
    path("blog/autosave/", views.BlogAutosaveView.as_view(), name="blog-autosave"),
    path("blog/upload-image/", views.BlogImageUploadView.as_view(), name="blog-upload-image"),
    path("blog/<int:pk>/edit/", views.BlogUpdateView.as_view(), name="blog-edit"),
    path("blog/<int:pk>/delete/", views.BlogDeleteView.as_view(), name="blog-delete"),

    # Coupons
    path("coupons/", views.CouponListView.as_view(), name="coupons"),
    path("coupon/add/", views.CouponCreateView.as_view(), name="coupon-add"),
    path("coupon/<int:pk>/edit/", views.CouponUpdateView.as_view(), name="coupon-edit"),
    path("coupon/<int:pk>/delete/", views.CouponDeleteView.as_view(), name="coupon-delete"),

    # Users
    path("users/", views.UserListView.as_view(), name="users"),
    path("user/<int:pk>/edit/", views.UserUpdateView.as_view(), name="user-edit"),
    path("user/<int:pk>/toggle/", views.UserToggleActiveView.as_view(), name="user-toggle"),

    # Orders
    path("orders/", views.OrderListView.as_view(), name="orders"),
    path("order/<int:pk>/", views.OrderDetailView.as_view(), name="order-detail"),
    path("order/<int:pk>/status/", views.OrderStatusUpdateView.as_view(), name="order-status"),

    # Reviews
    path("reviews/", views.ReviewListView.as_view(), name="reviews"),
    path("review/<int:pk>/<str:action>/", views.ReviewModerateView.as_view(), name="review-moderate"),
]
