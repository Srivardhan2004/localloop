"use client";

import { Printer } from "lucide-react";
import { useLanguage } from "@/components/i18n/language-provider";
import { Button } from "@/components/ui/button";

export function PrintReceiptButton() {
  const { t } = useLanguage();
  return (
    <Button
      type="button"
      variant="primary"
      size="sm"
      className="no-print"
      onClick={() => window.print()}
    >
      <Printer className="h-3.5 w-3.5" />
      {t("printSaveBill")}
    </Button>
  );
}
