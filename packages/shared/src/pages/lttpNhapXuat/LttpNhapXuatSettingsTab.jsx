"use client";

import { LttpAiAutoAcceptCard } from "@/pages/dashboard/admin/LttpAiAutoAcceptCard";
import { LttpWarehouseBuyerCard } from "@/pages/dashboard/admin/LttpWarehouseBuyerCard";
import { LttpIssuePrintSettingsCard } from "./LttpIssuePrintSettingsCard";
import { LttpRecipientAddressPanel } from "./LttpRecipientAddressPanel";

export function LttpNhapXuatSettingsTab({
  unitId,
  unitLabel,
  units = [],
  canWrite,
}) {
  return (
    <div className="space-y-3">
      {canWrite && unitId != null ? (
        <>
          <LttpWarehouseBuyerCard unitId={unitId} unitLabel={unitLabel} />
          <LttpAiAutoAcceptCard unitId={unitId} unitLabel={unitLabel} />
        </>
      ) : null}
      {canWrite ? (
        <LttpRecipientAddressPanel units={units} canWrite={canWrite} />
      ) : null}
      <LttpIssuePrintSettingsCard unitId={unitId} canWrite={canWrite} />
    </div>
  );
}
