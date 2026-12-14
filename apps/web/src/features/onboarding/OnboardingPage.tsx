import { Box, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

import { useLangStore } from "@/store/langStore";

export function OnboardingPage() {
  const zh = useLangStore((state) => state.lang === "zh");

  return (
    <main className="dv-content dv-stack">
      <header>
        <h1>{zh ? "开始设计你的房间" : "Start designing your room"}</h1>
      </header>
      <div className="dv-overview-actions">
        <section className="dv-surface dv-stack">
          <h2><Sparkles aria-hidden="true" />{zh ? "个性化你的房间" : "Personalise your room"}</h2>
          <p className="dv-lead">{zh
            ? "通过可选测验或手动设置 Room DNA，获取家具推荐并为概念图选择风格。"
            : "Take an optional quiz or set your Room DNA by hand to personalise furniture recommendations and your concept image."}</p>
          <Link className="dv-action dv-primary" to="/survey">{zh ? "选择风格测验" : "Choose a style quiz"}</Link>
          <Link className="dv-action" to="/room-dna?edit=1">{zh ? "手动设置偏好" : "Set preferences manually"}</Link>
        </section>
        <section className="dv-surface dv-stack">
          <h2><Box aria-hidden="true" />{zh ? "使用房间尺寸开始" : "Start with room dimensions"}</h2>
          <p className="dv-lead">{zh
            ? "输入房间尺寸，直接在 3D 编辑器中摆放家具。"
            : "Enter your room dimensions and arrange furniture directly in the 3D editor."}</p>
          <Link className="dv-action" to="/upload">{zh ? "跳过测验，开始设计" : "Skip quiz and start designing"}</Link>
        </section>
      </div>
    </main>
  );
}
