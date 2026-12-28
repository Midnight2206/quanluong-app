"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import {
  useGetLttpReceivingDefaultRecipientsListQuery,
  usePutLttpReceivingDefaultRecipientMutation,
} from "@/features/lttp/api/lttpApi";
import { notifyError, notifySuccess } from "@/services/notify";
import { fieldClassSm as inputClass } from "@/utils/fieldClass";

export function LttpRecipientAddressPanel({ units = [], canWrite }) {
  const { data, isLoading } = useGetLttpReceivingDefaultRecipientsListQuery();
  const [putDefault, { isLoading: saving }] = usePutLttpReceivingDefaultRecipientMutation();
  const [drafts, setDrafts] = useState({});

  useEffect(() => {
    const next = {};
    for (const item of data?.items ?? []) {
      next[item.recipientUnitId] = item.address ?? "";
    }
    setDrafts(next);
  }, [data]);

  async function save(unitId) {
    try {
      await putDefault({
        recipientUnitId: unitId,
        address: drafts[unitId] ?? "",
      }).unwrap();
      notifySuccess("Đã lưu địa chỉ.");
    } catch (err) {
      notifyError(err?.data?.message || "Không lưu được địa chỉ.");
    }
  }

  if (!units.length) {
    return null;
  }

  return (
    <div className="space-y-2 rounded-lg border border-border/70 bg-card p-3">
      <p className="text-xs font-medium text-foreground">Địa chỉ đơn vị nhận</p>
      {isLoading ? <p className="text-[11px] text-muted-foreground">Đang tải…</p> : null}
      <div className="space-y-2">
        {units.map((unit) => (
          <div key={unit.id} className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto] sm:items-center">
            <p className="truncate text-xs font-medium">{unit.name}</p>
            <input
              className={inputClass}
              value={drafts[unit.id] ?? ""}
              disabled={!canWrite}
              maxLength={500}
              aria-label={`Địa chỉ ${unit.name}`}
              onChange={(e) =>
                setDrafts((prev) => ({ ...prev, [unit.id]: e.target.value }))
              }
            />
            {canWrite ? (
              <Button
                type="button"
                variant="secondary"
                className="h-9 text-xs max-lg:min-h-11"
                disabled={saving}
                onClick={() => save(unit.id)}
              >
                Lưu
              </Button>
            ) : null}
          </div>
        ))}
      </div>
    </div>
  );
}
