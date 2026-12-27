-- CreateEnum
CREATE TYPE "IntervalUnit" AS ENUM ('DAY', 'WEEK', 'MONTH');

-- AlterTable
ALTER TABLE "assets" ADD COLUMN     "amc_end" DATE,
ADD COLUMN     "amc_supplier_id" UUID;

-- AlterTable
ALTER TABLE "categories" ADD COLUMN     "depreciation_rate" DECIMAL(5,2);

-- AlterTable
ALTER TABLE "problem_types" ADD COLUMN     "is_service" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "tickets" ADD COLUMN     "schedule_id" UUID;

-- CreateTable
CREATE TABLE "maintenance_schedules" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "asset_id" UUID NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "instructions" VARCHAR(500),
    "every" INTEGER NOT NULL,
    "unit" "IntervalUnit" NOT NULL,
    "start_on" DATE NOT NULL,
    "next_on" DATE NOT NULL,
    "technician_id" UUID,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "maintenance_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "maintenance_schedules_company_id_asset_id_idx" ON "maintenance_schedules"("company_id", "asset_id");

-- CreateIndex
CREATE INDEX "maintenance_schedules_company_id_is_active_next_on_idx" ON "maintenance_schedules"("company_id", "is_active", "next_on");

-- CreateIndex
CREATE UNIQUE INDEX "maintenance_schedules_company_id_id_key" ON "maintenance_schedules"("company_id", "id");

-- CreateIndex
CREATE INDEX "tickets_company_id_schedule_id_idx" ON "tickets"("company_id", "schedule_id");

-- AddForeignKey
ALTER TABLE "assets" ADD CONSTRAINT "assets_company_id_amc_supplier_id_fkey" FOREIGN KEY ("company_id", "amc_supplier_id") REFERENCES "suppliers"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_company_id_schedule_id_fkey" FOREIGN KEY ("company_id", "schedule_id") REFERENCES "maintenance_schedules"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_schedules" ADD CONSTRAINT "maintenance_schedules_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_schedules" ADD CONSTRAINT "maintenance_schedules_company_id_asset_id_fkey" FOREIGN KEY ("company_id", "asset_id") REFERENCES "assets"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_schedules" ADD CONSTRAINT "maintenance_schedules_company_id_technician_id_fkey" FOREIGN KEY ("company_id", "technician_id") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "maintenance_schedules" ADD CONSTRAINT "maintenance_schedules_company_id_created_by_fkey" FOREIGN KEY ("company_id", "created_by") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;



-- ---------------------------------------------------------------- Written by hand

SELECT enable_tenant_rls('maintenance_schedules'::regclass);
REVOKE DELETE ON maintenance_schedules FROM asset_app;
ALTER TABLE maintenance_schedules ADD CONSTRAINT maintenance_schedules_every_positive CHECK (every > 0);
ALTER TABLE categories ADD CONSTRAINT categories_depreciation_rate CHECK (depreciation_rate > 0 AND depreciation_rate <= 100);
-- One kind of problem for planned work.
CREATE UNIQUE INDEX problem_types_one_service ON problem_types (company_id) WHERE is_service;

INSERT INTO permissions (id, module, action)
SELECT 'maintenance.' || a, 'maintenance', a
FROM unnest(ARRAY['view','add','edit','delete','approve','print','export']) AS a;

-- Companies that exist already get what a new company gets.
INSERT INTO role_permissions (company_id, role_id, permission_id)
SELECT r.company_id, r.id, p.id
FROM roles r
JOIN permissions p ON p.module = 'maintenance' AND (
  r.key = 'SUPER_ADMIN'
  OR (r.key = 'ASSET_MANAGER' AND p.action IN ('view','add','edit','print','export'))
  OR (r.key = 'DEPARTMENT_HEAD' AND p.action = 'view')
);
