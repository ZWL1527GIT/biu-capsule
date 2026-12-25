export function localFileUrl(path: string) {
  const value = path.replace(/\\/g, "/");
  const encoded = value
    .split("/")
    .map((part, index) => (index === 0 && /^[A-Za-z]:$/.test(part) ? part : encodeURIComponent(part)))
    .join("/");
  return encoded.startsWith("/") ? "file:" + (encoded.startsWith("//") ? "" : "//") + encoded : "file:///" + encoded;
}
