-- CreateEnum
CREATE TYPE "PrintJobStatus" AS ENUM (
    'DRAFT',
    'SUBMITTED',
    'APPROVED',
    'EXPORTING',
    'EXPORTED',
    'PRINTING',
    'PRINTED',
    'ACTIVATION_PENDING',
    'ACTIVATED',
    'FAILED',
    'CANCELLED',
    'VOIDED'
);

-- CreateEnum
CREATE TYPE "PrinterDeviceStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'MAINTENANCE', 'REVOKED');

-- CreateEnum
CREATE TYPE "PrintExportFormat" AS ENUM ('CSV', 'JSON', 'PDF_MANIFEST', 'PNG_ZIP', 'SVG_ZIP');

-- CreateTable
CREATE TABLE "print_templates" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "width_mm" DECIMAL(8,2) NOT NULL,
    "height_mm" DECIMAL(8,2) NOT NULL,
    "dpi" INTEGER NOT NULL,
    "format" "PrintExportFormat" NOT NULL DEFAULT 'PDF_MANIFEST',
    "layout_json" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "print_templates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "print_templates_code_key" ON "print_templates"("code");

-- CreateTable
CREATE TABLE "printer_devices" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "provider" TEXT,
    "model" TEXT,
    "status" "PrinterDeviceStatus" NOT NULL DEFAULT 'ACTIVE',
    "location" TEXT,
    "metadata_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "printer_devices_pkey" PRIMARY KEY ("id")
);

-- Seed a migration-only fallback so legacy qr_print_jobs rows can satisfy the new template_id requirement.
INSERT INTO "print_templates" (
    "id",
    "code",
    "name",
    "description",
    "width_mm",
    "height_mm",
    "dpi",
    "format",
    "layout_json",
    "status",
    "created_at",
    "updated_at"
) VALUES (
    'phase3_default_print_template',
    'phase3-default',
    'Phase 3 Default Print Template',
    'Fallback template for legacy print jobs created before Phase 3.',
    50.00,
    30.00,
    300,
    'PDF_MANIFEST',
    '{}'::jsonb,
    'ACTIVE',
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
) ON CONFLICT ("code") DO NOTHING;

-- Alter existing qr_print_jobs into the official Phase 3 PrintJob shape.
ALTER TABLE "qr_print_jobs" ADD COLUMN "job_code" TEXT;
ALTER TABLE "qr_print_jobs" ADD COLUMN "product_id" TEXT;
ALTER TABLE "qr_print_jobs" ADD COLUMN "seller_id" TEXT;
ALTER TABLE "qr_print_jobs" ADD COLUMN "template_id" TEXT;
ALTER TABLE "qr_print_jobs" ADD COLUMN "printer_device_id" TEXT;
ALTER TABLE "qr_print_jobs" ADD COLUMN "quantity" INTEGER;
ALTER TABLE "qr_print_jobs" ADD COLUMN "approved_by" TEXT;
ALTER TABLE "qr_print_jobs" ADD COLUMN "approved_at" TIMESTAMP(3);
ALTER TABLE "qr_print_jobs" ADD COLUMN "exported_at" TIMESTAMP(3);
ALTER TABLE "qr_print_jobs" ADD COLUMN "printed_at" TIMESTAMP(3);
ALTER TABLE "qr_print_jobs" ADD COLUMN "activated_at" TIMESTAMP(3);
ALTER TABLE "qr_print_jobs" ADD COLUMN "cancelled_at" TIMESTAMP(3);
ALTER TABLE "qr_print_jobs" ADD COLUMN "failure_reason" TEXT;

ALTER TABLE "qr_print_jobs" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "qr_print_jobs"
ALTER COLUMN "status" TYPE "PrintJobStatus"
USING (
    CASE "status"::text
        WHEN 'CREATED' THEN 'DRAFT'
        WHEN 'PENDING_PRINT' THEN 'EXPORTED'
        WHEN 'PRINTING' THEN 'PRINTING'
        WHEN 'PRINTED' THEN 'PRINTED'
        WHEN 'PARTIALLY_PRINTED' THEN 'FAILED'
        WHEN 'FAILED' THEN 'FAILED'
        WHEN 'VOIDED' THEN 'VOIDED'
        ELSE 'DRAFT'
    END
)::"PrintJobStatus";
ALTER TABLE "qr_print_jobs" ALTER COLUMN "status" SET DEFAULT 'DRAFT';

