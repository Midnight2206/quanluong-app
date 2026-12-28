import { cn } from "@/utils/cn";

export function NotificationEmptyState({ compact = false }) {
  const size = compact ? 72 : 112;

  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        compact ? "gap-2 px-2 py-5" : "gap-3 px-4 py-12",
      )}
      role="status"
    >
      <svg
        aria-hidden="true"
        width={size}
        height={size}
        viewBox="0 0 112 112"
        className="shrink-0"
      >
        <circle cx="56" cy="56" r="52" fill="hsl(var(--muted))" />
        <circle cx="56" cy="56" r="40" fill="hsl(var(--primary) / 0.14)" />
        <rect
          x="30"
          y="64"
          width="52"
          height="20"
          rx="6"
          fill="hsl(var(--card))"
          stroke="hsl(var(--border))"
          strokeWidth="1.5"
        />
        <path
          d="M56 28c-8.8 0-16 6.8-16 15.2v7.6c0 2.5-1 4.9-2.7 6.7L35 60.2c-.9.9-.3 2.4 1 2.4h40c1.3 0 1.9-1.5 1-2.4l-2.3-2.7A9.4 9.4 0 0 1 72 50.8v-7.6C72 34.8 64.8 28 56 28Z"
          fill="hsl(var(--primary) / 0.2)"
          stroke="hsl(var(--primary))"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M50.5 65.2a5.5 5.5 0 0 0 11 0"
          fill="none"
          stroke="hsl(var(--primary))"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M42 73h28"
          stroke="hsl(var(--muted-foreground) / 0.45)"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M48 78.5h16"
          stroke="hsl(var(--muted-foreground) / 0.3)"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      <p className="text-sm text-muted-foreground">Không có thông báo nào</p>
    </div>
  );
}
