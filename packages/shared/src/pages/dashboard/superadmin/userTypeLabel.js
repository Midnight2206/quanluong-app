export function userTypeLabel(name) {
  if (name === "nvql") return "NVQL";
  if (name === "lttp_supplier") return "NCC";
  return name || "—";
}
