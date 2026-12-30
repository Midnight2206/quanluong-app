"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { qk } from "@/app/query/queryKeys";
import { apiRequest } from "@/services/apiRequest";
import { useWrappedMutation } from "@/lib/useWrappedMutation";
import { mapPermissionsFromUser, useAuthStore } from "@/features/auth/model/authStore";

async function refreshCurrentUserIfSelf(qc, patched) {
  const currentId = useAuthStore.getState().user?.id;
  if (patched?.id == null || currentId == null || Number(patched.id) !== Number(currentId)) {
    return;
  }
  try {
    const data = await apiRequest({ url: "/auth/current-user", method: "get" });
    if (data?.id != null) {
      useAuthStore.getState().setAuthState({ user: data, permissions: mapPermissionsFromUser(data) });
    }
  } catch {
    // Giữ phiên hiện tại nếu không tải lại được current-user.
  }
  qc.invalidateQueries({ queryKey: qk.auth.currentUser() });
}

export function useGetUsersQuery(_arg, options = {}) {
  const { skip, ...rest } = options;
  return useQuery({
    queryKey: qk.users.list(),
    queryFn: () => apiRequest({ url: "/users", method: "get" }),
    enabled: skip !== true,
    ...rest,
  });
}

export function useCreateUserMutation() {
  const qc = useQueryClient();
  return useWrappedMutation({
    mutationFn: (body) => apiRequest({ url: "/users", method: "post", data: body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.users.root }),
  });
}

export function useDeleteUserMutation() {
  const qc = useQueryClient();
  return useWrappedMutation({
    mutationFn: (id) => apiRequest({ url: `/users/${id}`, method: "delete" }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk.users.root }),
  });
}

export function usePatchUserMutation() {
  const qc = useQueryClient();
  return useWrappedMutation({
    mutationFn: ({ id, ...body }) =>
      apiRequest({ url: `/users/${id}`, method: "patch", data: body }),
    onSuccess: async (data) => {
      qc.invalidateQueries({ queryKey: qk.users.root });
      qc.invalidateQueries({ queryKey: qk.lttp.root });
      await refreshCurrentUserIfSelf(qc, data);
    },
  });
}

/** @deprecated Dùng queryClient.invalidateQueries({ queryKey: qk.users.root }) */
export const usersApi = {
  endpoints: {
    getUsers: {
      initiate: (_arg, { queryClient }) => queryClient.invalidateQueries({ queryKey: qk.users.list() }),
    },
  },
};
