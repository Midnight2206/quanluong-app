"use client";

import { useState } from "react";
import { Button } from "@/components/ui/Button";
import {
  useGetLttpWarehouseStorekeeperQuery,
  usePutLttpWarehouseStorekeeperMutation,
} from "@/features/lttp/api/lttpApi";
import { notifyError, notifySuccess } from "@/services/notify";
import { fieldClassSm as inputClass } from "@/utils/fieldClass";

function currentMonthValue() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function candidateLabel(u) {
  const name = String(u?.displayName || u?.fullName || u?.username || "").trim();
  const sig = u?.hasSignature ? "có chữ ký số" : "chưa có chữ ký số";
  return `${name} · ${sig}`;
}

export function LttpWarehouseStorekeeperCard({ unitId, canWrite = false }) {
  const monthNow = currentMonthValue();
  const { data, isLoading } = useGetLttpWarehouseStorekeeperQuery(unitId, `${monthNow}-01`, {
    skip: unitId == null,
  });
  const [putStorekeeper, { isLoading: saving }] = usePutLttpWarehouseStorekeeperMutation();
  const [userId, setUserId] = useState("");
  const [yearMonth, setYearMonth] = useState(monthNow);
  const candidates = Array.isArray(data?.candidates) ? data.candidates : [];
  const currentName = data?.signatureName || data?.name || "";
  const hasSignature = Boolean(data?.hasSignature);

  async function save() {
    if (!userId || !yearMonth) return;
    try {
      await putStorekeeper({
        unitId,
        userId: Number(userId),
        yearMonth,
      });
      notifySuccess("Đã lưu thủ kho.");
    } catch (err) {
      notifyError(err?.data?.message || err?.message || "Không lưu được thủ kho.");
    }
  }

  return (
    <div className="space-y-2 rounded-lg border border-border/70 bg-card p-3">
      <p className="text-xs font-medium text-foreground">Thủ kho</p>
      <p className="text-[11px] text-muted-foreground">
        {isLoading
          ? "Đang tải…"
          : currentName
            ? `${currentName} · ${hasSignature ? "có chữ ký số" : "chưa có chữ ký số"}`
            : "Chưa gán"}
      </p>
      {canWrite ? (
        <div className="flex flex-wrap items-end gap-2">
          <label className="min-w-[12rem] flex-1 space-y-0.5 text-[10px] text-muted-foreground">
            User
            <select
              className={`${inputClass} mt-0.5 max-lg:min-h-11 max-lg:text-base`}
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
            >
              <option value="">— Chọn —</option>
              {candidates.map((u) => (
                <option key={u.id} value={String(u.id)}>
                  {candidateLabel(u)}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-0.5 text-[10px] text-muted-foreground">
            Từ tháng
            <input
              type="month"
              className={`${inputClass} mt-0.5 max-lg:min-h-11 max-lg:text-base`}
              value={yearMonth}
              onChange={(e) => setYearMonth(e.target.value)}
            />
          </label>
          <Button
            type="button"
            size="sm"
            className="max-lg:min-h-11"
            disabled={!userId || saving}
            onClick={save}
          >
            {saving ? "Đang lưu…" : "Gán thủ kho"}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
