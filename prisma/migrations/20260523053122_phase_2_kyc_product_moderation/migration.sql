-- CreateEnum
CREATE TYPE "QrBatchRequestStatus" AS ENUM ('PENDING_ADMIN_APPROVAL', 'APPROVED', 'REJECTED', 'QR_BATCH_CREATED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "KycStatus" ADD VALUE 'AUTO_CHECKING';
ALTER TYPE "KycStatus" ADD VALUE 'NEED_MORE_INFO';
ALTER TYPE "KycStatus" ADD VALUE 'MANUAL_REVIEW';
ALTER TYPE "KycStatus" ADD VALUE 'EXPIRED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ProductStatus" ADD VALUE 'SUBMITTED';
ALTER TYPE "ProductStatus" ADD VALUE 'AI_REVIEWING';
ALTER TYPE "ProductStatus" ADD VALUE 'MODERATOR_REVIEWING';
ALTER TYPE "ProductStatus" ADD VALUE 'EXPERT_REVIEWING';
ALTER TYPE "ProductStatus" ADD VALUE 'NEED_MORE_INFO';
ALTER TYPE "ProductStatus" ADD VALUE 'LOCKED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ModerationStatus" ADD VALUE 'SELLER_SUBMIT';
ALTER TYPE "ModerationStatus" ADD VALUE 'AI_SCREENING';
ALTER TYPE "ModerationStatus" ADD VALUE 'MODERATOR_REVIEW';
ALTER TYPE "ModerationStatus" ADD VALUE 'EXPERT_REVIEW';
ALTER TYPE "ModerationStatus" ADD VALUE 'APPROVED_FOR_QR';
ALTER TYPE "ModerationStatus" ADD VALUE 'QR_ALLOWED';
ALTER TYPE "ModerationStatus" ADD VALUE 'NEED_MORE_INFO';

-- AlterTable
ALTER TABLE "seller_profiles" ADD COLUMN     "seller_type" TEXT;

-- AlterTable
ALTER TABLE "seller_kyc_cases" ADD COLUMN     "provider_reference" TEXT,
ADD COLUMN     "risk_score" INTEGER;

-- AlterTable
ALTER TABLE "products" ADD COLUMN     "brand" TEXT,
ADD COLUMN     "category" TEXT,
ADD COLUMN     "public_ref" TEXT,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "product_batches" ADD COLUMN     "quantity" INTEGER,
ADD COLUMN     "status" TEXT NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "uses_serials" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "seller_kyc_decisions" (
    "id" TEXT NOT NULL,
    "case_id" TEXT NOT NULL,
    "from_status" "KycStatus",
    "to_status" "KycStatus" NOT NULL,
    "decision" TEXT NOT NULL,
    "reason" TEXT,
    "actor_id" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "seller_kyc_decisions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_documents" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "document_type" TEXT NOT NULL,
    "storage_key" TEXT NOT NULL,
    "checksum" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_images" (
    "id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "storage_key" TEXT NOT NULL,
    "checksum" TEXT,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "product_images_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "moderation_comments" (
    "id" TEXT NOT NULL,
    "case_id" TEXT NOT NULL,
    "author_id" TEXT,
    "body" TEXT NOT NULL,
    "visibility" TEXT NOT NULL DEFAULT 'INTERNAL',
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "moderation_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "qr_batch_requests" (
    "id" TEXT NOT NULL,
    "seller_id" TEXT NOT NULL,
    "product_id" TEXT NOT NULL,
    "sku_id" TEXT NOT NULL,
    "product_batch_id" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "serial_nos" JSONB,
    "status" "QrBatchRequestStatus" NOT NULL DEFAULT 'PENDING_ADMIN_APPROVAL',
    "reasons" JSONB,
    "qr_batch_id" TEXT,
    "requested_by" TEXT,
    "reviewed_by" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "qr_batch_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "seller_kyc_decisions_case_id_idx" ON "seller_kyc_decisions"("case_id");

-- CreateIndex
CREATE INDEX "seller_kyc_decisions_actor_id_idx" ON "seller_kyc_decisions"("actor_id");

-- CreateIndex
CREATE INDEX "product_documents_product_id_idx" ON "product_documents"("product_id");

-- CreateIndex
CREATE INDEX "product_images_product_id_idx" ON "product_images"("product_id");

-- CreateIndex
CREATE INDEX "moderation_comments_case_id_idx" ON "moderation_comments"("case_id");

-- CreateIndex
CREATE INDEX "qr_batch_requests_seller_id_idx" ON "qr_batch_requests"("seller_id");

-- CreateIndex
CREATE INDEX "qr_batch_requests_product_id_idx" ON "qr_batch_requests"("product_id");

-- CreateIndex
CREATE INDEX "qr_batch_requests_product_batch_id_idx" ON "qr_batch_requests"("product_batch_id");

-- CreateIndex
CREATE INDEX "qr_batch_requests_status_idx" ON "qr_batch_requests"("status");

