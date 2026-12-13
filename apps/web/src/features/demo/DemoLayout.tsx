import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, Navigate, Outlet, useLocation, useNavigate, useParams } from "react-router-dom";

import { useSceneStore } from "@/features/editor/store/sceneStore";
import { workspaceKey, workspacePaths } from "@/shared/workspace";
import { WorkspaceContext } from "@/shared/workspaceContext";
import { useLangStore } from "@/store/langStore";

import { portfolioDemo } from "./demoService";
import { defaultDemoId, demoCatalog, demoRooms } from "./fixtures";
import "./demo.css";

const service = portfolioDemo.workspace;

export function DemoLayout() {
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const client = useQueryClient();
  const zh = useLangStore((s) => s.lang) === "zh";
  const saving = useSceneStore((s) => s.saving);
  const [resetting, setResetting] = useState(false);
  const [feedback, setFeedback] = useState<{ id: string; message: string; error?: boolean }>();
  const example = demoRooms.find((item) => item.id === id);

  if (!example) return <Navigate replace to={workspacePaths(service, defaultDemoId).editor} />;

  async function resetRoom() {
    const confirmed = window.confirm(zh ? "将此示例恢复为初始布局？此房间的本地编辑将被清除。"
      : "Restore this example’s original layout? This clears the local edits and locks for this room.");
    if (!confirmed) return;
    setResetting(true);
    setFeedback(undefined);
    try {
      const current = useSceneStore.getState();
      const version = current.projectId === id && current.scene ? current.scene.version : (await service.projects.get(id)).scene.version;
      const restored = await portfolioDemo.reset(id, version);
      client.setQueryData(workspaceKey(service, "projects", id), restored);
      if (useSceneStore.getState().projectId === id) {
        useSceneStore.getState().load(id, restored.scene, demoCatalog, service);
      }
      setFeedback({ id, message: zh ? "已恢复初始布局。" : "Starter layout restored." });
    } catch (error) {
      setFeedback({ id, error: true,
        message: error instanceof Error ? error.message : (zh ? "重置失败。" : "Demo reset failed.") });
    } finally {
      setResetting(false);
    }
  }

  return (
    <WorkspaceContext.Provider value={{ service, exampleStyle: example.style }}>
      <div className={pathname.endsWith("/editor") ? "demo-shell demo-editor-shell" : "demo-shell"}>
        <header className="demo-header">
          <div>
            <strong className="demo-mark">{zh ? "演示模式" : "Demo Mode"}</strong>
            <p>{zh ? "编辑只保存在此浏览器中。" : "Changes are saved in this browser."}</p>
          </div>
          <div className="demo-tools">
            <label>{zh ? "房间示例" : "Room example"}
              <select value={id} disabled={resetting}
                onChange={(event) => navigate(workspacePaths(service, event.target.value).editor)}>
                {demoRooms.map((room) => <option key={room.id} value={room.id}>{zh ? room.nameZh : room.name}</option>)}
              </select>
            </label>
            <button type="button" className="dv-action" disabled={saving || resetting} onClick={() => void resetRoom()}>
              {zh ? "重置演示" : "Reset Demo"}
            </button>
          </div>
          <details className="demo-profile">
            <summary>{zh ? "Room DNA 示例" : "Sample Room DNA"}</summary>
            <p><strong>{example.sampleDna}</strong> · {zh ? example.introZh : example.intro}</p>
            <p>{zh ? "预设风格档案。完整应用提供生活方式测试。" : "This sample describes the starter room. The lifestyle quiz is available in the full app."}</p>
          </details>
          {feedback?.id === id && <p role={feedback.error ? "alert" : "status"}>{feedback.message}</p>}
        </header>
        <Outlet key={id} />
      </div>
    </WorkspaceContext.Provider>
  );
}

export function DemoLogin() {
  const zh = useLangStore((s) => s.lang) === "zh";
  return <main className="dv-content dv-stack dv-auth">
    <Link className="dv-wordmark" to="/">DormVibe</Link>
    <section className="dv-surface dv-stack">
      <h1>{zh ? "打开演示" : "Open the demo"}</h1>
      <p>{zh ? "选择一个已布置的房间，直接开始编辑。" : "Open a furnished room and start editing. Changes are saved in this browser."}</p>
      <Link className="dv-action dv-primary" to="/demo">{zh ? "探索演示" : "Explore Demo"}</Link>
    </section>
  </main>;
}
