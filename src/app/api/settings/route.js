import { NextResponse } from "next/server";
import { z } from "zod";
import prisma from "@/lib/prisma";
import { withAuth } from "@/lib/apiAuth";
import { handleApiError } from "@/lib/apiError";
import { decrypt, maskAadhaar } from "@/lib/encryption";
import { logPiiAccess } from "@/lib/piiAudit";


const storageChargeUnitSchema = z.enum(["MONTH", "YEAR", "SEASON"]);
const billingCycleSchema = z.enum([
  "YEARLY",
  "HALF_YEARLY",
  "QUARTERLY",
  "MONTHLY",
  "CUSTOM",
]);

const roomProfileSchema = z.object({
  id: z.string().optional(),
  code: z.string().trim().nullable().optional(),
  name: z.string().trim().min(1),
  floor: z.string().trim().nullable().optional(),
  capacityPackets: z.number().int().nonnegative(),
});

const settingsSchema = z.object({
  facility: z.object({
    name: z.string().trim().min(2),
    ownerName: z.string().trim().nullable().optional(),
    licenseNumber: z.string().trim().nullable().optional(),
    panNumber: z.string().trim().nullable().optional(),
    mobileNumber: z.string().trim().nullable().optional(),
    emailId: z.preprocess(
      (val) => (val === "" || val === undefined ? null : val),
      z.string().trim().email().nullable().optional()
    ),
    state: z.string().trim().nullable().optional(),
    district: z.string().trim().nullable().optional(),
    pinCode: z.string().trim().nullable().optional(),
    villageTown: z.string().trim().nullable().optional(),
    landmark: z.string().trim().nullable().optional(),
    buildingName: z.string().trim().nullable().optional(),
    roomCount: z.number().int().nonnegative(),
    packetWeightKg: z.number().nonnegative(),
    roomProfiles: z.array(roomProfileSchema),
  }),
  billing: z.object({
    rentPerPacket: z.number().nonnegative(),
    storageChargeUnit: storageChargeUnitSchema,
    loadingCharge: z.number().nonnegative(),
    unloadingCharge: z.number().nonnegative(),
    gstRate: z.number().nonnegative(),
    lateFee: z.number().nonnegative(),
    billingCycle: billingCycleSchema,
    customCycleStart: z.string().trim().nullable().optional(),
    customCycleEnd: z.string().trim().nullable().optional(),
  }),
}).superRefine((data, ctx) => {
  if (data.billing.billingCycle === "CUSTOM") {
    if (!data.billing.customCycleStart) {
      ctx.addIssue({
        path: ["billing", "customCycleStart"],
        code: z.ZodIssueCode.custom,
        message: "Custom cycle start date is required.",
      });
    }

    if (!data.billing.customCycleEnd) {
      ctx.addIssue({
        path: ["billing", "customCycleEnd"],
        code: z.ZodIssueCode.custom,
        message: "Custom cycle end date is required.",
      });
    }

    if (data.billing.customCycleStart && data.billing.customCycleEnd) {
      const start = new Date(data.billing.customCycleStart);
      const end = new Date(data.billing.customCycleEnd);

      if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
        ctx.addIssue({
          path: ["billing", "customCycleStart"],
          code: z.ZodIssueCode.custom,
          message: "Custom cycle dates are invalid.",
        });
      } else if (end < start) {
        ctx.addIssue({
          path: ["billing", "customCycleEnd"],
          code: z.ZodIssueCode.custom,
          message: "Custom cycle end date must be after the start date.",
        });
      }
    }
  }
});

function formatDateInput(value) {
  return value ? new Date(value).toISOString().slice(0, 10) : "";
}

function parseDateInput(value) {
  return value ? new Date(`${value}T00:00:00.000Z`) : null;
}

function deriveFacilityLocation(facility) {
  return [
    facility.buildingName,
    facility.landmark,
    facility.villageTown,
    facility.district,
    facility.state,
    facility.pinCode,
  ]
    .filter(Boolean)
    .join(", ");
}

