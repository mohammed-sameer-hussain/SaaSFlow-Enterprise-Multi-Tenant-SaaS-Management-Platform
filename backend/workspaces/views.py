from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import send_mail
from django.contrib.auth.password_validation import validate_password
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone

from rest_framework import permissions, status
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Organization, Membership, Invitation, ActivityEvent, Subscription, Department, Project, Task, Notification
from .serializers import (
    OrganizationSerializer,
    OrganizationCreateSerializer,
    MembershipSerializer,
    InvitationSerializer,
    ActivitySerializer,
    SubscriptionSerializer,
    InviteCreateSerializer,
    RoleUpdateSerializer,
    InviteAcceptSerializer,
)
from .permissions import membership_for


User = get_user_model()


def log_event(org, actor, action, description, metadata=None):
    """Create an audit event for an organization action."""
    ActivityEvent.objects.create(
        organization=org,
        actor=actor,
        action=action,
        description=description,
        metadata=metadata or {},
    )


def get_org_for_user(request, org_id):
    """Return an organization only when the requester is a member."""
    org = get_object_or_404(Organization, pk=org_id)
    if not membership_for(request.user, org):
        raise PermissionDenied("You are not a member of this organization.")
    return org


def require_admin(user, org):
    """Require owner/admin privileges for organization management."""
    membership = membership_for(user, org)
    if not membership or membership.role not in ("owner", "admin"):
        raise PermissionDenied(
            "Organization administrator permissions are required."
        )
    return membership


class OrganizationListCreateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        organizations = (
            Organization.objects.filter(memberships__user=request.user)
            .distinct()
        )
        serializer = OrganizationSerializer(
            organizations, many=True, context={"request": request}
        )
        return Response(serializer.data)

    @transaction.atomic
    def post(self, request):
        serializer = OrganizationCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        org = serializer.save(owner=request.user)
        Membership.objects.create(
            organization=org,
            user=request.user,
            role="owner",
        )
        Subscription.objects.get_or_create(
            organization=org,
            defaults={"plan": "free", "status": "active"},
        )
        log_event(
            org,
            request.user,
            "organization.created",
            f"{request.user.email} created {org.name}.",
        )
        return Response(
            OrganizationSerializer(
                org, context={"request": request}
            ).data,
            status=status.HTTP_201_CREATED,
        )


class OrganizationDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, org_id):
        org = get_org_for_user(request, org_id)
        return Response(
            OrganizationSerializer(
                org, context={"request": request}
            ).data
        )

    def patch(self, request, org_id):
        org = get_org_for_user(request, org_id)
        require_admin(request.user, org)

        serializer = OrganizationCreateSerializer(
            org, data=request.data, partial=True
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()

        log_event(
            org,
            request.user,
            "organization.updated",
            f"{request.user.email} updated organization settings.",
        )
        return Response(
            OrganizationSerializer(
                org, context={"request": request}
            ).data
        )

    def delete(self, request, org_id):
        org = get_org_for_user(request, org_id)
        membership = membership_for(request.user, org)

        if not membership or membership.role != "owner":
            raise PermissionDenied(
                "Only the organization owner can delete this organization."
            )

        org.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class OrganizationMembersView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, org_id):
        org = get_org_for_user(request, org_id)
        memberships = (
            Membership.objects.filter(organization=org)
            .select_related("user")
        )
        return Response(
            MembershipSerializer(memberships, many=True).data
        )


class MemberDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def patch(self, request, org_id, member_id):
        org = get_org_for_user(request, org_id)
        require_admin(request.user, org)

        membership = get_object_or_404(
            Membership, organization=org, pk=member_id
        )
        if membership.role == "owner":
            raise ValidationError("The owner role cannot be changed.")

        serializer = RoleUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        membership.role = serializer.validated_data["role"]
        membership.save(update_fields=["role"])

        log_event(
            org,
            request.user,
            "member.role_updated",
            f"{request.user.email} changed a member role.",
        )
        return Response(MembershipSerializer(membership).data)

    def delete(self, request, org_id, member_id):
        org = get_org_for_user(request, org_id)
        actor_membership = membership_for(request.user, org)
        target = get_object_or_404(
            Membership, organization=org, pk=member_id
        )

        if target.role == "owner":
            raise ValidationError(
                "The organization owner cannot be removed."
            )

        is_admin = (
            actor_membership
            and actor_membership.role in ("owner", "admin")
        )
        is_self = target.user_id == request.user.id
        if not is_admin and not is_self:
            raise PermissionDenied("You cannot remove this member.")

        email = target.user.email
        target.delete()
        log_event(
            org,
            request.user,
            "member.removed",
            f"{email} was removed from the organization.",
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class InvitationListCreateView(APIView):
    """
    Organization invitation management.

    Creating an invitation sends through the configured Django email backend
    and returns a shareable token to authorized workspace administrators.
    """

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, org_id):
        org = get_org_for_user(request, org_id)

        invitations = (
            Invitation.objects.filter(organization=org)
            .select_related("invited_by")
            .order_by("-created_at")
        )
        return Response(
            InvitationSerializer(invitations, many=True, context={"request": request}).data
        )

    @transaction.atomic
    def post(self, request, org_id):
        org = get_org_for_user(request, org_id)
        require_admin(request.user, org)

        serializer = InviteCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        email = serializer.validated_data["email"].strip().lower()

        if Membership.objects.filter(
            organization=org,
            user__email__iexact=email,
        ).exists():
            raise ValidationError({
                "email": "This person is already a member."
            })

        now = timezone.now()

        # Expire old pending invitations for this address before creating
        # a fresh one. This avoids leaving stale invitations marked pending.
        Invitation.objects.filter(
            organization=org,
            email__iexact=email,
            status="pending",
            expires_at__lte=now,
        ).update(status="expired")

        if Invitation.objects.filter(
            organization=org,
            email__iexact=email,
            status="pending",
            expires_at__gt=now,
        ).exists():
            raise ValidationError({
                "email": "An active invitation already exists for this email."
            })

        invitation = Invitation.objects.create(
            organization=org,
            email=email,
            role=serializer.validated_data["role"],
            invited_by=request.user,
            expires_at=now + timedelta(days=7),
        )

        log_event(
            org,
            request.user,
            "invitation.created",
            f"An invitation was created for {email}.",
        )

        # Send through the configured backend (console in local development).
        invite_url = f"{settings.FRONTEND_URL.rstrip('/')}/?invite={invitation.token}"
        transaction.on_commit(lambda: send_mail(
            subject=f"You're invited to join {org.name} on SaaSFlow",
            message=f"{request.user.email} invited you to join {org.name}. Sign in or create an account with {email}, then open: {invite_url}",
            from_email=settings.DEFAULT_FROM_EMAIL,
            recipient_list=[email],
            fail_silently=True,
        ))

        return Response(
            InvitationSerializer(invitation, context={"request": request}).data,
            status=status.HTTP_201_CREATED,
        )


class InvitationRevokeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, org_id, invitation_id):
        org = get_org_for_user(request, org_id)
        require_admin(request.user, org)

        invitation = get_object_or_404(
            Invitation, organization=org, pk=invitation_id
        )
        if invitation.status != "pending":
            raise ValidationError(
                "Only pending invitations can be revoked."
            )

        invitation.status = "revoked"
        invitation.save(update_fields=["status"])

        log_event(
            org,
            request.user,
            "invitation.revoked",
            f"Invitation for {invitation.email} was revoked.",
        )
        return Response(InvitationSerializer(invitation).data)


