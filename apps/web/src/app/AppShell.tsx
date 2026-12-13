import { useEffect, useRef } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { ChevronDown, LogOut } from "lucide-react";

import { useAuthStore } from "@/features/auth/store";
import { useProfileStore } from "@/features/survey/store";
import { api } from "@/shared/api";
import { styles } from "@/shared/ui";
import { useLangStore } from "@/store/langStore";
import { ThemeToggle } from "@/themes/ThemeToggle";

export function AppShell() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const user = useAuthStore((s) => s.user);
  const clearAuth = useAuthStore((s) => s.clear);
  const clearProfile = useProfileStore((s) => s.setProfileId);
  const zh = useLangStore((s) => s.lang) === "zh";
  const toggleLang = useLangStore((s) => s.toggle);
  const menu = useRef<HTMLDetailsElement>(null);
  const summary = useRef<HTMLElement>(null);

  const hideNav = ["/", "/login", "/register"].includes(pathname) || /\/editor\/?$/.test(pathname);

  useEffect(() => {
    document.documentElement.lang = zh ? "zh" : "en";
  }, [zh]);

  useEffect(() => {
    if (menu.current) menu.current.open = false;
  }, [pathname]);

  useEffect(() => {
    function closeOutside(event: MouseEvent) {
      if (event.target instanceof Node && menu.current && !menu.current.contains(event.target)) menu.current.open = false;
    }
    document.addEventListener("click", closeOutside);
    return () => document.removeEventListener("click", closeOutside);
  }, []);

  function logout() {
    const refreshToken = useAuthStore.getState().tokens?.refreshToken;
    if (refreshToken) void api.auth.logout(refreshToken).catch(() => {});
    clearAuth();
    clearProfile(null);
    navigate("/login", { replace: true });
  }

  return (
    <div style={styles.shell}>
      {!hideNav && <header className="dv-appbar">
        <Link className="dv-wordmark" to={user ? "/dashboard" : "/"}>DormVibe</Link>
        {user && <nav className="dv-appnav" aria-label={zh ? "主要导航" : "Main navigation"}>
          <NavLink to="/dashboard">{zh ? "主页" : "Dashboard"}</NavLink>
          <NavLink to="/room-dna">Room DNA</NavLink>
          <NavLink to="/projects">{zh ? "我的设计" : "My Designs"}</NavLink>
          <NavLink to="/survey">{zh ? "风格测试" : "Quiz"}</NavLink>
        </nav>}
        <div className="dv-appactions">
          <button type="button" className="dv-action" onClick={toggleLang} lang={zh ? "en" : "zh"}>
            {zh ? "EN" : "中文"}
          </button>
          <ThemeToggle />
          {user ? <details ref={menu} className="dv-account" onKeyDown={(event) => {
            if (event.key === "Escape" && menu.current?.open) {
              menu.current.open = false;
              summary.current?.focus();
            }
          }}>
            <summary ref={summary}>{zh ? "账户" : "Account"}<ChevronDown size={14} aria-hidden="true" /></summary>
            <button type="button" className="dv-action" onClick={logout}><LogOut size={14} aria-hidden="true" />
              {zh ? "退出登录" : "Log out"}</button>
          </details> : <Link className="dv-action" to="/login">{zh ? "登录" : "Log in"}</Link>}
        </div>
      </header>}
      <Outlet />
    </div>
  );
}
