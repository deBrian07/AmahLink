import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { loadDashboardData } from "@/lib/dashboard-data";
import { toJson } from "@/lib/json";
import { DashboardClient } from "@/components/dashboard/DashboardClient";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const data = await loadDashboardData();
  const clientData = toJson({
    devices: data.devices,
    media: data.media,
    states: data.devices[0]?.mediaStates ?? [],
    schedules: data.schedules,
    playlists: data.playlists
  }) as {
    devices: never[];
    media: never[];
    states: never[];
    schedules: never[];
    playlists: never[];
  };

  return (
    <main className="min-h-screen">
      <DashboardClient {...clientData} userEmail={user.email} />
    </main>
  );
}
