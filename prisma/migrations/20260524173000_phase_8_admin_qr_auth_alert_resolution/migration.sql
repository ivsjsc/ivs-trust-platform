-- CreateEnum
CREATE TYPE "ScanRiskEventStatus" AS ENUM ('OPEN', 'RESOLVED', 'DISMISSED');

-- AlterTable: add firebase_uid to users
ALTER TABLE "users" ADD COLUMN "firebase_uid" TEXT;

-- CreateIndex: unique index on firebase_uid
CREATE UNIQUE INDEX "users_firebase_uid_key" ON "users"("firebase_uid");

-- AlterTable: add resolution fields to scan_risk_events
ALTER TABLE "scan_risk_events" ADD COLUMN "status" "ScanRiskEventStatus" NOT NULL DEFAULT 'OPEN';
ALTER TABLE "scan_risk_events" ADD COLUMN "resolved_at" TIMESTAMP(3);
ALTER TABLE "scan_risk_events" ADD COLUMN "resolved_by_id" TEXT;
ALTER TABLE "scan_risk_events" ADD COLUMN "resolution_note" TEXT;

-- CreateIndex: index on scan_risk_events status
CREATE INDEX "scan_risk_events_status_idx" ON "scan_risk_events"("status");
