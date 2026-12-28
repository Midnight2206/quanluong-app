import { RouteApiGuard } from "@/hocs/RouteApiGuard";
import { LttpNhapXuatPage } from "@/pages/lttpNhapXuat/LttpNhapXuatPage";
import { quanLuongPageMeta } from "@/lib/quanLuongPageMeta";

export const metadata = quanLuongPageMeta({
  title: "Cài đặt nhập xuất LTTP",
  description:
    "Người mua kho, AI tự chốt mã, người nhận theo đơn vị nhận và mẫu in phiếu xuất.",
});

/** Cùng Shell tab Nhập xuất — segment ép tab Cài đặt (`forcedActiveTabId`). */
export default function LttpNhapXuatSettingsRoutePage() {
  return (
    <RouteApiGuard routeAccessKey="nav-lttp-nhap-xuat">
      <LttpNhapXuatPage />
    </RouteApiGuard>
  );
}
