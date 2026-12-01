import { useCallback, useMemo } from "react";
import { ActionSheetIOS, Alert, Platform } from "react-native";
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

/**
 * Long-press menu for a paper: Save / Remove from Saved, Open, Cancel.
 * iOS gets the native action sheet; Android an alert-style list.
 */
export function usePaperMenu(onOpen: (paper: Paper) => void) {
  const { data } = useSavedPapers();
  const toggle = useToggleSaved();

  return useCallback(
    (paper: Paper) => {
      const saved = !!data?.some((p) => p.id === paper.id);
      const saveLabel = saved ? "Remove from Saved" : "Save";
      const title = paper.courseCode ?? paper.courseName;
      const message = [paper.courseName !== title ? paper.courseName : null, paper.sitting]
        .filter(Boolean)
        .join(" · ");

      if (Platform.OS === "ios") {
        ActionSheetIOS.showActionSheetWithOptions(
          {
            title,
            message: message || undefined,
            options: [saveLabel, "Open", "Cancel"],
            destructiveButtonIndex: saved ? 0 : undefined,
            cancelButtonIndex: 2,
          },
          (i) => {
            if (i === 0) toggle(paper, !saved);
            else if (i === 1) onOpen(paper);
          },
        );
        return;
      }
      Alert.alert(title, message || undefined, [
        { text: saveLabel, onPress: () => toggle(paper, !saved) },
        { text: "Open", onPress: () => onOpen(paper) },
        { text: "Cancel", style: "cancel" },
      ]);
    },
    [data, toggle, onOpen],
  );
}
