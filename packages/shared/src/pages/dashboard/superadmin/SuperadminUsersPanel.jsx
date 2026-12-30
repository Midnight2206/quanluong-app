import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useDraftPersist } from "@/hooks/useDraftPersist";
import { Loader2, Power, Trash2, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { IconButton } from "@/components/ui/IconButton";
import { Card, CardContent } from "@/components/ui/Card";
import { StickyResponsiveTable } from "@/components/common/StickyHorizontalTable";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import {
  getLttpSupplierUserLinksQueryOptions,
  useLttpSupplierCatalogQuery,
} from "@/features/lttp-supplier/api/lttpSupplierApi";
import { useGetTypesQuery } from "@/features/types/api/typesApi";
import { useGetUnitsQuery } from "@/features/units/api/unitsApi";
import {
  useCreateUserMutation,
  useDeleteUserMutation,
  useGetUsersQuery,
  usePatchUserMutation,
} from "@/features/users/api/usersApi";
import { useCurrentUser, useHasPermission } from "@/features/auth/model/authSlice";
import { PERMISSIONS } from "@/features/permissions/constants/permissions";
import { notifyNoDeletePermission } from "@/features/permissions/permissionUi";
import { useConfirm } from "@/contexts/ConfirmProvider";
import { cn } from "@/utils/cn";
import { toSortedCopy } from "@/utils/toSortedCopy";
import { notifyError, notifySuccess } from "@/services/notify";
import {
  supplierCreateBlockReason,
  supplierCreateBody,
  supplierEditBlockReason,
  supplierEditPatch,
  supplierIdsFromLinks,
} from "./supplierUserForm.js";
import { userTypeLabel } from "./userTypeLabel.js";
import { fieldClassSm as inputClass } from "@/utils/fieldClass";

function sortUnitsByPath(units) {
  return toSortedCopy(units, (a, b) => (a.path || "").localeCompare(b.path || ""));
}

function toggleSupplierId(list, supplierId) {
  return list.includes(supplierId)
    ? list.filter((id) => id !== supplierId)
    : [...list, supplierId];
}

const USER_TABLE_COLS = [
  ["4.5rem", "Mã"],
  ["9.5rem", "Họ tên"],
  ["8rem", "Tên đăng nhập"],
  ["11rem", "Email"],
  ["7.5rem", "Điện thoại"],
  ["6.5rem", "Vai trò"],
  ["8rem", "Đơn vị"],
  ["7.5rem", "Chức danh"],
  ["3.5rem", "HT"],
  ["8.5rem", "Thao tác"],
];

const userCellClass = "overflow-hidden text-ellipsis whitespace-nowrap px-2 py-1.5 align-middle";

export function SuperadminUsersPanel({ section = "all" } = {}) {
  const showCreate = section !== "list";
  const showList = section !== "create";
  const queryClient = useQueryClient();
  const confirm = useConfirm();
  const currentUser = useCurrentUser();
  const canDelete = useHasPermission(PERMISSIONS.USERS_DELETE);
  const canPatch = useHasPermission(PERMISSIONS.USERS_PATCH);
  const isDesktop = useMediaQuery("(min-width: 1024px)");
  const { data: users = [], isLoading, isError } = useGetUsersQuery();
  const { data: types = [] } = useGetTypesQuery();
  const { data: units = [] } = useGetUnitsQuery();
  const sortedUnits = useMemo(() => sortUnitsByPath(units), [units]);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [typeId, setTypeId] = useState("");
  const [unitId, setUnitId] = useState("");
  const [supplierIds, setSupplierIds] = useState([]);
  const selectedUnitDepth = useMemo(() => {
    if (!unitId) return null;
    return sortedUnits.find((u) => String(u.id) === String(unitId))?.depth ?? null;
  }, [unitId, sortedUnits]);
  const typesForCreate = useMemo(() => {
    if (selectedUnitDepth != null && selectedUnitDepth !== 0) {
      return types.filter((t) => t.name !== "admin");
    }
    return types;
  }, [types, selectedUnitDepth]);
  const selectedTypeName = useMemo(
    () => typesForCreate.find((t) => String(t.id) === String(typeId))?.name ?? "",
    [typeId, typesForCreate],
  );
  const isSupplierCreateType = selectedTypeName === "lttp_supplier";
  const includePhone = selectedTypeName !== "superadmin";

  const [createUser, { isLoading: isCreating }] = useCreateUserMutation();
  const [patchUser, { isLoading: isPatching }] = usePatchUserMutation();
  const [deleteUser, { isLoading: isDeleting }] = useDeleteUserMutation();
  const [deletingUserId, setDeletingUserId] = useState(null);
  const [togglingUserId, setTogglingUserId] = useState(null);
  const [editingSupplierUser, setEditingSupplierUser] = useState(null);
  const [editingSupplierIds, setEditingSupplierIds] = useState([]);
  const [loadingSupplierUserId, setLoadingSupplierUserId] = useState(null);
  const [savingSupplierUserId, setSavingSupplierUserId] = useState(null);
  const [editingUser, setEditingUser] = useState(null);
  const [editFullName, setEditFullName] = useState("");
  const [editRankFull, setEditRankFull] = useState("");
  const [editRankAbbr, setEditRankAbbr] = useState("");
  const [editDepartment, setEditDepartment] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editJobTitle, setEditJobTitle] = useState("");
  const [editDonViCapTren, setEditDonViCapTren] = useState("");
  const [editDonVi, setEditDonVi] = useState("");
  const [editTypeId, setEditTypeId] = useState("");
  const [editUnitId, setEditUnitId] = useState("");
  const [editMonth, setEditMonth] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);
  const shouldLoadSupplierCatalog = isSupplierCreateType || editingSupplierUser != null;
  // Load /lttp-supplier/catalog only when the create/editor supplier UI is visible.
  const {
    data: supplierCatalogData,
    isLoading: isSupplierCatalogLoading,
    isError: isSupplierCatalogError,
  } =
    useLttpSupplierCatalogQuery({ skip: !shouldLoadSupplierCatalog });
  const suppliers = useMemo(
    () => (Array.isArray(supplierCatalogData?.suppliers) ? supplierCatalogData.suppliers : []),
    [supplierCatalogData],
  );
  const hasEmptySupplierCatalog = !isSupplierCatalogLoading && !isSupplierCatalogError && suppliers.length === 0;

  const {
    draft: createUserDraft,
    setDraftPayload: persistCreateUser,
    clear: clearCreateUserDraft,
    ready: createUserPersistReady,
  } = useDraftPersist({ draftType: "sa-users-create", scopeId: "global" });
  const createUserHydratedRef = useRef(false);
  const createUserReadyRef = useRef(false);

  useLayoutEffect(() => {
    if (!createUserPersistReady || createUserHydratedRef.current) {
      return;
    }
    createUserHydratedRef.current = true;
    const s = createUserDraft;
    if (s) {
      if (typeof s.username === "string") {
        setUsername(s.username);
      }
      if (typeof s.email === "string") {
        setEmail(s.email);
      }
      if (typeof s.fullName === "string") {
        setFullName(s.fullName);
      }
      if (typeof s.phoneNumber === "string") {
        setPhoneNumber(s.phoneNumber);
      }
      if (s.typeId !== undefined) {
        setTypeId(s.typeId);
      }
      if (s.unitId !== undefined) {
        setUnitId(s.unitId);
      }
      if (Array.isArray(s.supplierIds)) {
        setSupplierIds(
          s.supplierIds
            .map((id) => Number(id))
            .filter((id) => Number.isFinite(id)),
        );
      }
    }
    createUserReadyRef.current = true;
  }, [createUserPersistReady]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!createUserReadyRef.current || !createUserPersistReady) {
      return;
    }
    persistCreateUser({
      username,
      email,
      fullName,
      phoneNumber,
      typeId,
      unitId,
      supplierIds,
    });
  }, [
    username,
    email,
    fullName,
    phoneNumber,
    typeId,
    unitId,
    supplierIds,
    createUserPersistReady,
    persistCreateUser,
  ]);

  async function onCreateUser(e) {
    e.preventDefault();
    const blockReason = supplierCreateBlockReason({
      isSupplierCreateType,
      catalogFailed: isSupplierCatalogError,
      supplierIds,
      username,
      email,
      password,
      fullName,
      typeId,
    });
    if (blockReason) {
      notifyError(blockReason);
      return;
    }
    try {
      await createUser(supplierCreateBody({
        isSupplierCreateType,
        supplierIds,
        unitId,
        username,
        email,
        password,
        fullName,
        typeId,
        phoneNumber,
        includePhone,
      })).unwrap();
      notifySuccess("Đã tạo người dùng.");
      setUsername("");
      setEmail("");
      setPassword("");
      setFullName("");
      setPhoneNumber("");
      setTypeId("");
      setUnitId("");
      setSupplierIds([]);
      void clearCreateUserDraft();
    } catch (err) {
      notifyError(err?.data?.message || "Không tạo được người dùng.");
    }
  }

  async function onDeleteUser(user) {
    if (!canDelete) {
      notifyNoDeletePermission();
      return;
    }
    if (currentUser?.id != null && Number(currentUser.id) === Number(user.id)) {
      notifyError("Không xóa tài khoản đang đăng nhập.");
      return;
    }
    const ok = await confirm({
      title: "Xóa người dùng?",
      message: `${user.profile?.fullName || user.username} (#${user.id}) sẽ bị xóa mềm và không đăng nhập được nữa.`,
      confirmLabel: "Xóa",
      variant: "danger",
    });
    if (!ok) return;
    setDeletingUserId(user.id);
    try {
      await deleteUser(user.id).unwrap();
      notifySuccess("Đã xóa người dùng.");
    } catch (err) {
      notifyError(err?.data?.message || "Không xóa được người dùng.");
    } finally {
      setDeletingUserId(null);
    }
  }

  async function toggleActive(u) {
    setTogglingUserId(u.id);
    try {
      await patchUser({ id: u.id, isActive: !u.isActive }).unwrap();
      notifySuccess(
        u.isActive
          ? "Đã vô hiệu hoá tài khoản."
          : "Đã kích hoạt lại tài khoản.",
      );
    } catch (err) {
      notifyError(err?.data?.message || "Không cập nhật được trạng thái.");
    } finally {
      setTogglingUserId(null);
    }
  }

  async function openSupplierEditor(user) {
    setLoadingSupplierUserId(user.id);
    try {
      // Fetch /lttp-supplier/users/:id/links before opening the editor.
      const data = await queryClient.fetchQuery(
        getLttpSupplierUserLinksQueryOptions(user.id),
      );
      setEditingSupplierIds(supplierIdsFromLinks(data));
      setEditingSupplierUser(user);
    } catch (err) {
      notifyError(err?.data?.message || "Không tải được danh sách nhà cung cấp.");
    } finally {
      setLoadingSupplierUserId(null);
    }
  }

  function closeSupplierEditor() {
    setEditingSupplierUser(null);
    setEditingSupplierIds([]);
  }

  function currentMonthValue() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
  }

  function isLevel1Depth(depth) {
    if (typeof depth === "string") return depth.trim() === "0";
    return Number.isInteger(depth) && depth === 0;
  }

  function canEditUserProfile(user) {
    if (!canPatch) return false;
    const isSuperadmin = currentUser?.type?.name === "superadmin";
    const isLevel1Admin =
      currentUser?.type?.name === "admin" && isLevel1Depth(currentUser?.unit?.depth);
    if (user?.type?.name === "lttp_supplier" || user?.type?.name === "superadmin") {
      return isSuperadmin;
    }
    return isSuperadmin || isLevel1Admin;
  }

  function canEditLevel2User(user) {
    if (!canPatch) return false;
    if (user?.type?.name === "lttp_supplier" || user?.type?.name === "superadmin") return false;
    const actorDepth = currentUser?.unit?.depth;
    const isLevel1Admin = currentUser?.type?.name === "admin" && isLevel1Depth(actorDepth);
    const isSuperadmin = currentUser?.type?.name === "superadmin";
    if (!isLevel1Admin && !isSuperadmin) return false;
    return Number(user?.unit?.depth) === 1;
  }

  function openUserEditor(user) {
    setEditingUser(user);
    setEditFullName(user.profile?.fullName || "");
    setEditRankFull(user.profile?.rankFull || "");
    setEditRankAbbr(user.profile?.rankAbbr || "");
    setEditDepartment(user.profile?.department || "");
    setEditPhone(user.profile?.phoneNumber || "");
    setEditJobTitle(user.profile?.jobTitle || "");
    setEditDonViCapTren(user.profile?.donViCapTren || "");
    setEditDonVi(user.profile?.donVi || "");
    setEditTypeId(user.type?.id != null ? String(user.type.id) : "");
    setEditUnitId(user.unit?.id != null ? String(user.unit.id) : "");
    setEditMonth(currentMonthValue());
  }

  function closeUserEditor() {
    setEditingUser(null);
  }

  async function saveUserEditor() {
    if (!editingUser) return;
    const canChangeRole = canEditLevel2User(editingUser);
    const nextUnitId = editUnitId ? Number(editUnitId) : null;
    const unitChanged =
      canChangeRole && Number(editingUser.unit?.id || 0) !== Number(nextUnitId || 0);
    const nextTypeName = types.find((t) => String(t.id) === String(editTypeId))?.name ?? "";
    const nvqlRoleChanged =
      canChangeRole && (editingUser.type?.name === "nvql") !== (nextTypeName === "nvql");
    if ((unitChanged || nvqlRoleChanged) && !/^\d{4}-\d{2}$/.test(editMonth)) {
      notifyError("Chọn tháng hiệu lực.");
      return;
    }
    const body = {
      id: editingUser.id,
      profile: {
        fullName: editFullName.trim(),
        rankFull: editRankFull.trim() || null,
        rankAbbr: editRankAbbr.trim() || null,
        department: editDepartment.trim() || null,
        phoneNumber: editPhone.trim() || null,
        jobTitle: editJobTitle.trim() || null,
        donViCapTren: editDonViCapTren.trim() || null,
        donVi: editDonVi.trim() || null,
      },
    };
    if (canChangeRole && editTypeId) {
      body.typeId = Number(editTypeId);
    }
    if (unitChanged) {
      body.unitId = nextUnitId;
    }
    if (unitChanged || nvqlRoleChanged) {
      body.unitEffectiveMonth = editMonth;
    }
    setSavingEdit(true);
    try {
      await patchUser(body).unwrap();
      notifySuccess("Đã lưu.");
      closeUserEditor();
    } catch (err) {
      const details = err?.data?.error?.details ?? err?.data?.details;
      if (err?.status === 409 && details?.existingNvqlId) {
        const ok = await confirm({
          title: "Đổi NVQL?",
          message: `${details.existingNvqlName || "NVQL cũ"} (#${details.existingNvqlId}) sẽ về loại user.`,
          confirmLabel: "Xác nhận",
        });
        if (ok) {
          try {
            await patchUser({ ...body, confirmReplaceNvql: true }).unwrap();
            notifySuccess("Đã lưu.");
            closeUserEditor();
          } catch (retryErr) {
            notifyError(retryErr?.data?.message || "Không lưu được.");
          }
        }
      } else {
        notifyError(err?.data?.message || "Không lưu được.");
      }
    } finally {
      setSavingEdit(false);
    }
  }

  async function saveSupplierEditor() {
    if (!editingSupplierUser) {
      return;
    }
    const blockReason = supplierEditBlockReason(editingSupplierIds);
    if (blockReason) {
      notifyError(blockReason);
      return;
    }
    setSavingSupplierUserId(editingSupplierUser.id);
    try {
      await patchUser(supplierEditPatch(editingSupplierUser.id, editingSupplierIds)).unwrap();
      notifySuccess("Đã cập nhật nhà cung cấp.");
      closeSupplierEditor();
    } catch (err) {
      notifyError(err?.data?.message || "Không cập nhật được nhà cung cấp.");
    } finally {
      setSavingSupplierUserId(null);
    }
  }

  return (
    <Card className="shadow-soft min-w-0">
      <CardContent className="min-w-0 space-y-3">
        {showCreate ? (
        <form
          data-local-commit-form="true"
          onSubmit={onCreateUser}
          className="grid shrink-0 gap-2 rounded-lg border border-border/70 bg-card p-2 sm:grid-cols-2 lg:grid-cols-3"
        >
          <label className="space-y-0.5" htmlFor="ql-sa-users-create-username">
            <span className="text-[11px] font-medium text-muted-foreground">
              Username
            </span>
            <input
              id="ql-sa-users-create-username"
              name="username"
              className={inputClass}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </label>
          <label className="space-y-0.5" htmlFor="ql-sa-users-create-email">
            <span className="text-[11px] font-medium text-muted-foreground">
              Email
            </span>
            <input
              id="ql-sa-users-create-email"
              name="email"
              className={inputClass}
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label className="space-y-0.5" htmlFor="ql-sa-users-create-password">
            <span className="text-[11px] font-medium text-muted-foreground">
              Mật khẩu
            </span>
            <input
              id="ql-sa-users-create-password"
              name="password"
              className={inputClass}
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          <label className="space-y-0.5" htmlFor="ql-sa-users-create-fullName">
            <span className="text-[11px] font-medium text-muted-foreground">
              Họ tên (profile)
            </span>
            <input
              id="ql-sa-users-create-fullName"
              name="fullName"
              className={inputClass}
              autoComplete="name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
            />
          </label>
          {includePhone ? (
            <label className="space-y-0.5" htmlFor="ql-sa-users-create-phone">
              <span className="text-[11px] font-medium text-muted-foreground">
                Số điện thoại
              </span>
              <input
                id="ql-sa-users-create-phone"
                name="phoneNumber"
                className={inputClass}
                autoComplete="tel"
                maxLength={30}
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value)}
              />
            </label>
          ) : null}
          <label className="space-y-0.5" htmlFor="ql-sa-users-create-typeId">
            <span className="text-[11px] font-medium text-muted-foreground">
              Vai trò (Type)
            </span>
            <select
              id="ql-sa-users-create-typeId"
              name="typeId"
              className={cn(inputClass, "py-1.5")}
              value={typeId}
              onChange={(e) => setTypeId(e.target.value)}
            >
              <option value="">— Chọn —</option>
              {typesForCreate.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
          {isSupplierCreateType ? (
            <fieldset className="space-y-1 rounded-lg border border-border/70 px-3 py-2 sm:col-span-2">
              <legend className="px-1 text-[11px] font-medium text-muted-foreground">
                Nhà cung cấp
              </legend>
              {isSupplierCatalogLoading ? (
                <p className="text-xs text-muted-foreground">Đang tải nhà cung cấp…</p>
              ) : isSupplierCatalogError ? (
                <p className="text-xs text-muted-foreground">
                  Không tải được danh sách nhà cung cấp.
                </p>
              ) : hasEmptySupplierCatalog ? (
                <p className="text-xs text-muted-foreground">Chưa có nhà cung cấp.</p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {suppliers.map((supplier) => {
                    const supplierId = Number(supplier.id);
                    return (
                      <label
                        key={supplier.id}
                        className="flex items-start gap-2 rounded-lg border border-border/60 px-2 py-1.5 text-xs"
                      >
                        <input
                          type="checkbox"
                          className="mt-0.5"
                          checked={supplierIds.includes(supplierId)}
                          onChange={() => setSupplierIds((current) => toggleSupplierId(current, supplierId))}
                        />
                        <span>{supplier.level1UnitName} — {supplier.name}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </fieldset>
          ) : (
            <label className="space-y-0.5" htmlFor="ql-sa-users-create-unitId">
              <span className="text-[11px] font-medium text-muted-foreground">
                Đơn vị
              </span>
              <select
                id="ql-sa-users-create-unitId"
                name="unitId"
                className={cn(inputClass, "py-1.5")}
                value={unitId}
                onChange={(e) => {
                  const next = e.target.value;
                  setUnitId(next);
                  const depth = sortedUnits.find((u) => String(u.id) === String(next))?.depth;
                  if (depth != null && depth !== 0) {
                    const adminType = types.find((t) => t.name === "admin");
                    if (adminType && String(typeId) === String(adminType.id)) {
                      setTypeId("");
                    }
                  }
                }}
              >
                <option value="">— Không gán —</option>
                {sortedUnits.map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {"—".repeat(unit.depth + 1)} {unit.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="flex items-end sm:col-span-2 lg:col-span-3">
            <Button
              type="submit"
              disabled={
                isCreating
                || (isSupplierCreateType && (isSupplierCatalogLoading || isSupplierCatalogError))
              }
              className="gap-1.5 px-3 py-1.5 text-xs"
              title="Tạo người dùng"
            >
              {isCreating ? (
                <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden />
              ) : (
                <UserPlus className="size-4 shrink-0" aria-hidden />
              )}
              <span>{isCreating ? "Đang tạo…" : "Tạo người dùng"}</span>
            </Button>
          </div>
        </form>
        ) : null}

        {showList && isLoading ? (
          <p className="shrink-0 text-xs text-muted-foreground">Đang tải…</p>
        ) : null}
        {showList && isError ? (
          <p className="shrink-0 text-xs text-destructive">
            Không tải được danh sách (users.read).
          </p>
        ) : null}

        {showList && !isLoading && !isError ? (
          isDesktop ? (
            <div className="min-w-0">
              <StickyResponsiveTable stickyLevel={1} className="border-border/70">
                <table
                  className="table-fixed border-collapse text-left text-xs sm:text-sm"
                  style={{ width: "74.5rem" }}
                >
                  <colgroup>
                    {USER_TABLE_COLS.map(([width, label]) => (
                      <col key={label} style={{ width }} />
                    ))}
                  </colgroup>
                  <thead>
                    <tr className="border-b border-border bg-secondary/40 text-[11px] uppercase tracking-wide text-muted-foreground">
                      {USER_TABLE_COLS.map(([width, label]) => (
                        <th
                          key={label}
                          className={cn(
                            userCellClass,
                            "font-medium",
                            label === "Thao tác" && "text-right",
                          )}
                          style={{ width }}
                        >
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((u) => (
                      <tr
                        key={u.id}
                        className="border-b border-border/60 hover:bg-secondary/20"
                      >
                        <td className={cn(userCellClass, "tabular-nums")}>{u.id}</td>
                        <td className={cn(userCellClass, "font-medium")} title={u.profile?.fullName || u.username}>
                          {u.profile?.fullName || u.username}
                        </td>
                        <td className={userCellClass} title={u.username}>
                          {u.username || "—"}
                        </td>
                        <td className={userCellClass} title={u.email}>
                          {u.email || "—"}
                        </td>
                        <td className={userCellClass}>{u.profile?.phoneNumber || "—"}</td>
                        <td className={cn(userCellClass, "text-muted-foreground")}>
                          {userTypeLabel(u.type?.name)}
                        </td>
                        <td className={cn(userCellClass, "text-muted-foreground")} title={u.unit?.name ?? ""}>
                          {u.unit?.name ?? "—"}
                        </td>
                        <td className={cn(userCellClass, "text-muted-foreground")} title={u.jobTitle?.name ?? ""}>
                          {u.jobTitle?.name ?? "—"}
                        </td>
                        <td className={userCellClass}>{u.isActive ? "✓" : "—"}</td>
                        <td className={cn(userCellClass, "overflow-visible text-right")}>
                          <div className="flex justify-end gap-2">
                            {canEditUserProfile(u) ? (
                              <Button
                                type="button"
                                variant="outline"
                                className="px-3 py-1.5 text-xs"
                                disabled={isPatching || savingEdit}
                                onClick={() => openUserEditor(u)}
                              >
                                Sửa
                              </Button>
                            ) : null}
                            {u.type?.name === "lttp_supplier" ? (
                              <Button
                                type="button"
                                variant="outline"
                                className="px-3 py-1.5 text-xs"
                                disabled={isPatching || loadingSupplierUserId != null}
                                onClick={() => openSupplierEditor(u)}
                              >
                                {loadingSupplierUserId === u.id ? "Đang tải…" : "Sửa nhà cung cấp"}
                              </Button>
                            ) : null}
                            <IconButton
                              label={u.isActive ? "Vô hiệu" : "Kích hoạt"}
                              variant={u.isActive ? "danger" : "primary"}
                              disabled={isPatching || togglingUserId != null || loadingSupplierUserId != null || deletingUserId != null}
                              loading={togglingUserId === u.id}
                              onClick={() => toggleActive(u)}
                            >
                              <Power aria-hidden />
                            </IconButton>
                            <IconButton
                              label="Xóa"
                              variant="danger"
                              disabled={isDeleting || deletingUserId != null || togglingUserId != null}
                              loading={deletingUserId === u.id}
                              onClick={() => onDeleteUser(u)}
                            >
                              <Trash2 aria-hidden />
                            </IconButton>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </StickyResponsiveTable>
            </div>
          ) : (
            <div className="space-y-0 px-3 sm:space-y-2 sm:px-0">
              {users.map((u) => (
                <article
                  key={u.id}
                  className="-mx-3 rounded-none border-x-0 border-y border-border/70 bg-card p-3 shadow-sm first:border-t sm:mx-0 sm:rounded-xl sm:border sm:border-border/70"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground">
                        {u.profile?.fullName || u.username}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        #{u.id}
                        {u.username ? ` · @${u.username}` : ""}
                        {u.email ? ` · ${u.email}` : ""}
                      </p>
                    </div>
                    <span
                      className="shrink-0 rounded-lg bg-muted/50 px-1.5 py-0.5 text-[10px] font-medium uppercase text-muted-foreground"
                      aria-label={u.isActive ? "Đang hoạt động" : "Đã vô hiệu"}
                    >
                      {u.isActive ? "HT" : "—"}
                    </span>
                  </div>

                  <dl className="mt-2 space-y-1 text-[11px]">
                    <div className="flex gap-2">
                      <dt className="shrink-0 text-muted-foreground">Vai trò</dt>
                      <dd className="min-w-0 flex-1 text-right text-foreground">
                        {userTypeLabel(u.type?.name)}
                      </dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="shrink-0 text-muted-foreground">Đơn vị</dt>
                      <dd className="min-w-0 flex-1 truncate text-right text-foreground">
                        {u.unit?.name ?? "—"}
                      </dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="shrink-0 text-muted-foreground">Điện thoại</dt>
                      <dd className="min-w-0 flex-1 truncate text-right text-foreground">
                        {u.profile?.phoneNumber || "—"}
                      </dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="shrink-0 text-muted-foreground">Chức danh</dt>
                      <dd className="min-w-0 flex-1 truncate text-right text-foreground">
                        {u.jobTitle?.name ?? "—"}
                      </dd>
                    </div>
                  </dl>

                  <div className="mt-3 flex justify-end gap-2 border-t border-border/60 pt-3">
                    {canEditUserProfile(u) ? (
                      <Button
                        type="button"
                        variant="outline"
                        className="px-3 py-1.5 text-xs max-lg:min-h-11"
                        disabled={isPatching || savingEdit}
                        onClick={() => openUserEditor(u)}
                      >
                        Sửa
                      </Button>
                    ) : null}
                    {u.type?.name === "lttp_supplier" ? (
                      <Button
                        type="button"
                        variant="outline"
                        className="px-3 py-1.5 text-xs"
                        disabled={isPatching || loadingSupplierUserId != null}
                        onClick={() => openSupplierEditor(u)}
                      >
                        {loadingSupplierUserId === u.id ? "Đang tải…" : "Sửa nhà cung cấp"}
                      </Button>
                    ) : null}
                    <IconButton
                      label={u.isActive ? "Vô hiệu" : "Kích hoạt"}
                      variant={u.isActive ? "danger" : "primary"}
                      disabled={isPatching || togglingUserId != null || loadingSupplierUserId != null || deletingUserId != null}
                      loading={togglingUserId === u.id}
                      onClick={() => toggleActive(u)}
                    >
                      <Power aria-hidden />
                    </IconButton>
                    <IconButton
                      label="Xóa"
                      variant="danger"
                      disabled={isDeleting || deletingUserId != null || togglingUserId != null}
                      loading={deletingUserId === u.id}
                      onClick={() => onDeleteUser(u)}
                    >
                      <Trash2 aria-hidden />
                    </IconButton>
                  </div>
                </article>
              ))}
            </div>
          )
        ) : null}
      </CardContent>

      {editingSupplierUser ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
          role="presentation"
        >
          <button
            type="button"
            className="absolute inset-0 bg-background/80 backdrop-blur-[1px]"
            aria-label="Đóng"
            onClick={closeSupplierEditor}
            disabled={savingSupplierUserId != null}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="supplier-editor-title"
            className="relative w-full max-w-lg rounded-t-xl border border-border bg-card shadow-lg sm:rounded-xl"
          >
            <div className="space-y-1 border-b border-border px-4 pb-3 pt-4 sm:px-5">
              <p
                id="supplier-editor-title"
                className="text-[10px] font-semibold uppercase tracking-wide text-primary"
              >
                Sửa nhà cung cấp
              </p>
              <p className="text-sm text-muted-foreground">
                Người dùng:{" "}
                <span className="font-medium text-foreground">
                  {editingSupplierUser.profile?.fullName || editingSupplierUser.username}
                </span>
              </p>
            </div>

            <div className="space-y-3 px-4 py-4 sm:px-5">
              {isSupplierCatalogLoading ? (
                <p className="text-sm text-muted-foreground">Đang tải nhà cung cấp…</p>
              ) : isSupplierCatalogError ? (
                <p className="text-sm text-muted-foreground">
                  Không tải được danh sách nhà cung cấp.
                </p>
              ) : hasEmptySupplierCatalog ? (
                <p className="text-sm text-muted-foreground">Chưa có nhà cung cấp.</p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {suppliers.map((supplier) => {
                    const supplierId = Number(supplier.id);
                    return (
                      <label
                        key={supplier.id}
                        className="flex items-start gap-2 rounded-lg border border-border/60 px-3 py-2 text-sm"
                      >
                        <input
                          type="checkbox"
                          className="mt-1"
                          checked={editingSupplierIds.includes(supplierId)}
                          onChange={() =>
                            setEditingSupplierIds((current) => toggleSupplierId(current, supplierId))
                          }
                          disabled={savingSupplierUserId != null}
                        />
                        <span>{supplier.level1UnitName} — {supplier.name}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-border px-4 py-3 sm:px-5">
              <Button
                type="button"
                variant="ghost"
                className="px-3 py-1.5 text-xs"
                disabled={savingSupplierUserId != null}
                onClick={closeSupplierEditor}
              >
                Huỷ
              </Button>
              <Button
                type="button"
                variant="primary"
                className="px-3 py-1.5 text-xs"
                disabled={
                  savingSupplierUserId != null ||
                  isSupplierCatalogLoading ||
                  isSupplierCatalogError ||
                  suppliers.length === 0
                }
                onClick={saveSupplierEditor}
              >
                {savingSupplierUserId != null ? "Đang lưu…" : "Lưu"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {editingUser ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4"
          role="presentation"
        >
          <button
            type="button"
            className="absolute inset-0 bg-background/80 backdrop-blur-[1px]"
            aria-label="Đóng"
            onClick={closeUserEditor}
            disabled={savingEdit}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="user-editor-title"
            className="relative flex max-h-dvh w-full max-w-lg flex-col overflow-hidden rounded-t-xl border border-border bg-card shadow-lg sm:max-h-[44rem] sm:rounded-xl"
          >
            <div className="space-y-1 border-b border-border px-4 pb-3 pt-4 sm:px-5">
              <p id="user-editor-title" className="text-sm font-semibold text-foreground">
                Sửa người dùng
              </p>
              <p className="text-xs text-muted-foreground">
                {editingUser.username} · #{editingUser.id}
              </p>
            </div>
            <div data-local-scroll="true" className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-5">
              <label className="block space-y-0.5">
                <span className="text-[11px] font-medium text-muted-foreground">Họ tên</span>
                <input
                  className={`${inputClass} max-lg:min-h-11 max-lg:text-base`}
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                />
              </label>
              <div className="grid gap-2 sm:grid-cols-2">
                <label className="block space-y-0.5">
                  <span className="text-[11px] font-medium text-muted-foreground">Cấp bậc</span>
                  <input
                    className={`${inputClass} max-lg:min-h-11 max-lg:text-base`}
                    value={editRankFull}
                    onChange={(e) => setEditRankFull(e.target.value)}
                  />
                </label>
                <label className="block space-y-0.5">
                  <span className="text-[11px] font-medium text-muted-foreground">Cấp bậc viết tắt</span>
                  <input
                    className={`${inputClass} max-lg:min-h-11 max-lg:text-base`}
                    value={editRankAbbr}
                    onChange={(e) => setEditRankAbbr(e.target.value)}
                  />
                </label>
              </div>
              <label className="block space-y-0.5">
                <span className="text-[11px] font-medium text-muted-foreground">Chức vụ</span>
                <input
                  className={`${inputClass} max-lg:min-h-11 max-lg:text-base`}
                  value={editJobTitle}
                  onChange={(e) => setEditJobTitle(e.target.value)}
                />
              </label>
              <label className="block space-y-0.5">
                <span className="text-[11px] font-medium text-muted-foreground">Bộ phận</span>
                <input
                  className={`${inputClass} max-lg:min-h-11 max-lg:text-base`}
                  value={editDepartment}
                  onChange={(e) => setEditDepartment(e.target.value)}
                />
              </label>
              {editingUser.type?.name !== "superadmin" ? (
                <label className="block space-y-0.5">
                  <span className="text-[11px] font-medium text-muted-foreground">Điện thoại</span>
                  <input
                    className={`${inputClass} max-lg:min-h-11 max-lg:text-base`}
                    value={editPhone}
                    onChange={(e) => setEditPhone(e.target.value)}
                  />
                </label>
              ) : null}
              <label className="block space-y-0.5">
                <span className="text-[11px] font-medium text-muted-foreground">Đơn vị cấp trên</span>
                <input
                  className={`${inputClass} max-lg:min-h-11 max-lg:text-base`}
                  value={editDonViCapTren}
                  onChange={(e) => setEditDonViCapTren(e.target.value)}
                />
              </label>
              <label className="block space-y-0.5">
                <span className="text-[11px] font-medium text-muted-foreground">Đơn vị</span>
                <input
                  className={`${inputClass} max-lg:min-h-11 max-lg:text-base`}
                  value={editDonVi}
                  onChange={(e) => setEditDonVi(e.target.value)}
                />
              </label>
              {canEditLevel2User(editingUser) ? (
                <>
              <label className="block space-y-0.5">
                <span className="text-[11px] font-medium text-muted-foreground">Vai trò</span>
                <select
                  className={inputClass}
                  value={editTypeId}
                  onChange={(e) => setEditTypeId(e.target.value)}
                >
                  {types
                    .filter((t) => t.name !== "admin" && t.name !== "superadmin" && t.name !== "lttp_supplier")
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {userTypeLabel(t.name)}
                      </option>
                    ))}
                </select>
              </label>
              <label className="block space-y-0.5">
                <span className="text-[11px] font-medium text-muted-foreground">Đơn vị cấp 2</span>
                <select
                  className={inputClass}
                  value={editUnitId}
                  onChange={(e) => setEditUnitId(e.target.value)}
                >
                  {sortedUnits
                    .filter((unit) => Number(unit.depth) === 1)
                    .map((unit) => (
                      <option key={unit.id} value={unit.id}>
                        {unit.name}
                      </option>
                    ))}
                </select>
              </label>
                </>
              ) : null}
              {canEditLevel2User(editingUser) &&
              (Number(editingUser.unit?.id || 0) !== Number(editUnitId || 0) ||
              (editingUser.type?.name === "nvql") !==
                ((types.find((t) => String(t.id) === String(editTypeId))?.name ?? "") === "nvql")) ? (
                <label className="block space-y-0.5" htmlFor="ql-sa-users-edit-month">
                  <span className="text-[11px] font-medium text-muted-foreground">Hiệu lực từ tháng</span>
                  <input
                    id="ql-sa-users-edit-month"
                    type="month"
                    className={`${inputClass} max-lg:min-h-11 max-lg:text-base`}
                    value={editMonth}
                    onChange={(e) => setEditMonth(e.target.value)}
                  />
                </label>
              ) : null}
              {Array.isArray(editingUser.unitTerms) && editingUser.unitTerms.length > 0 ? (
                <div className="overflow-x-auto rounded-lg border border-border/70">
                  <table className="w-full border-collapse text-left text-[11px]">
                    <thead>
                      <tr className="border-b border-border text-muted-foreground">
                        <th className="px-2 py-1.5">Từ ngày</th>
                        <th className="px-2 py-1.5">Đơn vị</th>
                      </tr>
                    </thead>
                    <tbody>
                      {editingUser.unitTerms.map((term) => (
                        <tr key={term.id} className="border-b border-border/50">
                          <td className="px-2 py-1.5 tabular-nums">{term.effectiveDate}</td>
                          <td className="px-2 py-1.5">{term.unitName || `#${term.unitId}`}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
              {Array.isArray(editingUser.nvqlTerms) && editingUser.nvqlTerms.length > 0 ? (
                <div className="overflow-x-auto rounded-lg border border-border/70">
                  <table className="w-full border-collapse text-left text-[11px]">
                    <thead>
                      <tr className="border-b border-border text-muted-foreground">
                        <th className="px-2 py-1.5">NVQL từ</th>
                        <th className="px-2 py-1.5">Đến</th>
                        <th className="px-2 py-1.5">Đơn vị</th>
                      </tr>
                    </thead>
                    <tbody>
                      {editingUser.nvqlTerms.map((term) => (
                        <tr key={term.id} className="border-b border-border/50">
                          <td className="px-2 py-1.5 tabular-nums">{term.startDate}</td>
                          <td className="px-2 py-1.5 tabular-nums">{term.endDate || "—"}</td>
                          <td className="px-2 py-1.5">{term.unitName || `#${term.unitId}`}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </div>
            <div className="flex flex-wrap justify-end gap-2 border-t border-border px-4 py-3 sm:px-5">
              <Button
                type="button"
                variant="ghost"
                className="px-3 py-1.5 text-xs max-lg:min-h-11"
                disabled={savingEdit}
                onClick={closeUserEditor}
              >
                Huỷ
              </Button>
              <Button
                type="button"
                variant="primary"
                className="px-3 py-1.5 text-xs max-lg:min-h-11"
                disabled={savingEdit || !editFullName.trim()}
                onClick={saveUserEditor}
              >
                {savingEdit ? "Đang lưu…" : "Lưu"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </Card>
  );
}
