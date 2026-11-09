from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from rest_framework_simplejwt.views import TokenRefreshView
from workspaces.webhooks import stripe_webhook

def root(request):
    return JsonResponse({"name":"SaaSFlow API","docs":"/api/docs/","health":"/api/v1/health/"})

urlpatterns = [
    path("", root, name="api-root"),
    path("admin/", admin.site.urls),
    path("api/v1/", include("core.urls")),
    path("api/v1/auth/", include("accounts.urls")),
    path("api/v1/", include("workspaces.urls")),
    path("api/webhooks/stripe/", stripe_webhook, name="stripe-webhook"),
    path("api/token/refresh/", TokenRefreshView.as_view(), name="token_refresh"),
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
]
