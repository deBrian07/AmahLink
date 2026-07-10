import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { loadDashboardData } from "@/lib/dashboard-data";
import { toJson } from "@/lib/json";
import { StatusCard } from "@/components/dashboard/StatusCard";
import { DashboardClient } from "@/components/dashboard/DashboardClient";

export default async function DashboardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const data = await loadDashboardData();
  const primaryDevice = data.devices[0] ?? null;
  const clientData = toJson({
    devices: data.devices,
    media: data.media,
    states: primaryDevice?.mediaStates ?? [],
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
    <main className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-[#256a5b]">AmahLink</p>
          <h1 className="text-3xl font-semibold">Grandma dashboard</h1>
        </div>
        <p className="text-sm text-[#66736b]">Signed in as {user.email}</p>
      </header>
      <div className="mt-5">
        <StatusCard device={primaryDevice} />
      </div>
      <DashboardClient {...clientData} />
    </main>
  );
}
