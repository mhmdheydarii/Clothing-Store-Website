from django import forms
from django.contrib.auth.forms import AuthenticationForm, UsernameField, PasswordResetForm
from django.core.exceptions import ValidationError
from captcha.fields import CaptchaField

from .models import User


class RegisterForm(forms.ModelForm):

    password1 = forms.CharField(
        max_length=50,
        required=True,
        widget=forms.PasswordInput(attrs={
            "autocomplete": "new-password"
        })
    )

    password2 = forms.CharField(
        max_length=50,
        required=True,
        widget=forms.PasswordInput(attrs={
            "autocomplete": "new-password"
        })
    )

    fullname = forms.CharField(max_length=255)

    captcha = CaptchaField(
        label="کد امنیتی",
        error_messages={
            "invalid": "کد امنیتی وارد شده صحیح نیست.",
            "required": "لطفاً کد امنیتی را وارد کنید.",
        }
    )

    class Meta:
        model = User
        fields = ["fullname", "email", "password1", "password2"]

    def clean_email(self):
        email = self.cleaned_data.get("email")

        if User.objects.filter(email__iexact=email).exists():
            raise forms.ValidationError(
                "این ایمیل در حال حاضر وجود دارد."
            )

        return email

    def clean(self):
        cleaned_data = super().clean()

        password1 = cleaned_data.get("password1")
        password2 = cleaned_data.get("password2")

        if password1 and password2 and password1 != password2:
            raise forms.ValidationError(
                "رمزهای عبور یکسان نیستند."
            )

        return cleaned_data

    def save(self, commit=True):
        user = super().save(commit=False)

        user.set_password(self.cleaned_data["password1"])
        user.fullname = self.cleaned_data["fullname"]

        if commit:
            user.save()
            user.user_profile.fullname = self.cleaned_data["fullname"]
            user.user_profile.save()

        return user


class CustomLoginForm(AuthenticationForm):

    username = UsernameField(
        widget=forms.TextInput(attrs={
            "autofocus": True,
            "autocomplete": "username",
        }),
        error_messages={
            "required": "لطفاً ایمیل خود را وارد کنید."
        }
    )

    password = forms.CharField(
        label="رمز عبور",
        strip=False,
        widget=forms.PasswordInput(attrs={
            "autocomplete": "current-password"
        }),
        error_messages={
            "required": "لطفاً رمز عبور خود را وارد کنید."
        }
    )

    captcha = CaptchaField(
        label="کد امنیتی",
        error_messages={
            "invalid": "کد امنیتی وارد شده صحیح نیست.",
            "required": "لطفاً کد امنیتی را وارد کنید.",
        }
    )

    error_messages = {
        "invalid_login": (
            "ایمیل یا رمز عبور اشتباه است."
        ),
        "inactive": "حساب کاربری غیرفعال است.",
    }

    def confirm_login_allowed(self, user):
        super().confirm_login_allowed(user)



class CustomPasswordResetForm(PasswordResetForm):
    captcha = CaptchaField(
        label="کد امنیتی",
        error_messages={
            "invalid": "کد امنیتی وارد شده صحیح نیست.",
            "required": "لطفاً کد امنیتی را وارد کنید.",
        }
    )