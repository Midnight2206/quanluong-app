"use client";

import { LttpAiAutoAcceptCard } from "@/pages/dashboard/admin/LttpAiAutoAcceptCard";
import { LttpWarehouseBuyerCard } from "@/pages/dashboard/admin/LttpWarehouseBuyerCard";
import { LttpIssuePrintSettingsCard } from "./LttpIssuePrintSettingsCard";
import { LttpNguoiNhanSettingsPanel } from "./LttpNguoiNhanBulkModal";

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
        <LttpNguoiNhanSettingsPanel units={units} canWrite={canWrite} />
      ) : null}
      <LttpIssuePrintSettingsCard unitId={unitId} canWrite={canWrite} />
    </div>
  );
}
