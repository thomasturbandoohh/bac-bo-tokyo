/** Metadados de uma página: título, descrição e as versões para compartilhamento. */
export function pageHead(title: string, description: string, opts: { noindex?: boolean } = {}) {
  const full = `${title} · Bac Bo Tokyo`;
  return {
    meta: [
      { title: full },
      { name: "description", content: description },
      { property: "og:title", content: full },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      ...(opts.noindex ? [{ name: "robots", content: "noindex" }] : []),
    ],
  };
}
