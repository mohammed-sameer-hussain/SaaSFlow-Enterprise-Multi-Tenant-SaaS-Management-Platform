from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework import serializers
from .models import Organization, Membership, Invitation, ActivityEvent, Subscription, Department, Project, Task, Notification

User = get_user_model()

class OrganizationSerializer(serializers.ModelSerializer):
    role = serializers.SerializerMethodField()
    member_count = serializers.SerializerMethodField()
    class Meta:
        model = Organization
        fields = ("id", "name", "slug", "description", "plan", "created_at", "updated_at", "role", "member_count")
        read_only_fields = ("id", "slug", "plan", "created_at", "updated_at", "role", "member_count")
    def get_role(self, obj):
        m = Membership.objects.filter(organization=obj, user=self.context["request"].user).first()
        return m.role if m else None
    def get_member_count(self, obj):
        return obj.memberships.count()

class MembershipSerializer(serializers.ModelSerializer):
    user_id = serializers.IntegerField(read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)
    first_name = serializers.CharField(source="user.first_name", read_only=True)
    last_name = serializers.CharField(source="user.last_name", read_only=True)
    class Meta:
        model = Membership
        fields = ("id", "user_id", "email", "first_name", "last_name", "role", "joined_at")
        read_only_fields = ("id", "user_id", "email", "first_name", "last_name", "joined_at")

class InvitationSerializer(serializers.ModelSerializer):
    invited_by_email = serializers.EmailField(source="invited_by.email", read_only=True)
    token = serializers.SerializerMethodField()

    def get_token(self, obj):
        request = self.context.get("request")
        if not request:
            return None
        membership = Membership.objects.filter(organization=obj.organization, user=request.user).only("role").first()
        return str(obj.token) if membership and membership.role in ("owner", "admin") else None

    class Meta:
        model = Invitation
        fields = ("id", "email", "role", "status", "token", "expires_at", "created_at", "invited_by_email")
        read_only_fields = ("id", "status", "token", "expires_at", "created_at", "invited_by_email")

class ActivitySerializer(serializers.ModelSerializer):
    actor_email = serializers.EmailField(source="actor.email", read_only=True, allow_null=True)
    class Meta:
        model = ActivityEvent
        fields = ("id", "action", "description", "metadata", "actor_email", "created_at")

class SubscriptionSerializer(serializers.ModelSerializer):
    class Meta:
        model = Subscription
        fields = ("plan", "status", "provider", "current_period_end", "updated_at")
        read_only_fields = fields

class InviteCreateSerializer(serializers.Serializer):
    email = serializers.EmailField()
    role = serializers.ChoiceField(choices=[("admin","Admin"),("manager","Manager"),("member","Member")], default="member")

class InviteAcceptSerializer(serializers.Serializer):
    token = serializers.UUIDField()

class RoleUpdateSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=[("admin","Admin"),("manager","Manager"),("member","Member")])

class OrganizationCreateSerializer(serializers.ModelSerializer):
    class Meta:
        model = Organization
        fields = ("name", "description")


class DepartmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = ("id", "name", "description", "created_at")
        read_only_fields = ("id", "created_at")

    def validate_name(self, value):
        org = self.context.get("organization")
        qs = Department.objects.filter(organization=org, name__iexact=value.strip()) if org else Department.objects.none()
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("A department with this name already exists.")
        return value.strip()


class TaskSerializer(serializers.ModelSerializer):
    assignee_email = serializers.EmailField(source="assignee.email", read_only=True, allow_null=True)
    created_by_email = serializers.EmailField(source="created_by.email", read_only=True)

    class Meta:
        model = Task
        fields = ("id", "project", "title", "description", "status", "priority", "assignee", "assignee_email", "created_by_email", "due_date", "completed_at", "created_at", "updated_at")
        read_only_fields = ("id", "created_by", "completed_at", "created_at", "updated_at")

    def validate(self, attrs):
        project = attrs.get("project", getattr(self.instance, "project", None))
        request = self.context.get("request")
        org = self.context.get("organization")
        if project and request:
            if not org or project.organization_id != org.id:
                raise serializers.ValidationError({"project": "Project does not belong to this organization."})
        assignee = attrs.get("assignee", getattr(self.instance, "assignee", None))
        if assignee and org and not Membership.objects.filter(organization=org, user=assignee).exists():
            raise serializers.ValidationError({"assignee": "Assignee must be a member of this organization."})
        return attrs


class ProjectSerializer(serializers.ModelSerializer):
    owner_email = serializers.EmailField(source="owner.email", read_only=True)
    department_name = serializers.CharField(source="department.name", read_only=True, allow_null=True)
    task_count = serializers.IntegerField(read_only=True, default=0)
    completed_task_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Project
        fields = ("id", "name", "description", "status", "department", "department_name", "owner", "owner_email", "start_date", "due_date", "task_count", "completed_task_count", "created_at", "updated_at")
        read_only_fields = ("id", "owner", "created_at", "updated_at")

    def validate_department(self, value):
        org = self.context.get("organization")
        if value and org and value.organization_id != org.id:
            raise serializers.ValidationError("Department must belong to this organization.")
        return value

    def validate(self, attrs):
        start = attrs.get("start_date", getattr(self.instance, "start_date", None))
        due = attrs.get("due_date", getattr(self.instance, "due_date", None))
        if start and due and due < start:
            raise serializers.ValidationError({"due_date": "Due date cannot be before the project start date."})
        return attrs


class NotificationSerializer(serializers.ModelSerializer):
    actor_email = serializers.EmailField(source="actor.email", read_only=True, allow_null=True)
    class Meta:
        model = Notification
        fields = ("id", "title", "message", "link", "is_read", "actor_email", "created_at")
        read_only_fields = fields
