from django.contrib.auth.mixins import LoginRequiredMixin, UserPassesTestMixin
from accounts.models import UserType


class UserAdminPermission(UserPassesTestMixin):

    def test_func(self):
        if self.request.user.is_authenticated:
            return self.request.user.type in (UserType.admin.value, UserType.superuser.value)
        return False


class UserCustomerPermission(UserPassesTestMixin):

    def test_func(self):
        if self.request.user.is_authenticated:
            return self.request.user.type == UserType.customer.value
        return False


class AdminRequiredMixin(LoginRequiredMixin, UserAdminPermission):
    """Login is required first, then the admin/superuser role is checked."""
