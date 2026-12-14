import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";

import { AppShell } from "@/app/AppShell";
import { RequireAuth } from "@/app/RequireAuth";
import { LoginPage } from "@/features/auth/LoginPage";
import { RegisterPage } from "@/features/auth/RegisterPage";
import { useAuthStore } from "@/features/auth/store";
import { DashboardPage } from "@/features/dashboard/DashboardPage";

import { HomePage } from "@/features/home/HomePage";
import { NotFoundPage } from "@/features/not-found/NotFoundPage";
import { OnboardingPage } from "@/features/onboarding/OnboardingPage";
import { ProjectsPage } from "@/features/projects/ProjectsPage";
import { ProjectOverviewPage } from "@/features/projects/ProjectOverviewPage";
import { RoomDnaPage } from "@/features/room-dna/RoomDnaPage";
import { UploadRoomPage } from "@/features/upload/UploadRoomPage";
import { SurveyPage } from "@/features/survey/SurveyPage";
import { demoRoutes, editorElement, shoppingElement } from "@/app/workspaceRoutes";
import { useRoomProfile } from "@/features/survey/useRoomProfile";
import { WorkspaceContext } from "@/shared/workspaceContext";
import { workspaceDefault } from "@/shared/workspaceDefault";
import "@/themes/store";


function RootRedirect() {
  const user = useAuthStore((s) => s.user);
  if (user) {
    return <Navigate to="/dashboard" replace />;
  }
  return <HomePage />;
}

export function App() {
  const [queryClient] = useState(() => new QueryClient({
    defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
  }));
  useEffect(() => useAuthStore.subscribe((session, previous) => {
    if (session.user?.id !== previous.user?.id) queryClient.clear();
  }), [queryClient]);

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter><FullStackRoutes /></BrowserRouter>
    </QueryClientProvider>
  );
}

function FullStackRoutes() {
  const { profile, quiz } = useRoomProfile();
  const retailRegion = quiz?.answers.country ?? quiz?.answers.origin ?? "";
  return (
    <WorkspaceContext.Provider value={{ service: workspaceDefault, profileId: profile?.id ?? null, retailRegion }}>
        <Routes>
          {demoRoutes}
          <Route element={<AppShell />}>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route element={<RequireAuth />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/onboarding" element={<OnboardingPage />} />
              <Route path="/room-dna" element={<RoomDnaPage />} />
              <Route path="/upload" element={<UploadRoomPage />} />
              <Route path="/projects" element={<ProjectsPage />} />
              <Route path="/projects/:id" element={<ProjectOverviewPage />} />
              <Route path="/projects/:id/editor" element={editorElement} />
              <Route path="/projects/:id/shopping-list" element={shoppingElement} />
              <Route path="/survey" element={<SurveyPage />} />
            </Route>
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
    </WorkspaceContext.Provider>
  );
}
