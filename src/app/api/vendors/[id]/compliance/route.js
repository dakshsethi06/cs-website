import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { withAuth } from "@/lib/apiAuth";
import { decrypt } from "@/lib/encryption";
import { handleApiError } from "@/lib/apiError";
import { logPiiAccess } from "@/lib/piiAudit";

export async function POST(request, { params }) {
  const { session, coldStorageId, denied } = await withAuth(request, ["ADMIN", "MANAGER"]);
  if (denied) return denied;

  const { id: vendorId } = await params;

  try {
    const body = await request.json();
    const { action } = body;

    const vendor = await prisma.vendor.findFirst({
      where: { id: vendorId, coldStorageId },
      include: { bankAccounts: true }
    });

    if (!vendor) {
      return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
    }

    if (action === "DOWNLOAD") {
      const decPan = decrypt(vendor.panNumber) || "-";
      const decryptedBankAccounts = vendor.bankAccounts.map((ba) => ({
        bankName: ba.bankName || "-",
        branch: ba.branch || "-",
        accountNumber: decrypt(ba.accountNumber) || "-",
        ifsc: decrypt(ba.ifsc) || "-",
        upi: decrypt(ba.upi) || "-",
        isPrimary: ba.isPrimary,
      }));

      // Log access to PII
      try {
        await logPiiAccess({ session, subjectId: vendor.id, field: "pan", revealed: true });
        if (decryptedBankAccounts.length > 0) {
          await logPiiAccess({ session, subjectId: vendor.id, field: "bank_account", revealed: true });
        }
      } catch (e) {
        // non-fatal log audit failures
      }

      const summary = {
        personalInfo: {
          name: vendor.name,
          vendorCode: vendor.vendorCode,
          gender: vendor.gender || "-",
          contactPerson: vendor.contactPerson || "-",
          phone: vendor.phone || "-",
          altPhone: vendor.altPhone || "-",
          email: vendor.email || "-",
          gstNumber: vendor.gstNumber || "-",
          pan: decPan,
          address: {
            city: vendor.city || "-",
            district: vendor.district || "-",
            state: vendor.state || "-",
            pinCode: vendor.pinCode || "-",
            fullAddress: vendor.address || "-",
          },
          vendorType: vendor.vendorType || "-",
          vendorSubtype: vendor.vendorSubtype || "-",
          contractorService: vendor.contractorService || "-",
          primaryCommodity: vendor.primaryCommodity || "-",
          paymentTerms: vendor.paymentTerms || "-",
          notes: vendor.notes || "-",
          createdAt: vendor.createdAt,
        },
        bankDetails: decryptedBankAccounts,
        consentTracking: {
          consentGiven: vendor.consentGiven,
          consentDate: vendor.consentDate,
          consentPurpose: vendor.consentPurpose || "-",
          consentVersion: vendor.consentVersion || "-",
        }
      };

      return NextResponse.json(summary);
    } else if (action === "ERASE") {
      // Clear/anonymize PII fields
      await prisma.$transaction([
        prisma.vendorBankAccount.deleteMany({ where: { vendorId } }),
        prisma.vendor.update({
          where: { id: vendorId },
          data: {
            name: `Erased Vendor (${vendor.vendorCode})`,
            gender: null,
            contactPerson: null,
            phone: null,
            altPhone: null,
            email: null,
            gstNumber: null,
            panNumber: null,
            city: null,
            district: null,
            state: null,
            pinCode: null,
            address: null,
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
