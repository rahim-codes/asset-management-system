-- CreateEnum
CREATE TYPE "TransferKind" AS ENUM ('TRANSFER', 'RETURN');

-- CreateEnum
CREATE TYPE "TransferStatus" AS ENUM ('PENDING', 'APPROVED', 'DONE', 'REJECTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "ScrapReason" AS ENUM ('BROKEN', 'TOO_COSTLY', 'OUTDATED', 'LOST', 'OTHER');

-- CreateEnum
CREATE TYPE "ScrapStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');

-- CreateTable
CREATE TABLE "asset_transfers" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "transfer_no" VARCHAR(20) NOT NULL,
    "kind" "TransferKind" NOT NULL DEFAULT 'TRANSFER',
    "status" "TransferStatus" NOT NULL DEFAULT 'PENDING',
    "asset_id" UUID NOT NULL,
    "from_department_id" UUID NOT NULL,
    "from_location_id" UUID,
    "from_employee_id" UUID,
    "to_branch_id" UUID NOT NULL,
    "to_department_id" UUID NOT NULL,
    "to_location_id" UUID,
    "to_employee_id" UUID,
    "to_stock" BOOLEAN NOT NULL DEFAULT false,
    "reason" VARCHAR(300) NOT NULL,
    "requested_by" UUID NOT NULL,
    "decided_by" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "decision_note" VARCHAR(500),
    "received_by" UUID,
    "received_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asset_transfers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_loans" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "loan_no" VARCHAR(20) NOT NULL,
    "asset_id" UUID NOT NULL,
    "ticket_id" UUID,
    "department_id" UUID NOT NULL,
    "employee_id" UUID,
    "return_by" DATE,
    "given_by" UUID NOT NULL,
    "given_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "received_by" UUID,
    "returned_at" TIMESTAMPTZ(3),

    CONSTRAINT "asset_loans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_scraps" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "scrap_no" VARCHAR(20) NOT NULL,
    "status" "ScrapStatus" NOT NULL DEFAULT 'PENDING',
    "asset_id" UUID NOT NULL,
    "reason" "ScrapReason" NOT NULL,
    "note" VARCHAR(500),
    "requested_by" UUID NOT NULL,
    "decided_by" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "decision_note" VARCHAR(500),
    "sale_price" DECIMAL(14,2),
    "buyer" VARCHAR(150),
    "sold_on" DATE,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asset_scraps_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "asset_transfers_company_id_status_idx" ON "asset_transfers"("company_id", "status");

-- CreateIndex
CREATE INDEX "asset_transfers_company_id_asset_id_idx" ON "asset_transfers"("company_id", "asset_id");

-- CreateIndex
CREATE INDEX "asset_transfers_company_id_from_employee_id_idx" ON "asset_transfers"("company_id", "from_employee_id");

-- CreateIndex
CREATE INDEX "asset_transfers_company_id_to_employee_id_idx" ON "asset_transfers"("company_id", "to_employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "asset_transfers_company_id_id_key" ON "asset_transfers"("company_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "asset_transfers_company_id_transfer_no_key" ON "asset_transfers"("company_id", "transfer_no");

-- CreateIndex
CREATE INDEX "asset_loans_company_id_asset_id_idx" ON "asset_loans"("company_id", "asset_id");

-- CreateIndex
CREATE INDEX "asset_loans_company_id_ticket_id_idx" ON "asset_loans"("company_id", "ticket_id");

-- CreateIndex
CREATE INDEX "asset_loans_company_id_employee_id_idx" ON "asset_loans"("company_id", "employee_id");

-- CreateIndex
CREATE UNIQUE INDEX "asset_loans_company_id_id_key" ON "asset_loans"("company_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "asset_loans_company_id_loan_no_key" ON "asset_loans"("company_id", "loan_no");

-- CreateIndex
CREATE INDEX "asset_scraps_company_id_status_idx" ON "asset_scraps"("company_id", "status");

-- CreateIndex
CREATE INDEX "asset_scraps_company_id_asset_id_idx" ON "asset_scraps"("company_id", "asset_id");

-- CreateIndex
CREATE UNIQUE INDEX "asset_scraps_company_id_scrap_no_key" ON "asset_scraps"("company_id", "scrap_no");

-- AddForeignKey
ALTER TABLE "asset_transfers" ADD CONSTRAINT "asset_transfers_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_transfers" ADD CONSTRAINT "asset_transfers_company_id_asset_id_fkey" FOREIGN KEY ("company_id", "asset_id") REFERENCES "assets"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_transfers" ADD CONSTRAINT "asset_transfers_company_id_from_department_id_fkey" FOREIGN KEY ("company_id", "from_department_id") REFERENCES "departments"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_transfers" ADD CONSTRAINT "asset_transfers_company_id_from_location_id_fkey" FOREIGN KEY ("company_id", "from_location_id") REFERENCES "locations"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_transfers" ADD CONSTRAINT "asset_transfers_company_id_from_employee_id_fkey" FOREIGN KEY ("company_id", "from_employee_id") REFERENCES "employees"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_transfers" ADD CONSTRAINT "asset_transfers_company_id_to_branch_id_fkey" FOREIGN KEY ("company_id", "to_branch_id") REFERENCES "branches"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_transfers" ADD CONSTRAINT "asset_transfers_company_id_to_department_id_fkey" FOREIGN KEY ("company_id", "to_department_id") REFERENCES "departments"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_transfers" ADD CONSTRAINT "asset_transfers_company_id_to_location_id_fkey" FOREIGN KEY ("company_id", "to_location_id") REFERENCES "locations"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_transfers" ADD CONSTRAINT "asset_transfers_company_id_to_employee_id_fkey" FOREIGN KEY ("company_id", "to_employee_id") REFERENCES "employees"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_transfers" ADD CONSTRAINT "asset_transfers_company_id_requested_by_fkey" FOREIGN KEY ("company_id", "requested_by") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_transfers" ADD CONSTRAINT "asset_transfers_company_id_decided_by_fkey" FOREIGN KEY ("company_id", "decided_by") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_transfers" ADD CONSTRAINT "asset_transfers_company_id_received_by_fkey" FOREIGN KEY ("company_id", "received_by") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_loans" ADD CONSTRAINT "asset_loans_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_loans" ADD CONSTRAINT "asset_loans_company_id_asset_id_fkey" FOREIGN KEY ("company_id", "asset_id") REFERENCES "assets"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_loans" ADD CONSTRAINT "asset_loans_company_id_ticket_id_fkey" FOREIGN KEY ("company_id", "ticket_id") REFERENCES "tickets"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_loans" ADD CONSTRAINT "asset_loans_company_id_department_id_fkey" FOREIGN KEY ("company_id", "department_id") REFERENCES "departments"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_loans" ADD CONSTRAINT "asset_loans_company_id_employee_id_fkey" FOREIGN KEY ("company_id", "employee_id") REFERENCES "employees"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_loans" ADD CONSTRAINT "asset_loans_company_id_given_by_fkey" FOREIGN KEY ("company_id", "given_by") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_loans" ADD CONSTRAINT "asset_loans_company_id_received_by_fkey" FOREIGN KEY ("company_id", "received_by") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_scraps" ADD CONSTRAINT "asset_scraps_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_scraps" ADD CONSTRAINT "asset_scraps_company_id_asset_id_fkey" FOREIGN KEY ("company_id", "asset_id") REFERENCES "assets"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_scraps" ADD CONSTRAINT "asset_scraps_company_id_requested_by_fkey" FOREIGN KEY ("company_id", "requested_by") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_scraps" ADD CONSTRAINT "asset_scraps_company_id_decided_by_fkey" FOREIGN KEY ("company_id", "decided_by") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;



-- ---------------------------------------------------------------- Written by hand

SELECT enable_tenant_rls(name::regclass)
FROM unnest(ARRAY['asset_transfers','asset_loans','asset_scraps']) AS name;

-- Business records are never deleted.
REVOKE DELETE ON asset_transfers, asset_loans, asset_scraps FROM asset_app;

-- Two people asking at the same moment: the second one gets an error.
CREATE UNIQUE INDEX asset_transfers_one_open_per_asset ON asset_transfers (company_id, asset_id)
  WHERE status IN ('PENDING', 'APPROVED');
CREATE UNIQUE INDEX asset_loans_one_open_per_asset ON asset_loans (company_id, asset_id)
  WHERE returned_at IS NULL;
CREATE UNIQUE INDEX asset_loans_one_open_per_ticket ON asset_loans (company_id, ticket_id)
  WHERE returned_at IS NULL;
CREATE UNIQUE INDEX asset_scraps_one_open_per_asset ON asset_scraps (company_id, asset_id)
  WHERE status IN ('PENDING', 'APPROVED');
