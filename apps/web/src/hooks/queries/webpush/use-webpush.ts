import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  getWebPushStatus,
  sendWebPushTest,
  subscribeWebPush,
  unsubscribeWebPush,
  type WebPushStatus,
  type WebPushSubscribeInput,
} from "@/fetchers/webpush";

export const WEBPUSH_STATUS_QUERY_KEY = ["webpush-status"] as const;

export function useWebPushStatus() {
  return useQuery({
    queryKey: WEBPUSH_STATUS_QUERY_KEY,
    queryFn: getWebPushStatus,
  });
}

export function useSubscribeWebPush() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (payload: WebPushSubscribeInput) => subscribeWebPush(payload),
    onSuccess: (data) => {
      queryClient.setQueryData<WebPushStatus>(WEBPUSH_STATUS_QUERY_KEY, {
        supported: true,
        enabled: data.subscriptionCount > 0,
        subscriptionCount: data.subscriptionCount,
      });
    },
  });
}

export function useUnsubscribeWebPush() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (endpoint: string) => unsubscribeWebPush(endpoint),
    onSuccess: (data) => {
      queryClient.setQueryData<WebPushStatus>(WEBPUSH_STATUS_QUERY_KEY, {
        supported: true,
        enabled: data.subscriptionCount > 0,
        subscriptionCount: data.subscriptionCount,
      });
    },
  });
}

export function useSendWebPushTest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: sendWebPushTest,
    onSuccess: (data) => {
      if (data.removed > 0) {
        void queryClient.invalidateQueries({
          queryKey: WEBPUSH_STATUS_QUERY_KEY,
        });
      }
    },
  });
}
