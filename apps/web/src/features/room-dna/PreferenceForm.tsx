import { useState, type FormEvent } from "react";
import { Link } from "react-router-dom";

import { defaultPreferences, isPreference, preferenceFields, roomDnaCode, type PreferenceField, type RoomPreferences } from "@/features/survey/preferences";
import type { QuizDetails } from "@/features/survey/store";
import { useSaveRoomProfile } from "@/features/survey/useRoomProfile";
import { useLangStore } from "@/store/langStore";

export function PreferenceForm({ preferences, quiz, onSaved }: {
  preferences: RoomPreferences | null;
  quiz: QuizDetails | null;
  onSaved: () => void;
}) {
  const zh = useLangStore((state) => state.lang === "zh");
  const [draft, setDraft] = useState(preferences ?? defaultPreferences);
  const save = useSaveRoomProfile();
  const labelIndex = zh ? 1 : 0;

  function change(field: PreferenceField, value: string) {
    if (isPreference(field, value)) setDraft((previous) => ({ ...previous, [field]: value }));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!save.isPending) save.mutate({ preferences: draft, quiz }, { onSuccess: onSaved });
  }

  return (
    <main className="dv-content dv-stack">
      <header>
        <h1>{zh ? "编辑 Room DNA" : "Edit Room DNA"}</h1>
        <p className="dv-lead">{zh
          ? "选择你想要的房间氛围。保存后，偏好将用于家具推荐和可选的概念图。"
          : "Choose how you want your room to feel. Your saved preferences guide furniture recommendations and optional concept images."}</p>
      </header>
      <form className="dv-surface dv-stack" onSubmit={submit}>
        <div className="dv-overview-actions">
          {(Object.keys(preferenceFields) as PreferenceField[]).map((field) => (
            <label className="dv-field" key={field}>{preferenceFields[field].label[labelIndex]}
              <select value={draft[field]} disabled={save.isPending} onChange={(event) => change(field, event.target.value)}>
                {Object.entries(preferenceFields[field].options).map(([value, label]) => (
                  <option value={value} key={value}>{label[labelIndex]}</option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <p>{zh ? "Room DNA 预览" : "Room DNA preview"} · <output>{roomDnaCode(draft)}</output></p>
        {save.isError && <p role="alert" className="dv-error">
          {zh ? "无法保存偏好。你的修改仍在此表单中，请重试。" : "Your preferences could not be saved. Your draft is still here. Try again."}
        </p>}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button className="dv-action dv-primary" type="submit" disabled={save.isPending}>
            {save.isPending ? (zh ? "正在保存…" : "Saving…") : (zh ? "保存偏好" : "Save preferences")}
          </button>
          <Link className="dv-action" to="/room-dna">{zh ? "取消" : "Cancel"}</Link>
        </div>
      </form>
    </main>
  );
}
