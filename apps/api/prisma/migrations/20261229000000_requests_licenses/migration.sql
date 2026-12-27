-- CreateEnum
CREATE TYPE "RequisitionKind" AS ENUM ('PERMANENT', 'LOAN');

-- CreateEnum
CREATE TYPE "RequisitionStatus" AS ENUM ('PENDING', 'APPROVED', 'DONE', 'REJECTED', 'CANCELLED');

-- AlterTable
ALTER TABLE "asset_loans" ADD COLUMN     "requisition_item_id" UUID;

-- AlterTable
ALTER TABLE "asset_transfers" ADD COLUMN     "requisition_item_id" UUID;

-- CreateTable
CREATE TABLE "requisitions" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "requisition_no" VARCHAR(20) NOT NULL,
    "kind" "RequisitionKind" NOT NULL,
    "status" "RequisitionStatus" NOT NULL DEFAULT 'PENDING',
    "department_id" UUID NOT NULL,
    "employee_id" UUID,
    "reason" VARCHAR(300) NOT NULL,
    "return_by" DATE,
    "requested_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_by" UUID,
    "decided_at" TIMESTAMPTZ(3),
    "decision_note" VARCHAR(500),
    "finish_note" VARCHAR(300),

    CONSTRAINT "requisitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "requisition_items" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "requisition_id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,

    CONSTRAINT "requisition_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "software_licenses" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "supplier_id" UUID,
    "seats" INTEGER NOT NULL,
    "purchased_on" DATE,
    "expires_on" DATE,
    "cost" DECIMAL(14,2),
    "license_key" TEXT,
    "note" VARCHAR(500),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "software_licenses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "license_assignments" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "license_id" UUID NOT NULL,
    "employee_id" UUID,
    "asset_id" UUID,
    "given_by" UUID NOT NULL,
    "given_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMPTZ(3),

    CONSTRAINT "license_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "requisitions_company_id_status_idx" ON "requisitions"("company_id", "status");

-- CreateIndex
CREATE INDEX "requisitions_company_id_requested_by_idx" ON "requisitions"("company_id", "requested_by");

