from django.contrib import admin
from .models import Organization, Membership, Invitation, ActivityEvent, Subscription

class MembershipInline(admin.TabularInline):
    model = Membership
    extra = 0

@admin.register(Organization)
class OrganizationAdmin(admin.ModelAdmin):
    list_display = ("name", "slug", "owner", "plan", "created_at")
    search_fields = ("name", "slug", "owner__email")
    inlines = [MembershipInline]

@admin.register(Invitation)
class InvitationAdmin(admin.ModelAdmin):
    list_display = ("email", "organization", "role", "status", "expires_at")
    list_filter = ("status", "role")
    search_fields = ("email", "organization__name")

@admin.register(ActivityEvent)
class ActivityEventAdmin(admin.ModelAdmin):
    list_display = ("organization", "actor", "action", "created_at")
    readonly_fields = ("organization", "actor", "action", "description", "metadata", "created_at")

admin.site.register(Membership)
admin.site.register(Subscription)

from .models import Department, Project, Task, Notification, StripeWebhookEvent

@admin.register(Department)
class DepartmentAdmin(admin.ModelAdmin):
    list_display = ("name", "organization", "created_at")
    search_fields = ("name", "organization__name")

@admin.register(Project)
class ProjectAdmin(admin.ModelAdmin):
    list_display = ("name", "organization", "status", "owner", "due_date")
    list_filter = ("status", "organization")
    search_fields = ("name", "organization__name", "owner__email")

@admin.register(Task)
class TaskAdmin(admin.ModelAdmin):
    list_display = ("title", "organization", "project", "status", "priority", "assignee", "due_date")
    list_filter = ("status", "priority", "organization")
    search_fields = ("title", "project__name", "assignee__email")

@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ("title", "recipient", "organization", "is_read", "created_at")
    list_filter = ("is_read", "organization")
    search_fields = ("title", "recipient__email", "message")

@admin.register(StripeWebhookEvent)
class StripeWebhookEventAdmin(admin.ModelAdmin):
    list_display = ("event_id", "event_type", "received_at")
    search_fields = ("event_id", "event_type")
    readonly_fields = ("event_id", "event_type", "received_at")
