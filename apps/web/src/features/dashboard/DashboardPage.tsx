import { useQuery } from "@tanstack/react-query";
import { Box, Plus, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

import { useAuthStore } from "@/features/auth/store";
import { buildRoomDnaProfile } from "@/features/room-dna/model";
import { useProfileStore } from "@/features/survey/store";
import { api } from "@/shared/api";
import { useLangStore } from "@/store/langStore";

export function DashboardPage() {
  const lang = useLangStore((s) => s.lang);
  const zh = lang === "zh";
  const displayName = useAuthStore((s) => s.user?.displayName);
  const code = useProfileStore((s) => s.roomDNA);
  const roomType = useProfileStore((s) => s.roomTypeName);
  const rawAnswers = useProfileStore((s) => s.rawAnswers);
  const list = useQuery({ queryKey: ["projects"], queryFn: () => api.projects.list() });
  const recent = [...(list.data?.items ?? [])].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)).slice(0, 4);
  const profile = buildRoomDnaProfile(rawAnswers, code, roomType, lang);
  const latest = recent[0];

  return (
    <main className="dv-content dv-stack">
      <header>
        <h1>{zh ? "你的设计工作室" : "Your design studio"}</h1>
        {displayName && <p className="dv-lead">{zh ? `欢迎回来，${displayName}` : `Welcome back, ${displayName}.`}</p>}
      </header>
      <div className="dv-overview-actions">
        <section className="dv-surface dv-stack">
          <h2><Sparkles aria-hidden="true" />{zh ? "你的风格" : "Your style"}</h2>
          <p className="dv-lead">{code ? `${code} · ${profile.personalityTitle}` :
            (zh ? "通过测验发现你的 Room DNA。" : "Discover your Room DNA with the lifestyle quiz.")}</p>
          <Link className="dv-action" to={code ? "/room-dna" : "/survey"}>{code
            ? (zh ? "查看 Room DNA" : "View Room DNA") : (zh ? "参加风格测试" : "Take the quiz")}</Link>
        </section>
        <section className="dv-surface dv-stack">
          <h2><Plus aria-hidden="true" />{zh ? "创建房间" : "Create a room"}</h2>
          <p className="dv-lead">{zh ? "用你的房间尺寸开始，生成布局并在 3D 中调整。"
            : "Start with your room dimensions, generate a layout and make it yours in 3D."}</p>
          <Link className="dv-action dv-primary" to="/upload">{zh ? "创建房间" : "Create room"}</Link>
        </section>
      </div>
      <section className="dv-surface dv-stack">
        <div className="dv-shopping-header">
          <h2>{zh ? "最近的设计" : "Recent designs"}</h2>
          <Link to="/projects">{zh ? "查看所有设计" : "View all designs"}</Link>
        </div>
        {list.isPending ? <p role="status">{zh ? "正在加载…" : "Loading projects…"}</p> :
          list.isError && !recent.length ? <div role="alert" className="dv-stack">
            <p className="dv-error">{zh ? "无法加载你的设计。" : "Your designs could not be loaded."}</p>
            <button className="dv-action" type="button" onClick={() => void list.refetch()}>{zh ? "重试" : "Try again"}</button>
          </div> : latest ? <>
            <ul className="dv-recent">
              {recent.map((project) => <li key={project.id}>
                <Link to={`/projects/${project.id}`}><Box size={17} aria-hidden="true" />{project.name}</Link>
                <span>{project.roomWidthM} × {project.roomDepthM} m</span>
              </li>)}
            </ul>
            <Link className="dv-action" to={`/projects/${latest.id}/editor`}>{zh ? "继续最近的设计" : "Continue latest design"}</Link>
          </> : <p className="dv-lead">{zh ? "你的房间还未创建。" : "Your rooms will appear here after you create them."}</p>}
      </section>
    </main>
  );
}
