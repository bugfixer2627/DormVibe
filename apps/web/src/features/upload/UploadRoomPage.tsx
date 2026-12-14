import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, Ruler } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

import { useProjectMetaStore } from "@/features/projects/projectMetaStore";
import { preferenceFields, type PreferenceField } from "@/features/survey/preferences";
import { useRoomProfile } from "@/features/survey/useRoomProfile";
import { api, ApiError } from "@/shared/api";
import { useLangStore } from "@/store/langStore";

import { useGeneratedImage } from "./useGeneratedImage";

const roomTypes = [
  { id: "dorm", en: "Dorm room", zh: "宿舍" },
  { id: "bedroom", en: "Bedroom", zh: "卧室" },
  { id: "studio", en: "Studio", zh: "单间" },
  { id: "living", en: "Living room", zh: "客厅" },
];

export function UploadRoomPage() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const lang = useLangStore((s) => s.lang);
  const zh = lang === "zh";
  const { query: profileQuery, profile, preferences, quiz } = useRoomProfile();
  const profileId = profile?.id;
  const availability = useQuery({
    queryKey: ["room-concept-availability"],
    queryFn: ({ signal }) => api.upload.availability(signal),
  });
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<string>();
  const [showPhoto, setShowPhoto] = useState(false);
  const [name, setName] = useState("");
  const [roomType, setRoomType] = useState("dorm");
  const [size, setSize] = useState(["3.2", "4.0", "2.6"]);
  const [starter, setStarter] = useState(false);
  const [createdId, setCreatedId] = useState<string>();
  const [notice, setNotice] = useState<string>();
  const [photoError, setPhotoError] = useState(false);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const interests = quiz?.interests ?? [];
  const concept = useMutation({
    mutationFn: () => api.upload.transformRoom({
      roomType,
      style: preferences ? [
        { cozy: "cozy", minimal: "minimalist", social: "social" }[preferences.vibe],
        { study: "study", rest: "rest", hangout: "hangout" }[preferences.activity],
        `${preferences.density} furniture layout`,
        `${preferences.lighting} lighting`,
      ].join(", ") : "modern minimalist",
      colorPalette: preferences?.palette ?? "neutral",
      budget: preferences ? {
        flexible: "flexible", low: "budget-friendly", mid: "mid-range", high: "premium", luxury: "luxury",
      }[preferences.budget] : "flexible",
      interests,
    }),
  });
  const generated = useGeneratedImage(concept.data?.imageUrl);

  const create = useMutation({
    mutationFn: () => api.projects.create({
      name: name.trim() || (zh ? "我的房间" : "My Room"),
      roomWidthM: Number(size[0]), roomDepthM: Number(size[1]), roomHeightM: Number(size[2]),
    }),
    onSuccess: async (project) => {
      setCreatedId(project.id);
      const meta = useProjectMetaStore.getState();
      meta.init(project.id);
      meta.setStage(project.id, "editing");
      if (concept.data?.imageUrl) meta.addAsset(project.id, {
        kind: "generated_image", name: "room-concept.png",
        url: concept.data.imageUrl, sizeBytes: 0, mime: "image/png",
      });
      void qc.invalidateQueries({ queryKey: ["projects"] });
      if (starter) {
        try {
          await api.projects.recompose(project.id, project.scene.version, profileId ? { profileId } : { style: "cozy" });
        } catch {
          setNotice(zh ? "项目已创建，但布局生成失败。可以在编辑器中重试。"
            : "Your room was created. The layout could not be generated. Try again in the editor.");
          return;
        }
      }
      nav(`/projects/${project.id}/editor`, { replace: true });
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!createdId && !create.isPending) create.mutate();
  }

  const dimensionLabels = zh ? ["宽度", "深度", "高度"] : ["Width", "Depth", "Height"];

  return (
    <main className="dv-content dv-room-setup">
      <Link to="/projects">{zh ? "‹ 我的设计" : "‹ My designs"}</Link>
      <h1>{zh ? "创建你的房间" : "Create your room"}</h1>
      <p className="dv-lead">{zh ? "输入实际尺寸，然后在 3D 编辑器中摆放家具。"
        : "Enter your room measurements, then arrange furniture in the 3D editor."}</p>
      <div className="dv-setup-grid">
        <form id="room-details" className="dv-surface dv-stack" onSubmit={submit}>
          <h2><Ruler aria-hidden="true" />{zh ? "房间尺寸" : "Room dimensions"}</h2>
          <fieldset disabled={create.isPending || !!createdId} className="dv-stack">
            <label className="dv-field">{zh ? "项目名称" : "Project name"}
              <input id="room-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)}
                placeholder={zh ? "我的房间" : "My Room"} />
            </label>
            <label className="dv-field">{zh ? "房间类型" : "Room type"}
              <select value={roomType} onChange={(e) => { setRoomType(e.target.value); concept.reset(); }}
                disabled={concept.isPending}>
                {roomTypes.map((type) => <option key={type.id} value={type.id}>{type[lang]}</option>)}
              </select>
            </label>
            <div className="dv-dimensions">
              {dimensionLabels.map((label, index) => <label className="dv-field" key={label}>{label} (m)
                <input type="number" inputMode="decimal" min=".01" max={index === 2 ? 6 : 20} step="any"
                  required value={size[index]} onChange={(e) =>
                    setSize(size.map((value, i) => i === index ? e.target.value : value))} />
              </label>)}
            </div>
            <label className="dv-check">
              <input type="checkbox" checked={starter} onChange={(e) => setStarter(e.target.checked)} />
              {zh ? "创建时自动生成家具布局" : "Generate a starter furniture layout"}
            </label>
          </fieldset>
          {create.isError && <p role="alert" className="dv-error">
            {zh ? "无法创建房间。请检查尺寸，然后重试。" : "Could not create the room. Check your dimensions and try again."}
          </p>}
          {notice && <p role="alert" className="dv-error">{notice}</p>}
          {createdId && notice
            ? <Link className="dv-action dv-primary" to={`/projects/${createdId}/editor`}>{zh ? "打开编辑器" : "Open the editor"}</Link>
            : <button type="submit" className="dv-action dv-primary" disabled={create.isPending}>
              {create.isPending ? (zh ? "正在创建…" : "Creating room…") :
                (zh ? "创建房间并打开编辑器" : "Create room and open editor")}
            </button>}
          {create.isPending && <span role="status">{zh ? "正在准备 3D 房间…" : "Preparing the 3D room…"}</span>}
        </form>

        <section className="dv-surface dv-stack" aria-labelledby="concept-title">
          <h2 id="concept-title"><Camera aria-hidden="true" />{zh ? "可选房间概念图" : "Optional concept image"}</h2>
          <p className="dv-lead">{zh
            ? "MiniMax 可用房间类型和风格偏好生成灵感图。参考照片仅在浏览器中预览，3D 布局由房间尺寸单独创建。"
            : "MiniMax can create an inspiration image from your room type and style preferences. A reference photo stays in this browser. Your 3D layout is built separately from your room dimensions."}</p>
          {preferences ? <p className="dv-lead">
            {availability.data?.status === "available"
              ? (zh ? "生成时发送" : "Sent when you generate")
              : (zh ? "概念图偏好" : "Concept preferences")} · {roomTypes.find((type) => type.id === roomType)?.[lang]} · {
              (Object.keys(preferenceFields) as PreferenceField[]).map((field) => {
                const options: Record<string, readonly [string, string]> = preferenceFields[field].options;
                return options[preferences[field]]?.[zh ? 1 : 0];
              }).join(" · ")
            }{interests.length ? ` · ${interests.join(", ")}` : ""}
          </p> : <p className="dv-lead">{zh
            ? "未设置偏好时，概念图会使用房间类型和默认风格。"
            : "With no saved preferences, the concept uses the selected room type and a neutral style."}</p>}
          <Link className="dv-action" to="/room-dna?edit=1">{zh ? "编辑设计偏好" : "Edit design preferences"}</Link>
          {showPhoto ? <>
            <label className="dv-field">{zh ? "选择参考照片" : "Choose a reference photo"}
              <input type="file" accept="image/*" onChange={(event) => {
                const image = event.target.files?.[0];
                setPhotoError(Boolean(image && !image.type.startsWith("image/")));
                setPreview(undefined);
                setFile(image?.type.startsWith("image/") ? image : undefined);
              }} />
            </label>
            {photoError && <p role="alert" className="dv-error">{zh ? "请选择图片文件。" : "Choose an image file."}</p>}
            {preview && <img className="dv-concept-image" src={preview} alt={zh ? "本地参考照片" : "Local reference photo"} />}
            <button type="button" className="dv-action" onClick={() => {
              setFile(undefined); setPreview(undefined); setPhotoError(false); setShowPhoto(false);
            }}>{zh ? "移除照片" : "Remove photo"}</button>
          </> : <button type="button" className="dv-action" onClick={() => setShowPhoto(true)}>
            {zh ? "添加本地参考照片" : "Add a local reference photo"}
          </button>}
          {availability.data?.status === "available" ? <>
            <p className="dv-lead">{zh ? "生成会向 MiniMax 发送所列偏好，并可能产生费用。"
              : "Generating sends the listed preferences to MiniMax and may incur a charge."}</p>
            <button type="button" className="dv-action" onClick={() => concept.mutate()}
              disabled={profileQuery.isPending || profileQuery.isError || concept.isPending || create.isPending || !!createdId}>
              {zh ? "根据偏好生成概念图" : "Generate from preferences"}
            </button>
          </> : availability.isPending ? <p role="status">{zh ? "正在检查概念图功能…" : "Checking concept availability…"}</p>
            : availability.isError ? <button type="button" className="dv-action" onClick={() => void availability.refetch()}>
              {zh ? "重新检查概念图功能" : "Check concept availability again"}
            </button> : <p role="status">{availability.data?.status === "guest"
              ? (zh ? "访客可以设计房间。生成概念图需要注册账号并在本地配置 MiniMax。"
                : "Guests can design rooms. Concept generation requires a registered account and local MiniMax configuration.")
              : (zh ? "当前环境未配置 MiniMax。你仍可创建房间。" : "MiniMax is unavailable in this environment. You can still create your room.")}</p>}
          {concept.isPending && <p role="status">{zh ? "正在生成概念图…" : "Generating a concept image…"}</p>}
          {concept.isError && <p role="alert" className="dv-error">
            {concept.error instanceof ApiError && concept.error.status === 503
              ? (zh ? "此环境未启用概念图生成。你仍可创建房间。" : "Concept generation is unavailable here. You can still create your room.")
              : (zh ? "无法生成概念图。请重试或继续创建房间。" : "The concept image could not be generated. Try again or continue to your room.")}
          </p>}
          {generated && <img className="dv-concept-image" src={generated} alt={zh ? "根据偏好生成的房间概念图" : "Room concept based on your preferences"} />}
          <a href="#room-name" onClick={() => {
            setShowPhoto(false); setPhotoError(false); setFile(undefined); setPreview(undefined); concept.reset();
          }}>{zh ? "无需图片，继续" : "Continue Without an Image"}</a>
        </section>
      </div>
    </main>
  );
}
