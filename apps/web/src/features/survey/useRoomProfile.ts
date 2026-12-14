import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuthStore } from "@/features/auth/store";
import { api, ApiError } from "@/shared/api";

import { readPreferences, roomDnaCode, type RoomPreferences } from "./preferences";
import { useQuizDetails, type QuizDetails } from "./store";

export function useRoomProfile() {
  const ownerId = useAuthStore((state) => state.user?.id);
  const savedQuiz = useQuizDetails((state) => state.saved);
  const query = useQuery({
    queryKey: ["room-profile", ownerId],
    enabled: !!ownerId,
    queryFn: async ({ signal }) => {
      try {
        return await api.styleProfiles.latest(signal);
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
  });
  const profile = query.data;
  const quiz = savedQuiz && savedQuiz.ownerId === ownerId && savedQuiz.profileId === profile?.id ? savedQuiz.details : null;
  const preferences = profile ? readPreferences(profile.sourceAnswers) : null;
  const code = preferences ? roomDnaCode(preferences) : null;
  const rawAnswers = preferences ? {
    interests: quiz?.interests ?? [],
    answers: {
      ...quiz?.answers,
      energy: preferences.vibe === "social" ? "social" : "solo",
      organisation: preferences.density === "full" ? "flowing" : "ordered",
      palette: preferences.palette,
      budget: preferences.budget,
      lighting_pref: preferences.lighting,
      activity: preferences.activity,
    },
  } : null;
  return { query, profile, preferences, code, rawAnswers, quiz };
}

export function useSaveRoomProfile() {
  const ownerId = useAuthStore((state) => state.user?.id);
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ preferences, quiz }: { preferences: RoomPreferences; quiz: QuizDetails | null }) => {
      if (!ownerId || useAuthStore.getState().user?.id !== ownerId) throw new Error("Account changed");
      const answers = Object.entries(preferences).map(([questionId, optionId]) => ({ questionId, optionId }));
      const profile = await api.styleProfiles.create(answers);
      const queryKey = ["room-profile", ownerId];
      await client.cancelQueries({ queryKey });
      if (profile.ownerId !== ownerId || useAuthStore.getState().user?.id !== ownerId) throw new Error("Account changed");
      useQuizDetails.setState({ saved: quiz ? { ownerId, profileId: profile.id, details: quiz } : null });
      client.setQueryData(queryKey, profile);
    },
  });
}
