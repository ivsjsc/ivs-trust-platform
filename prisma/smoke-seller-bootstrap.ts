export const SMOKE_SELLER_CODE = 'smoke-seller-rbac';
export const SMOKE_SELLER_AUDIT_ACTION = 'SMOKE_SELLER_BOOTSTRAP';
export const SMOKE_SELLER_ACTOR_ID = 'system:smoke-seller-bootstrap';

const SELLER_ROLE = {
  code: 'SELLER',
  name: 'Seller',
  description: 'Seller/vendor with scoped access',
};

const PRIVILEGED_ROLES = new Set(['OWNER', 'ADMIN']);

export class SmokeSellerBootstrapError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface SmokeSellerBootstrapInput {
  email?: string;
  firebaseUid?: string;
  displayName?: string;
  dryRun?: boolean;
}

export interface SmokeSellerBootstrapResult {
  dryRun: boolean;
  status: 'DRY_RUN' | 'APPLIED' | 'NOOP';
  target: {
    redactedEmail: string;
    firebaseUidSuffix: string;
  };
  operations: string[];
  safetyChecks: string[];
  auditLog: 'PLANNED' | 'CREATED' | 'EXISTS';
}

type UserRecord = {
  id: string;
  email: string;
  firebaseUid: string | null;
  displayName: string | null;
  status: string;
};

type RoleRecord = {
  id: string;
  code: string;
  name: string;
  description: string | null;
};

type UserRoleRecord = {
  id: string;
  userId: string;
  roleId: string;
};

type SellerRecord = {
  id: string;
  ownerUserId: string | null;
  code: string;
  displayName: string;
  status: string;
};

