from django.urls import path
from .views import (
    OrganizationListCreateView, OrganizationDetailView, OrganizationMembersView,
    MemberDetailView, InvitationListCreateView, InvitationRevokeView,
    InvitationAcceptView, ActivityListView, DashboardView, BillingView, ProfileView, PasswordChangeView,
    DepartmentListCreateView, ProjectListCreateView, ProjectDetailView, TaskListCreateView, TaskDetailView, NotificationListView, AnalyticsView,
)

urlpatterns = [
    path("organizations/", OrganizationListCreateView.as_view(), name="organization-list"),
    path("organizations/<int:org_id>/", OrganizationDetailView.as_view(), name="organization-detail"),
    path("organizations/<int:org_id>/dashboard/", DashboardView.as_view(), name="organization-dashboard"),
    path("organizations/<int:org_id>/members/", OrganizationMembersView.as_view(), name="organization-members"),
    path("organizations/<int:org_id>/members/<int:member_id>/", MemberDetailView.as_view(), name="member-detail"),
    path("organizations/<int:org_id>/invitations/", InvitationListCreateView.as_view(), name="invitation-list"),
    path("organizations/<int:org_id>/invitations/<int:invitation_id>/revoke/", InvitationRevokeView.as_view(), name="invitation-revoke"),
    path("organizations/<int:org_id>/activity/", ActivityListView.as_view(), name="activity-list"),
    path("organizations/<int:org_id>/departments/", DepartmentListCreateView.as_view(), name="department-list"),
    path("organizations/<int:org_id>/projects/", ProjectListCreateView.as_view(), name="project-list"),
    path("organizations/<int:org_id>/projects/<int:project_id>/", ProjectDetailView.as_view(), name="project-detail"),
    path("organizations/<int:org_id>/tasks/", TaskListCreateView.as_view(), name="task-list"),
    path("organizations/<int:org_id>/tasks/<int:task_id>/", TaskDetailView.as_view(), name="task-detail"),
    path("organizations/<int:org_id>/notifications/", NotificationListView.as_view(), name="notification-list"),
    path("organizations/<int:org_id>/analytics/", AnalyticsView.as_view(), name="organization-analytics"),
    path("organizations/<int:org_id>/notifications/<int:notification_id>/read/", NotificationListView.as_view(), name="notification-read"),
    path("organizations/<int:org_id>/billing/", BillingView.as_view(), name="billing"),
    path("invitations/accept/", InvitationAcceptView.as_view(), name="invitation-accept"),
    path("profile/", ProfileView.as_view(), name="profile"),
    path("profile/password/", PasswordChangeView.as_view(), name="password-change"),
]
