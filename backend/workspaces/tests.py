from datetime import timedelta
from django.contrib.auth import get_user_model
from django.utils import timezone
from rest_framework.test import APITestCase
from rest_framework import status
from .models import Organization, Membership, Invitation

User=get_user_model()

class WorkspaceAPITests(APITestCase):
    def setUp(self):
        self.user=User.objects.create_user(email="owner@example.com", password="StrongPassword!2026")
        self.other=User.objects.create_user(email="other@example.com", password="StrongPassword!2026")
        self.client.force_authenticate(self.user)

    def test_create_organization_creates_owner_membership_and_subscription(self):
        r=self.client.post("/api/v1/organizations/", {"name":"Acme Workspace","description":"Test"}, format="json")
        self.assertEqual(r.status_code, status.HTTP_201_CREATED)
        org=Organization.objects.get(name="Acme Workspace")
        self.assertTrue(Membership.objects.filter(organization=org,user=self.user,role="owner").exists())
        self.assertTrue(hasattr(org,"subscription"))

    def test_tenant_data_isolation(self):
        org=Organization.objects.create(name="Private", owner=self.other)
        Membership.objects.create(organization=org,user=self.other,role="owner")
        r=self.client.get(f"/api/v1/organizations/{org.id}/")
        self.assertEqual(r.status_code, status.HTTP_403_FORBIDDEN)

    def test_invite_and_accept(self):
        org=Organization.objects.create(name="Invite Org",owner=self.user)
        Membership.objects.create(organization=org,user=self.user,role="owner")
        r=self.client.post(f"/api/v1/organizations/{org.id}/invitations/", {"email":"other@example.com","role":"member"}, format="json")
        self.assertEqual(r.status_code, status.HTTP_201_CREATED)
        invite=Invitation.objects.get(email="other@example.com")
        self.client.force_authenticate(self.other)
        accepted=self.client.post("/api/v1/invitations/accept/", {"token":str(invite.token)}, format="json")
        self.assertEqual(accepted.status_code, status.HTTP_200_OK)
        self.assertTrue(Membership.objects.filter(organization=org,user=self.other).exists())

    def test_dashboard_is_scoped(self):
        org=Organization.objects.create(name="My Org",owner=self.user)
        Membership.objects.create(organization=org,user=self.user,role="owner")
        r=self.client.get(f"/api/v1/organizations/{org.id}/dashboard/")
        self.assertEqual(r.status_code, status.HTTP_200_OK)
        self.assertEqual(r.data["team_members"],1)

    def test_project_and_task_creation_are_tenant_scoped(self):
        org = Organization.objects.create(name="Delivery Org", owner=self.user)
        Membership.objects.create(organization=org, user=self.user, role="owner")
        project_response = self.client.post(
            f"/api/v1/organizations/{org.id}/projects/",
            {"name": "Website Refresh", "description": "Q4 delivery", "status": "active"},
            format="json",
        )
        self.assertEqual(project_response.status_code, status.HTTP_201_CREATED)
        project_id = project_response.data["id"]
        task_response = self.client.post(
            f"/api/v1/organizations/{org.id}/tasks/",
            {"project": project_id, "title": "Build login page", "priority": "high"},
            format="json",
        )
        self.assertEqual(task_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(task_response.data["project"], project_id)

    def test_member_cannot_create_project(self):
        org = Organization.objects.create(name="Member Org", owner=self.other)
        Membership.objects.create(organization=org, user=self.other, role="owner")
        Membership.objects.create(organization=org, user=self.user, role="member")
        response = self.client.post(
            f"/api/v1/organizations/{org.id}/projects/",
            {"name": "Restricted Project"},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_member_cannot_access_another_tenants_tasks(self):
        private_org = Organization.objects.create(name="Other Tenant", owner=self.other)
        Membership.objects.create(organization=private_org, user=self.other, role="owner")
        response = self.client.get(f"/api/v1/organizations/{private_org.id}/tasks/")
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_regular_member_does_not_receive_invitation_token(self):
        org = Organization.objects.create(name="Member View", owner=self.other)
        Membership.objects.create(organization=org, user=self.other, role="owner")
        Membership.objects.create(organization=org, user=self.user, role="member")
        invitation = Invitation.objects.create(
            organization=org,
            email="newperson@example.com",
            role="member",
            invited_by=self.other,
            expires_at=timezone.now() + timedelta(days=7),
        )
        response = self.client.get(f"/api/v1/organizations/{org.id}/invitations/")
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIsNone(response.data[0]["token"])
