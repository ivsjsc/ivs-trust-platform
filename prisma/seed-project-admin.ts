/**
 * Safe idempotent bootstrap for one explicit ADMIN identity.
 *
 * Dry-run is enabled by default. Real mutation requires both:
 *   PROJECT_ADMIN_DRY_RUN=false
 *   PROJECT_ADMIN_BOOTSTRAP_CONFIRM=APPLY_PROJECT_ADMIN_BOOTSTRAP
 *
 * Required:
 *   PROJECT_ADMIN_EMAIL
 *   PROJECT_ADMIN_FIREBASE_UID
 *
 * Optional:
 *   PROJECT_ADMIN_DISPLAY_NAME
 *   PROJECT_ADMIN_APPROVE_UNEXPECTED_ROLES
 */

import { PrismaClient } from '@prisma/client';
import {
  ProjectAdminBootstrapError,
  bootstrapProjectAdmin,
} from './project-admin-bootstrap';

const REAL_RUN_CONFIRMATION = 'APPLY_PROJECT_ADMIN_BOOTSTRAP';

function parseBooleanFlag(name: string, value: string | undefined, defaultValue: boolean): boolean {
  if (value === undefined || value.trim() === '') return defaultValue;

  const normalized = value.trim().toLowerCase();
  if (['true', '1', 'yes', 'y'].includes(normalized)) return true;
  if (['false', '0', 'no', 'n'].includes(normalized)) return false;

  throw new ProjectAdminBootstrapError(
    'INVALID_BOOLEAN_FLAG',
    `${name} must be true or false.`,
  );
}

function parseDryRun(): boolean {
  const dryRun = parseBooleanFlag('PROJECT_ADMIN_DRY_RUN', process.env.PROJECT_ADMIN_DRY_RUN, true);
  if (dryRun) return true;

  if (process.env.PROJECT_ADMIN_BOOTSTRAP_CONFIRM !== REAL_RUN_CONFIRMATION) {
    throw new ProjectAdminBootstrapError(
      'MISSING_REAL_RUN_CONFIRMATION',
      `Real run requires PROJECT_ADMIN_BOOTSTRAP_CONFIRM=${REAL_RUN_CONFIRMATION}.`,
    );
  }

  return false;
}

async function main(): Promise<void> {
  const prisma = new PrismaClient();

  try {
    const result = await bootstrapProjectAdmin(prisma, {
      email: process.env.PROJECT_ADMIN_EMAIL,
      firebaseUid: process.env.PROJECT_ADMIN_FIREBASE_UID,
      displayName: process.env.PROJECT_ADMIN_DISPLAY_NAME,
      dryRun: parseDryRun(),
      approveUnexpectedRoles: parseBooleanFlag(
        'PROJECT_ADMIN_APPROVE_UNEXPECTED_ROLES',
        process.env.PROJECT_ADMIN_APPROVE_UNEXPECTED_ROLES,
        false,
      ),
    });

    console.log(`[project-admin-bootstrap] mode=${result.dryRun ? 'DRY_RUN' : 'REAL_RUN'}`);
    console.log(`[project-admin-bootstrap] status=${result.status}`);
    console.log(`[project-admin-bootstrap] targetEmail=${result.target.redactedEmail}`);
    console.log(`[project-admin-bootstrap] firebaseUidSuffix=${result.target.firebaseUidSuffix}`);
    console.log(`[project-admin-bootstrap] auditLog=${result.auditLog}`);
    console.log('[project-admin-bootstrap] safetyChecks:');
    for (const check of result.safetyChecks) {
      console.log(`  - ${check}`);
    }
    console.log('[project-admin-bootstrap] operations:');
    for (const operation of result.operations) {
      console.log(`  - ${operation}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  if (error instanceof ProjectAdminBootstrapError) {
    console.error(`[project-admin-bootstrap] refused=${error.code}`);
    console.error(`[project-admin-bootstrap] reason=${error.message}`);
  } else {
    console.error('[project-admin-bootstrap] failed without printing sensitive input');
  }
  process.exit(1);
});
