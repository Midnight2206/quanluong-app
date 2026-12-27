import { NotificationsPage } from "@/pages/notifications/NotificationsPage";
import { quanLuongPageMeta } from "@/lib/quanLuongPageMeta";

export const metadata = quanLuongPageMeta({
  title: "Thông báo",
  description: "Thông báo trong ứng dụng.",
});

export default function NotificationsRoutePage() {
  return <NotificationsPage />;
}
