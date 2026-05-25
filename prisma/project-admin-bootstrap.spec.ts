import {
  PROJECT_ADMIN_AUDIT_ACTION,
  ProjectAdminBootstrapDb,
  ProjectAdminBootstrapError,
  bootstrapProjectAdmin,
} from './project-admin-bootstrap';

describe('project admin bootstrap', () => {
  it('dry-run does not mutate data and plans ADMIN-only grant', async () => {
    const db = new FakeProjectAdminDb();
    const before = db.snapshot();

    const result = await bootstrapProjectAdmin(db, {
      email: 'Admin.User@Example.Test',
      firebaseUid: 'firebase_uid_project_admin',
    });

    expect(db.snapshot()).toBe(before);
    expect(result.status).toBe('DRY_RUN');
    expect(result.target.redactedEmail).toBe('ad***r@e***e.test');
    expect(result.target.firebaseUidSuffix).toBe('_admin');
    expect(result.operations).toEqual(
      expect.arrayContaining([
        'create ACTIVE platform user linked to Firebase UID',
        'assign ADMIN role only',
        'write project admin bootstrap audit log',
      ]),
    );
  });

  it('creates an ACTIVE ADMIN without OWNER and writes an audit log', async () => {
    const db = new FakeProjectAdminDb();

    await bootstrapProjectAdmin(db, {
      email: 'admin@example.test',
      firebaseUid: 'firebase_uid_project_admin',
      displayName: 'Project Admin',
      dryRun: false,
    });

    expect(db.users).toHaveLength(1);
    expect(db.users[0]).toMatchObject({
      email: 'admin@example.test',
      firebaseUid: 'firebase_uid_project_admin',
      displayName: 'Project Admin',
      status: 'ACTIVE',
    });

    expect(db.roleCodesForUser(db.users[0].id)).toEqual(['ADMIN']);
    expect(db.roleCodesForUser(db.users[0].id)).not.toContain('OWNER');
    expect(db.auditLogs).toHaveLength(1);
    expect(db.auditLogs[0]).toMatchObject({
      action: PROJECT_ADMIN_AUDIT_ACTION,
      entityType: 'user',
      entityId: db.users[0].id,
    });
  });

  it('is idempotent across repeated real runs', async () => {
    const db = new FakeProjectAdminDb();
    const input = {
      email: 'admin@example.test',
      firebaseUid: 'firebase_uid_project_admin',
      displayName: 'Project Admin',
      dryRun: false,
    };

    await bootstrapProjectAdmin(db, input);
    const afterFirstRun = db.snapshot();
    const second = await bootstrapProjectAdmin(db, input);

    expect(db.snapshot()).toBe(afterFirstRun);
    expect(second.status).toBe('NOOP');
    expect(second.operations).toEqual(['no changes required']);
    expect(second.auditLog).toBe('EXISTS');
  });

  it('refuses conflicting email and Firebase UID ownership', async () => {
    const db = new FakeProjectAdminDb();
    db.seedUser({
      email: 'one@example.test',
      firebaseUid: 'firebase_uid_one',
      status: 'ACTIVE',
    });
    db.seedUser({
      email: 'two@example.test',
      firebaseUid: 'firebase_uid_two',
      status: 'ACTIVE',
    });

    await expect(
      bootstrapProjectAdmin(db, {
        email: 'one@example.test',
        firebaseUid: 'firebase_uid_two',
        dryRun: false,
      }),
    ).rejects.toMatchObject<Partial<ProjectAdminBootstrapError>>({
      code: 'CONFLICTING_EMAIL_AND_FIREBASE_UID',
    });
  });

  it('refuses unexpected existing roles unless explicitly approved', async () => {
    const db = new FakeProjectAdminDb();
    const user = db.seedUser({
      email: 'seller@example.test',
      firebaseUid: 'firebase_uid_seller',
      status: 'ACTIVE',
    });
    db.assignRole(user.id, 'SELLER');

    await expect(
      bootstrapProjectAdmin(db, {
        email: 'seller@example.test',
        firebaseUid: 'firebase_uid_seller',
        dryRun: false,
      }),
    ).rejects.toMatchObject<Partial<ProjectAdminBootstrapError>>({
      code: 'TARGET_USER_HAS_UNEXPECTED_ROLE',
    });

    expect(db.roleCodesForUser(user.id)).toEqual(['SELLER']);

    await bootstrapProjectAdmin(db, {
      email: 'seller@example.test',
      firebaseUid: 'firebase_uid_seller',
      dryRun: false,
      approveUnexpectedRoles: true,
    });

    expect(db.roleCodesForUser(user.id)).toEqual(['ADMIN', 'SELLER']);
  });

  it('always refuses to modify an OWNER identity', async () => {
    const db = new FakeProjectAdminDb();
    const user = db.seedUser({
      email: 'owner@example.test',
      firebaseUid: 'firebase_uid_owner',
      status: 'ACTIVE',
    });
    db.assignRole(user.id, 'OWNER');

    await expect(
      bootstrapProjectAdmin(db, {
        email: 'owner@example.test',
        firebaseUid: 'firebase_uid_owner',
        dryRun: false,
        approveUnexpectedRoles: true,
      }),
    ).rejects.toMatchObject<Partial<ProjectAdminBootstrapError>>({
      code: 'TARGET_USER_HAS_OWNER_ROLE',
    });

    expect(db.roleCodesForUser(user.id)).toEqual(['OWNER']);
    expect(db.auditLogs).toHaveLength(0);
  });
});