class InvitationAcceptView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        serializer = InviteAcceptSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        invitation = get_object_or_404(
            Invitation.objects.select_for_update(),
            token=serializer.validated_data["token"],
        )

        if invitation.status != "pending":
            raise ValidationError(
                "This invitation is no longer valid."
            )

        if invitation.expires_at <= timezone.now():
            invitation.status = "expired"
            invitation.save(update_fields=["status"])
            return Response({"detail": "This invitation has expired."}, status=status.HTTP_400_BAD_REQUEST)

        user_email = (request.user.email or "").strip().lower()
        invited_email = (invitation.email or "").strip().lower()

        if user_email != invited_email:
            raise PermissionDenied(
                "Sign in using the email address this invitation was sent to."
            )

        # A user can only have one membership per organization. If the
        # membership already exists, do not overwrite its existing role.
        Membership.objects.get_or_create(
            organization=invitation.organization,
            user=request.user,
            defaults={"role": invitation.role},
        )

        invitation.status = "accepted"
        invitation.save(update_fields=["status"])
        Notification.objects.create(
            organization=invitation.organization,
            recipient=request.user,
            actor=invitation.invited_by,
            title="Workspace invitation accepted",
            message=f"You joined {invitation.organization.name}.",
            link="/",
        )

        log_event(
            invitation.organization,
            request.user,
            "invitation.accepted",
            f"{request.user.email} joined the organization.",
        )

        return Response({
            "message": "Invitation accepted.",
            "organization_id": invitation.organization_id,
        })


class ActivityListView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, org_id):
        org = get_org_for_user(request, org_id)
        activities = (
            ActivityEvent.objects.filter(organization=org)
            .select_related("actor")[:100]
        )
        return Response(
            ActivitySerializer(activities, many=True).data
        )


class DashboardView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, org_id):
        org = get_org_for_user(request, org_id)
        subscription = getattr(org, "subscription", None)
        activities = (
            ActivityEvent.objects.filter(organization=org)
            .select_related("actor")[:8]
        )

        return Response({
            "organization": OrganizationSerializer(
                org, context={"request": request}
            ).data,
            "team_members": org.memberships.count(),
            "project_count": org.projects.count(),
            "task_count": org.tasks.count(),
            "completed_tasks": org.tasks.filter(status="done").count(),
            "active_invitations": Invitation.objects.filter(
                organization=org,
                status="pending",
                expires_at__gt=timezone.now(),
            ).count(),
            "subscription": (
                SubscriptionSerializer(subscription).data
                if subscription else None
            ),
            "organizations": Organization.objects.filter(
                memberships__user=request.user
            ).distinct().count(),
            "recent_activity": ActivitySerializer(
                activities, many=True
            ).data,
        })


class AnalyticsView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, org_id):
        import csv
        from django.db.models import Count
        from django.http import HttpResponse
        org = get_org_for_user(request, org_id)
        task_qs = Task.objects.filter(organization=org)
        project_qs = Project.objects.filter(organization=org)
        task_status = {row["status"]: row["total"] for row in task_qs.values("status").annotate(total=Count("id"))}
        project_status = {row["status"]: row["total"] for row in project_qs.values("status").annotate(total=Count("id"))}
        overdue = task_qs.filter(due_date__lt=timezone.localdate()).exclude(status="done").count()
        if request.query_params.get("format") == "csv":
            response = HttpResponse(content_type="text/csv")
            response["Content-Disposition"] = 'attachment; filename="saasflow-task-report.csv"'
            writer = csv.writer(response)
            writer.writerow(["Task", "Project", "Assignee", "Status", "Priority", "Due date"])
            def safe_cell(value):
                value = str(value or "")
                return "'" + value if value.startswith(("=", "+", "-", "@", "\t", "\r")) else value
            for task in task_qs.select_related("project", "assignee"):
                writer.writerow([safe_cell(task.title), safe_cell(task.project.name), safe_cell(task.assignee.email if task.assignee else ""), safe_cell(task.status), safe_cell(task.priority), safe_cell(task.due_date or "")])
            return response
        return Response({
            "project_count": project_qs.count(),
            "task_count": task_qs.count(),
            "completed_tasks": task_status.get("done", 0),
            "overdue_tasks": overdue,
            "team_members": org.memberships.count(),
            "task_status": task_status,
            "project_status": project_status,
        })


