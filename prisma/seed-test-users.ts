/**
 * Bootstrap local test users for browser auth smoke testing.
 *
 * Reads env vars for Firebase UIDs (must be created in Firebase Console first),
 * links them to DB users, and creates a Seller profile for the SELLER actor.
 *
 * Usage:
 *   # Dry-run (default):
 *   npx tsx prisma/seed-test-users.ts
 *
 *   # Real run:
 *   LOCAL_TEST_ADMIN_FIREBASE_UID=<uid> \
 *   LOCAL_TEST_SELLER_EMAIL=<email> \
 *   LOCAL_TEST_SELLER_FIREBASE_UID=<uid> \
 *   LOCAL_TEST_BOOTSTRAP_CONFIRM=APPLY_TEST_USERS_BOOTSTRAP \
 *   npx tsx prisma/seed-test-users.ts
 */

import { PrismaClient, Prisma } from '@prisma/client';

const REAL_RUN_CONFIRMATION = 'APPLY_TEST_USERS_BOOTSTRAP';

interface TestUserInput {
  email: string;
  firebaseUid: string;
  role: 'ADMIN' | 'SELLER';
  displayName?: string;
}

function parseDryRun(value: string | undefined): boolean {
  if (value === undefined || value === '') return true;
  const normalized = value.trim().toLowerCase();
  return normalized !== 'false' && normalized !== '0' && normalized !== 'no';
}

