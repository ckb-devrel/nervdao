/**
 * Click, not hover: a tap works on touch, it never covers the form by accident, and a link in it
 * stays reachable. react-tooltip 6 dropped data-tooltip-html, so content goes as children.
 */
export const tooltipLook = {
  openOnClick: true,
  closeEvents: { click: true },
  // react-tooltip 6.0.13 drops its defaults once any closeEvents or globalCloseEvents is given.
  globalCloseEvents: { escape: true, clickOutsideAnchor: true },
  opacity: 1,
  border: "1px solid #FFFFFF33",
  style: {
    color: "#fff",
    backgroundColor: "#232323",
    borderRadius: "8px",
    boxShadow: "0px 4px 6px -2px #88888814,0px 10px 15px -3px #8888881F",
    // Positioned content later in its card would otherwise paint over it.
    zIndex: 10,
  },
} as const;

export const amountsTooltipLook = {
  ...tooltipLook,
  // react-tooltip 6 pads its content wrapper, with unlayered CSS.
  className: "max-sm:[&>.react-tooltip-content-wrapper]:px-3!",
  style: { ...tooltipLook.style, maxWidth: "calc(100vw - 16px)" },
} as const;
