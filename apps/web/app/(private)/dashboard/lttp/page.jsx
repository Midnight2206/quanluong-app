import { DashboardLttpIndexRedirect } from "@/pages/dashboard/DashboardTabPages";
import { quanLuongPageMeta } from "@/lib/quanLuongPageMeta";

export const metadata = quanLuongPageMeta({
  title: "Bảng giá LTTP",
  description:
    "Điều hướng tới các tab nhóm, mặt hàng, đối tác, cập nhật bảng giá và nhập Excel LTTP.",
});

export default function DashboardLttpIndexPage() {
  return <DashboardLttpIndexRedirect />;
}
