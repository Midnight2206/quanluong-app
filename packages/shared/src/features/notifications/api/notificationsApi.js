"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { qk } from "@/app/query/queryKeys";
import { apiRequest } from "@/services/apiRequest";
import { useWrappedMutation } from "@/lib/useWrappedMutation";

export function useNotificationsQuery(options = {}) {
  const { skip, ...rest } = options;
  return useQuery({
    queryKey: qk.notifications.list(),
    queryFn: () => apiRequest({ url: "/notifications", method: "get", params: { limit: 30 } }),
    enabled: skip !== true,
    refetchInterval: 20000,
    ...rest,
  });
}

export function useMarkNotificationReadMutation() {
  const queryClient = useQueryClient();
  return useWrappedMutation({
    mutationFn: (id) => apiRequest({ url: `/notifications/${id}/read`, method: "post" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.notifications.root });
    },
  });
}

export function useMarkAllNotificationsReadMutation() {
  const queryClient = useQueryClient();
  return useWrappedMutation({
    mutationFn: () => apiRequest({ url: "/notifications/read-all", method: "post" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.notifications.root });
    },
  });
}

export function useBroadcastNotificationMutation() {
  const queryClient = useQueryClient();
  return useWrappedMutation({
    mutationFn: (body) => apiRequest({ url: "/notifications/broadcast", method: "post", data: body }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: qk.notifications.root });
    },
  });
}