class BillingView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    PLANS = [
        {
            "id": "free",
            "name": "Free",
            "price": 0,
            "interval": "month",
            "features": [
                "1 workspace",
                "Up to 3 members",
                "Core organization management",
            ],
        },
        {
            "id": "pro",
            "name": "Pro",
            "price": 19,
            "interval": "month",
            "features": [
                "Unlimited workspaces",
                "Up to 25 members",
                "Advanced activity history",
                "Priority support",
            ],
        },
        {
            "id": "enterprise",
            "name": "Enterprise",
            "price": 99,
            "interval": "month",
            "features": [
                "Unlimited members",
                "Advanced access controls",
                "Dedicated support",
                "Custom onboarding",
            ],
        },
    ]

    def get(self, request, org_id):
        org = get_org_for_user(request, org_id)
        subscription = getattr(org, "subscription", None)
        return Response({
            "plans": self.PLANS,
            "subscription": (
                SubscriptionSerializer(subscription).data
                if subscription else None
            ),
            "payment_configured": bool(
                settings.STRIPE_SECRET_KEY
                and settings.STRIPE_WEBHOOK_SECRET
                and settings.STRIPE_PRICE_PRO
                and settings.STRIPE_PRICE_ENTERPRISE
            ),
        })

    def post(self, request, org_id):
        org = get_org_for_user(request, org_id)
        require_admin(request.user, org)

        plan = request.data.get("plan")
        if plan not in ("free", "pro", "enterprise"):
            raise ValidationError({
                "plan": "Choose free, pro or enterprise."
            })

        stripe_key = settings.STRIPE_SECRET_KEY
        price_id = getattr(settings, f"STRIPE_PRICE_{plan.upper()}", "")

        if stripe_key and plan != "free":
            if not settings.STRIPE_WEBHOOK_SECRET:
                raise ValidationError({"billing": "Configure STRIPE_WEBHOOK_SECRET before enabling paid checkout."})
            if not price_id:
                raise ValidationError({
                    "plan": (
                        f"STRIPE_PRICE_{plan.upper()} is not configured."
                    )
                })

            try:
                import stripe

                stripe.api_key = stripe_key
                session = stripe.checkout.Session.create(
                    mode="subscription",
                    customer_email=request.user.email,
                    line_items=[{
                        "price": price_id,
                        "quantity": 1,
                    }],
                    success_url=(
                        settings.FRONTEND_URL + "/?billing=success"
                    ),
                    cancel_url=(
                        settings.FRONTEND_URL + "/?billing=cancel"
                    ),
                    client_reference_id=str(org.id),
                    metadata={
                        "organization_id": str(org.id),
                        "plan": plan,
                        "user_id": str(request.user.id),
                    },
                    subscription_data={
                        "metadata": {
                            "organization_id": str(org.id),
                            "plan": plan,
                        }
                    },
                )
                return Response({
                    "checkout_url": session.url,
                    "message": "Continue to Stripe Checkout.",
                })
            except Exception:
                raise ValidationError({
                    "billing": (
                        "Stripe checkout could not be created. Check server logs and payment configuration."
                    )
                })

        # Cancel a Stripe subscription when an administrator downgrades
        # to Free, if a Stripe subscription is currently recorded.
        existing_sub = getattr(org, "subscription", None)
        if existing_sub and existing_sub.provider == "stripe" and existing_sub.provider_subscription_id and not stripe_key:
            raise ValidationError({"billing": "Stripe credentials are required to cancel the active subscription."})
        if (
            stripe_key
            and plan == "free"
            and existing_sub
            and existing_sub.provider == "stripe"
            and existing_sub.provider_subscription_id
        ):
            try:
                import stripe

                stripe.api_key = stripe_key
                stripe.Subscription.cancel(
                    existing_sub.provider_subscription_id
                )
            except Exception:
                raise ValidationError({
                    "billing": (
                        "Stripe subscription could not be canceled. Check server logs and payment configuration."
                    )
                })

        # Never allow a client to grant itself a paid plan in production.
        if not settings.DEBUG and plan != "free":
            raise ValidationError({"billing": "Paid plan changes require a configured payment provider."})

        # Local development plan selection; no payment is collected here.
        subscription, _ = Subscription.objects.get_or_create(
            organization=org
        )
        subscription.plan = plan
        subscription.provider = "manual"
        subscription.status = "active"
        if plan == "free":
            subscription.provider_customer_id = ""
            subscription.provider_subscription_id = ""
            subscription.current_period_end = None
        subscription.save()

        org.plan = plan
        org.save(update_fields=["plan", "updated_at"])

        log_event(
            org,
            request.user,
            "billing.plan_changed",
            f"Subscription plan changed to {plan}.",
        )
        return Response({
            "subscription": SubscriptionSerializer(subscription).data,
            "message": (
                "Development plan updated without a payment. "
                "Configure Stripe for live billing."
            ),
        })