type SellerProfileRecord = {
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

type AuditLogRecord = {
  id: string;
};

export interface SmokeSellerBootstrapDb {
  user: {
    findMany(args: any): Promise<UserRecord[]>;
    create(args: any): Promise<UserRecord>;
    update(args: any): Promise<UserRecord>;
  };
  role: {
    findUnique(args: any): Promise<RoleRecord | null>;
    findMany(args: any): Promise<RoleRecord[]>;
    upsert(args: any): Promise<RoleRecord>;
  };
  userRole: {
    findMany(args: any): Promise<UserRoleRecord[]>;
    findFirst(args: any): Promise<UserRoleRecord | null>;
    create(args: any): Promise<UserRoleRecord>;
  };
  seller: {
    findMany(args: any): Promise<SellerRecord[]>;
    create(args: any): Promise<SellerRecord>;
    update(args: any): Promise<SellerRecord>;
  };
  sellerProfile: {
    findUnique(args: any): Promise<SellerProfileRecord | null>;
    create(args: any): Promise<SellerProfileRecord>;
    update(args: any): Promise<SellerProfileRecord>;
  };
  auditLog: {
    findFirst(args: any): Promise<AuditLogRecord | null>;
    create(args: any): Promise<AuditLogRecord>;
  };
  $transaction?<T>(fn: (tx: SmokeSellerBootstrapDb) => Promise<T>): Promise<T>;
}

export async function bootstrapSmokeSeller(
  db: SmokeSellerBootstrapDb,
  input: SmokeSellerBootstrapInput,
): Promise<SmokeSellerBootstrapResult> {
  const dryRun = input.dryRun ?? true;
  if (dryRun) {
    return runBootstrap(db, input, true);
  }

  if (db.$transaction) {
    return db.$transaction((tx) => runBootstrap(tx, input, false));
  }

  return runBootstrap(db, input, false);
}

async function runBootstrap(
  db: SmokeSellerBootstrapDb,
  input: SmokeSellerBootstrapInput,
  dryRun: boolean,
): Promise<SmokeSellerBootstrapResult> {
  const email = normalizeEmail(input.email);
  const firebaseUid = normalizeFirebaseUid(input.firebaseUid);
  const displayName = normalizeDisplayName(input.displayName);
  const operations: string[] = [];
  const safetyChecks: string[] = ['required email and Firebase UID provided'];

  const target = {
    redactedEmail: redactEmail(email),
    firebaseUidSuffix: firebaseUid.slice(-6),
  };

  const emailMatches = await db.user.findMany({
    where: { email: { equals: email, mode: 'insensitive' } },
  });
  if (emailMatches.length > 1) {
    throw new SmokeSellerBootstrapError(
      'AMBIGUOUS_EMAIL',
      'More than one platform user matches the target email.',
    );
  }

  const uidMatches = await db.user.findMany({
    where: { firebaseUid },
  });
  if (uidMatches.length > 1) {
    throw new SmokeSellerBootstrapError(
      'AMBIGUOUS_FIREBASE_UID',
      'More than one platform user matches the target Firebase UID.',
    );
  }

  const emailUser = emailMatches[0];
  const uidUser = uidMatches[0];
  if (emailUser && uidUser && emailUser.id !== uidUser.id) {
    throw new SmokeSellerBootstrapError(
      'CONFLICTING_EMAIL_AND_FIREBASE_UID',
      'Target email and Firebase UID belong to different platform users.',
    );
  }

  let user = emailUser ?? uidUser ?? null;
  if (user && user.email.toLowerCase() !== email) {
    throw new SmokeSellerBootstrapError(
      'FIREBASE_UID_BOUND_TO_DIFFERENT_EMAIL',
      'Target Firebase UID is already bound to a different platform email.',
    );
  }

  if (user?.firebaseUid && user.firebaseUid !== firebaseUid) {
    throw new SmokeSellerBootstrapError(
      'EMAIL_BOUND_TO_DIFFERENT_FIREBASE_UID',
      'Target email is already bound to a different Firebase UID.',
    );
  }

  safetyChecks.push('email and Firebase UID mapping is unique');

  if (user && user.status !== 'ACTIVE') {
    throw new SmokeSellerBootstrapError(
      'TARGET_USER_NOT_ACTIVE',
      'Existing target user is not ACTIVE; refusing to reactivate implicitly.',
    );
  }

  if (user) {
    const roleCodes = await getUserRoleCodes(db, user.id);
    const privilegedRoles = roleCodes.filter((role) => PRIVILEGED_ROLES.has(role));
    if (privilegedRoles.length > 0) {
      throw new SmokeSellerBootstrapError(
        'TARGET_USER_PRIVILEGED',
        'Existing target user already has OWNER or ADMIN role.',
      );
    }

    const unexpectedRoles = roleCodes.filter((role) => role !== SELLER_ROLE.code);
    if (unexpectedRoles.length > 0) {
      throw new SmokeSellerBootstrapError(
        'TARGET_USER_HAS_UNEXPECTED_ROLE',
        'Existing target user has a non-SELLER role; refusing ambiguous smoke identity.',
      );
    }
  }

  safetyChecks.push('target user has no OWNER, ADMIN, or unexpected roles');

  let sellerRole = await db.role.findUnique({ where: { code: SELLER_ROLE.code } });
  if (!sellerRole) {
    operations.push('create SELLER role definition');
    if (!dryRun) {
      sellerRole = await db.role.upsert({
        where: { code: SELLER_ROLE.code },
        update: {
          name: SELLER_ROLE.name,
          description: SELLER_ROLE.description,
        },
        create: SELLER_ROLE,
      });
    }
  }

  const seller = await resolveExistingSeller(db, user);
  safetyChecks.push('seller linkage is unambiguous');

  if (!user) {
    operations.push('create ACTIVE platform user linked to Firebase UID');
    if (!dryRun) {
      user = await db.user.create({
        data: {
          email,
          firebaseUid,
          displayName,
          status: 'ACTIVE',
        },
      });
    }
  } else {
    const userUpdate: Record<string, string> = {};
    if (!user.firebaseUid) userUpdate.firebaseUid = firebaseUid;
    if (user.displayName !== displayName) userUpdate.displayName = displayName;

    if (Object.keys(userUpdate).length > 0) {
      operations.push('update target user Firebase UID/display name');
      if (!dryRun) {
        user = await db.user.update({
          where: { id: user.id },
          data: userUpdate,
        });
      }
    }
  }

  if (!dryRun && !sellerRole) {
    throw new SmokeSellerBootstrapError(
      'SELLER_ROLE_NOT_AVAILABLE',
      'SELLER role was not available after bootstrap.',
    );
  }

  if (user && sellerRole) {
    const existingSellerRole = await db.userRole.findFirst({
      where: { userId: user.id, roleId: sellerRole.id },
    });

    if (!existingSellerRole) {
      operations.push('assign SELLER role only');
      if (!dryRun) {
        await db.userRole.create({
          data: { userId: user.id, roleId: sellerRole.id },
        });
      }
    }
  } else if (dryRun) {
    operations.push('assign SELLER role only');
  }

  let smokeSeller = seller;
  if (!smokeSeller) {
    operations.push('create ACTIVE smoke seller linked to target user');
    if (!dryRun && user) {
      smokeSeller = await db.seller.create({
        data: {
          ownerUserId: user.id,
          code: SMOKE_SELLER_CODE,
          displayName,
          status: 'ACTIVE',
          metadata: smokeSellerMetadata(),
        },
      });
    }
  } else if (smokeSeller.status !== 'ACTIVE') {
    throw new SmokeSellerBootstrapError(
      'TARGET_SELLER_NOT_ACTIVE',
      'Existing smoke seller is not ACTIVE; refusing to reactivate implicitly.',
    );
  } else {
    const sellerUpdate: Record<string, unknown> = {};
    if (smokeSeller.displayName !== displayName) {
      sellerUpdate.displayName = displayName;
    }
    if (Object.keys(sellerUpdate).length > 0) {
      operations.push('update smoke seller display name');
      if (!dryRun) {
        smokeSeller = await db.seller.update({
          where: { id: smokeSeller.id },
          data: sellerUpdate,
        });
      }
    }
  }

  let auditLog: SmokeSellerBootstrapResult['auditLog'] = dryRun ? 'PLANNED' : 'EXISTS';
  if (smokeSeller) {
    await ensureProfile(db, {
      dryRun,
      email,
      displayName,
      seller: smokeSeller,
      operations,
    });

    const existingAudit = await db.auditLog.findFirst({
      where: {
        action: SMOKE_SELLER_AUDIT_ACTION,
        entityType: 'seller',
        entityId: smokeSeller.id,
      },
    });

    if (!existingAudit) {
      operations.push('write smoke seller bootstrap audit log');
      if (!dryRun && user) {
        await db.auditLog.create({
          data: {
            actorId: SMOKE_SELLER_ACTOR_ID,
            action: SMOKE_SELLER_AUDIT_ACTION,
            entityType: 'seller',
            entityId: smokeSeller.id,
            after: {
              userId: user.id,
              sellerId: smokeSeller.id,
              roles: [SELLER_ROLE.code],
              sellerStatus: smokeSeller.status,
              profileStatus: 'EXISTS',
            },
            metadata: {
              script: 'prisma/seed-smoke-seller.ts',
              smokeSellerCode: SMOKE_SELLER_CODE,
              firebaseUidSuffix: target.firebaseUidSuffix,
            },
          },
        });
        auditLog = 'CREATED';
      }
    }
  } else {
    operations.push('create seller profile and audit log after seller creation');
  }

  if (operations.length === 0) {
    operations.push('no changes required');
  }

  safetyChecks.push(dryRun ? 'dry-run mode skipped all writes' : 'real-run mode completed without privileged grants');

  return {
    dryRun,
    status: dryRun ? 'DRY_RUN' : operations.every((op) => op === 'no changes required') ? 'NOOP' : 'APPLIED',
    target,
    operations,
    safetyChecks,
    auditLog,
  };
}

async function resolveExistingSeller(
  db: SmokeSellerBootstrapDb,
  user: UserRecord | null,
): Promise<SellerRecord | null> {
  const sellers = await db.seller.findMany({
    where: user
      ? { OR: [{ code: SMOKE_SELLER_CODE }, { ownerUserId: user.id }] }
      : { code: SMOKE_SELLER_CODE },
  });

  if (!user && sellers.length > 0) {
    throw new SmokeSellerBootstrapError(
      'SMOKE_SELLER_CODE_ALREADY_USED',
      'Smoke seller code already exists before target user resolution.',
    );
  }

  const codeSeller = sellers.find((seller) => seller.code === SMOKE_SELLER_CODE) ?? null;
  if (codeSeller?.ownerUserId && user && codeSeller.ownerUserId !== user.id) {
    throw new SmokeSellerBootstrapError(
      'SMOKE_SELLER_LINKED_TO_DIFFERENT_USER',
      'Existing smoke seller code is linked to a different user.',
    );
  }

  const ownerSellers = user ? sellers.filter((seller) => seller.ownerUserId === user.id) : [];
  if (ownerSellers.length > 1) {
    throw new SmokeSellerBootstrapError(
      'TARGET_USER_HAS_MULTIPLE_SELLERS',
      'Target user already has multiple seller records.',
    );
  }

  const ownerSeller = ownerSellers[0] ?? null;
  if (ownerSeller && ownerSeller.code !== SMOKE_SELLER_CODE) {
    throw new SmokeSellerBootstrapError(
      'TARGET_USER_HAS_NON_SMOKE_SELLER',
      'Target user already owns a non-smoke seller record.',
    );
  }

  return codeSeller ?? ownerSeller;
}

async function ensureProfile(
  db: SmokeSellerBootstrapDb,
  input: {
    dryRun: boolean;
    email: string;
    displayName: string;
    seller: SellerRecord;
    operations: string[];
  },
): Promise<void> {
  const expectedProfile = {
    sellerType: 'SMOKE_TEST',
    legalName: input.displayName,
    taxCode: null,
    countryCode: 'VN',
    businessAddress: null,
    contactEmail: input.email,
    contactPhone: null,
    metadata: smokeSellerMetadata(),
  };

  const existing = await db.sellerProfile.findUnique({
    where: { sellerId: input.seller.id },
  });

  if (!existing) {
    input.operations.push('create smoke seller profile');
    if (!input.dryRun) {
      await db.sellerProfile.create({
        data: {
          sellerId: input.seller.id,
          ...expectedProfile,
        },
      });
    }
    return;
  }

  const profileUpdate: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(expectedProfile)) {
    const existingValue = existing[key as keyof SellerProfileRecord];
    if (!deepEqual(existingValue, value)) {
      profileUpdate[key] = value;
    }
  }

  if (Object.keys(profileUpdate).length > 0) {
    input.operations.push('update smoke seller profile');
    if (!input.dryRun) {
      await db.sellerProfile.update({
        where: { sellerId: input.seller.id },
        data: profileUpdate,
      });
    }
  }
}

