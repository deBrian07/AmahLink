import { z } from "zod";
import { Prisma } from "@prisma/client";
import { getCurrentUser } from "@/lib/auth";
import { requireDevice } from "@/lib/device-auth";
import { fail, handleRouteError, ok } from "@/lib/json";
import { prisma } from "@/lib/prisma";

const signalSchema = z.object({
  sender: z.enum(["dashboard", "tablet"]),
  recipient: z.enum(["dashboard", "tablet"]),
  signalType: z.enum(["offer", "answer", "ice", "ready", "end"]),
  payload: z.unknown()
});

async function authorize(callId: string, sender?: "dashboard" | "tablet") {
  if (sender === "dashboard" || !sender) {
    const user = await getCurrentUser();
    if (user) return { actor: "dashboard" as const };
  }
  const device = await requireDevice();
  const call = await prisma.callSession.findFirst({ where: { id: callId, deviceId: device.id } });
  if (!call) throw fail("Call not found for device", 404);
  return { actor: "tablet" as const, deviceId: device.id };
}

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const url = new URL(request.url);
    const recipient = url.searchParams.get("recipient") === "tablet" ? "tablet" : "dashboard";
    const since = Number(url.searchParams.get("since") ?? "0");
    await authorize(id, recipient);
    const signals = await prisma.callSignal.findMany({
      where: { callId: id, recipient, sequence: { gt: since } },
      orderBy: { sequence: "asc" },
      take: 50
    });
    return ok({ signals });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const body = signalSchema.parse(await request.json());
    const auth = await authorize(id, body.sender);
    if (auth.actor !== body.sender) return fail("Signal sender does not match authenticated actor", 403);
    const latest = await prisma.callSignal.findFirst({ where: { callId: id }, orderBy: { sequence: "desc" } });
    const signal = await prisma.callSignal.create({
      data: {
        callId: id,
        sender: body.sender,
        recipient: body.recipient,
        signalType: body.signalType,
        payloadJson: body.payload as Prisma.InputJsonValue,
        sequence: (latest?.sequence ?? 0) + 1
      }
    });
    return ok({ signal });
  } catch (error) {
    return handleRouteError(error);
  }
}
