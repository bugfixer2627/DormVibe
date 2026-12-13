import { Link } from "react-router-dom";

import { useLangStore } from "@/store/langStore";

export function HomePage({ standalone = false }: { standalone?: boolean } = {}) {
  const lang = useLangStore((s) => s.lang);
  const zh = lang === "zh";
  const toggle = useLangStore((s) => s.toggle);
  const steps = zh
    ? [["探索风格", "通过生活方式测验，发现你的 Room DNA。"],
      ["输入尺寸", "使用实际尺寸创建房间，自动布置目录家具。"],
      ["在 3D 中调整", "移动、旋转和替换家具，然后查看清单。"]]
    : [["Find your style", "Take the lifestyle quiz to discover your Room DNA."],
      ["Build your room", "Enter the room dimensions and generate a starter furniture layout."],
      ["Make it yours in 3D", "Move, rotate or swap furniture, then review your shopping list."]];
  function showSteps() { document.getElementById("how-it-works")?.scrollIntoView({ block: "start" }); }

  return (
    <div className="dv-landing">
      <header className="dv-content dv-homebar">
        <Link className="dv-wordmark" to="/">DormVibe</Link>
        <nav aria-label={zh ? "主要导航" : "Main navigation"}>
          <button type="button" className="dv-action" onClick={showSteps}>{zh ? "使用方法" : "How it works"}</button>
          {!standalone && <Link to="/login">{zh ? "登录" : "Log in"}</Link>}
          <button type="button" className="dv-action" onClick={toggle} lang={zh ? "en" : "zh"}>
            {zh ? "EN" : "中文"}
          </button>
        </nav>
      </header>
      <main>
        <section className="dv-content dv-homehero">
          <div>
            <h1>{zh ? "设计一个属于你的房间" : "Make your room feel like you."}</h1>
            <p className="dv-lead">{zh ? "探索你的风格，按真实尺寸布置家具，在 3D 中打造属于自己的空间。"
              : "Discover your style, plan with real furniture dimensions, and arrange your space in 3D."}</p>
            <div className="dv-actions">
              <Link className="dv-action dv-primary" to="/demo">{zh ? "探索演示" : "Explore Demo"}</Link>
              {!standalone && <Link className="dv-action" to="/login">{zh ? "开始设计" : "Start designing"}</Link>}

            </div>
            <p className="dv-guest-note">{zh ? "演示会将房间编辑保存在此浏览器中。" : "The demo saves room edits in this browser."}</p>
          </div>
          <figure className="dv-plan">
            <div className="dv-plan-dimension" aria-hidden="true">4.8 m</div>
            <div className="dv-plan-room" aria-hidden="true">
              <div className="dv-plan-rug" /><div className="dv-plan-bed" />
              <div className="dv-plan-desk" /><div className="dv-plan-chair" />
              <div className="dv-plan-drawers" /><div className="dv-plan-lamp" />
            </div>
            <figcaption><strong>{zh ? "单间布局" : "Studio layout"}</strong>
              <span>{zh ? "示意平面图" : "Illustrative floor plan"}</span></figcaption>
          </figure>
        </section>
        <section id="how-it-works" className="dv-content dv-home-steps">
          <h2>{zh ? "从风格到布局" : "From style to layout"}</h2>
          <ol>
            {(standalone ? (zh ? [["选择一个示例", "查看预设房间和风格档案。"], ["在 3D 中编辑", "移动、旋转、锁定或替换家具。"], ["查看家具", "查看购物清单或导出 PNG。"]] : [["Choose an example", "Open a furnished room and view its sample style profile."], ["Edit in 3D", "Move, rotate, lock or replace furniture."], ["Review furniture", "Open your shopping list or export a PNG."]]) : steps).map(([title, desc]) => <li key={title}><h3>{title}</h3><p>{desc}</p></li>)}
          </ol>
        </section>
      </main>
      <footer className="dv-content dv-homefoot"><span>© 2026 DormVibe</span>
        <Link to={standalone ? "/demo" : "/login"}>{zh ? "进入设计工作室" : "Open the design studio"}</Link></footer>
    </div>
  );
}
