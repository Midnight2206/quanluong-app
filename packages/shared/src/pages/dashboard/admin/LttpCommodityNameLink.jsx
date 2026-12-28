"use client";

import Link from "next/link";
import { lttpCommodityHref } from "@/pages/dashboard/lttpDashboardRoutes";
import { cn } from "@/utils/cn";

export function LttpCommodityNameLink({ id, name, className }) {
  if (id == null || id === "") {
    return <span className={className}>{name}</span>;
  }
  return (
    <Link
      href={lttpCommodityHref(id)}
      className={cn("text-primary underline-offset-2 hover:underline", className)}
    >
      {name}
    </Link>
  );
}
