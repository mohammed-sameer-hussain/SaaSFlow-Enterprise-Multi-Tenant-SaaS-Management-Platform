from django.db import connection
from django.http import JsonResponse
from django.views.decorators.http import require_GET

@require_GET
def health(request):
    # A liveness check confirms the process responds.
    return JsonResponse({"status": "ok", "service": "saasflow-api", "version": "0.1.0"})

@require_GET
def ready(request):
    # A readiness check also verifies database connectivity.
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
        return JsonResponse({"status": "ready", "database": "connected"})
    except Exception:
        return JsonResponse({"status": "not_ready", "database": "unavailable"}, status=503)
