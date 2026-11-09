import logging
from datetime import datetime, timezone as datetime_timezone

import stripe
from django.conf import settings
from django.db import transaction
from django.http import HttpResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

from .models import Organization, Subscription, StripeWebhookEvent

logger = logging.getLogger(__name__)


@csrf_exempt
@require_POST
def stripe_webhook(request):
    """Verify Stripe signatures and process each event idempotently."""
    if not settings.STRIPE_SECRET_KEY or not settings.STRIPE_WEBHOOK_SECRET:
        return HttpResponse("Stripe webhook is not configured.", status=503)

    try:
        stripe.api_key = settings.STRIPE_SECRET_KEY
        event = stripe.Webhook.construct_event(
            request.body,
            request.headers.get("Stripe-Signature", ""),
            settings.STRIPE_WEBHOOK_SECRET,
        )
    except (ValueError, stripe.error.SignatureVerificationError):
        return HttpResponse("Invalid webhook signature or payload.", status=400)

    event_id = event.get("id")
    event_type = event.get("type", "")
    obj = (event.get("data") or {}).get("object") or {}
    if not event_id:
        return HttpResponse("Webhook event ID is missing.", status=400)

    try:
        with transaction.atomic():
            record, created = StripeWebhookEvent.objects.get_or_create(
                event_id=event_id,
                defaults={"event_type": event_type},
            )
            if not created:
                return HttpResponse(status=200)

            if event_type == "checkout.session.completed":
                metadata = obj.get("metadata") or {}
                org_id = metadata.get("organization_id")
                plan = metadata.get("plan")
                if org_id and plan in ("pro", "enterprise"):
                    org = Organization.objects.select_for_update().filter(pk=org_id).first()
                    if org:
                        sub, _ = Subscription.objects.get_or_create(organization=org)
                        sub.plan = plan
                        sub.status = "active"
                        sub.provider = "stripe"
                        sub.provider_customer_id = obj.get("customer") or ""
                        sub.provider_subscription_id = obj.get("subscription") or ""
                        sub.save()
                        org.plan = plan
                        org.save(update_fields=["plan", "updated_at"])

            elif event_type in ("customer.subscription.updated", "customer.subscription.deleted"):
                stripe_sub_id = obj.get("id")
                sub = Subscription.objects.select_for_update().filter(
                    provider_subscription_id=stripe_sub_id
                ).select_related("organization").first()
                if sub:
                    stripe_status = obj.get("status", "active")
                    sub.status = "canceled" if event_type.endswith("deleted") else (
                        "trialing" if stripe_status == "trialing" else
                        "active" if stripe_status == "active" else "past_due"
                    )
                    period_end = obj.get("current_period_end")
                    sub.current_period_end = (
                        datetime.fromtimestamp(period_end, tz=datetime_timezone.utc)
                        if period_end else None
                    )
                    sub.save(update_fields=["status", "current_period_end", "updated_at"])
                    if sub.status == "canceled":
                        sub.organization.plan = "free"
                        sub.organization.save(update_fields=["plan", "updated_at"])
    except Exception:
        logger.exception("Stripe webhook processing failed for event %s", event_id)
        return HttpResponse("Webhook processing failed. Stripe may retry this event.", status=500)

    return HttpResponse(status=200)
