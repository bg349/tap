const SVG =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
  `<stop offset="0" stop-color="#ffa03c"/><stop offset="0.6" stop-color="#ff5a36"/><stop offset="1" stop-color="#ff3d7f"/></linearGradient></defs>` +
  `<rect width="64" height="64" rx="16" fill="url(#g)"/><circle cx="32" cy="32" r="7" fill="#fff"/>` +
  `<circle cx="32" cy="32" r="15" fill="none" stroke="#fff" stroke-width="4" opacity=".8"/>` +
  `<circle cx="32" cy="32" r="23" fill="none" stroke="#fff" stroke-width="3" opacity=".4"/></svg>`;

/** The app icon as a data URI for link-preview images. Inline on purpose: server functions can't rely on reading files from /public. */
export const LOGO_DATA_URI = `data:image/svg+xml;base64,${Buffer.from(SVG).toString("base64")}`;
