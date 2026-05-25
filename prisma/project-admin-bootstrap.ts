export const PROJECT_ADMIN_AUDIT_ACTION = 'PROJECT_ADMIN_BOOTSTRAP';
export const PROJECT_ADMIN_ACTOR_ID = 'system:project-admin-bootstrap';

const ADMIN_ROLE = {
  code: 'ADMIN',
  name: 'Admin',
  description: 'Platform administrator',
};

const OWNER_ROLE_CODE = 'OWNER';
const EXPECTED_ROLE_CODES = new Set([ADMIN_ROLE.code]);

export class ProjectAdminBootstrapError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export interface ProjectAdminBootstrapInput {
  email?: string;
  firebaseUid?: string;
  displayName?: string;
  dryRun?: boolean;
  approveUnexpectedRoles?: boolean;
}

export interface ProjectAdminBootstrapResult {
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

type AuditLogRecord = {
  id: string;
};

export interface ProjectAdminBootstrapDb {
  user: {
    findMany(args: any): Promise<UserRecord[]>;
    create(args: any): Promise<UserRecord>;
    update(args: any): Promise<UserRecord>;
  };
  role: {
    findUnique(args: any): Promise<RoleRecord | null>;
    findMany(args: any): Promise<RoleRecord[]>;
    create(args: any): Promise<RoleRecord>;
  };
  userRole: {
    findMany(args: any): Promise<UserRoleRecord[]>;
    findFirst(args: any): Promise<UserRoleRecord | null>;
    create(args: any): Promise<UserRoleRecord>;
  };
  auditLog: {
    findFirst(args: any): Promise<AuditLogRecord | null>;
    create(args: any): Promise<AuditLogRecord>;
  };
  $transaction?<T>(fn: (tx: ProjectAdminBootstrapDb) => Promise<T>): Promise<T>;
}

export async function bootstrapProjectAdmin(
  db: ProjectAdminBootstrapDb,
  input: ProjectAdminBootstrapInput,
): Promise<ProjectAdminBootstrapResult> {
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
  db: ProjectAdminBootstrapDb,
  input: ProjectAdminBootstrapInput,
  dryRun: boolean,
): Promise<ProjectAdminBootstrapResult> {
  const email = normalizeEmail(input.email);
  const firebaseUid = normalizeFirebaseUid(input.firebaseUid);
  const displayName = normalizeOptionalDisplayName(input.displayName);
  const approveUnexpectedRoles = input.approveUnexpectedRoles ?? false;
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
    throw new ProjectAdminBootstrapError(
      'AMBIGUOUS_EMAIL',
      'More than one platform user matches the target email.',
    );
  }

  const uidMatches = await db.user.findMany({
    where: { firebaseUid },
  });
  if (uidMatches.length > 1) {
    throw new ProjectAdminBootstrapError(
      'AMBIGUOUS_FIREBASE_UID',
      'More than one platform user matches the target Firebase UID.',
    );
  }

  const emailUser = emailMatches[0];
  const uidUser = uidMatches[0];
  if (emailUser && uidUser && emailUser.id !== uidUser.id) {
    throw new ProjectAdminBootstrapError(
      'CONFLICTING_EMAIL_AND_FIREBASE_UID',
      'Target email and Firebase UID belong to different platform users.',
    );
  }

  let user = emailUser ?? uidUser ?? null;
  if (user && user.email.toLowerCase() !== email) {
    throw new ProjectAdminBootstrapError(
      'FIREBASE_UID_BOUND_TO_DIFFERENT_EMAIL',
      'Target Firebase UID is already bound to a different platform email.',
    );
  }

  if (user?.firebaseUid && user.firebaseUid !== firebaseUid) {
    throw new ProjectAdminBootstrapError(
      'EMAIL_BOUND_TO_DIFFERENT_FIREBASE_UID',
      'Target email is already bound to a different Firebase UID.',
    );
  }

  safetyChecks.push('email and Firebase UID mapping is unique');

  if (user && user.status !== 'ACTIVE') {
    throw new ProjectAdminBootstrapError(
      'TARGET_USER_NOT_ACTIVE',
      'Existing target user is not ACTIVE; refusing to reactivate implicitly.',
    );
  }

  const existingRoleCodes = user ? await getUserRoleCodes(db, user.id) : [];
  if (existingRoleCodes.includes(OWNER_ROLE_CODE)) {
    throw new ProjectAdminBootstrapError(
      'TARGET_USER_HAS_OWNER_ROLE',
      'Existing target user has OWNER role; refusing to modify OWNER identity.',
    );
  }

  const unexpectedRoles = existingRoleCodes.filter((role) => !EXPECTED_ROLE_CODES.has(role));
  if (unexpectedRoles.length > 0 && !approveUnexpectedRoles) {
    throw new ProjectAdminBootstrapError(
      'TARGET_USER_HAS_UNEXPECTED_ROLE',
      'Existing target user has roles other than ADMIN; set explicit approval before granting ADMIN.',
    );
  }

