import { Grid, OrbitControls } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { useQuery } from "@tanstack/react-query";
import { Download, Target, LayoutGrid, RotateCcw, RotateCw, ShoppingBag, View } from "lucide-react";
import { Component, type ComponentRef, type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { workspaceKey, workspacePaths } from "@/shared/workspace";
import { useWorkspace } from "@/shared/workspaceContext";
import { useLangStore } from "@/store/langStore";

import { EditorStatus } from "./components/EditorStatus";
import { ItemBox } from "./components/ItemBox";
import { Room4Walls } from "./components/Room4Walls";
import { CAMERA_FOV, type CameraPreset, frameRoom } from "./components/roomCamera";
import { SidePanel } from "./components/SidePanel";
import { useSceneStore } from "./store/sceneStore";
import "./studio.css";

function RoomCamera({ w, d, h, reset, preset }: {
  w: number; d: number; h: number; reset: number; preset: CameraPreset;
}) {
  const { camera, size, invalidate } = useThree();
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const aspect = Math.max(size.width, 1) / Math.max(size.height, 1);
  const { position, target, distance } = useMemo(() => frameRoom(w, d, h, aspect, preset),
    [w, d, h, aspect, preset]);

  useLayoutEffect(() => {
    camera.position.copy(position);
    camera.lookAt(target);
    controls.current?.target.copy(target);
    controls.current?.update();
    invalidate();
  }, [camera, position, target, reset, invalidate]);

  return <OrbitControls ref={controls} makeDefault maxPolarAngle={Math.PI / 2 - .05}
    enableRotate={preset !== "top"} minDistance={.6} maxDistance={distance * 3} enableDamping={false} />;
}

class CanvasBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

export function EditorPage() {
  const { id = "" } = useParams<{ id: string }>();
  const { service } = useWorkspace();
  const paths = workspacePaths(service, id);
  const zh = useLangStore((s) => s.lang) === "zh";
  const load = useSceneStore((s) => s.load);
  const reset = useSceneStore((s) => s.reset);
  const select = useSceneStore((s) => s.select);
  const scene = useSceneStore((s) => s.scene);
  const storeProjectId = useSceneStore((s) => s.projectId);
  const undo = useSceneStore((s) => s.undo);
  const redo = useSceneStore((s) => s.redo);
  const past = useSceneStore((s) => s.past.length);
  const future = useSceneStore((s) => s.future.length);
  const blocked = useSceneStore((s) => s.saving || s.needsReload);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const [cameraReset, setCameraReset] = useState(0);
  const [preset, setPreset] = useState<CameraPreset>("perspective");
  const [exportError, setExportError] = useState(false);

  const projectQuery = useQuery({
    queryKey: workspaceKey(service, "projects", id),
    queryFn: () => service.projects.get(id),
    enabled: !!id,
  });
  const catalogQuery = useQuery({ queryKey: workspaceKey(service, "catalog"), queryFn: () => service.catalog.list() });
  const { data: project, isFetching } = projectQuery;
  const catalog = catalogQuery.data;
  const products = useMemo(() => new Map(catalog?.items.map((p) => [p.id, p])), [catalog]);

  useEffect(() => {
    if (project && catalog && !isFetching && storeProjectId !== project.id) {
      load(project.id, project.scene, catalog.items, service);
    }
  }, [project, catalog, isFetching, storeProjectId, load, service]);

  useEffect(() => () => reset(), [reset]);

  useEffect(() => {
    if (!import.meta.env.DEV && !import.meta.env.VITE_E2E) return;
    const w = window as unknown as {
      __DORMVIBE_TEST_HOOK__?: { selectByCatalogPrefix: (p: string) => void };
    };
    w.__DORMVIBE_TEST_HOOK__ = {
      selectByCatalogPrefix: (prefix: string) => {
        const current = useSceneStore.getState();
        const target = current.scene?.items.find((item) => item.catalogId.startsWith(prefix));
        if (target) current.select(target.id);
      },
    };
    return () => { delete w.__DORMVIBE_TEST_HOOK__; };
  }, []);

  const projectFailed = !project && projectQuery.error;
  const catalogueFailed = !catalog && catalogQuery.error;
  if (projectFailed || catalogueFailed) {
    return (
      <main className="dv-content">
        <Link to={paths.home}>{service.mode === "demo" ? (zh ? "返回首页" : "Back to home") : (zh ? "返回我的设计" : "Back to designs")}</Link>
        <p role="alert">{projectFailed && service.mode === "demo" ? projectQuery.error?.message : projectFailed
          ? (zh ? "项目加载失败。" : "Could not load this project.")
          : (zh ? "家具目录加载失败。" : "Could not load the furniture catalogue.")}</p>
        <button type="button" onClick={() => {
          if (projectFailed) void projectQuery.refetch();
          if (catalogueFailed) void catalogQuery.refetch();
        }}>{zh ? "重试" : "Try again"}</button>
      </main>
    );
  }

  if (!project || !scene || storeProjectId !== project.id) {
    return <main className="dv-content"><p role="status">{zh ? "正在加载房间…" : "Loading room…"}</p></main>;
  }

  const { roomWidthM: w, roomDepthM: d, roomHeightM: h, name } = project;
  const extent = Math.max(w, d, h);
  const unavailable = (
    <div className="studio-canvas-fallback" role="alert">
      <strong>{zh ? "3D 预览不可用" : "3D preview unavailable"}</strong>
      <p>{zh ? "请使用支持 WebGL 的浏览器，或通过编辑面板调整家具。"
        : "Use a WebGL-enabled browser for the room preview. You can still edit furniture from the panel."}</p>
    </div>
  );

  function exportPng() {
    const canvas = canvasHostRef.current?.querySelector("canvas");
    setExportError(false);
    if (!canvas) { setExportError(true); return; }
    canvas.toBlob((blob) => {
      if (!blob) { setExportError(true); return; }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const safeName = name.replace(/[^\w-]+/g, "_").slice(0, 40) || "room";
      a.download = `dormvibe_${safeName}_${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    }, "image/png");
  }

  return (
    <main className="studio">
      <header className="studio-header">
        <div className="studio-title">
          <Link to={paths.home}>{service.mode === "demo" ? (zh ? "‹ 首页" : "‹ Home") : (zh ? "‹ 我的设计" : "‹ My designs")}</Link>
          <h1>{name}</h1>
          <p><span aria-label={zh ? "宽 × 深 × 高" : "Width × depth × height"}>{w} × {d} × {h} m</span>
            <span>{zh ? `${scene.items.length} 件家具` : `${scene.items.length} items`}</span></p>
        </div>
        <EditorStatus />
      </header>
      <div className="studio-toolbar" role="group" aria-label={zh ? "房间控制" : "Room controls"}>
        <div className="studio-buttons" role="group" aria-label={zh ? "视角" : "Camera views"}>
          <button type="button" aria-pressed={preset === "perspective"} onClick={() => setPreset("perspective")}>
            <View aria-hidden="true" />{zh ? "透视" : "Perspective"}
          </button>
          <button type="button" aria-pressed={preset === "top"} onClick={() => setPreset("top")}>
            <LayoutGrid aria-hidden="true" />{zh ? "俯视" : "Top view"}
          </button>
          <button type="button" aria-label={zh ? "重置视角" : "Reset Camera"} onClick={() => setCameraReset((value) => value + 1)}>
            <Target aria-hidden="true" />{zh ? "重置" : "Reset"}
          </button>
        </div>
        <div className="studio-buttons" role="group" aria-label={zh ? "历史" : "Edit history"}>
          <button type="button" onClick={undo} disabled={!past || blocked}>
            <RotateCcw aria-hidden="true" />{zh ? "撤销" : "Undo"}
          </button>
          <button type="button" onClick={redo} disabled={!future || blocked}>
            <RotateCw aria-hidden="true" />{zh ? "重做" : "Redo"}
          </button>
        </div>
        <div className="studio-buttons studio-output">
          <button type="button" onClick={exportPng} aria-label={zh ? "导出 PNG" : "Export PNG"}><Download aria-hidden="true" /><span className="studio-wide-label">{zh ? "导出 " : "Export "}</span>PNG</button>
          <Link to={paths.shopping} aria-label={zh ? "购物清单" : "Shopping List"}><ShoppingBag aria-hidden="true" /><span className="studio-wide-label">{zh ? "购物" : "Shopping "}</span>{zh ? "清单" : "List"}</Link>
        </div>
        {exportError && <span role="alert">{zh ? "无法导出预览。" : "The preview could not be exported."}</span>}
      </div>

      <div className="studio-workspace">
        <section className="studio-stage" aria-label={zh ? "房间预览" : "Room preview"}>
          <div className="studio-canvas" ref={canvasHostRef}>
            <CanvasBoundary fallback={unavailable}>
              <Canvas
                camera={{ fov: CAMERA_FOV, near: .05, far: 250 }}
                dpr={[1, 1.5]} frameloop="demand" shadows
                gl={{ antialias: true, preserveDrawingBuffer: true }}
                fallback={unavailable}
                onPointerMissed={() => select(null)}
              >
                <color attach="background" args={["#243031"]} />
                <hemisphereLight args={["#fff6e9", "#7a766c", 2.0]} />
                <directionalLight position={[extent, extent * 1.8, extent * .75]} intensity={2.0}
                  castShadow shadow-mapSize={[1024, 1024]} shadow-normalBias={.022}
                  shadow-camera-left={-extent} shadow-camera-right={extent}
                  shadow-camera-bottom={-extent} shadow-camera-top={extent} shadow-camera-far={extent * 5} />
                <directionalLight position={[-4, 5, -4]} intensity={.55} color="#d7e2e2" />
                <Room4Walls width={w} depth={d} height={h} />
                <Grid position={[0, .001, 0]} args={[w, d]}
                  cellSize={.5} cellThickness={.22} cellColor="#b8a691"
                  sectionSize={1} sectionThickness={.45} sectionColor="#867e70"
                  fadeDistance={48} fadeStrength={1} followCamera={false} infiniteGrid={false} />
                {scene.items.map((item) => (
                  <ItemBox key={item.id} item={item} product={products.get(item.catalogId)} roomWidthM={w} roomDepthM={d} />
                ))}
                <RoomCamera w={w} d={d} h={h} reset={cameraReset} preset={preset} />
              </Canvas>
            </CanvasBoundary>
          </div>
          <p className="studio-gesture studio-mouse">{preset === "top"
            ? (zh ? "滚轮缩放 · 按住右键平移 · 拖动家具移动" : "Scroll to zoom · Right-drag to pan · Drag furniture to move")
            : zh
            ? "拖动空白处旋转 · 滚轮缩放 · 拖动家具移动"
            : "Drag the background to orbit · Scroll to zoom · Drag furniture to move"}</p>
          <p className="studio-gesture studio-touch">{preset === "top"
            ? (zh ? "捏合缩放 · 点选家具后使用编辑面板" : "Pinch to zoom · Tap furniture and use the panel to move it")
            : zh
            ? "拖动屏幕旋转 · 捏合缩放 · 点选家具后使用编辑面板"
            : "Swipe to orbit · Pinch to zoom · Tap furniture and use the panel to move it"}</p>
        </section>
        <SidePanel />
      </div>
    </main>
  );
}
