-- CreateTable
CREATE TABLE "seller_print_layouts" (
    "id" TEXT NOT NULL,
    "seller_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "layout_json" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "seller_print_layouts_pkey" PRIMARY KEY ("id")
);

-- AlterTable
ALTER TABLE "qr_print_jobs" ADD COLUMN "layout_id" TEXT,
ADD COLUMN "layout_snapshot" JSONB,
ADD COLUMN "download_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "downloaded_at" TIMESTAMP(3),
ALTER COLUMN "template_id" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "seller_print_layouts_seller_id_idx" ON "seller_print_layouts"("seller_id");

-- CreateIndex
CREATE INDEX "qr_print_jobs_layout_id_idx" ON "qr_print_jobs"("layout_id");