UPDATE "qr_print_jobs"
SET "job_code" = 'pj_' || replace("id", '-', '')
WHERE "job_code" IS NULL;

UPDATE "qr_print_jobs" AS pj
SET
    "product_id" = qb."product_id",
    "seller_id" = qb."seller_id",
    "quantity" = qb."quantity"
FROM "qr_batches" AS qb
WHERE pj."qr_batch_id" = qb."id";

UPDATE "qr_print_jobs"
SET
    "product_id" = COALESCE("product_id", 'unknown:legacy'),
    "seller_id" = COALESCE("seller_id", 'unknown:legacy'),
    "template_id" = COALESCE("template_id", 'phase3_default_print_template'),
    "quantity" = COALESCE("quantity", 0),
    "requested_by" = COALESCE("requested_by", 'system:migration');

ALTER TABLE "qr_print_jobs" ALTER COLUMN "job_code" SET NOT NULL;
ALTER TABLE "qr_print_jobs" ALTER COLUMN "product_id" SET NOT NULL;
ALTER TABLE "qr_print_jobs" ALTER COLUMN "seller_id" SET NOT NULL;
ALTER TABLE "qr_print_jobs" ALTER COLUMN "template_id" SET NOT NULL;
ALTER TABLE "qr_print_jobs" ALTER COLUMN "quantity" SET NOT NULL;
ALTER TABLE "qr_print_jobs" ALTER COLUMN "requested_by" SET NOT NULL;

-- CreateTable
CREATE TABLE "print_job_items" (
    "id" TEXT NOT NULL,
    "print_job_id" TEXT NOT NULL,
    "qr_code_id" TEXT NOT NULL,
    "public_code" TEXT NOT NULL,
    "serial_no" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "printed_at" TIMESTAMP(3),
    "metadata_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "print_job_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "print_export_files" (
    "id" TEXT NOT NULL,
    "print_job_id" TEXT NOT NULL,
    "format" "PrintExportFormat" NOT NULL,
    "storage_key" TEXT NOT NULL,
    "checksum" TEXT NOT NULL,
    "file_size" INTEGER NOT NULL,
    "generated_at" TIMESTAMP(3) NOT NULL,
    "generated_by" TEXT NOT NULL,
    "metadata_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "print_export_files_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "print_templates_status_idx" ON "print_templates"("status");

-- CreateIndex
CREATE UNIQUE INDEX "printer_devices_code_key" ON "printer_devices"("code");

-- CreateIndex
CREATE INDEX "printer_devices_status_idx" ON "printer_devices"("status");

-- CreateIndex
CREATE UNIQUE INDEX "qr_print_jobs_job_code_key" ON "qr_print_jobs"("job_code");

-- CreateIndex
CREATE INDEX "qr_print_jobs_product_id_idx" ON "qr_print_jobs"("product_id");

-- CreateIndex
CREATE INDEX "qr_print_jobs_seller_id_idx" ON "qr_print_jobs"("seller_id");

-- CreateIndex
CREATE INDEX "qr_print_jobs_template_id_idx" ON "qr_print_jobs"("template_id");

-- CreateIndex
CREATE INDEX "qr_print_jobs_printer_device_id_idx" ON "qr_print_jobs"("printer_device_id");

-- CreateIndex
CREATE INDEX "print_job_items_print_job_id_idx" ON "print_job_items"("print_job_id");

-- CreateIndex
CREATE INDEX "print_job_items_qr_code_id_idx" ON "print_job_items"("qr_code_id");

-- CreateIndex
CREATE INDEX "print_job_items_public_code_idx" ON "print_job_items"("public_code");

-- CreateIndex
CREATE INDEX "print_job_items_status_idx" ON "print_job_items"("status");

-- CreateIndex
CREATE UNIQUE INDEX "print_job_items_print_job_id_qr_code_id_key" ON "print_job_items"("print_job_id", "qr_code_id");

-- CreateIndex
CREATE INDEX "print_export_files_print_job_id_idx" ON "print_export_files"("print_job_id");

-- CreateIndex
CREATE INDEX "print_export_files_format_idx" ON "print_export_files"("format");

-- CreateIndex
CREATE INDEX "print_export_files_generated_at_idx" ON "print_export_files"("generated_at");
