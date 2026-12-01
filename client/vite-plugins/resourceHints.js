const hostOf = (value) => {
  if (!value || value === "none") return null;
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol)) return null;
    return url.origin;
  } catch {
    return null;
  }
};

export const buildResourceHints = (env = {}) => {
  const site = hostOf(env.VITE_SITE_URL);
  const api = hostOf(env.VITE_API_URL);
  const image = env.VITE_IMAGE_ORIGIN === undefined ? "https://res.cloudinary.com" : env.VITE_IMAGE_ORIGIN;
  const hosts = [...new Set([api, hostOf(image)].filter((host) => host && host !== site))];
  return hosts.flatMap((href) => [
    { tag: "link", attrs: { rel: "preconnect", href, ...(href === api ? { crossorigin: true } : {}) }, injectTo: "head-prepend" },
    { tag: "link", attrs: { rel: "dns-prefetch", href }, injectTo: "head-prepend" },
  ]);
};

export const resourceHints = ({ env } = {}) => ({
  name: "buyza-resource-hints",
  transformIndexHtml: {
    order: "pre",
    handler: () => buildResourceHints(env),
  },
});
