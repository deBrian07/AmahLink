import "server-only";

import { prisma } from "./prisma";

export async function loadDashboardData() {
  const [devices, media, schedules, playlists, calls] = await Promise.all([
    prisma.device.findMany({
      where: { pairedAt: { not: null } },
      orderBy: { createdAt: "asc" },
      include: {
        currentMedia: { select: { id: true, title: true, type: true } },
        mediaStates: { include: { mediaVersion: { include: { mediaAsset: true } } } }
      }
    }),
    prisma.mediaAsset.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: "desc" },
      include: {
        activeVersion: true,
        versions: { orderBy: { versionNumber: "desc" }, take: 4 },
        schedules: { select: { id: true } }
      }
    }),
    prisma.schedule.findMany({
      orderBy: [{ enabled: "desc" }, { localTime: "asc" }, { oneTimeAt: "asc" }],
      include: { device: true, mediaAsset: true, playlist: true }
    }),
    prisma.playlist.findMany({
      orderBy: { createdAt: "desc" },
      include: { items: { include: { mediaAsset: { include: { activeVersion: true } } }, orderBy: { position: "asc" } } }
    }),
    prisma.callSession.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      include: { device: true }
    })
  ]);
  return { devices, media, schedules, playlists, calls };
}
