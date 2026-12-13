import { useQuery } from "@tanstack/react-query";
import { Armchair, ChevronUp, LockKeyhole, UnlockKeyhole } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

import { workspaceKey } from "@/shared/workspace";
import { useWorkspace } from "@/shared/workspaceContext";
import type { CatalogProduct } from "@/shared/types";
import { useLangStore } from "@/store/langStore";

import { footprint } from "../ops/geometry";
import { useSceneStore } from "../store/sceneStore";
import { ProductPreview } from "./ProductPreview";

const STYLES = ["cozy", "minimal", "study", "social"] as const;
type Style = (typeof STYLES)[number];
type PanelMode = "start" | "add" | "edit";

const catalogueGroups = [
  { id: "all", en: "All", zh: "全部", categories: [] },
  { id: "beds", en: "Beds", zh: "床", categories: ["bed"] },
  { id: "seating", en: "Seating", zh: "座椅", categories: ["chair", "sofa"] },
  { id: "tables", en: "Tables", zh: "桌子", categories: ["desk", "table"] },
  { id: "storage", en: "Storage", zh: "收纳", categories: ["wardrobe", "storage", "shelf"] },
  { id: "lighting", en: "Lighting", zh: "照明", categories: ["lamp"] },
  { id: "decor", en: "Rugs & decor", zh: "地毯和装饰", categories: ["rug", "decor"] },
];

function dimensions(product: CatalogProduct) {
  return `${product.widthM} × ${product.depthM} × ${product.heightM} m`;
}

