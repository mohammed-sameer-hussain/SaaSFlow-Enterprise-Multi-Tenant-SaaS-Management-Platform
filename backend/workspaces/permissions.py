from rest_framework.permissions import BasePermission
from .models import Membership

def membership_for(user, organization):
    if not user or not user.is_authenticated:
        return None
    return Membership.objects.filter(user=user, organization=organization).first()

class IsOrganizationMember(BasePermission):
    def has_object_permission(self, request, view, obj):
        org = getattr(obj, "organization", obj)
        return membership_for(request.user, org) is not None

class IsOrganizationAdmin(BasePermission):
    def has_object_permission(self, request, view, obj):
        org = getattr(obj, "organization", obj)
        membership = membership_for(request.user, org)
        return bool(membership and membership.role in ("owner", "admin"))

class CanManageOrganization(BasePermission):
    def has_permission(self, request, view):
        return request.user.is_authenticated
