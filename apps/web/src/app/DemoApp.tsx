import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, useEffect } from "react";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";

import { HomePage } from "@/features/home/HomePage";
import { useLangStore } from "@/store/langStore";

import { demoRoutes } from "./workspaceRoutes";

const DemoLogin = lazy(() => import("@/features/demo/DemoLayout").then((page) => ({ default: page.DemoLogin })));
const client = new QueryClient({ defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false } } });

export function App() {
  const lang = useLangStore((state) => state.lang);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  return (
    <QueryClientProvider client={client}>
      <HashRouter>
        <div className="demo-app-root">
          <Routes>
            <Route path="/" element={<HomePage standalone />} />
            <Route path="/login" element={<Suspense fallback={<p role="status">Loading demo…</p>}><DemoLogin /></Suspense>} />
            {demoRoutes}
            <Route path="*" element={<Navigate replace to="/" />} />
          </Routes>
        </div>
      </HashRouter>
    </QueryClientProvider>
  );
}
