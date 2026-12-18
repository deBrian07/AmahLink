CREATE TABLE "DeviceWellnessSnapshot" (
    "deviceId" UUID NOT NULL,
    "collectedAt" TIMESTAMP(3) NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "readings" JSONB NOT NULL,

    CONSTRAINT "DeviceWellnessSnapshot_pkey" PRIMARY KEY ("deviceId"),
    CONSTRAINT "DeviceWellnessSnapshot_deviceId_fkey" FOREIGN KEY ("deviceId") REFERENCES "Device"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
