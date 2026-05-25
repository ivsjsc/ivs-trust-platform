/**
 * Safe idempotent bootstrap for one production SELLER smoke identity.
 *
 * Dry-run is enabled by default. Real production mutation requires:
 *   SMOKE_SELLER_DRY_RUN=false
 *
 * Required:
 *   SMOKE_SELLER_EMAIL
 *   SMOKE_SELLER_FIREBASE_UID
 *
 * Optional:
 *   SMOKE_SELLER_DISPLAY_NAME
 */

import { PrismaClient } from '@prisma/client';
import {
  SmokeSellerBootstrapError,
  bootstrapSmokeSeller,
} from './smoke-seller-bootstrap';

function parseDryRun(value: string | undefined): boolean {
  if (value === undefined || value.trim() === '') return true;

  const normalized = value.trim().toLowerCase();
  if (['true', '1', 'yes', 'y'].includes(normalized)) return true;
  if (['false', '0', 'no', 'n'].includes(normalized)) return false;

  throw new SmokeSellerBootstrapError(
    'INVALID_DRY_RUN_FLAG',
    'SMOKE_SELLER_DRY_RUN must be true or false.',
  );
}

async function main(): Promise<void> {
  const prisma = new PrismaClient();

  try {
    const result = await bootstrapSmokeSeller(prisma, {
      email: process.env.SMOKE_SELLER_EMAIL,
      firebaseUid: process.env.SMOKE_SELLER_FIREBASE_UID,
      displayName: process.env.SMOKE_SELLER_DISPLAY_NAME,
      dryRun: parseDryRun(process.env.SMOKE_SELLER_DRY_RUN),
    });

    console.log(`[smoke-seller-bootstrap] mode=${result.dryRun ? 'DRY_RUN' : 'REAL_RUN'}`);
    console.log(`[smoke-seller-bootstrap] status=${result.status}`);
    console.log(`[smoke-seller-bootstrap] targetEmail=${result.target.redactedEmail}`);
    console.log(`[smoke-seller-bootstrap] firebaseUidSuffix=${result.target.firebaseUidSuffix}`);
    console.log(`[smoke-seller-bootstrap] auditLog=${result.auditLog}`);
    console.log('[smoke-seller-bootstrap] safetyChecks:');
    for (const check of result.safetyChecks) {
      console.log(`  - ${check}`);
    }
    console.log('[smoke-seller-bootstrap] operations:');
    for (const operation of result.operations) {
      console.log(`  - ${operation}`);
    }
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  if (error instanceof SmokeSellerBootstrapError) {
    console.error(`[smoke-seller-bootstrap] refused=${error.code}`);
    console.error(`[smoke-seller-bootstrap] reason=${error.message}`);
  } else {
    console.error('[smoke-seller-bootstrap] failed without printing sensitive input');
  }
  process.exit(1);
});
