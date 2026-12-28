import {
  BadgeDollarSign,
  Bell,
  CircleCheck,
  FileClock,
  FilePlus,
  Megaphone,
  PackageMinus,
  PackageX,
  Undo2,
} from "lucide-react";

const NOTIFICATION_ICONS = Object.freeze({
  BadgeDollarSign,
  Bell,
  CircleCheck,
  FileClock,
  FilePlus,
  Megaphone,
  PackageMinus,
  PackageX,
  Undo2,
});

function notificationIcon(name) {
  return NOTIFICATION_ICONS[name] || Bell;
}

export { notificationIcon };
