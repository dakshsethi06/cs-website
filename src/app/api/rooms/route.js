import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { withAuth } from "@/lib/apiAuth";
import { handleApiError } from "@/lib/apiError";


const rackSchema = z.object({
  code: z.string().trim().min(2),
  capacityPackets: z.number().int().positive(),
});

const roomSchema = z.object({
  code: z.string().trim().min(2),
  name: z.string().trim().min(2),
  floor: z.string().trim().nullable().optional(),
  capacityPackets: z.number().int().positive(),
  racks: z.array(rackSchema).default([]),
});

export async function GET(request) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT", "OPERATOR"]);
  if (denied) return denied;

  const rooms = await prisma.room.findMany({
    where: { coldStorageId },
    orderBy: { code: "asc" },
    include: {
      racks: {
        orderBy: { code: "asc" },
      },
      _count: {
        select: {
          amadLots: true,
        },
      },
    },
  });

  return NextResponse.json(rooms);
}

export async function POST(request) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER"]);
  if (denied) return denied;

  try {
    const body = await request.json();
    const data = roomSchema.parse(body);

    const totalRackCapacity = data.racks.reduce(
      (sum, rack) => sum + rack.capacityPackets,
      0
    );

    if (data.racks.length > 0 && totalRackCapacity > data.capacityPackets) {
      return NextResponse.json(
        { error: "Rack capacity cannot exceed room capacity" },
        { status: 400 }
      );
    }

    const room = await prisma.room.create({
      data: {
        coldStorageId,
        code: data.code,
        name: data.name,
        floor: data.floor || null,
        capacityPackets: data.capacityPackets,
        racks: {
          create: data.racks,
        },
      },
      include: {
        racks: true,
      },
    });

    return NextResponse.json(room, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
