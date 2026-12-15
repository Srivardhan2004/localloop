export type MedicineScheduleClass =
  | "OTC"
  | "Schedule H"
  | "Schedule H1"
  | "Schedule X"
  | "Restricted";

export interface MedicineSafeguardInput {
  medicineName: string;
  scheduleClass: MedicineScheduleClass;
  prescriptionRequired: boolean;
  saleRestricted: boolean;
  isRecalled: boolean;
}

export function checkMedicineSaleEligibility(
  med: MedicineSafeguardInput
): {
  allowed: boolean;
  requiresPrescriptionVerification: boolean;
  reason?: string;
} {
  if (med.isRecalled) {
    return {
      allowed: false,
      requiresPrescriptionVerification: false,
      reason: `${med.medicineName} is marked as recalled and blocked from sale.`,
    };
  }

  if (med.saleRestricted || med.scheduleClass === "Restricted") {
    return {
      allowed: false,
      requiresPrescriptionVerification: false,
      reason: `${med.medicineName} is sale-restricted (${med.scheduleClass}) and cannot be billed over POS.`,
    };
  }

  const needsRx =
    med.prescriptionRequired ||
    med.scheduleClass === "Schedule H" ||
    med.scheduleClass === "Schedule H1" ||
    med.scheduleClass === "Schedule X";

  return {
    allowed: true,
    requiresPrescriptionVerification: needsRx,
  };
}