async function getUserRoleCodes(db: SmokeSellerBootstrapDb, userId: string): Promise<string[]> {
  const userRoles = await db.userRole.findMany({ where: { userId } });
  if (userRoles.length === 0) return [];

  const roleIds = userRoles.map((userRole) => userRole.roleId);
  const roles = await db.role.findMany({ where: { id: { in: roleIds } } });
  if (roles.length !== roleIds.length) {
    throw new SmokeSellerBootstrapError(
      'DANGLING_USER_ROLE',
      'Target user has a role assignment that does not resolve to a role.',
    );
  }

  return roles.map((role) => role.code).sort();
}

function normalizeEmail(email: string | undefined): string {
  const normalized = email?.trim().toLowerCase();
  if (!normalized) {
    throw new SmokeSellerBootstrapError('MISSING_EMAIL', 'SMOKE_SELLER_EMAIL is required.');
  }
  if (!normalized.includes('@')) {
    throw new SmokeSellerBootstrapError('INVALID_EMAIL', 'SMOKE_SELLER_EMAIL must be an email address.');
  }
  return normalized;
}

function normalizeFirebaseUid(firebaseUid: string | undefined): string {
  const normalized = firebaseUid?.trim();
  if (!normalized) {
    throw new SmokeSellerBootstrapError(
      'MISSING_FIREBASE_UID',
      'SMOKE_SELLER_FIREBASE_UID is required.',
    );
  }
  return normalized;
}

function normalizeDisplayName(displayName: string | undefined): string {
  return displayName?.trim() || 'QRVerified Smoke Seller';
}

function smokeSellerMetadata(): Record<string, string> {
  return {
    purpose: 'phase3b-seller-rbac-smoke',
    managedBy: 'prisma/seed-smoke-seller.ts',
  };
}

function deepEqual(left: unknown, right: unknown): boolean {
  return JSON.stringify(sortJson(left)) === JSON.stringify(sortJson(right));
}

function sortJson(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(sortJson);
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, sortJson(item)]),
    );
  }
  return value;
}

export function redactEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return '***';

  const safeLocal = local.length <= 2 ? `${local[0] ?? '*'}***` : `${local.slice(0, 2)}***${local.slice(-1)}`;
  const domainParts = domain.split('.');
  const host = domainParts[0] ?? '';
  const suffix = domainParts.slice(1).join('.');
  const safeHost = host.length <= 2 ? `${host[0] ?? '*'}***` : `${host[0]}***${host.slice(-1)}`;

  return `${safeLocal}@${safeHost}${suffix ? `.${suffix}` : ''}`;
}