function deriveTotalCapacityMt(roomCount, capacityPerRoomPackets, packetWeightKg) {
  const totalKg = Number(roomCount || 0) * Number(capacityPerRoomPackets || 0) * Number(packetWeightKg || 0);
  return totalKg / 1000;
}

function deriveRoomProfiles(rooms) {
  return rooms.map((room) => ({
    id: room.id,
    code: room.code,
    name: room.name,
    floor: room.floor || "",
    capacityPackets: room.capacityPackets,
    currentPackets: room.currentPackets,
  }));
}

function deriveTotalCapacityFromRooms(roomProfiles, packetWeightKg) {
  const totalPackets = roomProfiles.reduce(
    (sum, room) => sum + Number(room.capacityPackets || 0),
    0
  );

  return (totalPackets * Number(packetWeightKg || 0)) / 1000;
}

function roleLabel(role) {
  switch (role) {
    case "COMPANY_ADMIN":
      return "Company Admin";
    case "ADMIN":
      return "Administrator";
    case "MANAGER":
      return "Manager";
    case "ACCOUNTANT":
      return "Accountant";
    case "OPERATOR":
      return "Operator";
    default:
      return "Staff";
  }
}

function toResponse(facility, billing, users, employees, rooms, session) {
  const configuredRoomCount = Number(facility?.roomCount || rooms.length || 0);
  const roomProfiles = deriveRoomProfiles(rooms).slice(0, configuredRoomCount);
  const totalCapacityMt = deriveTotalCapacityFromRooms(
    roomProfiles,
    facility?.packetWeightKg
  );
    const isAdmin = session?.user?.role === "ADMIN";

  return {
    facility: {
      name: facility?.name || "",
      ownerName: facility?.owner || "",
      licenseNumber: facility?.license || "",
      panNumber: facility?.panNumber || "",
      mobileNumber: facility?.mobileNumber || "",
      emailId: facility?.email || "",
      state: facility?.state || "",
      district: facility?.district || "",
      pinCode: facility?.pinCode || "",
      villageTown: facility?.villageTown || "",
      landmark: facility?.landmark || "",
      buildingName: facility?.buildingName || "",
      location: facility?.location || "",
      roomCount: configuredRoomCount,
      operationalRooms: roomProfiles.length,
      packetWeightKg: Number(facility?.packetWeightKg || 0),
      totalCapacityMt: Number(totalCapacityMt.toFixed(2)),
      capacity: facility?.capacityLabel || `${totalCapacityMt.toFixed(2)} MT`,
      roomProfiles,
    },
    billing: {
      rentPerPacket: Number(billing?.rentPerPacket || 0),
      storageChargeUnit: billing?.storageChargeUnit || "MONTH",
      loadingCharge: Number(billing?.loadingCharge || 0),
      unloadingCharge: Number(billing?.unloadingCharge || 0),
      gstRate: Number(billing?.gstRate || 0),
      lateFee: Number(billing?.lateFeeRate || 0),
      billingCycle: billing?.billingCycle || "MONTHLY",
      customCycleStart: formatDateInput(billing?.customCycleStart),
      customCycleEnd: formatDateInput(billing?.customCycleEnd),
    },
    users: users.map((user) => ({
      id: user.id,
      name: user.name,
      email: user.email,
      role: roleLabel(user.role),
      lastLogin: user.lastLogin
        ? new Intl.DateTimeFormat("en-IN", {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
          }).format(user.lastLogin)
        : "Never",
    })),
    employees: employees.map((employee) => ({
      id: employee.id,
      employeeId: employee.employeeId,
      fullName: employee.fullName,
      phoneNumber: employee.phoneNumber,
        aadhaarNumber: (() => {
          const dec = decrypt(employee.aadhaarNumber);
          return isAdmin ? dec : maskAadhaar(dec);
        })(),
      address: employee.address,
      position: employee.position,
      joiningDate: formatDateInput(employee.joiningDate),
      monthlySalary: Number(employee.monthlySalary || 0),
      status: employee.status,
    })),
  };
}

