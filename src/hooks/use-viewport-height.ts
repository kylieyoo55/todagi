import { useEffect } from "react";

/**
 * Keeps a `Screen fill` page (the chat) exactly on the visible part of the screen:
 * `--app-h` is the visible height and `--app-top` its offset, so the page shrinks above
 * the phone keyboard and follows it when the browser slides the page. The document itself
 * is locked (`chat-lock`) so only the message list can scroll.
 */
export function useViewportHeight() {
  useEffect(() => {
    const vv = window.visualViewport;
    const root = document.documentElement;
    const apply = () => {
      if (window.scrollY !== 0 || window.scrollX !== 0) window.scrollTo(0, 0);
      root.style.setProperty("--app-h", `${Math.round(vv?.height ?? window.innerHeight)}px`);
      root.style.setProperty("--app-top", `${Math.max(0, Math.round(vv?.offsetTop ?? 0))}px`);
    };
    root.classList.add("chat-lock");
    apply();
    vv?.addEventListener("resize", apply);
    vv?.addEventListener("scroll", apply);
    window.addEventListener("resize", apply);
    window.addEventListener("scroll", apply, { passive: true });
    window.addEventListener("orientationchange", apply);
    return () => {
      vv?.removeEventListener("resize", apply);
      vv?.removeEventListener("scroll", apply);
      window.removeEventListener("resize", apply);
      window.removeEventListener("scroll", apply);
      window.removeEventListener("orientationchange", apply);
      root.classList.remove("chat-lock");
      root.style.removeProperty("--app-h");
      root.style.removeProperty("--app-top");
    };
  }, []);
}
