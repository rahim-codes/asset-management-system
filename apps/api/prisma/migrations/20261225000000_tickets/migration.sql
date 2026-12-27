-- CreateEnum
CREATE TYPE "TicketStatus" AS ENUM ('OPEN', 'ASSIGNED', 'IN_PROGRESS', 'WAITING_APPROVAL', 'WAITING_PARTS', 'AT_VENDOR', 'RESOLVED', 'CLOSED');

-- CreateEnum
CREATE TYPE "TicketPriority" AS ENUM ('NORMAL', 'URGENT');

-- CreateEnum
CREATE TYPE "TicketEvent" AS ENUM ('OPENED', 'ASSIGNED', 'STARTED', 'APPROVAL_ASKED', 'APPROVED', 'REJECTED', 'WAITING_PARTS', 'AT_VENDOR', 'RESUMED', 'RESOLVED', 'REOPENED', 'CLOSED', 'AUTO_CLOSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "TicketPhotoType" AS ENUM ('PROBLEM', 'BEFORE', 'AFTER');

-- CreateEnum
CREATE TYPE "ApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "tickets" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "ticket_no" VARCHAR(20) NOT NULL,
    "asset_id" UUID NOT NULL,
    "department_id" UUID NOT NULL,
    "problem_type_id" UUID NOT NULL,
    "priority" "TicketPriority" NOT NULL DEFAULT 'NORMAL',
    "description" VARCHAR(1000),
    "raised_by" UUID NOT NULL,
    "assigned_to" UUID,
    "status" "TicketStatus" NOT NULL DEFAULT 'OPEN',
    "due_at" TIMESTAMPTZ(3) NOT NULL,
    "paused_at" TIMESTAMPTZ(3),
    "waiting_minutes" INTEGER NOT NULL DEFAULT 0,
    "waiting_note" VARCHAR(200),
    "waiting_until" DATE,
    "asset_status" "AssetStatus",
    "resolved_at" TIMESTAMPTZ(3),
    "closed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_logs" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "event" "TicketEvent" NOT NULL,
    "user_id" UUID,
    "note" VARCHAR(500),
    "details" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ticket_photos" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "type" "TicketPhotoType" NOT NULL,
    "file_name" VARCHAR(200) NOT NULL,
    "storage_key" VARCHAR(200) NOT NULL,
    "mime_type" VARCHAR(100) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "uploaded_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_photos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_reports" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "report_no" VARCHAR(20) NOT NULL,
    "ticket_id" UUID NOT NULL,
    "technician_id" UUID NOT NULL,
    "diagnosis" VARCHAR(2000),
    "work_done" VARCHAR(2000),
    "labour_cost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "other_cost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "other_cost_note" VARCHAR(100),
    "total_cost" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "started_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "service_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "service_parts" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "service_report_id" UUID NOT NULL,
    "part_id" UUID,
    "description" VARCHAR(150),
    "quantity" DECIMAL(12,2) NOT NULL,
    "unit_price" DECIMAL(14,2) NOT NULL,

    CONSTRAINT "service_parts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "approvals" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "ticket_id" UUID,
    "amount" DECIMAL(14,2) NOT NULL,
    "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "note" VARCHAR(500),
    "reason" VARCHAR(500),
    "requested_by_id" UUID NOT NULL,
    "decided_by_id" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "approvals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tickets_company_id_status_idx" ON "tickets"("company_id", "status");

-- CreateIndex
CREATE INDEX "tickets_company_id_asset_id_idx" ON "tickets"("company_id", "asset_id");

-- CreateIndex
CREATE INDEX "tickets_company_id_assigned_to_idx" ON "tickets"("company_id", "assigned_to");

-- CreateIndex
CREATE INDEX "tickets_company_id_raised_by_idx" ON "tickets"("company_id", "raised_by");

-- CreateIndex
CREATE INDEX "tickets_company_id_department_id_idx" ON "tickets"("company_id", "department_id");

-- CreateIndex
CREATE UNIQUE INDEX "tickets_company_id_id_key" ON "tickets"("company_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "tickets_company_id_ticket_no_key" ON "tickets"("company_id", "ticket_no");

-- CreateIndex
CREATE INDEX "ticket_logs_company_id_ticket_id_idx" ON "ticket_logs"("company_id", "ticket_id");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_photos_storage_key_key" ON "ticket_photos"("storage_key");

-- CreateIndex
CREATE INDEX "ticket_photos_company_id_ticket_id_idx" ON "ticket_photos"("company_id", "ticket_id");

-- CreateIndex
CREATE INDEX "service_reports_company_id_finished_at_idx" ON "service_reports"("company_id", "finished_at");

-- CreateIndex
CREATE UNIQUE INDEX "service_reports_company_id_id_key" ON "service_reports"("company_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "service_reports_company_id_ticket_id_key" ON "service_reports"("company_id", "ticket_id");

-- CreateIndex
CREATE UNIQUE INDEX "service_reports_company_id_report_no_key" ON "service_reports"("company_id", "report_no");

-- CreateIndex
CREATE INDEX "service_parts_company_id_service_report_id_idx" ON "service_parts"("company_id", "service_report_id");

-- CreateIndex
CREATE INDEX "service_parts_company_id_part_id_idx" ON "service_parts"("company_id", "part_id");

-- CreateIndex
CREATE INDEX "approvals_company_id_ticket_id_idx" ON "approvals"("company_id", "ticket_id");

-- CreateIndex
CREATE INDEX "approvals_company_id_status_idx" ON "approvals"("company_id", "status");

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_company_id_asset_id_fkey" FOREIGN KEY ("company_id", "asset_id") REFERENCES "assets"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_company_id_department_id_fkey" FOREIGN KEY ("company_id", "department_id") REFERENCES "departments"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_company_id_problem_type_id_fkey" FOREIGN KEY ("company_id", "problem_type_id") REFERENCES "problem_types"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_company_id_raised_by_fkey" FOREIGN KEY ("company_id", "raised_by") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_company_id_assigned_to_fkey" FOREIGN KEY ("company_id", "assigned_to") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_logs" ADD CONSTRAINT "ticket_logs_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_logs" ADD CONSTRAINT "ticket_logs_company_id_ticket_id_fkey" FOREIGN KEY ("company_id", "ticket_id") REFERENCES "tickets"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_logs" ADD CONSTRAINT "ticket_logs_company_id_user_id_fkey" FOREIGN KEY ("company_id", "user_id") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_photos" ADD CONSTRAINT "ticket_photos_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ticket_photos" ADD CONSTRAINT "ticket_photos_company_id_ticket_id_fkey" FOREIGN KEY ("company_id", "ticket_id") REFERENCES "tickets"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_reports" ADD CONSTRAINT "service_reports_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_reports" ADD CONSTRAINT "service_reports_company_id_ticket_id_fkey" FOREIGN KEY ("company_id", "ticket_id") REFERENCES "tickets"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_reports" ADD CONSTRAINT "service_reports_company_id_technician_id_fkey" FOREIGN KEY ("company_id", "technician_id") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_parts" ADD CONSTRAINT "service_parts_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_parts" ADD CONSTRAINT "service_parts_company_id_service_report_id_fkey" FOREIGN KEY ("company_id", "service_report_id") REFERENCES "service_reports"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "service_parts" ADD CONSTRAINT "service_parts_company_id_part_id_fkey" FOREIGN KEY ("company_id", "part_id") REFERENCES "parts"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approvals" ADD CONSTRAINT "approvals_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approvals" ADD CONSTRAINT "approvals_company_id_ticket_id_fkey" FOREIGN KEY ("company_id", "ticket_id") REFERENCES "tickets"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approvals" ADD CONSTRAINT "approvals_company_id_requested_by_id_fkey" FOREIGN KEY ("company_id", "requested_by_id") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "approvals" ADD CONSTRAINT "approvals_company_id_decided_by_id_fkey" FOREIGN KEY ("company_id", "decided_by_id") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ---------------------------------------------------------------- Written by hand

SELECT enable_tenant_rls(name::regclass)
FROM unnest(ARRAY['tickets','ticket_logs','ticket_photos','service_reports','service_parts','approvals']) AS name;

-- History and business records are never deleted.
REVOKE UPDATE, DELETE ON ticket_logs FROM asset_app;
REVOKE DELETE ON tickets, service_reports, approvals FROM asset_app;

ALTER TABLE service_parts
  ADD CONSTRAINT service_parts_named CHECK (part_id IS NOT NULL OR description IS NOT NULL),
  ADD CONSTRAINT service_parts_amounts CHECK (quantity > 0 AND unit_price >= 0);
ALTER TABLE service_reports
  ADD CONSTRAINT service_reports_costs CHECK (labour_cost >= 0 AND other_cost >= 0 AND total_cost >= 0);
-- SRS section 6, rule 7: nobody approves their own request.
ALTER TABLE approvals
  ADD CONSTRAINT approvals_not_by_requester CHECK (decided_by_id <> requested_by_id);
-- Two people pressing the button at once can not leave two requests open.
CREATE UNIQUE INDEX approvals_one_pending_per_ticket ON approvals (company_id, ticket_id) WHERE status = 'PENDING';
