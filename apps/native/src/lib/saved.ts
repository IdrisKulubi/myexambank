import { useCallback, useMemo } from "react";
import { Alert } from "react-native";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { listSaved, NetworkError, savePaper, unsavePaper } from "./api";
import type { Paper } from "./types";

/*
 * Saved papers (Me → Saved Papers), kept on the server so they follow the
 * student to a new phone. The list is cached on the device (see offline-cache),
 * so it can be browsed offline; saving/removing needs a connection.
 */

const SAVED_KEY = ["saved"] as const;

export function useSavedPapers() {
  return useQuery({ queryKey: SAVED_KEY, queryFn: listSaved });
}

export function useIsSaved(paperId: string) {
  const { data } = useSavedPapers();
  return useMemo(() => !!data?.some((p) => p.id === paperId), [data, paperId]);
}

/** Toggles saved state with an instant (optimistic) update that rolls back on failure. */
export function useToggleSaved() {
  const qc = useQueryClient();
  const mutation = useMutation({
    mutationFn: async ({ paper, save }: { paper: Paper; save: boolean }) =>
      save ? savePaper(paper.id) : unsavePaper(paper.id),
    onMutate: async ({ paper, save }) => {
      await qc.cancelQueries({ queryKey: SAVED_KEY });
      const previous = qc.getQueryData<Paper[]>(SAVED_KEY);
      qc.setQueryData<Paper[]>(SAVED_KEY, (old = []) =>
        save ? [paper, ...old.filter((p) => p.id !== paper.id)] : old.filter((p) => p.id !== paper.id),
      );
      return { previous };
    },
    onError: (e, _vars, ctx) => {
      qc.setQueryData(SAVED_KEY, ctx?.previous);
      Alert.alert(
        "Couldn't update Saved",
        e instanceof NetworkError ? "You're offline. Try again when you're connected." : "Please try again.",
      );
    },
    onSettled: () => void qc.invalidateQueries({ queryKey: SAVED_KEY }),
  });

  return useCallback((paper: Paper, save: boolean) => mutation.mutate({ paper, save }), [mutation]);
}
