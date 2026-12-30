-- AlterEnum
ALTER TYPE "NotificationChannel" ADD VALUE 'APP';

-- AlterTable
ALTER TABLE "notifications" ADD COLUMN     "read_at" TIMESTAMPTZ(3);

-- AlterTable
ALTER TABLE "ticket_photos" ADD COLUMN     "client_key" UUID;

-- AlterTable
ALTER TABLE "tickets" ADD COLUMN     "client_key" UUID;

-- CreateTable
CREATE TABLE "mobile_devices" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "push_token" VARCHAR(200) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "mobile_devices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "mobile_devices_company_id_user_id_idx" ON "mobile_devices"("company_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "mobile_devices_company_id_push_token_key" ON "mobile_devices"("company_id", "push_token");

-- CreateIndex
CREATE UNIQUE INDEX "ticket_photos_company_id_ticket_id_client_key_key" ON "ticket_photos"("company_id", "ticket_id", "client_key");

-- CreateIndex
CREATE UNIQUE INDEX "tickets_company_id_raised_by_client_key_key" ON "tickets"("company_id", "raised_by", "client_key");

-- AddForeignKey
ALTER TABLE "mobile_devices" ADD CONSTRAINT "mobile_devices_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mobile_devices" ADD CONSTRAINT "mobile_devices_company_id_user_id_fkey" FOREIGN KEY ("company_id", "user_id") REFERENCES "users"("company_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;


-- ---------------------------------------------------------------- Written by hand

SELECT enable_tenant_rls('mobile_devices'::regclass);
