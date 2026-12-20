import { useContext } from "react";
import { createPortal } from "react-dom";
import { TopbarSlotContext } from "./topbar-context";

/**
 * A page's title controls (conversation / entry picker and its actions).
 * Desktop: rendered inside the app top bar, next to the sidebar icon.
 * Phone: rendered inline at the top of the page, as before.
 */
export default function TopbarTitle({ isMobile, mobileStyle, children }) {
  const slot = useContext(TopbarSlotContext);
  if (isMobile) return <div style={mobileStyle}>{children}</div>;
  return slot ? createPortal(children, slot) : null;
}
