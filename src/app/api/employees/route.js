import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { generateEmployeeId } from "@/lib/identifiers";
import { withAuth } from "@/lib/apiAuth";
import { handleApiError } from "@/lib/apiError";


const phoneRegex = /^\d{10}$/;
const aadhaarRegex = /^\d{12}$/;

const employeeSchema = z.object({
  fullName: z.string().trim().min(2),
  phoneNumber: z.string().trim().regex(phoneRegex, "Invalid phone number"),
  aadhaarNumber: z.preprocess(
    (val) => (val === "" || val === undefined ? null : val),
    z.string().trim().regex(aadhaarRegex, "Invalid Aadhaar number").nullable().optional()
  ),
  address: z.string().trim().min(5),
  position: z.string().trim().min(2),
  joiningDate: z.string().trim().min(10),
  monthlySalary: z.number().nonnegative(),
  status: z.enum(["ACTIVE", "INACTIVE"]).default("ACTIVE"),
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

export async function GET(request) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER"]);
  if (denied) return denied;

  const employees = await prisma.employee.findMany({
    where: { coldStorageId },
    orderBy: [{ status: "asc" }, { createdAt: "asc" }],
  });

  return NextResponse.json(employees.map(toResponse));
}

export async function POST(request) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER"]);
  if (denied) return denied;

  try {
    const body = await request.json();
    const data = employeeSchema.parse(body);
    const employeeId = await generateEmployeeId(coldStorageId);

    const employee = await prisma.employee.create({
      data: {
        coldStorageId,
        employeeId,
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

    return NextResponse.json(toResponse(employee), { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