export function SidePanel() {
  const lang = useLangStore((s) => s.lang);
  const zh = lang === "zh";
  const scene = useSceneStore((s) => s.scene);
  const selectedId = useSceneStore((s) => s.selectedId);
  const select = useSceneStore((s) => s.select);
  const dispatch = useSceneStore((s) => s.dispatch);
  const recompose = useSceneStore((s) => s.recompose);
  const blocked = useSceneStore((s) => s.saving || s.needsReload);
  const { service, profileId, exampleStyle } = useWorkspace();
  const demo = service.mode === "demo";
  const [style, setStyle] = useState<Style>("cozy");
  const [useProfile, setUseProfile] = useState(true);
  const [opened, setOpened] = useState(false);
  const [choice, setChoice] = useState<{ mode: PanelMode; selection: string | null }>({ mode: "start", selection: null });
  const [filter, setFilter] = useState("all");
  const toggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!opened) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && toggle.current?.getClientRects().length) {
        setOpened(false);
        toggle.current.focus();
      }
    }
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, [opened]);

  const mode = selectedId && selectedId !== choice.selection ? "edit" : choice.mode;
  const choose = (mode: PanelMode) => setChoice({ mode, selection: selectedId });
  const personalizing = !!profileId && useProfile;
  const ranking = personalizing ? { profileId } : { style: exampleStyle ?? style };
  const { data: catalog } = useQuery({ queryKey: workspaceKey(service, "catalog"), queryFn: () => service.catalog.list() });
  const ranked = useQuery({
    queryKey: [...workspaceKey(service, "catalog", "recommend"), ranking],
    queryFn: () => service.catalog.recommend({ ...ranking, limit: 40 }),
    enabled: mode === "add",
  });
  const allProducts = catalog?.items ?? [];
  const selected = scene?.items.find((item) => item.id === selectedId);
  const selectedProduct = allProducts.find((p) => p.id === selected?.catalogId);
  const categories = catalogueGroups.find((group) => group.id === filter)?.categories ?? [];
  const recommendations = (ranked.data?.items ?? []).filter((p) => !categories.length || categories.includes(p.category));

  async function place(product: CatalogProduct) {
    const id = crypto.randomUUID();
    await dispatch({
      op: "ADD_ITEM",
      item: { id, name: product.name, catalogId: product.id, position: { x: 0, y: 0, z: 0 },
        rotationYRad: 0, scale: 1, locked: false },
    });
    if (useSceneStore.getState().scene?.items.some((item) => item.id === id)) select(id);
  }

  function move(dx: number, dy: number, dz: number) {
    if (!selected || !selectedProduct || !scene || selected.locked || blocked) return;
    const { width, depth } = footprint(selectedProduct, selected.rotationYRad, selected.scale);
    const maxX = (scene.room.widthM - width) / 2;
    const maxZ = (scene.room.depthM - depth) / 2;
    const maxY = scene.room.heightM - selectedProduct.heightM * selected.scale;
    const bound = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
    const { x, y, z } = selected.position;
    const to = { x: bound(x + dx, -maxX, maxX), y: bound(y + dy, 0, maxY), z: bound(z + dz, -maxZ, maxZ) };
    if (Math.hypot(to.x - x, to.y - y, to.z - z) > 1e-6) {
      void dispatch({ op: "MOVE_ITEM", itemId: selected.id, to });
    }
  }

  const panels = [
    { id: "start", label: zh ? "布局" : "Layout" },
    { id: "add", label: zh ? "家具" : "Furniture" },
    { id: "edit", label: zh ? "编辑" : "Edit Selected" },
  ] as const;
  const disabled = blocked || selected?.locked;
  const nudge = [
    { label: zh ? "远移" : "Back (−Z)", delta: [0, 0, -.1] },
    { label: zh ? "左移" : "Left (−X)", delta: [-.1, 0, 0] },
    { label: zh ? "右移" : "Right (+X)", delta: [.1, 0, 0] },
    { label: zh ? "近移" : "Forward (+Z)", delta: [0, 0, .1] },
    { label: zh ? "抬高" : "Raise", delta: [0, .3, 0] },
    { label: zh ? "降低" : "Lower", delta: [0, -.3, 0] },
  ] as const;

  return (
    <aside className="studio-panel" aria-label={zh ? "房间编辑" : "Room editing"}>
      <button type="button" className="studio-sheet-toggle" ref={toggle} aria-expanded={opened}
        aria-controls="studio-panel-body" onClick={() => setOpened((value) => !value)}>
        <Armchair aria-hidden="true" />
        {opened ? (zh ? "收起家具面板" : "Collapse editing panel") :
          (selectedProduct?.name ?? (zh ? "打开家具面板" : "Open editing panel"))}
        <ChevronUp aria-hidden="true" />
      </button>
      <div id="studio-panel-body" className="studio-panel-body" data-open={opened}>
        <div className="studio-panel-tabs" role="group" aria-label={zh ? "编辑面板" : "Editing panels"}>
          {panels.map(({ id, label }) => <button key={id} type="button" data-testid={`mode-${id}`}
            aria-pressed={mode === id} onClick={() => choose(id)}>{label}</button>)}
        </div>

        {mode === "start" && demo && <section className="studio-panel-content">
          <h2>{zh ? "预设房间" : "Precomputed layout"}</h2>
          <p>{zh ? "这个示例由 DormVibe 布局工具预先生成。你可以编辑家具、切换示例，或重置当前房间。"
            : "DormVibe’s layout tool prepared this example. Edit the furniture, switch examples, or reset this room to its starter layout."}</p>
          <p>{zh ? "演示模式不提供实时布局生成。" : "Live layout generation is available in the full app."}</p>
          <button type="button" onClick={() => choose("add")}>{zh ? "浏览家具" : "Browse furniture"}</button>
        </section>}

        {mode === "start" && !demo && <section className="studio-panel-content">
          <h2>{zh ? "生成布局" : "Create a layout"}</h2>
          <p>{zh ? "根据风格和房间尺寸摆放目录家具。再次生成时保留锁定物件。"
            : "Arrange furniture from the catalogue using your style and room dimensions. Locked items stay in place when you generate again."}</p>
          {profileId ? (
            <label className="studio-check"><input type="checkbox" checked={useProfile}
              onChange={(e) => setUseProfile(e.target.checked)} />{zh ? "使用我的 Room DNA" : "Use my Room DNA"}</label>
          ) : <Link to="/survey">{zh ? "通过测验找到你的风格" : "Find your style with the quiz"}</Link>}
          {!personalizing && <label className="studio-field">{zh ? "风格" : "Style"}
            <select value={style} onChange={(e) => setStyle(e.target.value as Style)}>
              {STYLES.map((value, index) => <option key={value} value={value}>{zh
                ? ["温馨", "极简", "学习", "社交"][index] : ["Cozy", "Minimal", "Study", "Social"][index]}</option>)}
            </select>
          </label>}
          <button className="studio-primary" type="button" data-testid="generate-scene" disabled={blocked}
            onClick={() => recompose(ranking)}>{zh ? "生成布局" : "Generate layout"}</button>
          <button type="button" onClick={() => choose("add")}>{zh ? "浏览家具" : "Browse furniture"}</button>
        </section>}

        {mode === "add" && <section className="studio-panel-content">
          <h2>{zh ? "家具目录" : "Furniture catalogue"}</h2>
          <p>{demo ? (zh ? "按此示例的预先计算的风格排名显示。" : "Precomputed style ranking for this room example.")
            : zh ? "根据你选择的风格或 Room DNA 按规则排序。"
            : "Rules rank the catalogue by similarity to your chosen style or Room DNA."}</p>
          <div className="studio-filters" role="group" aria-label={zh ? "家具类别" : "Furniture categories"}>
            {catalogueGroups.map((group) =>
              <button key={group.id} type="button" aria-pressed={filter === group.id}
                onClick={() => setFilter(group.id)}>{group[lang]}</button>)}
          </div>
          {ranked.isPending && <p role="status">{zh ? "正在加载家具…" : "Loading furniture…"}</p>}
          {ranked.isError && <div role="alert">
            <p>{zh ? "无法加载推荐。" : "Furniture recommendations could not load."}</p>
            <button type="button" onClick={() => void ranked.refetch()}>{zh ? "重试" : "Try again"}</button>
          </div>}
          {ranked.isSuccess && recommendations.length === 0 && <p role="status">
            {zh ? "此类别暂无家具，请尝试其他类别。" : "No furniture in this category. Try another category."}</p>}
          <ul className="studio-products">
            {recommendations.map((product) => {
              const fits = scene && product.widthM <= scene.room.widthM &&
                product.depthM <= scene.room.depthM && product.heightM <= scene.room.heightM;
              return <li key={product.id}>
                <ProductPreview product={product} />
                <div><strong>{product.name}</strong>
                  <small>{dimensions(product)}</small>
                  {product.priceCny > 0 && <small>¥{product.priceCny.toLocaleString("zh-CN")}</small>}
                  {!fits && <small>{zh ? "超出房间尺寸" : "Too large for this room"}</small>}
                </div>
                <button type="button" disabled={!fits || blocked}
                  aria-label={zh ? `放置 ${product.name}` : `Place ${product.name}`}
                  onClick={() => void place(product)}>{zh ? "放置" : "Place"}</button>
              </li>;
            })}
          </ul>
        </section>}

        {mode === "edit" && <section className="studio-panel-content">
          <h2>{zh ? "编辑家具" : "Item inspector"}</h2>
          {!!scene?.items.length && <label className="studio-field">{zh ? "选中家具" : "Selected furniture"}
            <select value={selectedId ?? ""} onChange={(e) => { select(e.target.value || null); }}>
              <option value="">{zh ? "选择家具" : "Choose an item"}</option>
              {scene.items.map((item) => <option key={item.id} value={item.id}>{allProducts.find((product) => product.id === item.catalogId)?.name ?? (item.name || item.catalogId)}</option>)}
            </select>
          </label>}
          {!selected ? <p>{zh ? "请选择家具，或先添加家具。" : "Select furniture in the room or choose an item here."}</p> : <>
            {selectedProduct && <div className="studio-inspected">
              <ProductPreview product={selectedProduct} />
              <div><strong>{selectedProduct.name}</strong><small>{dimensions(selectedProduct)}</small>
                <small>{Math.round(selected.rotationYRad * 180 / Math.PI)}° · X {selected.position.x.toFixed(2)} · Z {selected.position.z.toFixed(2)}</small></div>
            </div>}
            <div className="studio-moves" role="group" aria-label={zh ? "移动家具 10 厘米" : "Move furniture along room axes"}>
              {nudge.map(({ label, delta }) => <button key={label} type="button" disabled={disabled || !selectedProduct}
                onClick={() => move(delta[0], delta[1], delta[2])}>{label}</button>)}
            </div>
            <div className="studio-moves" role="group" aria-label={zh ? "旋转家具" : "Rotate furniture"}>
              {[-1, 1].map((direction) => <button key={direction} type="button" disabled={disabled}
                onClick={() => dispatch({ op: "ROTATE_ITEM", itemId: selected.id,
                  rotationYRad: selected.rotationYRad + direction * Math.PI / 2 })}>
                {direction < 0 ? (zh ? "左转 90°" : "Rotate Left 90°") : (zh ? "右转 90°" : "Rotate Right 90°")}
              </button>)}
            </div>
            <label className="studio-field" htmlFor="replace-furniture">{zh ? "替换为…" : "Replace With…"}
              <select id="replace-furniture" data-testid="swap-select" value={selected.catalogId} disabled={disabled}
                onChange={(e) => dispatch({ op: "SWAP_ITEM", itemId: selected.id, newCatalogId: e.target.value })}>
                {!selectedProduct && <option value={selected.catalogId}>{selected.name || selected.catalogId}</option>}
                {allProducts.map((p) => <option key={p.id} value={p.id}>{p.name} · {dimensions(p)}</option>)}
              </select>
            </label>
            <button type="button" data-testid="lock-toggle" aria-pressed={selected.locked} disabled={blocked}
              onClick={() => dispatch({ op: "LOCK_ITEM", itemId: selected.id, locked: !selected.locked })}>
              {selected.locked ? <UnlockKeyhole aria-hidden="true" /> : <LockKeyhole aria-hidden="true" />}
              {selected.locked ? (zh ? "解锁" : "Unlock Item") : (zh ? "锁定" : "Lock Item")}
            </button>
            <button className="studio-delete" type="button" disabled={disabled}
              onClick={() => dispatch({ op: "DELETE_ITEM", itemId: selected.id })}>
              {zh ? "移除家具" : "Remove item"}
            </button>
          </>}
        </section>}
      </div>
    </aside>
  );
}
