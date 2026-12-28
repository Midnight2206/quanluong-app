/**
 * Có chức danh thì gói quyền của chức danh là quyền hiệu lực.
 * Không chức danh thì dùng quyền của loại tài khoản (admin).
 * Superadmin giữ quyền loại tài khoản; middleware và UI vẫn mở toàn bộ.
 */
function grantedPermissionRecords(user, typePerms, jobPerms) {
  const typeName = user?.type?.name;
  const lockedToJobTitle =
    typeName !== "superadmin" && typeName !== "nvql" && user?.jobTitleId != null;
  return lockedToJobTitle ? jobPerms || [] : typePerms || [];
}

export { grantedPermissionRecords };
