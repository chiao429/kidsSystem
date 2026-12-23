'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState, type ReactNode } from 'react';
import { MENU_PIN_KEY, basePath, withBase, type MenuSection } from './components';

/** 選單圖示（線條風格，24×24，顏色跟著文字） */
const ICON_PATHS: Record<string, ReactNode> = {
  calendar: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M8 3v4M16 3v4M4 10h16" />
    </>
  ),
  scan: (
    <>
      <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
      <path d="M8 12h8" />
    </>
  ),
  checklist: (
    <>
      <path d="M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17" />
      <path d="M11 6h9M11 12h9M11 18h9" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3" />
      <path d="M3 20a6 6 0 0 1 12 0" />
      <path d="M16 5.5a3 3 0 0 1 0 5M18 14.5a5 5 0 0 1 3 4.5" />
    </>
  ),
  chart: <path d="M4 20h16M7 16v-5M12 16V8M17 16v-8" />,
  home: (
    <>
      <path d="M4 11l8-7 8 7" />
      <path d="M6 10v10h12V10M10 20v-5h4v5" />
    </>
  ),
  import: (
    <>
      <path d="M12 4v11M8 11l4 4 4-4" />
      <path d="M4 17v1a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-1" />
    </>
  ),
  key: (
    <>
      <circle cx="8" cy="15" r="4" />
      <path d="M11 12l8-8M16 7l2 2M14 9l2 2" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z" />
      <path d="M9 12l2 2 4-4" />
    </>
  ),
  pen: (
    <>
      <path d="M4 20h4L19 9l-4-4L4 16z" />
      <path d="M13 7l4 4" />
    </>
  ),
  tool: <path d="M14 6a4 4 0 0 0 5 5l-8 8a2 2 0 0 1-3-3l8-8a4 4 0 0 1-2-2z" />,
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4" />
    </>
  ),
  lock: (
    <>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </>
  ),
  logout: (
    <>
      <path d="M14 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2v-2" />
      <path d="M10 12h10M17 9l3 3-3 3" />
    </>
  ),
};

function Icon({ name }: { name: string }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
      {ICON_PATHS[name] ?? ICON_PATHS.settings}
    </svg>
  );
}

/** 目前網址（含系統前綴）對應的選單項目：取最長相符的路徑，例如 /admin/families 是「家庭」而不是「活動管理」 */
function useActiveHref(menu: MenuSection[]) {
  const pathname = usePathname();
  const full = `${basePath()}${pathname === '/' ? '' : pathname}` || '/';
  let best = '';
  for (const s of menu)
    for (const i of s.items) if ((full === i.href || full.startsWith(`${i.href}/`)) && i.href.length > best.length) best = i.href;
  return best;
}

const itemClass = (current: boolean) =>
  `flex items-center gap-3 rounded-xl px-3 py-2.5 font-medium transition hover:bg-white/15 hover:text-white ${current ? 'bg-white/25 text-white' : 'text-white/85'}`;

/** 同一個系統的頁面回傳 app 內路徑（給 <Link>，只換內容不重載整頁）；其他系統回傳 null（要整頁導向） */
function inAppPath(href: string): string | null {
  const base = basePath();
  // 統一入口（registration）沒有前綴：由 next.config.js 列出哪些路徑是自己處理的
  if (!base) {
    const local = (process.env.NEXT_PUBLIC_LOCAL_PATHS ?? '').split(',').filter(Boolean);
    return local.some((p) => href === p || href.startsWith(`${p}/`)) ? href : null;
  }
  if (href === base) return '/';
  return href.startsWith(`${base}/`) ? href.slice(base.length) : null;
}

function MenuLinks({ section, active }: { section: MenuSection; active: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      {section.items.map((i) => {
        const current = i.href === active;
        const content = (
          <>
            <Icon name={i.icon} />
            {i.label}
          </>
        );
        const local = inAppPath(i.href);
        return local ? (
          <Link key={i.href} href={local} aria-current={current ? 'page' : undefined} className={itemClass(current)}>
            {content}
          </Link>
        ) : (
          // 其他系統是不同的 app，用原生 <a> 整頁導向
          <a key={i.href} href={i.href} aria-current={current ? 'page' : undefined} className={itemClass(current)}>
            {content}
          </a>
        );
      })}
    </div>
  );
}

/** 可收合的分組（例如「設定」）：目前頁面在裡面時自動展開 */
function CollapsibleSection({ section, active }: { section: MenuSection; active: string }) {
  const inside = section.items.some((i) => i.href === active);
  const [open, setOpen] = useState(inside);
  useEffect(() => {
    if (inside) setOpen(true);
  }, [inside]);
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className={`${itemClass(false)} w-full text-left`}>
        <Icon name="settings" />
        {section.label}
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`ml-auto transition-transform ${open ? 'rotate-90' : ''}`}>
          <path d="M9 6l6 6-6 6" />
        </svg>
      </button>
      {open && (
        <div className="ml-5 mt-0.5 border-l border-white/25 pl-2">
          <MenuLinks section={section} active={active} />
        </div>
      )}
    </div>
  );
}

