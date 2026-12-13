import { useQuery } from "@tanstack/react-query";
import { Clipboard, Printer } from "lucide-react";
import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { ProductPreview } from "@/features/editor/components/ProductPreview";
import { workspaceKey, workspacePaths } from "@/shared/workspace";
import { useWorkspace } from "@/shared/workspaceContext";
import type { CatalogProduct, SceneItem } from "@/shared/types";
import { useLangStore } from "@/store/langStore";

const cny = new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY", maximumFractionDigits: 2 });

export function listFurniture(items: SceneItem[], catalog: CatalogProduct[]) {
  const counts = new Map<string, number>();
  for (const item of items) counts.set(item.catalogId, (counts.get(item.catalogId) ?? 0) + 1);
  return catalog.filter((product) => counts.has(product.id)).map((product) => {
    const count = counts.get(product.id) ?? 0;
    return { product, count, subtotal: Math.max(0, product.priceCny) * count };
  }).sort((a, b) => b.subtotal - a.subtotal);
}

export function ShoppingListPage() {
  const { id = "" } = useParams<{ id: string }>();
  const zh = useLangStore((s) => s.lang) === "zh";
  const { service, retailRegion } = useWorkspace();
  const marketplace = /china|中国|^cn$/i.test(retailRegion ?? "") || zh;
  const [copy, setCopy] = useState<"copied" | "failed">();

  const projectQuery = useQuery({
    queryKey: workspaceKey(service, "projects", id), queryFn: () => service.projects.get(id), enabled: !!id,
  });
  const catalogQuery = useQuery({ queryKey: workspaceKey(service, "catalog"), queryFn: () => service.catalog.list() });
  const { data: project } = projectQuery;
  const { data: catalog } = catalogQuery;
  const lines = useMemo(() => listFurniture(project?.scene.items ?? [], catalog?.items ?? []), [project, catalog]);
  const total = lines.reduce((sum, line) => sum + line.subtotal, 0);
  const itemCount = lines.reduce((sum, line) => sum + line.count, 0);
  const unmatched = (project?.scene.items.length ?? 0) - itemCount;
  const { editor } = workspacePaths(service, id);

  function retailerSearch(product: CatalogProduct) {
    const term = encodeURIComponent(product.name);
    return marketplace ? `https://s.taobao.com/search?q=${term}` : `https://www.amazon.com/s?k=${term}`;
  }

  async function copyList() {
    try {
      const list = lines.map(({ product, count }) => `${count} × ${product.name}`).join("\n");
      await navigator.clipboard.writeText(`${project?.name ?? "DormVibe"}\n${list}`);
      setCopy("copied");
    } catch {
      setCopy("failed");
    }
  }

  const failed = (!project && projectQuery.isError) || (!catalog && catalogQuery.isError);
  return (
    <main className="dv-content dv-stack dv-shopping">
      <Link to={editor}>{zh ? "‹ 返回 3D 编辑器" : "‹ Back to 3D editor"}</Link>
      <h1>{zh ? "购物清单" : "Shopping List"}</h1>
      {failed ? <div role="alert" className="dv-stack">
        <p className="dv-error">{zh ? "无法加载家具清单。" : "Could not load the furniture list."}</p>
        <button className="dv-action" type="button" onClick={() => {
          if (!project) void projectQuery.refetch();
          if (!catalog) void catalogQuery.refetch();
        }}>{zh ? "重试" : "Try again"}</button>
      </div> : !project || !catalog ? <p role="status">{zh ? "正在加载清单…" : "Loading shopping list…"}</p> : <>
        <header className="dv-shopping-header">
          <p className="dv-lead">{project.name} · {zh ? `${itemCount} 件家具` : `${itemCount} items`}</p>
          {!!lines.length && <div className="dv-actions">
            <button className="dv-action" type="button" onClick={() => void copyList()}><Clipboard aria-hidden="true" />
              {zh ? "复制清单" : "Copy list"}</button>
            <button className="dv-action" type="button" onClick={() => window.print()}><Printer aria-hidden="true" />
              {zh ? "打印" : "Print"}</button>
          </div>}
        </header>
        {copy === "copied" && <span role="status">{zh ? "已复制清单" : "List copied"}</span>}
        {copy === "failed" && <span role="alert">{zh ? "无法复制，请使用打印。" : "Could not copy the list. You can still print it."}</span>}
        {unmatched > 0 && <p role="status">{zh ? `${unmatched} 件家具已从目录中移除。`
          : `${unmatched} saved furniture items are no longer in the catalogue.`}</p>}
        {!lines.length ? <div className="dv-surface dv-stack">
          <p>{zh ? "添加家具后即可在这里查看清单。" : "Add furniture in the editor to build your list."}</p>
          <Link className="dv-action dv-primary" to={editor}>{zh ? "打开 3D 编辑器" : "Open 3D editor"}</Link>
        </div> : <>
          <p className="dv-lead">{zh ? "价格是目录人民币估价。搜索链接会打开零售商网站。"
            : "Prices are catalogue estimates in CNY. Search links open an external retailer."}</p>
          <ul className="dv-shopping-items">
            {lines.map(({ product, count, subtotal }) => <li className="dv-surface" key={product.id}>
              <ProductPreview product={product} />
              <div className="dv-line-details">
                <strong>{product.name}{count > 1 && ` × ${count}`}</strong>
                <small>{product.widthM} × {product.depthM} × {product.heightM} m</small>
              </div>
              <div className="dv-line-price">
                <strong>{product.priceCny > 0 ? cny.format(subtotal) : (zh ? "无估价" : "No estimate")}</strong>
                {count > 1 && product.priceCny > 0 && <small>{cny.format(product.priceCny)} {zh ? "每件" : "each"}</small>}
              </div>
              <a className="dv-action" href={retailerSearch(product)} target="_blank" rel="noopener noreferrer"
                aria-label={zh ? `在零售商网站搜索 ${product.name}` : `Search retailer for ${product.name}`}>
                {zh ? "零售商搜索 ↗" : "Retail search ↗"}</a>
            </li>)}
          </ul>
          <div className="dv-surface dv-shopping-header">
            <strong>{zh ? "已估价家具小计" : "Estimated subtotal"} {cny.format(total)}</strong>
            <Link className="dv-action" to={editor}>{zh ? "调整布局" : "Edit layout"}</Link>
          </div>
        </>}
      </>}
    </main>
  );
}