export async function GET(request) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER", "ACCOUNTANT", "OPERATOR"]);
  if (denied) return denied;

  const [facility, billing, users, employees, rooms, onboarding] = await Promise.all([
    prisma.facilitySetting.findUnique({ where: { coldStorageId } }),
    prisma.billingSetting.findUnique({ where: { coldStorageId } }),
    prisma.user.findMany({ where: { coldStorageId }, orderBy: { createdAt: "asc" } }),
    prisma.employee.findMany({ where: { coldStorageId }, orderBy: [{ status: "asc" }, { createdAt: "asc" }] }),
    prisma.room.findMany({ where: { coldStorageId }, orderBy: { code: "asc" } }),
    prisma.coldStorageOnboarding.findUnique({ where: { id: coldStorageId } }),
  ]);

  // When FacilitySetting hasn't been saved yet, pre-populate from registration data
  const effectiveFacility = facility || (onboarding ? {
    name: onboarding.displayName || onboarding.legalName || "",
    owner: onboarding.contactPerson || "",
    mobileNumber: onboarding.phone || "",
    email: onboarding.email || "",
    state: onboarding.state || "",
    district: onboarding.district || "",
    villageTown: onboarding.city || "",
    license: onboarding.licenseNumber || "",
    location: onboarding.address || "",
    roomCount: onboarding.roomCount || 0,
    panNumber: null,
    pinCode: null,
    buildingName: null,
    landmark: null,
    packetWeightKg: 0,
    capacityLabel: "",
  } : null);

  const canManageUsers = ["ADMIN", "MANAGER"].includes(session.user.role);

  const resp = toResponse(
    effectiveFacility,
    billing,
    canManageUsers ? users : [],
    canManageUsers ? employees : [],
    rooms,
    session
  );

  // Log PII access for employees' Aadhaar (note: reveal only for Admins)
  try {
    if (canManageUsers && Array.isArray(employees) && employees.length > 0) {
      const isAdmin = session?.user?.role === "ADMIN";
      await Promise.all(
        employees.map((emp) => logPiiAccess({ session, subjectId: emp.id, field: "aadhaar", revealed: isAdmin }))
      );
    }
  } catch (e) {
    // non-fatal
  }

  return NextResponse.json(resp);
}

