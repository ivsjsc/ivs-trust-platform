/**
 * Bootstrap seed script for OWNER/ADMIN roles.
 *
 * Usage:
 *   BOOTSTRAP_OWNER_FIREBASE_UID=<uid> BOOTSTRAP_OWNER_EMAIL=<email> npx tsx prisma/seed-bootstrap.ts
 *
 * Environment variables:
 *   BOOTSTRAP_OWNER_FIREBASE_UID  — Firebase UID of the owner account (required)
 *   BOOTSTRAP_OWNER_EMAIL         — Email of the owner account (required)
 *   BOOTSTRAP_OWNER_NAME          — Display name (optional, defaults to email)
 *   DATABASE_URL                  — PostgreSQL connection string (required)
 *
 * This script is idempotent: safe to run multiple times.
 */

import { PrismaClient } from '@prisma/client';

const ROLE_DEFINITIONS = [
  { code: 'OWNER', name: 'Owner', description: 'Platform owner with full access' },
  { code: 'ADMIN', name: 'Admin', description: 'Platform administrator' },
  { code: 'SELLER', name: 'Seller', description: 'Seller/vendor with scoped access' },
  { code: 'CUSTOMER', name: 'Customer', description: 'Regular customer' },
];

async function main(): Promise<void> {
  const prisma = new PrismaClient();

  try {
    console.log('[bootstrap] Seeding roles...');
    for (const roleDef of ROLE_DEFINITIONS) {
      await prisma.role.upsert({
        where: { code: roleDef.code },
        update: { name: roleDef.name, description: roleDef.description },
        create: roleDef,
      });
      console.log(`  ✓ Role ${roleDef.code}`);
    }

    const firebaseUid = process.env.BOOTSTRAP_OWNER_FIREBASE_UID;
    const email = process.env.BOOTSTRAP_OWNER_EMAIL;

    if (!firebaseUid || !email) {
      console.log('\n[bootstrap] No BOOTSTRAP_OWNER_FIREBASE_UID / BOOTSTRAP_OWNER_EMAIL set.');
      console.log('[bootstrap] Roles seeded successfully. Skipping owner user creation.');
      return;
    }

    const displayName = process.env.BOOTSTRAP_OWNER_NAME ?? email;

    console.log(`\n[bootstrap] Bootstrapping owner: ${email} (Firebase UID: ${firebaseUid})`);

    const user = await prisma.user.upsert({
      where: { email },
      update: { firebaseUid, displayName },
      create: {
        email,
        firebaseUid,
        displayName,
        status: 'ACTIVE',
      },
    });
    console.log(`  ✓ User ${user.id} (${user.email})`);

    const ownerRole = await prisma.role.findUnique({ where: { code: 'OWNER' } });
    if (!ownerRole) {
      throw new Error('OWNER role not found after seeding');
    }

    const existing = await prisma.userRole.findFirst({
      where: { userId: user.id, roleId: ownerRole.id },
    });

    if (!existing) {
      await prisma.userRole.create({
        data: { userId: user.id, roleId: ownerRole.id },
      });
      console.log(`  ✓ Assigned OWNER role to ${user.email}`);
    } else {
      console.log(`  ✓ OWNER role already assigned to ${user.email}`);
    }

    console.log('\n[bootstrap] Done.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error('[bootstrap] Failed:', err);
  process.exit(1);
});
