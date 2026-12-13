import { lazy, Suspense } from "react";
import { Navigate, Route } from "react-router-dom";

const EditorPage = lazy(() => import("@/features/editor/EditorPage").then((page) => ({ default: page.EditorPage })));
const ShoppingList = lazy(() => import("@/features/shopping-list/ShoppingListPage").then((page) => ({ default: page.ShoppingListPage })));
const DemoLayout = lazy(() => import("@/features/demo/DemoLayout").then((page) => ({ default: page.DemoLayout })));

const loading = <p className="dv-content" role="status">Loading room…</p>;
export const editorElement = <Suspense fallback={loading}><EditorPage /></Suspense>;
export const shoppingElement = <Suspense fallback={loading}><ShoppingList /></Suspense>;

export const demoRoutes = (
  <Route path="/demo">
    <Route index element={<Navigate replace to="/demo/cozy-dorm/editor" />} />
    <Route path=":id" element={<Suspense fallback={loading}><DemoLayout /></Suspense>}>
      <Route index element={<Navigate replace to="editor" />} />
      <Route path="editor" element={editorElement} />
      <Route path="shopping-list" element={shoppingElement} />
    </Route>
  </Route>
);
