import { useWorkspace } from "@/shared/workspaceContext";
import { useLangStore } from "@/store/langStore";
import { useSceneStore } from "../store/sceneStore";

export function EditorStatus() {
  const lang = useLangStore((s) => s.lang);
  const zh = lang === "zh";
  const saving = useSceneStore((s) => s.saving);
  const status = useSceneStore((s) => s.status);
  const reload = useSceneStore((s) => s.needsReload);
  const recover = useSceneStore((s) => s.recover);
  const error = useSceneStore((s) => s.lastError);
  const warnings = useSceneStore((s) => s.lastWarnings);
  const demo = useWorkspace().service.mode === "demo";
  const detail = saving ? (zh ? "保存中…" : "Saving…") : {
    idle: zh ? "房间已加载" : "Room loaded",
    saved: demo ? (zh ? "已保存到此浏览器" : "Saved in this browser") : (zh ? "已保存" : "Saved"),
    failed: zh ? "更改未保存" : "Change not saved",
    conflict: reload ? (zh ? "版本冲突" : "Version conflict")
      : (zh ? "已加载最新房间" : "Room changed. Latest version loaded."),
  }[status];

  return (
    <div className="studio-status" data-state={saving ? "saving" : status}>
      <span role="status" data-testid={saving ? "saving-indicator" : undefined}><i aria-hidden="true" />{detail}</span>
      {error && <span role="alert">{error}</span>}
      {warnings.length > 0 && <span role="status">{warnings.join(" • ")}</span>}
      {reload && <button type="button" onClick={recover} disabled={saving}>
        {zh ? "重新加载房间" : "Reload Room"}
      </button>}
    </div>
  );
}