-- CreateIndex
CREATE UNIQUE INDEX "requisitions_company_id_id_key" ON "requisitions"("company_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "requisitions_company_id_requisition_no_key" ON "requisitions"("company_id", "requisition_no");

-- CreateIndex
CREATE UNIQUE INDEX "requisition_items_company_id_id_key" ON "requisition_items"("company_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "requisition_items_requisition_id_category_id_key" ON "requisition_items"("requisition_id", "category_id");

-- CreateIndex
CREATE INDEX "software_licenses_company_id_expires_on_idx" ON "software_licenses"("company_id", "expires_on");

-- CreateIndex
CREATE UNIQUE INDEX "software_licenses_company_id_id_key" ON "software_licenses"("company_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "software_licenses_company_id_name_key" ON "software_licenses"("company_id", "name");

-- CreateIndex
CREATE INDEX "license_assignments_company_id_license_id_ended_at_idx" ON "license_assignments"("company_id", "license_id", "ended_at");

-- CreateIndex
CREATE INDEX "license_assignments_company_id_employee_id_idx" ON "license_assignments"("company_id", "employee_id");

-- CreateIndex
CREATE INDEX "license_assignments_company_id_asset_id_idx" ON "license_assignments"("company_id", "asset_id");

-- CreateIndex
CREATE INDEX "asset_loans_company_id_requisition_item_id_idx" ON "asset_loans"("company_id", "requisition_item_id");

-- CreateIndex
CREATE INDEX "asset_transfers_company_id_requisition_item_id_idx" ON "asset_transfers"("company_id", "requisition_item_id");

-- AddForeignKey
ALTER TABLE "asset_transfers" ADD CONSTRAINT "asset_transfers_company_id_requisition_item_id_fkey" FOREIGN KEY ("company_id", "requisition_item_id") REFERENCES "requisition_items"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_loans" ADD CONSTRAINT "asset_loans_company_id_requisition_item_id_fkey" FOREIGN KEY ("company_id", "requisition_item_id") REFERENCES "requisition_items"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requisitions" ADD CONSTRAINT "requisitions_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requisitions" ADD CONSTRAINT "requisitions_company_id_department_id_fkey" FOREIGN KEY ("company_id", "department_id") REFERENCES "departments"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requisitions" ADD CONSTRAINT "requisitions_company_id_employee_id_fkey" FOREIGN KEY ("company_id", "employee_id") REFERENCES "employees"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requisitions" ADD CONSTRAINT "requisitions_company_id_requested_by_fkey" FOREIGN KEY ("company_id", "requested_by") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requisitions" ADD CONSTRAINT "requisitions_company_id_decided_by_fkey" FOREIGN KEY ("company_id", "decided_by") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requisition_items" ADD CONSTRAINT "requisition_items_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requisition_items" ADD CONSTRAINT "requisition_items_company_id_requisition_id_fkey" FOREIGN KEY ("company_id", "requisition_id") REFERENCES "requisitions"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "requisition_items" ADD CONSTRAINT "requisition_items_company_id_category_id_fkey" FOREIGN KEY ("company_id", "category_id") REFERENCES "categories"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "software_licenses" ADD CONSTRAINT "software_licenses_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "software_licenses" ADD CONSTRAINT "software_licenses_company_id_supplier_id_fkey" FOREIGN KEY ("company_id", "supplier_id") REFERENCES "suppliers"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "license_assignments" ADD CONSTRAINT "license_assignments_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "license_assignments" ADD CONSTRAINT "license_assignments_company_id_license_id_fkey" FOREIGN KEY ("company_id", "license_id") REFERENCES "software_licenses"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "license_assignments" ADD CONSTRAINT "license_assignments_company_id_employee_id_fkey" FOREIGN KEY ("company_id", "employee_id") REFERENCES "employees"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "license_assignments" ADD CONSTRAINT "license_assignments_company_id_asset_id_fkey" FOREIGN KEY ("company_id", "asset_id") REFERENCES "assets"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "license_assignments" ADD CONSTRAINT "license_assignments_company_id_given_by_fkey" FOREIGN KEY ("company_id", "given_by") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ---------------------------------------------------------------- Written by hand

SELECT enable_tenant_rls('requisitions'::regclass);
SELECT enable_tenant_rls('requisition_items'::regclass);
SELECT enable_tenant_rls('software_licenses'::regclass);
SELECT enable_tenant_rls('license_assignments'::regclass);
REVOKE DELETE ON requisitions, requisition_items, software_licenses, license_assignments FROM asset_app;
ALTER TABLE requisitions ADD CONSTRAINT requisitions_loan_has_end CHECK (kind = 'PERMANENT' OR return_by IS NOT NULL);
ALTER TABLE requisition_items ADD CONSTRAINT requisition_items_quantity CHECK (quantity > 0);
ALTER TABLE software_licenses ADD CONSTRAINT software_licenses_seats CHECK (seats > 0);
ALTER TABLE license_assignments ADD CONSTRAINT license_assignments_user CHECK (employee_id IS NOT NULL OR asset_id IS NOT NULL);

INSERT INTO permissions (id, module, action)
SELECT m || '.' || a, m, a
FROM unnest(ARRAY['requisition','licenses']) AS m,
     unnest(ARRAY['view','add','edit','delete','approve','print','export']) AS a;

-- Companies that exist already get what a new company gets.
INSERT INTO role_permissions (company_id, role_id, permission_id)
SELECT r.company_id, r.id, p.id
FROM roles r
JOIN permissions p ON (p.module = 'requisition' AND (
  r.key = 'SUPER_ADMIN'
  OR (r.key = 'ASSET_MANAGER' AND p.action IN ('view','add','edit','approve','print','export'))
  OR (r.key = 'DEPARTMENT_HEAD' AND p.action IN ('view','add','approve'))
  OR (r.key = 'STORE' AND p.action IN ('view','add','edit','print'))
  OR (r.key IN ('TECHNICIAN','GENERAL_USER') AND p.action IN ('view','add'))
)) OR (p.module = 'licenses' AND (
  r.key = 'SUPER_ADMIN'
  OR (r.key = 'ASSET_MANAGER' AND p.action IN ('view','add','edit','print','export'))
));
