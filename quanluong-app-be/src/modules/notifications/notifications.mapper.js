function safeHref(href) {
  const value = String(href || "").trim();
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return null;
  }
  return value.slice(0, 255);
}

function mapNotification(row) {
  if (!row) {
    return null;
  }
  return {
    id: row.id,
    type: row.type,
    severity: row.severity,
    title: row.title,
    message: row.body,
    href: safeHref(row.href),
    unitId: row.unitId ?? null,
    isRead: Boolean(row.readAt),
    readAt: row.readAt ? row.readAt.toISOString() : null,
    createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
  };
}

export { mapNotification, safeHref };
