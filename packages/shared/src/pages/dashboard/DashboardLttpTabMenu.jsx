"use client";

import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/utils/cn";
import {
  formatLttpDashboardTabLabel,
  placeFixedDropdown,
  resolveLttpDashboardSubtabId,
} from "@/pages/dashboard/lttpDashboardSubtabs";

const HOVER_CLOSE_MS = 180;

function canHoverOpen() {
  return typeof window !== "undefined" && window.matchMedia("(hover: hover)").matches;
}

export function DashboardLttpTabMenu({ items, isActive, tabClassName }) {
  const pathname = usePathname();
  const menuId = useId();
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const closeTimerRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const [mounted, setMounted] = useState(false);
  const activeSubId = resolveLttpDashboardSubtabId(pathname);
  const label = formatLttpDashboardTabLabel(pathname);

  useEffect(() => {
    setMounted(true);
  }, []);

  const clearCloseTimer = useCallback(() => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);

  const closeMenu = useCallback(() => {
    clearCloseTimer();
    setOpen(false);
  }, [clearCloseTimer]);

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    const menu = menuRef.current;
    if (!trigger) {
      return;
    }
    const rect = trigger.getBoundingClientRect();
    const menuWidth = menu?.offsetWidth || 168;
    const menuHeight = menu?.offsetHeight || Math.max(44, items.length * 40);
    setCoords(
      placeFixedDropdown({
        triggerRect: rect,
        menuWidth,
        menuHeight,
        viewportWidth: window.innerWidth,
        viewportHeight: window.innerHeight,
      }),
    );
  }, [items.length]);

  useLayoutEffect(() => {
    if (!open) {
      return undefined;
    }
    updatePosition();
    const onWin = () => updatePosition();
    window.addEventListener("scroll", onWin, true);
    window.addEventListener("resize", onWin);
    return () => {
      window.removeEventListener("scroll", onWin, true);
      window.removeEventListener("resize", onWin);
    };
  }, [open, updatePosition, label]);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    function onKey(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMenu();
        triggerRef.current?.focus();
        return;
      }
      if (event.key === "Tab") {
        closeMenu();
        return;
      }
      if (!menuRef.current) {
        return;
      }
      const links = [...menuRef.current.querySelectorAll("a[href]")];
      if (!links.length) {
        return;
      }
      const index = links.indexOf(document.activeElement);
      if (event.key === "ArrowDown") {
        event.preventDefault();
        links[(index + 1 + links.length) % links.length].focus();
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        links[(index - 1 + links.length) % links.length].focus();
      } else if (event.key === "Home") {
        event.preventDefault();
        links[0].focus();
      } else if (event.key === "End") {
        event.preventDefault();
        links[links.length - 1].focus();
      }
    }
    function onPointerDown(event) {
      const target = event.target;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      closeMenu();
    }
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open, closeMenu]);

  useEffect(() => () => clearCloseTimer(), [clearCloseTimer]);

  function openMenu() {
    clearCloseTimer();
    setOpen(true);
  }

  function scheduleHoverClose() {
    clearCloseTimer();
    closeTimerRef.current = setTimeout(() => setOpen(false), HOVER_CLOSE_MS);
  }

  function onTriggerClick(event) {
    if (!items.length) {
      return;
    }
    const hoverCapable = canHoverOpen();
    if (!hoverCapable) {
      event.preventDefault();
      setOpen((prev) => !prev);
      return;
    }
    if (!isActive) {
      closeMenu();
      return;
    }
    event.preventDefault();
    setOpen((prev) => !prev);
  }

  function onTriggerKeyDown(event) {
    if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
      if (!items.length) {
        return;
      }
      if (event.key === "Enter" && !open && !isActive && canHoverOpen()) {
        return;
      }
      event.preventDefault();
      openMenu();
      requestAnimationFrame(() => {
        menuRef.current?.querySelector("a[href]")?.focus();
      });
    }
  }

  const triggerClass = cn(
    typeof tabClassName === "function" ? tabClassName({ isActive }) : tabClassName,
    "inline-flex items-center gap-0.5",
  );

  return (
    <div
      role="presentation"
      className="relative shrink-0"
      onPointerEnter={() => {
        if (canHoverOpen() && items.length) {
          openMenu();
        }
      }}
      onPointerLeave={() => {
        if (canHoverOpen()) {
          scheduleHoverClose();
        }
      }}
    >
      <Link
        ref={triggerRef}
        href="/dashboard/lttp"
        role="tab"
        aria-expanded={items.length ? open : undefined}
        aria-controls={items.length ? menuId : undefined}
        className={triggerClass}
        onClick={onTriggerClick}
        onKeyDown={onTriggerKeyDown}
      >
        <span className="whitespace-nowrap">{label}</span>
        {items.length ? <ChevronDown className="size-3.5 shrink-0 opacity-70" aria-hidden /> : null}
      </Link>
      {mounted && open && items.length
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              aria-label="Mục bảng giá LTTP"
              data-local-scroll="true"
              className="fixed z-[120] min-w-[10.5rem] rounded-md border border-border bg-card py-1 text-card-foreground shadow-float"
              style={{ top: coords.top, left: coords.left }}
              onPointerEnter={() => {
                if (canHoverOpen()) {
                  openMenu();
                }
              }}
              onPointerLeave={() => {
                if (canHoverOpen()) {
                  scheduleHoverClose();
                }
              }}
            >
              {items.map((item) => {
                const selected = activeSubId === item.id;
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    role="menuitem"
                    className={cn(
                      "flex min-h-9 items-center px-3 py-2 text-xs font-medium sm:text-sm max-lg:min-h-11",
                      selected ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    )}
                    onClick={closeMenu}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
