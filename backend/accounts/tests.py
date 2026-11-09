
from django.contrib.auth import get_user_model
from django.urls import reverse
from rest_framework.test import APITestCase
from rest_framework import status

User = get_user_model()


class AuthenticationTests(APITestCase):

    def test_register_user(self):
        response = self.client.post(
            "/api/v1/auth/register/",
            {
                "email": "sameer@example.com",
                "first_name": "Sameer",
                "last_name": "Hussain",
                "password": "StrongPassword!2026",
                "password_confirm": "StrongPassword!2026",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(
            User.objects.filter(email="sameer@example.com").exists()
        )

        user = User.objects.get(email="sameer@example.com")
        self.assertTrue(user.check_password("StrongPassword!2026"))
        self.assertNotEqual(user.password, "StrongPassword!2026")

    def test_registration_rejects_mismatched_passwords(self):
        response = self.client.post(
            "/api/v1/auth/register/",
            {
                "email": "test@example.com",
                "first_name": "Test",
                "last_name": "User",
                "password": "StrongPassword!2026",
                "password_confirm": "DifferentPassword!2026",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(User.objects.filter(email="test@example.com").exists())

    def test_registration_rejects_duplicate_email(self):
        User.objects.create_user(
            email="duplicate@example.com",
            password="StrongPassword!2026",
        )

        response = self.client.post(
            "/api/v1/auth/register/",
            {
                "email": "duplicate@example.com",
                "first_name": "Duplicate",
                "last_name": "User",
                "password": "AnotherStrongPassword!2026",
                "password_confirm": "AnotherStrongPassword!2026",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_login_returns_tokens(self):
        User.objects.create_user(
            email="login@example.com",
            password="StrongPassword!2026",
        )

        response = self.client.post(
            "/api/v1/auth/login/",
            {
                "email": "login@example.com",
                "password": "StrongPassword!2026",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("access", response.data)
        self.assertIn("refresh", response.data)
        self.assertIn("user", response.data)

    def test_login_rejects_wrong_password(self):
        User.objects.create_user(
            email="wrong@example.com",
            password="StrongPassword!2026",
        )

        response = self.client.post(
            "/api/v1/auth/login/",
            {
                "email": "wrong@example.com",
                "password": "IncorrectPassword!2026",
            },
            format="json",
        )

        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_profile_requires_authentication(self):
        response = self.client.get("/api/v1/auth/me/")
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_authenticated_user_can_view_profile(self):
        user = User.objects.create_user(
            email="profile@example.com",
            password="StrongPassword!2026",
        )
        self.client.force_authenticate(user=user)

        response = self.client.get("/api/v1/auth/me/")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["email"], user.email)

    def test_logout_blacklists_refresh_token(self):
        user = User.objects.create_user(
            email="logout@example.com",
            password="StrongPassword!2026",
        )

        login_response = self.client.post(
            "/api/v1/auth/login/",
            {
                "email": "logout@example.com",
                "password": "StrongPassword!2026",
            },
            format="json",
        )

        refresh = login_response.data["refresh"]
        self.client.force_authenticate(user=user)

        logout_response = self.client.post(
            "/api/v1/auth/logout/",
            {"refresh": refresh},
            format="json",
        )

        self.assertEqual(logout_response.status_code, status.HTTP_200_OK)
