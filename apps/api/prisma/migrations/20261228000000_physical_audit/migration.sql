-- CreateEnum
CREATE TYPE "PhysicalAuditStatus" AS ENUM ('OPEN', 'CLOSED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "AuditResult" AS ENUM ('FOUND', 'WRONG_PLACE', 'MISSING');

-- CreateTable
CREATE TABLE "physical_audits" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "audit_no" VARCHAR(20) NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "status" "PhysicalAuditStatus" NOT NULL DEFAULT 'OPEN',
    "branch_id" UUID,
    "department_id" UUID,
    "location_id" UUID,
    "category_id" UUID,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_by" UUID,
    "closed_at" TIMESTAMPTZ(3),

    CONSTRAINT "physical_audits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "physical_audit_items" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "audit_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "is_expected" BOOLEAN NOT NULL DEFAULT true,
    "department_id" UUID NOT NULL,
    "location_id" UUID,
    "result" "AuditResult",
    "found_department_id" UUID,
    "found_location_id" UUID,
    "gate_pass_no" VARCHAR(20),
    "scanned_by" UUID,
    "scanned_at" TIMESTAMPTZ(3),

    CONSTRAINT "physical_audit_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "physical_audits_company_id_id_key" ON "physical_audits"("company_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "physical_audits_company_id_audit_no_key" ON "physical_audits"("company_id", "audit_no");

-- CreateIndex
CREATE INDEX "physical_audit_items_company_id_audit_id_result_idx" ON "physical_audit_items"("company_id", "audit_id", "result");

-- CreateIndex
CREATE INDEX "physical_audit_items_company_id_asset_id_idx" ON "physical_audit_items"("company_id", "asset_id");

-- CreateIndex
CREATE UNIQUE INDEX "physical_audit_items_audit_id_asset_id_key" ON "physical_audit_items"("audit_id", "asset_id");

-- AddForeignKey
ALTER TABLE "physical_audits" ADD CONSTRAINT "physical_audits_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_audits" ADD CONSTRAINT "physical_audits_company_id_branch_id_fkey" FOREIGN KEY ("company_id", "branch_id") REFERENCES "branches"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_audits" ADD CONSTRAINT "physical_audits_company_id_department_id_fkey" FOREIGN KEY ("company_id", "department_id") REFERENCES "departments"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_audits" ADD CONSTRAINT "physical_audits_company_id_location_id_fkey" FOREIGN KEY ("company_id", "location_id") REFERENCES "locations"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_audits" ADD CONSTRAINT "physical_audits_company_id_category_id_fkey" FOREIGN KEY ("company_id", "category_id") REFERENCES "categories"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_audits" ADD CONSTRAINT "physical_audits_company_id_created_by_fkey" FOREIGN KEY ("company_id", "created_by") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_audits" ADD CONSTRAINT "physical_audits_company_id_closed_by_fkey" FOREIGN KEY ("company_id", "closed_by") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_audit_items" ADD CONSTRAINT "physical_audit_items_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_audit_items" ADD CONSTRAINT "physical_audit_items_company_id_audit_id_fkey" FOREIGN KEY ("company_id", "audit_id") REFERENCES "physical_audits"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_audit_items" ADD CONSTRAINT "physical_audit_items_company_id_asset_id_fkey" FOREIGN KEY ("company_id", "asset_id") REFERENCES "assets"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_audit_items" ADD CONSTRAINT "physical_audit_items_company_id_department_id_fkey" FOREIGN KEY ("company_id", "department_id") REFERENCES "departments"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_audit_items" ADD CONSTRAINT "physical_audit_items_company_id_location_id_fkey" FOREIGN KEY ("company_id", "location_id") REFERENCES "locations"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_audit_items" ADD CONSTRAINT "physical_audit_items_company_id_found_department_id_fkey" FOREIGN KEY ("company_id", "found_department_id") REFERENCES "departments"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_audit_items" ADD CONSTRAINT "physical_audit_items_company_id_found_location_id_fkey" FOREIGN KEY ("company_id", "found_location_id") REFERENCES "locations"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "physical_audit_items" ADD CONSTRAINT "physical_audit_items_company_id_scanned_by_fkey" FOREIGN KEY ("company_id", "scanned_by") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ---------------------------------------------------------------- Written by hand

SELECT enable_tenant_rls('physical_audits'::regclass);
SELECT enable_tenant_rls('physical_audit_items'::regclass);
REVOKE DELETE ON physical_audits, physical_audit_items FROM asset_app;
-- Somebody scanned what was found.
ALTER TABLE physical_audit_items ADD CONSTRAINT physical_audit_items_found_by CHECK (
  result IS NULL OR result = 'MISSING' OR (scanned_by IS NOT NULL AND scanned_at IS NOT NULL)
);

INSERT INTO permissions (id, module, action)
SELECT 'physical_audit.' || a, 'physical_audit', a
FROM unnest(ARRAY['view','add','edit','delete','approve','print','export']) AS a;

-- Companies that exist already get what a new company gets.
INSERT INTO role_permissions (company_id, role_id, permission_id)
SELECT r.company_id, r.id, p.id
FROM roles r
JOIN permissions p ON p.module = 'physical_audit' AND (
  r.key = 'SUPER_ADMIN'
  OR (r.key = 'ASSET_MANAGER' AND p.action IN ('view','add','edit','print','export'))
  OR (r.key = 'DEPARTMENT_HEAD' AND p.action IN ('view','edit'))
);
