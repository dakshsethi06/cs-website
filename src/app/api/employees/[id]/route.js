import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { withAuth } from "@/lib/apiAuth";
import { handleApiError } from "@/lib/apiError";
import { rateLimit, RATE_LIMITS } from "@/lib/rateLimiter";


const employeeSchema = z.object({
  fullName: z.string().trim().min(2),
  phoneNumber: z.string().trim().min(10).max(15),
  aadhaarNumber: z.string().trim().nullable().optional(),
  address: z.string().trim().min(5),
  position: z.string().trim().min(2),
  joiningDate: z.string().trim().min(10),
  monthlySalary: z.number().nonnegative(),
  status: z.enum(["ACTIVE", "INACTIVE"]),
});

function toResponse(employee) {
  return {
    id: employee.id,
    employeeId: employee.employeeId,
    fullName: employee.fullName,
    phoneNumber: employee.phoneNumber,
    aadhaarNumber: employee.aadhaarNumber || "",
    address: employee.address,
    position: employee.position,
    joiningDate: new Date(employee.joiningDate).toISOString().slice(0, 10),
    monthlySalary: Number(employee.monthlySalary || 0),
    status: employee.status,
  };
}

export async function PUT(request, { params }) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER"]);
  if (denied) return denied;

  const rateLimited = await rateLimit(request, RATE_LIMITS.API_WRITE, session.user.id);
  if (rateLimited) return rateLimited;

  try {
    const { id } = await params;
    const body = await request.json();
    const data = employeeSchema.parse(body);

    // updateMany enforces coldStorageId tenancy at DB level
    const result = await prisma.employee.updateMany({
      where: { id, coldStorageId },
      data: {
        fullName: data.fullName,
        phoneNumber: data.phoneNumber,
        aadhaarNumber: data.aadhaarNumber || null,
        address: data.address,
        position: data.position,
        joiningDate: new Date(`${data.joiningDate}T00:00:00.000Z`),
        monthlySalary: data.monthlySalary,
        status: data.status,
      },
    });

    if (result.count === 0) {
      return NextResponse.json({ error: "Employee not found" }, { status: 404 });
    }

    const employee = await prisma.employee.findFirst({ where: { id, coldStorageId } });
    return NextResponse.json(toResponse(employee));
  } catch (error) {
    return handleApiError(error);
  }
}
