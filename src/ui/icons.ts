const PATHS: Record<string, string> = {
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 5 5"/>',
  undo: '<path d="M8 5 3.5 9.5 8 14"/><path d="M4 9.5h10a5.5 5.5 0 0 1 0 11h-3"/>',
  redo: '<path d="m16 5 4.500 4.500L16 14"/><path d="M20 9.500H10a5.500 5.500 0 0 0 0 11h3"/>',
  grid: '<rect x="3.500" y="4.500" width="17" height="15" rx="2"/><path d="M3.500 12h17"/><path d="M8 8.200h.01M12 8.200h.01M16 8.200h.01M8 15.800h.01M12 15.800h.01M16 15.800h.01"/>',
  help: '<path d="M8.500 9a3.500 3.500 0 1 1 5 3.200c-1 .5-1.500 1.200-1.500 2.300"/><path d="M12 18.500h.01"/>',
  wire: '<path d="M5 20v-7a7 7 0 0 1 14 0v7"/><path d="M3 20h4M17 20h4"/>',
  xray: '<path d="M4 8V4h4M16 4h4v4M20 16v4h-4M8 20H4v-4"/><path d="M9 8v8M12 8v8M15 8v8"/>',
  label: '<path d="M4 6h11l5 6-5 6H4z"/><path d="M8 12h4"/>',
  lamp: '<path d="M8 4h8l4 9H4z"/><path d="M12 13v7M8 20h8"/>',
  sound:
    '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z"/><path d="M15.500 9a4.500 4.500 0 0 1 0 6M18.500 6.500a8.500 8.500 0 0 1 0 11"/>',
  music:
    '<path d="M9 18V5.500l11-2V16"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="17.500" cy="16" r="2.500"/>',
  flow: '<path d="M3 12h11"/><path d="m11 7 5 5-5 5"/><path d="M20 12h.01"/>',
  power: '<path d="M12 3.5v8"/><path d="M7 6.500a7.500 7.500 0 1 0 10 0"/>',
  hold: '<path d="M12 3v9M8 8.500l4 4 4-4"/><path d="M5 17h14v3.500H5z"/>',
  turn: '<path d="M19.500 12a7.500 7.500 0 1 1-2.500-5.600"/><path d="M20 3v4.500h-4.500"/>',
  copy: '<rect x="8.500" y="8.500" width="12" height="12" rx="2"/><path d="M4 15.500V5.500a2 2 0 0 1 2-2h9.500"/>',
  bin: '<path d="M4 6.500h16M9 6.500V4h6v2.500M6 6.500l1 14h10l1-14"/>',
  zoom: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>',
  code: '<path d="m8 7-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14"/>',
  usb: '<path d="M8 3.5h8V10H8zM6 10h12v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4zM12 19v2.500"/>',
  check: '<path d="m5 12.500 4.500 4.500L19 7"/>',
  upload: '<path d="M4 12h14M12.500 6l6 6-6 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  rename: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13 7 4 4"/>',
  sidebar: '<rect x="3.500" y="4.500" width="17" height="15" rx="2"/><path d="M9.500 4.500v15"/>',
  panel: '<rect x="3.500" y="4.500" width="17" height="15" rx="2"/><path d="M3.500 14h17"/>',
  full: '<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>',
  split: '<path d="M20 10h-6V4M14 10l7-7M4 14h6v6M10 14l-7 7"/>',
  error: '<circle cx="12" cy="12" r="8.500"/><path d="m9 9 6 6M15 9l-6 6"/>',
  warning: '<path d="M12 4 3.500 19h17z"/><path d="M12 10v4M12 16.500h.01"/>',
  palette:
    '<path d="M12 3.500a8.500 8.500 0 1 0 0 17c1.500 0 2-1 1.500-2.200-.6-1.500.3-2.800 2-2.800h2a3 3 0 0 0 3-3c0-5-3.800-9-8.500-9z"/><path d="M8 11h.01M11 7.500h.01M15.500 8.500h.01"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
};
export function icon(name: string): SVGElement {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'icon');
  s.setAttribute('aria-hidden', 'true');
  s.innerHTML = PATHS[name]!; // fixed drawings from this file only
  return s;
}
