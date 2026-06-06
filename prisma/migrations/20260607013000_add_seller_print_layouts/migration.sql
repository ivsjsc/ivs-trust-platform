-- AlterTable
ALTER TABLE "qr_print_jobs" ADD COLUMN "layout_id" VARCHAR;

-- CreateTable
CREATE TABLE "seller_print_layouts" (
    "id" VARCHAR NOT NULL,
    "seller_id" VARCHAR NOT NULL,
    "name" VARCHAR NOT NULL,
    "preset" VARCHAR NOT NULL,
    "orientation" VARCHAR NOT NULL DEFAULT 'portrait',
    "page_width_mm" DECIMAL(8,2),
    "page_height_mm" DECIMAL(8,2),
    "label_width_mm" DECIMAL(8,2),
    "label_height_mm" DECIMAL(8,2),
    "rows" INTEGER NOT NULL DEFAULT 5,
    "columns" INTEGER NOT NULL DEFAULT 2,
    "margin_top_mm" DECIMAL(8,2) NOT NULL DEFAULT 10,
    "margin_right_mm" DECIMAL(8,2) NOT NULL DEFAULT 10,
    "margin_bottom_mm" DECIMAL(8,2) NOT NULL DEFAULT 10,
    "margin_left_mm" DECIMAL(8,2) NOT NULL DEFAULT 10,
    "gap_horizontal_mm" DECIMAL(8,2) NOT NULL DEFAULT 5,
    "gap_vertical_mm" DECIMAL(8,2) NOT NULL DEFAULT 5,
    "show_qr_code" BOOLEAN NOT NULL DEFAULT true,
    "show_product_name" BOOLEAN NOT NULL DEFAULT true,
    "show_sku" BOOLEAN NOT NULL DEFAULT false,
    "show_serial_code" BOOLEAN NOT NULL DEFAULT true,
    "show_seller_name" BOOLEAN NOT NULL DEFAULT false,
    "show_batch_code" BOOLEAN NOT NULL DEFAULT false,
    "show_branding" BOOLEAN NOT NULL DEFAULT true,
    "show_scan_text" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP NOT NULL,

    CONSTRAINT "seller_print_layouts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "seller_print_layouts_seller_id_idx" ON "seller_print_layouts"("seller_id");

-- CreateIndex
CREATE INDEX "seller_print_layouts_preset_idx" ON "seller_print_layouts"("preset");

-- CreateIndex
CREATE INDEX "qr_print_jobs_layout_id_idx" ON "qr_print_jobs"("layout_id");
