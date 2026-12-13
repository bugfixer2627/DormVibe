import { useQuery } from "@tanstack/react-query";
import { Box, ShoppingBag } from "lucide-react";
import { Link, useParams } from "react-router-dom";

import { useGeneratedImage } from "@/features/upload/useGeneratedImage";
import { api } from "@/shared/api";
import { useLangStore } from "@/store/langStore";

import { useProjectMetaStore } from "./projectMetaStore";

export function ProjectOverviewPage() {
  const { id = "" } = useParams<{ id: string }>();
  const zh = useLangStore((s) => s.lang) === "zh";
  const asset = useProjectMetaStore((s) => s.byId[id]?.assets.find((a) => a.kind === "generated_image"));
  const concept = useGeneratedImage(asset?.url);
  const { data: project, isPending, refetch } = useQuery({
    queryKey: ["projects", id], queryFn: () => api.projects.get(id), enabled: !!id,
  });

  return (
    <main className="dv-content dv-stack">
      <Link to="/projects">{zh ? "‹ 我的设计" : "‹ My designs"}</Link>
      {!project ? <>
        {isPending ? <p role="status">{zh ? "正在加载项目…" : "Loading project…"}</p> : <>
          <p role="alert" className="dv-error">{zh ? "无法加载此项目。" : "Could not load this project."}</p>
          <button className="dv-action" type="button" onClick={() => void refetch()}>{zh ? "重试" : "Try again"}</button>
        </>}
      </> : <>
        <header>
          <h1>{project.name}</h1>
          <p className="dv-lead">{project.roomWidthM} × {project.roomDepthM} × {project.roomHeightM} m
            {" · "}{zh ? `${project.scene.items.length} 件家具` : `${project.scene.items.length} furniture items`}</p>
        </header>
        <div className="dv-overview-actions">
          <section className="dv-surface dv-stack">
            <h2><Box aria-hidden="true" />{zh ? "布置房间" : "Arrange the room"}</h2>
            <p>{zh ? "生成起始布局，在 3D 中调整家具的位置和角度。" : "Generate a starter layout and arrange your furniture in 3D."}</p>
            <Link className="dv-action dv-primary" to={`/projects/${id}/editor`}>{zh ? "打开 3D 编辑器" : "Open 3D editor"}</Link>
          </section>
          <section className="dv-surface dv-stack">
            <h2><ShoppingBag aria-hidden="true" />{zh ? "查看家具" : "Review furniture"}</h2>
            <p>{zh ? "查看保存的布局中的家具和目录估价。" : "Review the furniture in your saved layout and its catalogue estimates."}</p>
            <Link className="dv-action" to={`/projects/${id}/shopping-list`}>{zh ? "购物清单" : "Shopping List"}</Link>
          </section>
        </div>
        {concept && <section className="dv-surface dv-stack">
          <h2>{zh ? "房间概念图" : "Room concept"}</h2>
          <img className="dv-concept-image" src={concept} alt={zh ? "根据偏好生成的概念图" : "Concept image based on style preferences"} />
        </section>}
      </>}
    </main>
  );
}
