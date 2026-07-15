CREATE TYPE "MediaDeliveryMethod" AS ENUM ('STORAGE', 'LOCAL_USB');

ALTER TABLE "MediaVersion"
ADD COLUMN "deliveryMethod" "MediaDeliveryMethod" NOT NULL DEFAULT 'STORAGE',
ADD COLUMN "localRelativePath" TEXT;