export async function PUT(request) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER"]);
  if (denied) return denied;

  try {
    const body = await request.json();
    const data = settingsSchema.parse(body);

    const updated = await prisma.$transaction(async (tx) => {
      const existingRooms = await tx.room.findMany({
        where: { coldStorageId },
        orderBy: { code: "asc" },
        include: {
          racks: true,
        },
      });

      const roomProfiles = data.facility.roomProfiles.slice(0, data.facility.roomCount);

      for (const profile of roomProfiles) {
        const existingRoom = profile.id
          ? existingRooms.find((room) => room.id === profile.id)
          : null;

        if (existingRoom && profile.capacityPackets < existingRoom.currentPackets) {
          throw new Error(
            `${existingRoom.name} already holds ${existingRoom.currentPackets} packets, so capacity cannot be reduced below that.`
          );
        }

        const roomData = {
          code: profile.code || existingRoom?.code || `R-${String(roomProfiles.indexOf(profile) + 1).padStart(2, "0")}`,
          name: profile.name || existingRoom?.name || `Room ${roomProfiles.indexOf(profile) + 1}`,
          floor: profile.floor || null,
          capacityPackets: profile.capacityPackets,
        };

        if (existingRoom) {
          await tx.room.update({
            where: { id: existingRoom.id },
            data: roomData,
          });
        } else {
          await tx.room.create({
            data: {
              ...roomData,
              coldStorageId,
              currentPackets: 0,
            },
          });
        }
      }

      const refreshedRooms = await tx.room.findMany({ where: { coldStorageId }, orderBy: { code: "asc" } });
      const activeRoomProfiles = deriveRoomProfiles(refreshedRooms).slice(0, data.facility.roomCount);
      const totalCapacityMt = deriveTotalCapacityFromRooms(activeRoomProfiles, data.facility.packetWeightKg);

      const facility = await tx.facilitySetting.upsert({
        where: { coldStorageId },
        update: {
          name: data.facility.name,
          owner: data.facility.ownerName || null,
          license: data.facility.licenseNumber || null,
          panNumber: data.facility.panNumber || null,
          mobileNumber: data.facility.mobileNumber || null,
          email: data.facility.emailId || null,
          state: data.facility.state || null,
          district: data.facility.district || null,
          pinCode: data.facility.pinCode || null,
          villageTown: data.facility.villageTown || null,
          landmark: data.facility.landmark || null,
          buildingName: data.facility.buildingName || null,
          location: deriveFacilityLocation(data.facility),
          roomCount: data.facility.roomCount,
          capacityPerRoomPackets: activeRoomProfiles[0]?.capacityPackets || 0,
          packetWeightKg: data.facility.packetWeightKg,
          capacityLabel: `${totalCapacityMt.toFixed(2)} MT`,
        },
        create: {
          coldStorageId,
          name: data.facility.name,
          owner: data.facility.ownerName || null,
          license: data.facility.licenseNumber || null,
          panNumber: data.facility.panNumber || null,
          mobileNumber: data.facility.mobileNumber || null,
          email: data.facility.emailId || null,
          state: data.facility.state || null,
          district: data.facility.district || null,
          pinCode: data.facility.pinCode || null,
          villageTown: data.facility.villageTown || null,
          landmark: data.facility.landmark || null,
          buildingName: data.facility.buildingName || null,
          location: deriveFacilityLocation(data.facility),
          roomCount: data.facility.roomCount,
          capacityPerRoomPackets: activeRoomProfiles[0]?.capacityPackets || 0,
          packetWeightKg: data.facility.packetWeightKg,
          capacityLabel: `${totalCapacityMt.toFixed(2)} MT`,
        },
      });

      const billing = await tx.billingSetting.upsert({
        where: { coldStorageId },
        update: {
          rentPerPacket: data.billing.rentPerPacket,
          storageChargeUnit: data.billing.storageChargeUnit,
          loadingCharge: data.billing.loadingCharge,
          unloadingCharge: data.billing.unloadingCharge,
          gstRate: data.billing.gstRate,
          lateFeeRate: data.billing.lateFee,
          billingCycle: data.billing.billingCycle,
          customCycleStart:
            data.billing.billingCycle === "CUSTOM"
              ? parseDateInput(data.billing.customCycleStart)
              : null,
          customCycleEnd:
            data.billing.billingCycle === "CUSTOM"
              ? parseDateInput(data.billing.customCycleEnd)
              : null,
        },
        create: {
          coldStorageId,
          rentPerPacket: data.billing.rentPerPacket,
          storageChargeUnit: data.billing.storageChargeUnit,
          loadingCharge: data.billing.loadingCharge,
          unloadingCharge: data.billing.unloadingCharge,
          gstRate: data.billing.gstRate,
          lateFeeRate: data.billing.lateFee,
          billingCycle: data.billing.billingCycle,
          customCycleStart:
            data.billing.billingCycle === "CUSTOM"
              ? parseDateInput(data.billing.customCycleStart)
              : null,
          customCycleEnd:
            data.billing.billingCycle === "CUSTOM"
              ? parseDateInput(data.billing.customCycleEnd)
              : null,
        },
      });

      const users = await tx.user.findMany({ where: { coldStorageId }, orderBy: { createdAt: "asc" } });
      const employees = await tx.employee.findMany({ where: { coldStorageId }, orderBy: [{ status: "asc" }, { createdAt: "asc" }] });
      const rooms = await tx.room.findMany({ where: { coldStorageId }, orderBy: { code: "asc" } });

      return { facility, billing, users, employees, rooms };
    });

    return NextResponse.json(
      toResponse(updated.facility, updated.billing, updated.users, updated.employees, updated.rooms, session)
    );
  } catch (error) {
    return handleApiError(error);
  }
}