async function main() {
  const prisma = new PrismaClient();
  const dryRun = parseDryRun(process.env.LOCAL_TEST_DRY_RUN);
  const confirm = process.env.LOCAL_TEST_BOOTSTRAP_CONFIRM;
  const isRealRun = !dryRun && confirm === REAL_RUN_CONFIRMATION;

  const adminUid = process.env.LOCAL_TEST_ADMIN_FIREBASE_UID?.trim();
  const sellerEmail = process.env.LOCAL_TEST_SELLER_EMAIL?.trim();
  const sellerUid = process.env.LOCAL_TEST_SELLER_FIREBASE_UID?.trim();

  console.log(`[test-users-bootstrap] mode=${isRealRun ? 'REAL_RUN' : 'DRY_RUN'}`);
  console.log('');

  const inputs: TestUserInput[] = [];

  // ─── Validate ADMIN input ─────────────────────────────────────────
  if (adminUid) {
    inputs.push({
      email: 'n.bi2993@gmail.com', // existing ADMIN user
      firebaseUid: adminUid,
      role: 'ADMIN',
      displayName: 'IVS Test Admin',
    });
    console.log('[test-users-bootstrap] ADMIN firebaseUid provided');
  } else {
    console.log('[test-users-bootstrap] ADMIN firebaseUid NOT provided (skipping ADMIN update)');
  }

  // ─── Validate SELLER input ────────────────────────────────────────
  if (sellerEmail && sellerUid) {
    inputs.push({
      email: sellerEmail,
      firebaseUid: sellerUid,
      role: 'SELLER',
      displayName: 'QRVerified Test Seller',
    });
    console.log('[test-users-bootstrap] SELLER email + firebaseUid provided');
  } else if (sellerEmail || sellerUid) {
    console.error('[test-users-bootstrap] ERROR: Both SELLER_EMAIL and SELLER_FIREBASE_UID are required');
    process.exit(1);
  } else {
    console.log('[test-users-bootstrap] SELLER inputs NOT provided (skipping SELLER setup)');
  }

  console.log('');

  const operations: string[] = [];
  const warnings: string[] = [];

  for (const input of inputs) {
    // ─── Find existing user ───────────────────────────────────────────
    const emailUsers = await prisma.user.findMany({
      where: { email: { equals: input.email, mode: 'insensitive' } },
    });
    const uidUsers = await prisma.user.findMany({
      where: { firebaseUid: input.firebaseUid },
    });

    const emailUser = emailUsers[0] ?? null;
    const uidUser = uidUsers[0] ?? null;

    if (emailUsers.length > 1) {
      throw new Error(`Ambiguous email: ${input.email} matches ${emailUsers.length} users`);
    }
    if (uidUsers.length > 1) {
      throw new Error(`Ambiguous Firebase UID: ${input.firebaseUid} matches ${uidUsers.length} users`);
    }
    if (emailUser && uidUser && emailUser.id !== uidUser.id) {
      throw new Error(
        `CONFLICT: Email ${input.email} (user ${emailUser.id}) and Firebase UID ${input.firebaseUid} (user ${uidUser.id}) belong to different users`,
      );
    }

    let user = emailUser ?? uidUser;

    // ─── ADMIN-specific: refuse to modify OWNER ───────────────────────
    if (user && input.role === 'ADMIN') {
      const userRoles = await prisma.userRole.findMany({ where: { userId: user.id } });
      const roleIds = userRoles.map(ur => ur.roleId);
      if (roleIds.length > 0) {
        const roles = await prisma.role.findMany({ where: { id: { in: roleIds } } });
        const codes = roles.map(r => r.code);
        if (codes.includes('OWNER')) {
          throw new Error('Refusing to modify OWNER user');
        }
      }
    }

    // ─── Update Firebase UID if needed ────────────────────────────────
    if (user) {
      if (user.firebaseUid !== input.firebaseUid) {
        if (user.firebaseUid) {
          warnings.push(`${input.role} user ${user.email} already has firebaseUid=${user.firebaseUid}, will update to ${input.firebaseUid}`);
        }
        operations.push(`update ${input.role} user firebaseUid`);
        if (isRealRun) {
          user = await prisma.user.update({
            where: { id: user.id },
            data: { firebaseUid: input.firebaseUid, displayName: input.displayName ?? user.displayName },
          });
        }
      }
    } else {
      // Create new user
      operations.push(`create ${input.role} user`);
      if (isRealRun) {
        user = await prisma.user.create({
          data: {
            email: input.email,
            firebaseUid: input.firebaseUid,
            displayName: input.displayName ?? input.email,
            status: 'ACTIVE',
          },
        });
      }
    }

    if (!user && !isRealRun) {
      // Simulate user for role assignment in dry-run
      user = { id: 'dry-run-user-id', email: input.email, firebaseUid: input.firebaseUid, status: 'ACTIVE', displayName: input.displayName ?? input.email, phone: null, passwordHash: null, metadata: {}, createdAt: new Date(), updatedAt: new Date() };
    }

    // ─── Ensure role ──────────────────────────────────────────────────
    if (user) {
      const role = await prisma.role.findUnique({ where: { code: input.role } });
      if (!role) {
        throw new Error(`${input.role} role does not exist in DB`);
      }

      const existingRole = await prisma.userRole.findFirst({
        where: { userId: user.id, roleId: role.id },
      });
      if (!existingRole) {
        operations.push(`assign ${input.role} role to user`);
        if (isRealRun) {
          await prisma.userRole.create({
            data: { userId: user.id, roleId: role.id },
          });
        }
      }
    }

    // ─── SELLER-specific: ensure Seller profile ───────────────────────
    if (input.role === 'SELLER' && user) {
      const existingSeller = await prisma.seller.findFirst({
        where: { ownerUserId: user.id },
      });

      if (!existingSeller) {
        operations.push('create ACTIVE seller profile for SELLER user');
        if (isRealRun) {
          const seller = await prisma.seller.create({
            data: {
              ownerUserId: user.id,
              code: 'test-seller-browser-smoke',
              displayName: input.displayName ?? 'Test Seller',
              status: 'ACTIVE',
              metadata: { purpose: 'browser-smoke-test', managedBy: 'seed-test-users.ts' },
            },
          });

          // Create seller profile
          const existingProfile = await prisma.sellerProfile.findUnique({
            where: { sellerId: seller.id },
          });
          if (!existingProfile) {
            operations.push('create seller profile');
            await prisma.sellerProfile.create({
              data: {
                sellerId: seller.id,
                sellerType: 'BROWSER_SMOKE_TEST',
                legalName: input.displayName ?? 'Test Seller',
                countryCode: 'VN',
                contactEmail: input.email,
                metadata: { purpose: 'browser-smoke-test' },
              } as any,
            });
          }
        }
      } else {
        console.log(`[test-users-bootstrap] SELLER user already has seller profile: ${existingSeller.id}`);
        if (existingSeller.status !== 'ACTIVE') {
          warnings.push(`Existing seller profile status=${existingSeller.status}, expected ACTIVE`);
        }
      }
    }
  }

  // ─── Summary ────────────────────────────────────────────────────────
  console.log('');
  console.log(`[test-users-bootstrap] operations (${operations.length}):`);
  for (const op of operations) {
    console.log(`  - ${op}`);
  }

  if (warnings.length > 0) {
    console.log('');
    console.log(`[test-users-bootstrap] warnings (${warnings.length}):`);
    for (const w of warnings) {
      console.log(`  ⚠ ${w}`);
    }
  }

  if (isRealRun) {
    console.log('');
    console.log('[test-users-bootstrap] ✅ Applied');
  } else if (!dryRun) {
    console.log('');
    console.log(`[test-users-bootstrap] Confirmation required. Set LOCAL_TEST_BOOTSTRAP_CONFIRM=${REAL_RUN_CONFIRMATION}`);
  } else {
    console.log('');
    console.log('[test-users-bootstrap] Dry-run complete. No changes made.');
    console.log('[test-users-bootstrap] To apply, set LOCAL_TEST_DRY_RUN=false and LOCAL_TEST_BOOTSTRAP_CONFIRM=APPLY_TEST_USERS_BOOTSTRAP');
  }

  await prisma.$disconnect();
}

main().catch((err) => {
  console.error('[test-users-bootstrap] FATAL:', err.message);
  process.exit(1);
});
