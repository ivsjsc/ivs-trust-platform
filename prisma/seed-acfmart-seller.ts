/**
 * Idempotent provisioning for a PRODUCTION seller identity (e.g. acfmart) so the
 * QRVerified seller endpoints (/v1/sellers/me/*) authorize correctly.
 *
 * It guarantees the full chain the auth pipeline needs:
 *   1. a `user` row whose firebaseUid matches the Firebase login UID
 *   2. the `SELLER` role exists and is linked to that user (user_roles)
 *   3. an ACTIVE `seller` row owned by that user
 *
 * Safe to run repeatedly. Dry-run is ON by default; set DRY_RUN=false to write.
 *
 * Required env:
 *   ACFMART_SELLER_EMAIL          login email of the seller user
 *   ACFMART_SELLER_FIREBASE_UID   Firebase UID (project ecommerce-acf) of that user
 *
 * Optional env:
 *   ACFMART_SELLER_DISPLAY_NAME   default "ACF Mart"
 *   ACFMART_SELLER_CODE           default "acfmart" (must be globally unique)
 *   ACFMART_SELLER_DRY_RUN        default "true"; set "false" to actually write
 *
 * Run (needs DATABASE_URL pointing at the trust-platform DB):
 *   $env:ACFMART_SELLER_EMAIL='owner@acfmart.vn'
 *   $env:ACFMART_SELLER_FIREBASE_UID='<uid>'
 *   npx tsx prisma/seed-acfmart-seller.ts            # dry-run preview
 *   $env:ACFMART_SELLER_DRY_RUN='false'; npx tsx prisma/seed-acfmart-seller.ts
 */

import { PrismaClient } from '@prisma/client';

const SELLER_ROLE = {
  code: 'SELLER',
  name: 'Seller',
  description: 'Seller portal access (QRVerified dashboard, QR batches, KYC).',
};

function requireEnv(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} is required.`);
  }
  return value;
}

function parseDryRun(value: string | undefined): boolean {
  if (value === undefined || value.trim() === '') return true;
  const normalized = value.trim().toLowerCase();
  if (['true', '1', 'yes', 'y'].includes(normalized)) return true;
  if (['false', '0', 'no', 'n'].includes(normalized)) return false;
  throw new Error('ACFMART_SELLER_DRY_RUN must be true or false.');
}

function normalizeEmail(email: string): string {
  const normalized = email.trim().toLowerCase();
  if (!normalized.includes('@')) {
    throw new Error('ACFMART_SELLER_EMAIL must be a valid email address.');
  }
  return normalized;
}

function redactEmail(email: string): string {
  const [local, domain] = email.split('@');
  const head = local.slice(0, 2);
  return `${head}${'*'.repeat(Math.max(local.length - 2, 1))}@${domain ?? ''}`;
}

async function main(): Promise<void> {
  const dryRun = parseDryRun(process.env.ACFMART_SELLER_DRY_RUN);
  const email = normalizeEmail(requireEnv('ACFMART_SELLER_EMAIL'));
  const firebaseUid = requireEnv('ACFMART_SELLER_FIREBASE_UID');
  const displayName = (process.env.ACFMART_SELLER_DISPLAY_NAME ?? 'ACF Mart').trim() || 'ACF Mart';
  const sellerCode = (process.env.ACFMART_SELLER_CODE ?? 'acfmart').trim() || 'acfmart';

  const prisma = new PrismaClient();
  const operations: string[] = [];

  try {
    // ---- 1. USER (match by firebaseUid, then by email) ----------------------
    const existingUser = await prisma.user.findFirst({
      where: { OR: [{ firebaseUid }, { email }] },
    });
    if (existingUser?.firebaseUid && existingUser.firebaseUid !== firebaseUid) {
      throw new Error(
        `Email ${redactEmail(email)} is already linked to a different Firebase UID. Refusing to reassign.`,
      );
    }

    let userId = existingUser?.id ?? '(new)';
    if (!existingUser) {
      operations.push(`create user (${redactEmail(email)}, uid …${firebaseUid.slice(-6)})`);
      if (!dryRun) {
        const created = await prisma.user.create({
          data: { email, firebaseUid, displayName, status: 'ACTIVE' },
        });
        userId = created.id;
      }
    } else if (!existingUser.firebaseUid) {
      operations.push(`link firebaseUid …${firebaseUid.slice(-6)} to existing user`);
      if (!dryRun) {
        await prisma.user.update({ where: { id: existingUser.id }, data: { firebaseUid } });
      }
    } else {
      operations.push('user already present and linked (no change)');
    }

    // ---- 2. SELLER role + link ----------------------------------------------
    const existingRole = await prisma.role.findUnique({ where: { code: SELLER_ROLE.code } });
    let roleId = existingRole?.id ?? '(new)';
    if (!existingRole) {
      operations.push('create SELLER role definition');
      if (!dryRun) {
        const role = await prisma.role.create({ data: SELLER_ROLE });
        roleId = role.id;
      }
    } else {
      operations.push('SELLER role already exists');
    }

    if (!dryRun) {
      // userId/roleId are real here because writes above have run.
      await prisma.userRole.upsert({
        where: { userId_roleId: { userId, roleId } },
        update: {},
        create: { userId, roleId },
      });
      operations.push('ensure user has SELLER role (user_roles upsert)');
    } else {
      operations.push('ensure user has SELLER role (user_roles upsert)');
    }

    // ---- 3. SELLER (ACTIVE, owned by user) ----------------------------------
    const sellerByCode = await prisma.seller.findUnique({ where: { code: sellerCode } });
    if (sellerByCode) {
      if (!dryRun && sellerByCode.ownerUserId !== userId) {
        throw new Error(
          `Seller code "${sellerCode}" already exists but is owned by another user. Pick a different ACFMART_SELLER_CODE.`,
        );
      }
      if (sellerByCode.status !== 'ACTIVE') {
        operations.push(`reactivate seller "${sellerCode}" (status -> ACTIVE)`);
        if (!dryRun) {
          await prisma.seller.update({ where: { id: sellerByCode.id }, data: { status: 'ACTIVE' } });
        }
      } else {
        operations.push(`seller "${sellerCode}" already ACTIVE (no change)`);
      }
    } else {
      operations.push(`create ACTIVE seller "${sellerCode}" owned by user`);
      if (!dryRun) {
        await prisma.seller.create({
          data: { ownerUserId: userId, code: sellerCode, displayName, status: 'ACTIVE' },
        });
      }
    }

    console.log(`[seed-acfmart-seller] mode=${dryRun ? 'DRY_RUN' : 'REAL_RUN'}`);
    console.log(`[seed-acfmart-seller] email=${redactEmail(email)} uidSuffix=…${firebaseUid.slice(-6)}`);
    console.log(`[seed-acfmart-seller] sellerCode=${sellerCode}`);
    console.log('[seed-acfmart-seller] operations:');
    for (const op of operations) console.log(`  - ${op}`);
    if (dryRun) {
      console.log('[seed-acfmart-seller] DRY-RUN: nothing was written. Re-run with ACFMART_SELLER_DRY_RUN=false to apply.');
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(`[seed-acfmart-seller] failed: ${error instanceof Error ? error.message : 'unknown error'}`);
  process.exit(1);
});