type UserRow = {
  id: string;
  email: string;
  firebaseUid: string | null;
  displayName: string | null;
  status: string;
};

type RoleRow = {
  id: string;
  code: string;
  name: string;
  description: string | null;
};

type UserRoleRow = {
  id: string;
  userId: string;
  roleId: string;
};

type AuditLogRow = {
  id: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  before: unknown;
  after: unknown;
  reason: string | null;
  metadata: unknown;
};

class FakeProjectAdminDb implements ProjectAdminBootstrapDb {
  users: UserRow[] = [];
  roles: RoleRow[] = [
    { id: 'role_owner', code: 'OWNER', name: 'Owner', description: null },
    { id: 'role_admin', code: 'ADMIN', name: 'Admin', description: null },
    { id: 'role_seller', code: 'SELLER', name: 'Seller', description: null },
    { id: 'role_customer', code: 'CUSTOMER', name: 'Customer', description: null },
  ];
  userRoles: UserRoleRow[] = [];
  auditLogs: AuditLogRow[] = [];
  private sequence = 0;

  user = {
    findMany: async (args: any): Promise<UserRow[]> => {
      const where = args?.where ?? {};
      if (where.email?.equals) {
        const expected = String(where.email.equals).toLowerCase();
        return this.users.filter((user) => user.email.toLowerCase() === expected);
      }
      if (where.firebaseUid !== undefined) {
        return this.users.filter((user) => user.firebaseUid === where.firebaseUid);
      }
      return [...this.users];
    },
    create: async (args: any): Promise<UserRow> => {
      const row: UserRow = {
        id: this.nextId('user'),
        email: args.data.email,
        firebaseUid: args.data.firebaseUid ?? null,
        displayName: args.data.displayName ?? null,
        status: args.data.status ?? 'ACTIVE',
      };
      this.users.push(row);
      return row;
    },
    update: async (args: any): Promise<UserRow> => {
      const row = this.users.find((user) => user.id === args.where.id);
      if (!row) throw new Error('user not found');
      Object.assign(row, args.data);
      return row;
    },
  };

