from django.shortcuts import render
from django.views.generic import CreateView
from django.contrib.auth.mixins import LoginRequiredMixin
from django.contrib import messages
from django.shortcuts import redirect
from django.urls import reverse_lazy
from .models import ReviewModel
from .forms import SubmitReviewForm

import logging
from .services.ai_moderation import moderate_review
# Create your views here.


logger = logging.getLogger(__name__)


class SubmitReview(LoginRequiredMixin, CreateView):

    http_method_names = ["post"]
    model = ReviewModel
    form_class = SubmitReviewForm

    def form_valid(self, form):
        form.instance.user = self.request.user
        review = form.save()

        product = review.product

        try:
            result = moderate_review(
                description=review.description,
                rate=review.rate
            )

            decision = result["decision"]

            status_mapping = {
                "APPROVE": ReviewModel.ReviewStatus.ACCEPTED,
                "REJECT": ReviewModel.ReviewStatus.REJECTED,
                "REVIEW": ReviewModel.ReviewStatus.NEEDS_REVIEW,
            }

            review.status = status_mapping[decision]
            review.save(update_fields=["status", "updated_date"])

            if decision == "APPROVE":
                messages.success(
                    self.request,
                    "دیدگاه شما با موفقیت منتشر شد."
                )

            elif decision == "REJECT":
                messages.error(
                    self.request,
                    "دیدگاه شما به دلیل محتوای نامناسب منتشر نشد."
                )

            else:
                messages.info(
                    self.request,
                    "دیدگاه شما برای بررسی ادمین ارسال شد."
                )

        except Exception:
            logger.exception(
                "AI moderation failed for review ID: %s",
                review.id
            )

            messages.info(
                self.request,
                "دیدگاه شما ثبت شد و پس از بررسی منتشر خواهد شد."
            )

        return redirect(
            reverse_lazy(
                "shop:product-detail",
                kwargs={"slug": product.slug}
            )
        )

    def form_invalid(self, form):
        messages.error(
            self.request,
            "خطایی در ثبت دیدگاه اتفاق افتاد."
        )

        return redirect(
            self.request.META.get(
                "HTTP_REFERER",
                "/"
            )
        )

    def get_queryset(self):
        return ReviewModel.objects.filter(
            user=self.request.user
        )
