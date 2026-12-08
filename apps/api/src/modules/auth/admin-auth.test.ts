import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../../app";
import { resetArchiveForTests } from "../archive/archive-repository";
import { resetManagedAdminUsersForTests } from "./admin-user-store";

const originalUsersJson = process.env.ADMIN_USERS_JSON;
const originalAuthSecret = process.env.ADMIN_AUTH_SECRET;
const originalAuthProvider = process.env.ADMIN_AUTH_PROVIDER;
const originalSsoSharedSecret = process.env.ADMIN_SSO_SHARED_SECRET;

describe("admin authentication", () => {
  beforeEach(async () => {
    process.env.ADMIN_AUTH_SECRET = "unit-test-admin-secret";
    delete process.env.ADMIN_AUTH_PROVIDER;
    delete process.env.ADMIN_SSO_SHARED_SECRET;
    process.env.ADMIN_USERS_JSON = JSON.stringify([
      {
        email: "admin@moi.local",
        password: "admin-pass-2026",
        role: "SUPER_ADMIN",
        name: "Admin"
      },
      {
        email: "viewer@moi.local",
        password: "viewer-pass",
        role: "VIEWER",
        name: "Viewer"
      },
      {
        email: "operator@moi.local",
        password: "operator-pass",
        role: "INGEST_OPERATOR",
        name: "Operator"
      },
      {
        email: "curator@moi.local",
        password: "curator-pass",
        role: "CURATOR",
        name: "Curator"
      },
      {
        email: "uploader@moi.local",
        password: "uploader-pass",
        role: "ADMIN",
        name: "Upload Admin"
      },
      {
        email: "approver@moi.local",
        password: "approver-pass",
        role: "APPROVER",
        name: "Approver"
      }
    ]);
    await resetArchiveForTests();
    resetManagedAdminUsersForTests();
  });

  afterEach(() => {
    resetManagedAdminUsersForTests();

    if (originalUsersJson === undefined) {
      delete process.env.ADMIN_USERS_JSON;
    } else {
      process.env.ADMIN_USERS_JSON = originalUsersJson;
    }

    if (originalAuthSecret === undefined) {
      delete process.env.ADMIN_AUTH_SECRET;
    } else {
      process.env.ADMIN_AUTH_SECRET = originalAuthSecret;
    }

    if (originalAuthProvider === undefined) {
      delete process.env.ADMIN_AUTH_PROVIDER;
    } else {
      process.env.ADMIN_AUTH_PROVIDER = originalAuthProvider;
    }

    if (originalSsoSharedSecret === undefined) {
      delete process.env.ADMIN_SSO_SHARED_SECRET;
    } else {
      process.env.ADMIN_SSO_SHARED_SECRET = originalSsoSharedSecret;
    }
  });

  it("rejects anonymous admin API access", async () => {
    const app = await buildApp();
    const response = await app.inject({
      method: "GET",
      url: "/v1/admin/monitoring"
    });

    expect(response.statusCode).toBe(401);
    await app.close();
  });

  it("allows a valid admin token to read monitoring", async () => {
    const app = await buildApp();
    const login = await app.inject({
      method: "POST",
      url: "/v1/admin/auth/login",
      payload: {
        email: "viewer@moi.local",
        password: "viewer-pass"
      }
    });
    const token = (login.json() as { data: { token: string } }).data.token;
    const response = await app.inject({
      method: "GET",
      url: "/v1/admin/monitoring",
      headers: {
        authorization: `Bearer ${token}`
      }
    });

    expect(login.statusCode).toBe(200);
    expect(response.statusCode).toBe(200);
    await app.close();
  });

  it("blocks viewer role from ingesting batches", async () => {
    const app = await buildApp();
    const login = await app.inject({
      method: "POST",
      url: "/v1/admin/auth/login",
      payload: {
        email: "viewer@moi.local",
        password: "viewer-pass"
      }
    });
    const token = (login.json() as { data: { token: string } }).data.token;
    const response = await app.inject({
      method: "POST",
      url: "/v1/admin/ingest/batches",
      headers: {
        authorization: `Bearer ${token}`
      },
      payload: {
        source: "viewer-test",
        records: [
          {
            externalKey: "viewer-test-001",
            entityType: "INDIVIDUAL",
            displayNameAr: "اختبار صلاحيات"
          }
        ]
      }
    });

    expect(response.statusCode).toBe(403);
    await app.close();
  });

  it("allows super admins to create, update, password-reset, and delete admin accounts", async () => {
    const app = await buildApp();

    try {
      const superAdminToken = await login(app, "admin@moi.local", "admin-pass-2026");
      const create = await app.inject({
        method: "POST",
        url: "/v1/admin/users",
        headers: {
          authorization: `Bearer ${superAdminToken}`
        },
        payload: {
          email: "new.approver@moi.local",
          password: "CuratorPass#2026",
          fullName: "New Curator",
          role: "CURATOR"
        }
      });
      const created = (create.json() as { data: { id: string } }).data;
      const firstLogin = await app.inject({
        method: "POST",
        url: "/v1/admin/auth/login",
        payload: {
          email: "new.approver@moi.local",
          password: "CuratorPass#2026"
        }
      });
      const update = await app.inject({
        method: "PATCH",
        url: `/v1/admin/users/${created.id}`,
        headers: {
          authorization: `Bearer ${superAdminToken}`
        },
        payload: {
          fullName: "National Archive Curator",
          role: "VIEWER"
        }
      });
      const password = await app.inject({
        method: "POST",
        url: `/v1/admin/users/${created.id}/password`,
        headers: {
          authorization: `Bearer ${superAdminToken}`
        },
        payload: {
          password: "NewCuratorPass#2026"
        }
      });
      const oldPasswordLogin = await app.inject({
        method: "POST",
        url: "/v1/admin/auth/login",
        payload: {
          email: "new.approver@moi.local",
          password: "CuratorPass#2026"
        }
      });
      const newPasswordLogin = await app.inject({
        method: "POST",
        url: "/v1/admin/auth/login",
        payload: {
          email: "new.approver@moi.local",
          password: "NewCuratorPass#2026"
        }
      });
      const deleted = await app.inject({
        method: "DELETE",
        url: `/v1/admin/users/${created.id}`,
        headers: {
          authorization: `Bearer ${superAdminToken}`
        }
      });
      const deletedLogin = await app.inject({
        method: "POST",
        url: "/v1/admin/auth/login",
        payload: {
          email: "new.approver@moi.local",
          password: "NewCuratorPass#2026"
        }
      });
      const audit = await app.inject({
        method: "GET",
        url: "/v1/admin/audit",
        headers: {
          authorization: `Bearer ${superAdminToken}`
        }
      });

      expect(create.statusCode).toBe(201);
      expect(firstLogin.statusCode).toBe(200);
      expect(update.statusCode).toBe(200);
      expect(password.statusCode).toBe(200);
      expect(oldPasswordLogin.statusCode).toBe(401);
      expect(newPasswordLogin.statusCode).toBe(200);
      expect(deleted.statusCode).toBe(200);
      expect(deletedLogin.statusCode).toBe(401);
      expect(audit.body).toContain("ADMIN_USER_CREATED");
      expect(audit.body).toContain("ADMIN_USER_UPDATED");
      expect(audit.body).toContain("ADMIN_USER_PASSWORD_CHANGED");
      expect(audit.body).toContain("ADMIN_USER_DELETED");
    } finally {
      await app.close();
    }
  });

  it("blocks non-super-admin roles from managing admin accounts", async () => {
    const app = await buildApp();

    try {
      const viewerToken = await login(app, "viewer@moi.local", "viewer-pass");
      const response = await app.inject({
        method: "GET",
        url: "/v1/admin/users",
        headers: {
          authorization: `Bearer ${viewerToken}`
        }
      });

      expect(response.statusCode).toBe(403);
    } finally {
      await app.close();
    }
  });

  it("keeps at least one active managed super admin account", async () => {
    const app = await buildApp();
    try {
      const token = await login(app, "admin@moi.local", "admin-pass-2026");
      const create = await app.inject({
        method: "POST",
        url: "/v1/admin/users",
        headers: { authorization: `Bearer ${token}` },
        payload: {
          email: "managed.super@moi.local",
          password: "ManagedSuper#2026",
          fullName: "Managed Super Admin",
          role: "SUPER_ADMIN"
        }
      });
      const id = (create.json() as { data: { id: string } }).data.id;
      const demote = await app.inject({
        method: "PATCH",
        url: `/v1/admin/users/${id}`,
        headers: { authorization: `Bearer ${token}` },
        payload: { role: "ADMIN" }
      });
      const remove = await app.inject({
        method: "DELETE",
        url: `/v1/admin/users/${id}`,
        headers: { authorization: `Bearer ${token}` }
      });

      expect(create.statusCode).toBe(201);
      expect(demote.statusCode).toBe(409);
      expect(remove.statusCode).toBe(409);
      expect(remove.body).toContain("At least one active super admin");
    } finally {
      await app.close();
    }
  });

  it("enforces admin hierarchy permissions for upload admins and approvers", async () => {
    const app = await buildApp();

    try {
      const uploaderToken = await login(app, "uploader@moi.local", "uploader-pass");
      const ingest = await app.inject({
        method: "POST",
        url: "/v1/admin/ingest/batches",
        headers: {
          authorization: "Bearer " + uploaderToken
        },
        payload: {
          source: "upload-admin-permission-test",
          records: [
            {
              externalKey: "upload-admin-permission-test-001",
              entityType: "INDIVIDUAL",
              displayNameAr: "Upload Admin Permission Test",
              documentRef: "documents/upload-admin-permission-test.pdf"
            }
          ]
        }
      });
      const mediaReference = await app.inject({
        method: "POST",
        url: "/v1/admin/records/rec_mohamed_hawaj_001/media/PHOTO/reference",
        headers: {
          authorization: "Bearer " + uploaderToken
        },
        payload: {
          sourceRef: "photos/upload-admin-test.jpg"
        }
      });
      const publishAsUploader = await app.inject({
        method: "POST",
        url: "/v1/admin/records/rec_unpublished_guard/publish",
        headers: {
          authorization: "Bearer " + uploaderToken
        },
        payload: {
          reason: "Upload admin should not publish"
        }
      });
      const usersAsUploader = await app.inject({
        method: "GET",
        url: "/v1/admin/users",
        headers: {
          authorization: "Bearer " + uploaderToken
        }
      });

      const approverToken = await login(app, "approver@moi.local", "approver-pass");
      const publishAsApprover = await app.inject({
        method: "POST",
        url: "/v1/admin/records/rec_unpublished_guard/publish",
        headers: {
          authorization: "Bearer " + approverToken
        },
        payload: {
          reason: "Approver can publish reviewed records"
        }
      });
      const mediaAsApprover = await app.inject({
        method: "POST",
        url: "/v1/admin/records/rec_mohamed_hawaj_001/media/PHOTO/reference",
        headers: {
          authorization: "Bearer " + approverToken
        },
        payload: {
          sourceRef: "photos/approver-test.jpg"
        }
      });
      const ingestAsApprover = await app.inject({
        method: "POST",
        url: "/v1/admin/ingest/batches",
        headers: {
          authorization: "Bearer " + approverToken
        },
        payload: {
          source: "approver-ingest-test",
          records: [
            {
              externalKey: "approver-ingest-test-001",
              entityType: "INDIVIDUAL",
              displayNameAr: "Approver Ingest Test"
            }
          ]
        }
      });
      const usersAsApprover = await app.inject({
        method: "GET",
        url: "/v1/admin/users",
        headers: {
          authorization: "Bearer " + approverToken
        }
      });

      expect(ingest.statusCode).toBe(200);
      expect(mediaReference.statusCode).toBe(200);
      expect(publishAsUploader.statusCode).toBe(403);
      expect(usersAsUploader.statusCode).toBe(403);
      expect(publishAsApprover.statusCode).toBe(200);
      expect(mediaAsApprover.statusCode).toBe(403);
      expect(ingestAsApprover.statusCode).toBe(403);
      expect(usersAsApprover.statusCode).toBe(403);
    } finally {
      await app.close();
    }
  });

  it("issues admin tokens from trusted SSO handoff when configured", async () => {
    process.env.ADMIN_AUTH_PROVIDER = "trusted-header";
    process.env.ADMIN_SSO_SHARED_SECRET = "unit-test-sso-secret";
    const app = await buildApp();
    const login = await app.inject({
      method: "POST",
      url: "/v1/admin/auth/sso",
      headers: {
        "x-wathiqa-sso-secret": "unit-test-sso-secret",
        "x-wathiqa-admin-email": "approver@moi.local",
        "x-wathiqa-admin-role": "CURATOR",
        "x-wathiqa-admin-name": "Curator"
      }
    });
    const token = (login.json() as { data: { token: string } }).data.token;
    const response = await app.inject({
      method: "GET",
      url: "/v1/admin/monitoring",
      headers: {
        authorization: `Bearer ${token}`
      }
    });

    expect(login.statusCode).toBe(200);
    expect(response.statusCode).toBe(200);
    await app.close();
  });

  it("exports audit trail as CSV for permitted roles", async () => {
    const app = await buildApp();
    const login = await app.inject({
      method: "POST",
      url: "/v1/admin/auth/login",
      payload: {
        email: "admin@moi.local",
        password: "admin-pass-2026"
      }
    });
    const token = (login.json() as { data: { token: string } }).data.token;
    await app.inject({
      method: "POST",
      url: "/v1/admin/records/rec_unpublished_guard/publish",
      headers: {
        authorization: `Bearer ${token}`
      },
      payload: {
        reason: "CSV audit export test"
      }
    });
    const response = await app.inject({
      method: "GET",
      url: "/v1/admin/audit/export",
      headers: {
        authorization: `Bearer ${token}`
      }
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers["content-type"]).toContain("text/csv");
    expect(response.headers["content-disposition"]).toContain("wathiqa-audit");
    expect(response.body).toContain("RECORD_PUBLISHED");
    expect(response.body).toContain("CSV audit export test");
    await app.close();
  });
});

async function login(app: Awaited<ReturnType<typeof buildApp>>, email: string, password: string) {
  const response = await app.inject({
    method: "POST",
    url: "/v1/admin/auth/login",
    payload: {
      email,
      password
    }
  });

  return (response.json() as { data: { token: string } }).data.token;
}
