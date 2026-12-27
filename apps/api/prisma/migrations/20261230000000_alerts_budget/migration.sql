-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('EMAIL', 'TELEGRAM');

-- CreateEnum
CREATE TYPE "NotificationStatus" AS ENUM ('PENDING', 'SENT', 'FAILED');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "email_alerts" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "telegram_chat_id" VARCHAR(30),
ADD COLUMN     "telegram_link_ends_at" TIMESTAMPTZ(3),
ADD COLUMN     "telegram_link_hash" VARCHAR(64);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "company_id" UUID NOT NULL,
    "user_id" UUID,
    "channel" "NotificationChannel" NOT NULL,
    "recipient" VARCHAR(254) NOT NULL,
    "subject" VARCHAR(200) NOT NULL,
    "body" VARCHAR(4000) NOT NULL,
    "path" VARCHAR(200),
    "file_name" VARCHAR(100),
    "file_key" VARCHAR(200),
    "once_key" VARCHAR(320),
    "status" "NotificationStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "send_after" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_error" VARCHAR(300),
    "sent_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "department_budgets" (
    "company_id" UUID NOT NULL,
    "department_id" UUID NOT NULL,
    "year" INTEGER NOT NULL,
    "amount" DECIMAL(14,2),
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "department_budgets_pkey" PRIMARY KEY ("company_id","department_id","year")
);

-- CreateIndex
CREATE INDEX "notifications_company_id_status_send_after_idx" ON "notifications"("company_id", "status", "send_after");

-- CreateIndex
CREATE INDEX "notifications_company_id_user_id_created_at_idx" ON "notifications"("company_id", "user_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "notifications_company_id_once_key_key" ON "notifications"("company_id", "once_key");

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_company_id_user_id_fkey" FOREIGN KEY ("company_id", "user_id") REFERENCES "users"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "department_budgets" ADD CONSTRAINT "department_budgets_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "department_budgets" ADD CONSTRAINT "department_budgets_company_id_department_id_fkey" FOREIGN KEY ("company_id", "department_id") REFERENCES "departments"("company_id", "id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ---------------------------------------------------------------- Written by hand

SELECT enable_tenant_rls('notifications'::regclass);
SELECT enable_tenant_rls('department_budgets'::regclass);
REVOKE DELETE ON notifications, department_budgets FROM asset_app;
ALTER TABLE department_budgets ADD CONSTRAINT department_budgets_amount CHECK (amount >= 0);