  role = {
    findUnique: async (args: any): Promise<RoleRow | null> => {
      return this.roles.find((role) => role.code === args.where.code) ?? null;
    },
    findMany: async (args: any): Promise<RoleRow[]> => {
      const ids = args?.where?.id?.in;
      if (ids) return this.roles.filter((role) => ids.includes(role.id));
      return [...this.roles];
    },
    create: async (args: any): Promise<RoleRow> => {
      const row = {
        id: this.nextId('role'),
        code: args.data.code,
        name: args.data.name,
        description: args.data.description ?? null,
      };
      this.roles.push(row);
      return row;
    },
  };

  userRole = {
    findMany: async (args: any): Promise<UserRoleRow[]> => {
      return this.userRoles.filter((userRole) => userRole.userId === args.where.userId);
    },
    findFirst: async (args: any): Promise<UserRoleRow | null> => {
      return (
        this.userRoles.find(
          (userRole) =>
            userRole.userId === args.where.userId &&
            userRole.roleId === args.where.roleId,
        ) ?? null
      );
    },
    create: async (args: any): Promise<UserRoleRow> => {
      const row = {
        id: this.nextId('user_role'),
        userId: args.data.userId,
        roleId: args.data.roleId,
      };
      this.userRoles.push(row);
      return row;
    },
  };

  auditLog = {
    findFirst: async (args: any): Promise<AuditLogRow | null> => {
      const where = args.where;
      return (
        this.auditLogs.find(
          (entry) =>
            entry.action === where.action &&
            entry.entityType === where.entityType &&
            entry.entityId === where.entityId,
        ) ?? null
      );
    },
    create: async (args: any): Promise<AuditLogRow> => {
      const row: AuditLogRow = {
        id: this.nextId('audit'),
        actorId: args.data.actorId ?? null,
        action: args.data.action,
        entityType: args.data.entityType,
        entityId: args.data.entityId,
        before: args.data.before ?? null,
        after: args.data.after ?? null,
        reason: args.data.reason ?? null,
        metadata: args.data.metadata ?? null,
      };
      this.auditLogs.push(row);
      return row;
    },
  };

  async $transaction<T>(fn: (tx: ProjectAdminBootstrapDb) => Promise<T>): Promise<T> {
    const backup = this.cloneData();
    try {
      return await fn(this);
    } catch (error) {
      this.restoreData(backup);
      throw error;
    }
  }

  seedUser(input: {
    email: string;
    firebaseUid: string | null;
    displayName?: string;
    status: string;
  }): UserRow {
    const row: UserRow = {
      id: this.nextId('user'),
      email: input.email,
      firebaseUid: input.firebaseUid,
      displayName: input.displayName ?? null,
      status: input.status,
    };
    this.users.push(row);
    return row;
  }

  assignRole(userId: string, code: string): void {
    const role = this.roles.find((item) => item.code === code);
    if (!role) throw new Error(`missing role ${code}`);
    this.userRoles.push({
      id: this.nextId('user_role'),
      userId,
      roleId: role.id,
    });
  }

  roleCodesForUser(userId: string): string[] {
    return this.userRoles
      .filter((userRole) => userRole.userId === userId)
      .map((userRole) => this.roles.find((role) => role.id === userRole.roleId)?.code)
      .filter((code): code is string => Boolean(code))
      .sort();
  }

  snapshot(): string {
    return JSON.stringify(this.cloneData());
  }

  private nextId(prefix: string): string {
    this.sequence += 1;
    return `${prefix}_${this.sequence}`;
  }

  private cloneData() {
    return {
      users: JSON.parse(JSON.stringify(this.users)) as UserRow[],
      roles: JSON.parse(JSON.stringify(this.roles)) as RoleRow[],
      userRoles: JSON.parse(JSON.stringify(this.userRoles)) as UserRoleRow[],
      auditLogs: JSON.parse(JSON.stringify(this.auditLogs)) as AuditLogRow[],
      sequence: this.sequence,
    };
  }

  private restoreData(data: ReturnType<FakeProjectAdminDb['cloneData']>): void {
    this.users = data.users;
    this.roles = data.roles;
    this.userRoles = data.userRoles;
    this.auditLogs = data.auditLogs;
    this.sequence = data.sequence;
  }
}
