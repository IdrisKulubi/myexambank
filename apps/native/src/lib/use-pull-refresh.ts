import { useCallback, useState } from "react";

/**
 * Pull-to-refresh state that only reflects a pull the student made. Binding
 * RefreshControl to a query's `isRefetching` also shows the spinner for background
 * refetches (launch, returning to the app), and iOS then scrolls the list down to
 * reveal it, which breaks large-title headers.
 */
export function usePullRefresh(refetch: () => Promise<unknown>) {
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void refetch()
      .catch(() => undefined)
      .finally(() => setRefreshing(false));
  }, [refetch]);
  return { refreshing, onRefresh };
}
