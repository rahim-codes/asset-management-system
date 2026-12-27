-- CreateEnum
CREATE TYPE "StockMoveType" AS ENUM ('IN', 'OUT', 'SERVICE');

-- AlterTable
ALTER TABLE "service_reports" ADD COLUMN     "vendor_cost" DECIMAL(14,2) NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "parts_stock" (
    "company_id" UUID NOT NULL,
    "part_id" UUID NOT NULL,
    "quantity" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "parts_stock_pkey" PRIMARY KEY ("company_id","part_id")
);

-- CreateTable
CREATE TABLE "stock_transactions" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "part_id" UUID NOT NULL,
    "type" "StockMoveType" NOT NULL,
    "quantity" DECIMAL(12,2) NOT NULL,
    "unit_price" DECIMAL(14,2),
    "supplier_id" UUID,
    "service_report_id" UUID,
    "note" VARCHAR(200),
    "user_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stock_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gate_passes" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "gate_pass_no" VARCHAR(20) NOT NULL,
    "asset_id" UUID NOT NULL,
    "supplier_id" UUID NOT NULL,
    "item_note" VARCHAR(150),
    "reason" VARCHAR(200) NOT NULL,
    "carried_by" VARCHAR(100) NOT NULL,
    "return_by" DATE NOT NULL,
    "out_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "returned_at" TIMESTAMPTZ(3),
    "created_by" UUID NOT NULL,

    CONSTRAINT "gate_passes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vendor_repairs" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,
    "gate_pass_id" UUID NOT NULL,
    "vendor_id" UUID NOT NULL,
    "quoted_cost" DECIMAL(14,2),
    "cost" DECIMAL(14,2),

    CONSTRAINT "vendor_repairs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "stock_transactions_company_id_created_at_idx" ON "stock_transactions"("company_id", "created_at");

-- CreateIndex
CREATE INDEX "stock_transactions_company_id_part_id_created_at_idx" ON "stock_transactions"("company_id", "part_id", "created_at");

-- CreateIndex
CREATE INDEX "stock_transactions_company_id_service_report_id_idx" ON "stock_transactions"("company_id", "service_report_id");

-- CreateIndex
CREATE INDEX "gate_passes_company_id_returned_at_return_by_idx" ON "gate_passes"("company_id", "returned_at", "return_by");

-- CreateIndex
CREATE INDEX "gate_passes_company_id_asset_id_idx" ON "gate_passes"("company_id", "asset_id");

-- CreateIndex
CREATE UNIQUE INDEX "gate_passes_company_id_id_key" ON "gate_passes"("company_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "gate_passes_company_id_gate_pass_no_key" ON "gate_passes"("company_id", "gate_pass_no");

-- CreateIndex
CREATE INDEX "vendor_repairs_company_id_ticket_id_idx" ON "vendor_repairs"("company_id", "ticket_id");

-- CreateIndex
CREATE INDEX "vendor_repairs_company_id_vendor_id_idx" ON "vendor_repairs"("company_id", "vendor_id");

-- CreateIndex
CREATE UNIQUE INDEX "vendor_repairs_company_id_gate_pass_id_key" ON "vendor_repairs"("company_id", "gate_pass_id");

-- AddForeignKey
ALTER TABLE "parts_stock" ADD CONSTRAINT "parts_stock_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parts_stock" ADD CONSTRAINT "parts_stock_company_id_part_id_fkey" FOREIGN KEY ("company_id", "part_id") REFERENCES "parts"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transactions" ADD CONSTRAINT "stock_transactions_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transactions" ADD CONSTRAINT "stock_transactions_company_id_part_id_fkey" FOREIGN KEY ("company_id", "part_id") REFERENCES "parts"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transactions" ADD CONSTRAINT "stock_transactions_company_id_supplier_id_fkey" FOREIGN KEY ("company_id", "supplier_id") REFERENCES "suppliers"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transactions" ADD CONSTRAINT "stock_transactions_company_id_service_report_id_fkey" FOREIGN KEY ("company_id", "service_report_id") REFERENCES "service_reports"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stock_transactions" ADD CONSTRAINT "stock_transactions_company_id_user_id_fkey" FOREIGN KEY ("company_id", "user_id") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gate_passes" ADD CONSTRAINT "gate_passes_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gate_passes" ADD CONSTRAINT "gate_passes_company_id_asset_id_fkey" FOREIGN KEY ("company_id", "asset_id") REFERENCES "assets"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gate_passes" ADD CONSTRAINT "gate_passes_company_id_supplier_id_fkey" FOREIGN KEY ("company_id", "supplier_id") REFERENCES "suppliers"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gate_passes" ADD CONSTRAINT "gate_passes_company_id_created_by_fkey" FOREIGN KEY ("company_id", "created_by") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_repairs" ADD CONSTRAINT "vendor_repairs_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_repairs" ADD CONSTRAINT "vendor_repairs_company_id_ticket_id_fkey" FOREIGN KEY ("company_id", "ticket_id") REFERENCES "tickets"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_repairs" ADD CONSTRAINT "vendor_repairs_company_id_gate_pass_id_fkey" FOREIGN KEY ("company_id", "gate_pass_id") REFERENCES "gate_passes"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vendor_repairs" ADD CONSTRAINT "vendor_repairs_company_id_vendor_id_fkey" FOREIGN KEY ("company_id", "vendor_id") REFERENCES "suppliers"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ---------------------------------------------------------------- Written by hand

SELECT enable_tenant_rls(name::regclass)
FROM unnest(ARRAY['parts_stock','stock_transactions','gate_passes','vendor_repairs']) AS name;

-- History and business records are never deleted.
REVOKE UPDATE, DELETE ON stock_transactions FROM asset_app;
REVOKE DELETE ON parts_stock, gate_passes, vendor_repairs FROM asset_app;

-- Two people taking the last part at once: the second one gets an error, never a stock below zero.
ALTER TABLE parts_stock ADD CONSTRAINT parts_stock_not_negative CHECK (quantity >= 0);
ALTER TABLE stock_transactions ADD CONSTRAINT stock_transactions_quantity CHECK (quantity <> 0);
-- An asset can not be outside twice at the same time.
CREATE UNIQUE INDEX gate_passes_one_open_per_asset ON gate_passes (company_id, asset_id) WHERE returned_at IS NULL;
