import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { withAuth } from "@/lib/apiAuth";

function buildDateRange(searchParams) {
  const from = searchParams.get("from");
  const to = searchParams.get("to");

  if (!from && !to) {
    return undefined;
  }

  const range = {};

  if (from) {
    range.gte = new Date(`${from}T00:00:00.000Z`);
  }

  if (to) {
    range.lte = new Date(`${to}T23:59:59.999Z`);
  }

  return range;
}

export async function GET(request) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT"]);
  if (denied) return denied;

  const { searchParams } = new URL(request.url);
  const voucherDate = buildDateRange(searchParams);

  const where = {
    coldStorageId,
    ...(voucherDate ? { voucherDate } : {}),
  };

  const [rows, users] = await Promise.all([
    prisma.voucher.groupBy({
      by: ["voucherType", "sourceModule", "createdByUserId"],
      where,
      _count: { _all: true },
      _sum: { totalAmount: true },
      orderBy: [{ sourceModule: "asc" }, { voucherType: "asc" }],
    }),
    prisma.user.findMany({
      where: { active: true, coldStorageId },
      orderBy: { name: "asc" },
      select: { id: true, name: true, role: true },
    }),
  ]);

  const userMap = new Map(users.map((user) => [user.id, user]));
  const categoryMap = new Map();

  for (const row of rows) {
    const key = `${row.sourceModule}:${row.voucherType}`;
    const current = categoryMap.get(key) || {
      key,
      sourceModule: row.sourceModule,
      voucherType: row.voucherType,
      totals: {},
      totalCount: 0,
      totalAmount: 0,
    };

    current.totals[row.createdByUserId || "system"] = {
      count: row._count._all,
      amount: Number(row._sum.totalAmount || 0),
      userName: userMap.get(row.createdByUserId)?.name || "System",
    };
    current.totalCount += row._count._all;
    current.totalAmount += Number(row._sum.totalAmount || 0);
    categoryMap.set(key, current);
  }

  return NextResponse.json({
    users: users.map((user) => ({ id: user.id, name: user.name, role: user.role })),
    rows: rows.map((row) => ({
      voucherType: row.voucherType,
      sourceModule: row.sourceModule,
      createdByUserId: row.createdByUserId,
      createdByName: userMap.get(row.createdByUserId)?.name || "System",
      count: row._count._all,
      totalAmount: Number(row._sum.totalAmount || 0),
    })),
    matrix: Array.from(categoryMap.values()),
  });
}