/**
 * 主選單：漢堡按鈕，點開後由左側滑出；寬螢幕可「固定在左側」一直顯示（html[data-menu-pinned]，純 CSS 切換不閃爍）。
 * 每個系統顯示同一份分組選單（見 @kids/schema 的 SITE_MENU），目前所在的項目反白。
 */
export function MobileMenu({ menu, user, logoutAction, title }: { menu: MenuSection[]; title?: string; user?: string; logoutAction?: () => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(true);
  const pathname = usePathname();
  const active = useActiveHref(menu);
  // 換頁後收起選單
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    // 登入後畫面是局部更新，Shell 開頭的 script 不會執行，這裡補上固定狀態
    let next = true;
    try {
      next = localStorage.getItem(MENU_PIN_KEY) !== '0';
    } catch {
      // 讀不到就用預設（固定）
    }
    document.documentElement.toggleAttribute('data-menu-pinned', next);
    setPinned(next);
  }, []);
  const togglePin = () => {
    const next = !pinned;
    setPinned(next);
    setOpen(false);
    document.documentElement.toggleAttribute('data-menu-pinned', next);
    try {
      localStorage.setItem(MENU_PIN_KEY, next ? '1' : '0');
    } catch {
      // 無痕模式等無法儲存時，只在這次瀏覽有效
    }
  };
  const footerLink = 'flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-white/80 hover:bg-white/15 hover:text-white';
  return (
    <div>
      <button
        type="button"
        aria-label={open ? '關閉選單' : '開啟選單'}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={`flex h-10 w-10 flex-col items-center justify-center gap-1.5 rounded-xl hover:bg-white/15 lg:[html[data-menu-pinned]_&]:hidden`}
      >
        <span className={`h-0.5 w-6 rounded bg-white transition ${open ? 'translate-y-2 rotate-45' : ''}`} />
        <span className={`h-0.5 w-6 rounded bg-white transition ${open ? 'opacity-0' : ''}`} />
        <span className={`h-0.5 w-6 rounded bg-white transition ${open ? '-translate-y-2 -rotate-45' : ''}`} />
      </button>
      {open && <div className={`fixed inset-0 z-40 bg-black/40 lg:[html[data-menu-pinned]_&]:hidden`} onClick={() => setOpen(false)} aria-hidden />}
      <nav
        className={`fixed inset-y-0 left-0 w-72 max-w-[85vw] flex-col overflow-y-auto bg-gradient-to-b from-[#5969ed] via-[#4c7cf0] to-[#20d1d3] px-4 py-5 text-sm text-white ${
          open ? 'z-50 flex shadow-2xl' : `z-40 hidden lg:[html[data-menu-pinned]_&]:flex`
        }`}
      >
        <div className="mb-3 flex items-center justify-between gap-1 px-2">
          <span className="text-lg font-extrabold">{title}</span>
          <div className="flex items-center">
            {/* 固定／收起只在寬螢幕有意義 */}
            <button
              type="button"
              onClick={togglePin}
              title={pinned ? '收起選單（改用漢堡按鈕開啟）' : '固定在左側'}
              className="hidden whitespace-nowrap rounded-xl px-2 py-1.5 text-xs font-semibold text-white/85 hover:bg-white/15 hover:text-white lg:block"
            >
              {pinned ? '« 收起' : '固定在左側'}
            </button>
            <button
              type="button"
              aria-label="關閉選單"
              onClick={() => setOpen(false)}
              className={`flex h-9 w-9 items-center justify-center rounded-xl text-xl hover:bg-white/15 lg:[html[data-menu-pinned]_&]:hidden`}
            >
              ×
            </button>
          </div>
        </div>
        <div className="flex flex-1 flex-col gap-3">
          {menu.map((s) =>
            s.collapsible ? (
              <CollapsibleSection key={s.label} section={s} active={active} />
            ) : (
              <div key={s.label}>
                <div className="px-3 pb-1 text-xs font-semibold tracking-wide text-white/60">{s.label}</div>
                <MenuLinks section={s} active={active} />
              </div>
            ),
          )}
        </div>
        {user && (
          // 登入者、改密碼、登出合併成最下面一列
          <div className="mt-4 border-t border-white/20 pt-3">
            <div className="flex items-center gap-2 px-2">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/90 text-sm font-bold text-[#315bc7]">{user.slice(0, 1)}</span>
              <span className="min-w-0 flex-1 truncate font-semibold">{user}</span>
            </div>
            <div className="mt-2 flex items-center gap-1 px-1">
              <a href={withBase('/password')} className={footerLink}>
                <Icon name="lock" />
                改密碼
              </a>
              <form action={logoutAction}>
                <button className={footerLink}>
                  <Icon name="logout" />
                  登出
                </button>
              </form>
            </div>
          </div>
        )}
      </nav>
    </div>
  );
}
