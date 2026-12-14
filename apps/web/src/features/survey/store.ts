import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import { useAuthStore } from "@/features/auth/store";

export type QuizDetails = { answers: Record<string, string | undefined>; interests: string[] };

type SavedQuiz = { ownerId: string; profileId: string; details: QuizDetails };

type State = { saved: SavedQuiz | null };

export const useQuizDetails = create<State>()(
  persist<State>(() => ({ saved: null }), {
    name: "dormvibe.profile.quiz",
    storage: createJSONStorage(() => sessionStorage),
  }),
);

// Discard unowned profile data from earlier releases on upgrade.
try { globalThis.localStorage?.removeItem("dormvibe.profile"); } catch { /* Storage is optional. */ }

useAuthStore.subscribe((session, previous) => {
  if (session.user?.id !== previous.user?.id) useQuizDetails.setState({ saved: null });
});

const saved = useQuizDetails.getState().saved;
if (saved && saved.ownerId !== useAuthStore.getState().user?.id) useQuizDetails.setState({ saved: null });
