import {
  SMOKE_SELLER_AUDIT_ACTION,
  SMOKE_SELLER_CODE,
  SmokeSellerBootstrapDb,
  SmokeSellerBootstrapError,
  bootstrapSmokeSeller,
} from './smoke-seller-bootstrap';

describe('smoke seller bootstrap', () => {
  it('dry-run does not mutate data', async () => {
    const db = new FakeSmokeSellerDb();
    const before = db.snapshot();

    const result = await bootstrapSmokeSeller(db, {
      email: 'smoke.seller@example.test',
      firebaseUid: 'firebase_uid_smoke_seller',
      dryRun: true,
    });

    expect(db.snapshot()).toBe(before);
    expect(result.status).toBe('DRY_RUN');
    expect(result.operations).toEqual(
      expect.arrayContaining([
        'create ACTIVE platform user linked to Firebase UID',
        'assign SELLER role only',
        'create ACTIVE smoke seller linked to target user',
      ]),
    );
  });

  it('creates a SELLER-only smoke identity without OWNER or ADMIN', async () => {
    const db = new FakeSmokeSellerDb();

    await bootstrapSmokeSeller(db, {
      email: 'smoke.seller@example.test',
      firebaseUid: 'firebase_uid_smoke_seller',
      displayName: 'Smoke Seller',
      dryRun: false,
    });

    expect(db.users).toHaveLength(1);
    expect(db.users[0]).toMatchObject({
      email: 'smoke.seller@example.test',
      firebaseUid: 'firebase_uid_smoke_seller',
      displayName: 'Smoke Seller',
      status: 'ACTIVE',
    });

    expect(db.roleCodesForUser(db.users[0].id)).toEqual(['SELLER']);
    expect(db.roleCodesForUser(db.users[0].id)).not.toEqual(expect.arrayContaining(['OWNER', 'ADMIN']));

    expect(db.sellers).toHaveLength(1);
    expect(db.sellers[0]).toMatchObject({
      ownerUserId: db.users[0].id,
      code: SMOKE_SELLER_CODE,
      status: 'ACTIVE',
    });

    expect(db.sellerProfiles).toHaveLength(1);
    expect(db.sellerProfiles[0]).toMatchObject({
      sellerId: db.sellers[0].id,
      sellerType: 'SMOKE_TEST',
      countryCode: 'VN',
      contactEmail: 'smoke.seller@example.test',
    });

    expect(db.auditLogs).toHaveLength(1);
    expect(db.auditLogs[0]).toMatchObject({
      action: SMOKE_SELLER_AUDIT_ACTION,
      entityType: 'seller',
      entityId: db.sellers[0].id,
    });
  });

  it('is idempotent across repeated real runs', async () => {
    const db = new FakeSmokeSellerDb();
    const input = {
      email: 'smoke.seller@example.test',
      firebaseUid: 'firebase_uid_smoke_seller',
      displayName: 'Smoke Seller',
      dryRun: false,
    };

    await bootstrapSmokeSeller(db, input);
    const afterFirstRun = db.snapshot();
    const second = await bootstrapSmokeSeller(db, input);

    expect(db.snapshot()).toBe(afterFirstRun);
    expect(second.status).toBe('NOOP');
    expect(second.operations).toEqual(['no changes required']);
    expect(second.auditLog).toBe('EXISTS');
  });

  it('refuses conflicting email and Firebase UID ownership', async () => {
    const db = new FakeSmokeSellerDb();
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
      bootstrapSmokeSeller(db, {
        email: 'one@example.test',
        firebaseUid: 'firebase_uid_two',
        dryRun: false,
      }),
    ).rejects.toMatchObject<Partial<SmokeSellerBootstrapError>>({
      code: 'CONFLICTING_EMAIL_AND_FIREBASE_UID',
    });
  });

  it('refuses an existing OWNER or ADMIN target user', async () => {
    const db = new FakeSmokeSellerDb();
    const user = db.seedUser({
      email: 'owner@example.test',
      firebaseUid: 'firebase_uid_owner',
      status: 'ACTIVE',
    });
    db.assignRole(user.id, 'OWNER');

    await expect(
      bootstrapSmokeSeller(db, {
        email: 'owner@example.test',
        firebaseUid: 'firebase_uid_owner',
        dryRun: false,
      }),
    ).rejects.toMatchObject<Partial<SmokeSellerBootstrapError>>({
      code: 'TARGET_USER_PRIVILEGED',
    });

    expect(db.sellers).toHaveLength(0);
    expect(db.sellerProfiles).toHaveLength(0);
    expect(db.roleCodesForUser(user.id)).toEqual(['OWNER']);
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

type SellerRow = {
  id: string;
  ownerUserId: string | null;
  code: string;
  displayName: string;
  status: string;
  metadata: unknown;
};

type SellerProfileRow = {
  id: string;
  sellerId: string;
  sellerType: string | null;
  legalName: string | null;
  taxCode: string | null;
  countryCode: string | null;
  businessAddress: unknown;
  contactEmail: string | null;
  contactPhone: string | null;
  metadata: unknown;
};

type AuditLogRow = {
  id: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  after: unknown;
  metadata: unknown;
};

class FakeSmokeSellerDb implements SmokeSellerBootstrapDb {
  users: UserRow[] = [];
  roles: RoleRow[] = [
    { id: 'role_owner', code: 'OWNER', name: 'Owner', description: null },
    { id: 'role_admin', code: 'ADMIN', name: 'Admin', description: null },
    { id: 'role_seller', code: 'SELLER', name: 'Seller', description: null },
    { id: 'role_customer', code: 'CUSTOMER', name: 'Customer', description: null },
  ];
  userRoles: UserRoleRow[] = [];
  sellers: SellerRow[] = [];
  sellerProfiles: SellerProfileRow[] = [];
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
    upsert: async (args: any): Promise<RoleRow> => {
      let row = this.roles.find((role) => role.code === args.where.code);
      if (row) {
        Object.assign(row, args.update);
        return row;
      }
      row = {
        id: this.nextId('role'),
        code: args.create.code,
        name: args.create.name,
        description: args.create.description ?? null,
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

  seller = {
    findMany: async (args: any): Promise<SellerRow[]> => {
      const where = args?.where ?? {};
      if (where.OR) {
        return this.sellers.filter((seller) =>
          where.OR.some((condition: any) => {
            if (condition.code !== undefined) return seller.code === condition.code;
            if (condition.ownerUserId !== undefined) return seller.ownerUserId === condition.ownerUserId;
            return false;
          }),
        );
      }
      if (where.code !== undefined) {
        return this.sellers.filter((seller) => seller.code === where.code);
      }
      return [...this.sellers];
    },
    create: async (args: any): Promise<SellerRow> => {
      const row: SellerRow = {
        id: this.nextId('seller'),
        ownerUserId: args.data.ownerUserId ?? null,
        code: args.data.code,
        displayName: args.data.displayName,
        status: args.data.status ?? 'ACTIVE',
        metadata: args.data.metadata ?? null,
      };
      this.sellers.push(row);
      return row;
    },
    update: async (args: any): Promise<SellerRow> => {
      const row = this.sellers.find((seller) => seller.id === args.where.id);
      if (!row) throw new Error('seller not found');
      Object.assign(row, args.data);
      return row;
    },
  };

  sellerProfile = {
    findUnique: async (args: any): Promise<SellerProfileRow | null> => {
      return this.sellerProfiles.find((profile) => profile.sellerId === args.where.sellerId) ?? null;
    },
    create: async (args: any): Promise<SellerProfileRow> => {
      const row: SellerProfileRow = {
        id: this.nextId('seller_profile'),
        sellerId: args.data.sellerId,
        sellerType: args.data.sellerType ?? null,
        legalName: args.data.legalName ?? null,
        taxCode: args.data.taxCode ?? null,
        countryCode: args.data.countryCode ?? null,
        businessAddress: args.data.businessAddress ?? null,
        contactEmail: args.data.contactEmail ?? null,
        contactPhone: args.data.contactPhone ?? null,
        metadata: args.data.metadata ?? null,
      };
      this.sellerProfiles.push(row);
      return row;
    },
    update: async (args: any): Promise<SellerProfileRow> => {
      const row = this.sellerProfiles.find((profile) => profile.sellerId === args.where.sellerId);
      if (!row) throw new Error('seller profile not found');
      Object.assign(row, args.data);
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
        after: args.data.after ?? null,
        metadata: args.data.metadata ?? null,
      };
      this.auditLogs.push(row);
      return row;
    },
  };

  async $transaction<T>(fn: (tx: SmokeSellerBootstrapDb) => Promise<T>): Promise<T> {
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
      sellers: JSON.parse(JSON.stringify(this.sellers)) as SellerRow[],
      sellerProfiles: JSON.parse(JSON.stringify(this.sellerProfiles)) as SellerProfileRow[],
      auditLogs: JSON.parse(JSON.stringify(this.auditLogs)) as AuditLogRow[],
      sequence: this.sequence,
    };
  }

  private restoreData(data: ReturnType<FakeSmokeSellerDb['cloneData']>): void {
    this.users = data.users;
    this.roles = data.roles;
    this.userRoles = data.userRoles;
    this.sellers = data.sellers;
    this.sellerProfiles = data.sellerProfiles;
    this.auditLogs = data.auditLogs;
    this.sequence = data.sequence;
  }
}
