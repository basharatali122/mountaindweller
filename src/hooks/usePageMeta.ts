import { useEffect } from "react";
import { SITE } from "@/lib/site";

interface PageMeta {
  title: string;
  description: string;
  /** Route path, e.g. "/products". Used for the canonical URL. */
  path: string;
}

function setMeta(selector: string, create: () => HTMLElement, attr: string, value: string) {
  let el = document.head.querySelector<HTMLElement>(selector);
  const previous = el?.getAttribute(attr) ?? null;
  if (!el) {
    el = create();
    document.head.appendChild(el);
  }
  el.setAttribute(attr, value);
  return () => {
    if (previous !== null) el?.setAttribute(attr, previous);
  };
}

/**
 * Sets document title, meta description, canonical link and the
 * matching Open Graph tags for a route. Restores the previous
 * values on unmount so SPA navigation never leaves stale meta.
 */
export function usePageMeta({ title, description, path }: PageMeta) {
  useEffect(() => {
    const url = `${SITE.url}${path === "/" ? "/" : path}`;
    const previousTitle = document.title;
    document.title = title;

    const restores = [
      setMeta(
        'meta[name="description"]',
        () => Object.assign(document.createElement("meta"), { name: "description" }),
        "content",
        description
      ),
      setMeta(
        'link[rel="canonical"]',
        () => Object.assign(document.createElement("link"), { rel: "canonical" }),
        "href",
        url
      ),
      setMeta(
        'meta[property="og:title"]',
        () => {
          const el = document.createElement("meta");
          el.setAttribute("property", "og:title");
          return el;
        },
        "content",
        title
      ),
      setMeta(
        'meta[property="og:description"]',
        () => {
          const el = document.createElement("meta");
          el.setAttribute("property", "og:description");
          return el;
        },
        "content",
        description
      ),
      setMeta(
        'meta[property="og:url"]',
        () => {
          const el = document.createElement("meta");
          el.setAttribute("property", "og:url");
          return el;
        },
        "content",
        url
      ),
    ];

    return () => {
      document.title = previousTitle;
      restores.forEach((restore) => restore());
    };
  }, [title, description, path]);
}
