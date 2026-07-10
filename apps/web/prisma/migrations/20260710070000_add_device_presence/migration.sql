-- CreateEnum
CREATE TYPE "PresenceState" AS ENUM ('UNKNOWN', 'IN_BED', 'AWAY');

-- AlterTable
ALTER TABLE "Device"
ADD COLUMN "presenceState" "PresenceState" NOT NULL DEFAULT 'UNKNOWN',
ADD COLUMN "presenceUpdatedAt" TIMESTAMP(3);