class ProfileView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        user = request.user
        return Response({
            "id": user.id,
            "email": user.email,
            "first_name": user.first_name,
            "last_name": user.last_name,
            "email_verified": user.email_verified,
            "created_at": user.created_at,
        })

    def patch(self, request):
        user = request.user
        for field in ("first_name", "last_name"):
            if field in request.data:
                value = str(request.data[field]).strip()[:150]
                setattr(user, field, value)

        user.save()
        return self.get(request)


class PasswordChangeView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        old_password = request.data.get("old_password", "")
        new_password = request.data.get("new_password", "")

        if not request.user.check_password(old_password):
            raise ValidationError({
                "old_password": "Current password is incorrect."
            })

        try:
            validate_password(new_password, request.user)
        except DjangoValidationError as exc:
            raise ValidationError({
                "new_password": list(exc.messages)
            })

        request.user.set_password(new_password)
        request.user.save(update_fields=["password"])

        return Response({
            "message": (
                "Password changed. Sign in again if your access token expires."
            )
        })


class DepartmentListCreateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, org_id):
        org = get_org_for_user(request, org_id)
        from .serializers import DepartmentSerializer
        return Response(DepartmentSerializer(org.departments.all(), many=True).data)

    @transaction.atomic
    def post(self, request, org_id):
        org = get_org_for_user(request, org_id)
        require_admin(request.user, org)
        from .serializers import DepartmentSerializer
        serializer = DepartmentSerializer(data=request.data, context={"organization": org})
        serializer.is_valid(raise_exception=True)
        department = serializer.save(organization=org)
        log_event(org, request.user, "department.created", f"Department {department.name} was created.")
        return Response(serializer.data, status=status.HTTP_201_CREATED)


class ProjectListCreateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, org_id):
        from django.db.models import Count, Q
        from .serializers import ProjectSerializer
        org = get_org_for_user(request, org_id)
        projects = Project.objects.filter(organization=org).select_related("owner", "department").annotate(
            task_count=Count("tasks", distinct=True),
            completed_task_count=Count("tasks", filter=Q(tasks__status="done"), distinct=True),
        )
        return Response(ProjectSerializer(projects, many=True, context={"organization": org}).data)

    @transaction.atomic
    def post(self, request, org_id):
        from .serializers import ProjectSerializer
        org = get_org_for_user(request, org_id)
        if membership_for(request.user, org).role == "member":
            raise PermissionDenied("Manager permissions are required to create projects.")
        serializer = ProjectSerializer(data=request.data, context={"organization": org, "request": request})
        serializer.is_valid(raise_exception=True)
        project = serializer.save(organization=org, owner=request.user)
        log_event(org, request.user, "project.created", f"Project {project.name} was created.")
        return Response(ProjectSerializer(project, context={"organization": org}).data, status=status.HTTP_201_CREATED)


class ProjectDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self, request, org_id, project_id):
        org = get_org_for_user(request, org_id)
        return org, get_object_or_404(Project.objects.select_related("owner", "department"), organization=org, pk=project_id)

    def get(self, request, org_id, project_id):
        from .serializers import ProjectSerializer
        org, project = self.get_object(request, org_id, project_id)
        return Response(ProjectSerializer(project, context={"organization": org}).data)

    def patch(self, request, org_id, project_id):
        from .serializers import ProjectSerializer
        org, project = self.get_object(request, org_id, project_id)
        if membership_for(request.user, org).role == "member":
            raise PermissionDenied("Manager permissions are required to update projects.")
        serializer = ProjectSerializer(project, data=request.data, partial=True, context={"organization": org, "request": request})
        serializer.is_valid(raise_exception=True)
        serializer.save()
        log_event(org, request.user, "project.updated", f"Project {project.name} was updated.")
        return Response(serializer.data)

    def delete(self, request, org_id, project_id):
        org, project = self.get_object(request, org_id, project_id)
        if membership_for(request.user, org).role not in ("owner", "admin"):
            raise PermissionDenied("Only an owner or admin can delete projects.")
        name = project.name
        project.delete()
        log_event(org, request.user, "project.deleted", f"Project {name} was deleted.")
        return Response(status=status.HTTP_204_NO_CONTENT)


class TaskListCreateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, org_id):
        from .serializers import TaskSerializer
        org = get_org_for_user(request, org_id)
        tasks = Task.objects.filter(organization=org).select_related("project", "assignee", "created_by")
        project_id = request.query_params.get("project")
        status_filter = request.query_params.get("status")
        if project_id:
            tasks = tasks.filter(project_id=project_id)
        if status_filter:
            tasks = tasks.filter(status=status_filter)
        return Response(TaskSerializer(tasks, many=True, context={"organization": org, "request": request}).data)

    @transaction.atomic
    def post(self, request, org_id):
        from .serializers import TaskSerializer
        org = get_org_for_user(request, org_id)
        data = request.data.copy()
        serializer = TaskSerializer(data=data, context={"organization": org, "request": request})
        serializer.is_valid(raise_exception=True)
        task = serializer.save(organization=org, created_by=request.user)
        if task.assignee_id and task.assignee_id != request.user.id:
            Notification.objects.create(organization=org, recipient=task.assignee, actor=request.user,
                title="New task assigned", message=f"{request.user.email} assigned you: {task.title}", link=f"/projects/{task.project_id}")
        log_event(org, request.user, "task.created", f"Task {task.title} was created.")
        return Response(TaskSerializer(task, context={"organization": org, "request": request}).data, status=status.HTTP_201_CREATED)


class TaskDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def patch(self, request, org_id, task_id):
        from .serializers import TaskSerializer
        org = get_org_for_user(request, org_id)
        task = get_object_or_404(Task.objects.select_related("project", "assignee"), organization=org, pk=task_id)
        actor_role = membership_for(request.user, org).role
        if actor_role == "member" and task.assignee_id != request.user.id and task.created_by_id != request.user.id:
            raise PermissionDenied("You can only update tasks assigned to you or created by you.")
        serializer = TaskSerializer(task, data=request.data, partial=True, context={"organization": org, "request": request})
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        if updated.status == "done" and not updated.completed_at:
            updated.completed_at = timezone.now()
            updated.save(update_fields=["completed_at"])
        elif updated.status != "done" and updated.completed_at:
            updated.completed_at = None
            updated.save(update_fields=["completed_at"])
        log_event(org, request.user, "task.updated", f"Task {updated.title} was updated.")
        return Response(TaskSerializer(updated, context={"organization": org, "request": request}).data)

    @transaction.atomic
    def delete(self, request, org_id, task_id):
        org = get_org_for_user(request, org_id)
        if membership_for(request.user, org).role not in ("owner", "admin", "manager"):
            raise PermissionDenied("Manager permissions are required to delete tasks.")
        task = get_object_or_404(Task, organization=org, pk=task_id)
        title = task.title
        task.delete()
        log_event(org, request.user, "task.deleted", f"Task {title} was deleted.")
        return Response(status=status.HTTP_204_NO_CONTENT)


class NotificationListView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, org_id):
        from .serializers import NotificationSerializer
        org = get_org_for_user(request, org_id)
        notifications = Notification.objects.filter(organization=org, recipient=request.user)
        return Response(NotificationSerializer(notifications[:100], many=True).data)

    def post(self, request, org_id, notification_id):
        org = get_org_for_user(request, org_id)
        notification = get_object_or_404(Notification, organization=org, recipient=request.user, pk=notification_id)
        notification.is_read = True
        notification.save(update_fields=["is_read"])
        return Response({"message": "Notification marked as read."})