  if (unexpectedRoles.length > 0) {
    safetyChecks.push('unexpected non-OWNER roles were explicitly approved');
  } else {
    safetyChecks.push('target user has no OWNER or unexpected roles');
  }

  let adminRole = await db.role.findUnique({ where: { code: ADMIN_ROLE.code } });
  if (!adminRole) {
    operations.push('create ADMIN role definition');
    if (!dryRun) {
      adminRole = await db.role.create({ data: ADMIN_ROLE });
    }
  }

  if (!user) {
    operations.push('create ACTIVE platform user linked to Firebase UID');
    if (!dryRun) {
      user = await db.user.create({
        data: {
          email,
          firebaseUid,
          displayName: displayName ?? email,
          status: 'ACTIVE',
        },
      });
    }
  } else {
    const userUpdate: Record<string, string> = {};
    if (!user.firebaseUid) userUpdate.firebaseUid = firebaseUid;
    if (displayName !== undefined && user.displayName !== displayName) {
      userUpdate.displayName = displayName;
    }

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

  if (!dryRun && !adminRole) {
    throw new ProjectAdminBootstrapError(
      'ADMIN_ROLE_NOT_AVAILABLE',
      'ADMIN role was not available after bootstrap.',
    );
  }

  if (user && adminRole) {
    const existingAdminRole = await db.userRole.findFirst({
      where: { userId: user.id, roleId: adminRole.id },
    });

    if (!existingAdminRole) {
      operations.push('assign ADMIN role only');
      if (!dryRun) {
        await db.userRole.create({
          data: { userId: user.id, roleId: adminRole.id },
        });
      }
    }
  } else if (dryRun) {
    operations.push('assign ADMIN role only');
  }

  let auditLog: ProjectAdminBootstrapResult['auditLog'] = dryRun ? 'PLANNED' : 'EXISTS';
  if (user) {
    const existingAudit = await db.auditLog.findFirst({
      where: {
        action: PROJECT_ADMIN_AUDIT_ACTION,
        entityType: 'user',
        entityId: user.id,
      },
    });

    if (!existingAudit) {
      operations.push('write project admin bootstrap audit log');
      if (!dryRun) {
        await db.auditLog.create({
          data: {
            actorId: PROJECT_ADMIN_ACTOR_ID,
            action: PROJECT_ADMIN_AUDIT_ACTION,
            entityType: 'user',
            entityId: user.id,
            before: {
              roles: existingRoleCodes,
            },
            after: {
              roles: [...new Set([...existingRoleCodes, ADMIN_ROLE.code])].sort(),
              status: user.status,
            },
            reason: 'Explicit project admin bootstrap',
            metadata: {
              script: 'prisma/seed-project-admin.ts',
              redactedEmail: target.redactedEmail,
              firebaseUidSuffix: target.firebaseUidSuffix,
              unexpectedRolesApproved: unexpectedRoles.length > 0 && approveUnexpectedRoles,
            },
          },
        });
        auditLog = 'CREATED';
      }
    }
  } else {
    operations.push('write project admin bootstrap audit log');
  }

  if (operations.length === 0) {
    operations.push('no changes required');
  }

  safetyChecks.push(dryRun ? 'dry-run mode skipped all writes' : 'real-run mode completed without OWNER modification');

  return {
    dryRun,
    status: dryRun ? 'DRY_RUN' : operations.every((op) => op === 'no changes required') ? 'NOOP' : 'APPLIED',
    target,
    operations,
    safetyChecks,
    auditLog,
  };
}

async function getUserRoleCodes(db: ProjectAdminBootstrapDb, userId: string): Promise<string[]> {
  const userRoles = await db.userRole.findMany({ where: { userId } });
  if (userRoles.length === 0) return [];

  const roleIds = userRoles.map((userRole) => userRole.roleId);
  const roles = await db.role.findMany({ where: { id: { in: roleIds } } });
  if (roles.length !== roleIds.length) {
    throw new ProjectAdminBootstrapError(
      'DANGLING_USER_ROLE',
      'Target user has a role assignment that does not resolve to a role.',
    );
  }

  return roles.map((role) => role.code).sort();
}

function normalizeEmail(email: string | undefined): string {
  const normalized = email?.trim().toLowerCase();
  if (!normalized) {
    throw new ProjectAdminBootstrapError('MISSING_EMAIL', 'PROJECT_ADMIN_EMAIL is required.');
  }
  if (!normalized.includes('@')) {
    throw new ProjectAdminBootstrapError('INVALID_EMAIL', 'PROJECT_ADMIN_EMAIL must be an email address.');
  }
  return normalized;
}

function normalizeFirebaseUid(firebaseUid: string | undefined): string {
  const normalized = firebaseUid?.trim();
  if (!normalized) {
    throw new ProjectAdminBootstrapError(
      'MISSING_FIREBASE_UID',
      'PROJECT_ADMIN_FIREBASE_UID is required.',
    );
  }
  return normalized;
}

function normalizeOptionalDisplayName(displayName: string | undefined): string | undefined {
  const normalized = displayName?.trim();
  return normalized || undefined;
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
