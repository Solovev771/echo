"use client";

import type { AnchorHTMLAttributes, MouseEvent, ReactNode } from "react";

/** Force a full document load — soft RSC hangs on VPN and same-path ?query changes. */
export function hardAssign(event: MouseEvent<HTMLAnchorElement>, href: string) {
  if (event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  window.location.assign(href);
}

export function HardNavLink({
  href,
  children,
  onClick,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) {
  return (
    <a
      href={href}
      onClick={(event) => {
        onClick?.(event);
        hardAssign(event, href);
      }}
      {...rest}
    >
      {children}
    </a>
  );
}
