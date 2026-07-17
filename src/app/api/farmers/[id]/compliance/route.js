import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { withAuth } from "@/lib/apiAuth";
import { decrypt } from "@/lib/encryption";
import { handleApiError } from "@/lib/apiError";
import { logPiiAccess } from "@/lib/piiAudit";

export async function POST(request, { params }) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER"]);
  if (denied) return denied;

  const { id: farmerId } = await params;

  try {
    const body = await request.json();
    const { action } = body;

    const farmer = await prisma.farmer.findFirst({
      where: { id: farmerId, coldStorageId },
      include: { bankAccounts: true }
    });

    if (!farmer) {
      return NextResponse.json({ error: "Farmer not found" }, { status: 404 });
    }

    if (action === "DOWNLOAD") {
      const decAadhaar = decrypt(farmer.aadhaarNumber) || "-";
      const decPan = decrypt(farmer.panNumber) || "-";
      const decryptedBankAccounts = farmer.bankAccounts.map((ba) => ({
        bankName: ba.bankName || "-",
        branch: ba.branch || "-",
        accountNumber: decrypt(ba.accountNumber) || "-",
        ifsc: decrypt(ba.ifsc) || "-",
        upi: decrypt(ba.upi) || "-",
        isPrimary: ba.isPrimary,
      }));

      // Log access to PII
      try {
        await logPiiAccess({ session, subjectId: farmer.id, field: "aadhaar", revealed: true });
        await logPiiAccess({ session, subjectId: farmer.id, field: "pan", revealed: true });
        if (decryptedBankAccounts.length > 0) {
          await logPiiAccess({ session, subjectId: farmer.id, field: "bank_account", revealed: true });
        }
      } catch (e) {
        // non-fatal log audit failures
      }

      const summary = {
        personalInfo: {
          name: farmer.name,
          accountNumber: farmer.accountNumber,
          gender: farmer.gender || "-",
          fatherName: farmer.fatherName || "-",
          phone: farmer.phone || "-",
          altPhone: farmer.altPhone || "-",
          aadhaar: decAadhaar,
          pan: decPan,
          address: {
            village: farmer.village || "-",
            tehsil: farmer.tehsil || "-",
            district: farmer.district || "-",
            state: farmer.state || "-",
            pinCode: farmer.pinCode || "-",
            fullAddress: farmer.address || "-",
          },
          totalLandAcres: farmer.totalLandAcres || 0,
          farmerCategory: farmer.farmerCategory || "-",
          primaryCrop: farmer.primaryCrop || "-",
          notes: farmer.notes || "-",
          joinDate: farmer.joinDate || farmer.createdAt,
        },
        bankDetails: decryptedBankAccounts,
        consentTracking: {
          consentGiven: farmer.consentGiven,
          consentDate: farmer.consentDate,
          consentPurpose: farmer.consentPurpose || "-",
          consentVersion: farmer.consentVersion || "-",
        }
      };

      return NextResponse.json(summary);
    } else if (action === "ERASE") {
      // Clear/anonymize PII fields
      await prisma.$transaction([
        prisma.farmerBankAccount.deleteMany({ where: { farmerId } }),
        prisma.farmer.update({
          where: { id: farmerId },
          data: {
            name: `Erased Farmer (${farmer.accountNumber})`,
            gender: null,
            fatherName: null,
            phone: null,
            altPhone: null,
            aadhaarNumber: null,
            panNumber: null,
            village: null,
            tehsil: null,
            district: null,
            state: null,
            pinCode: null,
            address: null,
            totalLandAcres: null,
            farmerCategory: null,
            notes: "Personal data erased under DPDP Act 2023.",
            active: false,
            consentGiven: false,
            consentDate: null,
            consentPurpose: null,
            consentVersion: null,
          }
        })
      ]);

      return NextResponse.json({ success: true, message: "Personal data erased successfully." });
    } else {
      return NextResponse.json({ error: "Invalid action" }, { status: 400 });
    }
  } catch (error) {
    return handleApiError(error);
  }
}
