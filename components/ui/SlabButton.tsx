"use client";
/**
 * CTA "printed slab": a button rendered as a small 3D-printed plate with
 * visible layer lines on its edge. On hover it rises 2 mm off the bed
 * (translateY + growing contact shadow). Pure CSS — see `.slab` in globals.css.
 */
import type { ReactNode, MouseEvent } from "react";

interface Props {
  children: ReactNode;
  href?: string;
  onClick?: (e: MouseEvent<HTMLElement>) => void;
  variant?: "hot" | "bone";
  type?: "button" | "submit";
  disabled?: boolean;
}

export function SlabButton({ children, href, onClick, variant = "hot", type = "button", disabled }: Props) {
  const inner = (
    <>
      <span className="slab__top">{children}</span>
      <span className="slab__edge" aria-hidden="true" />
      <span className="slab__shadow" aria-hidden="true" />
    </>
  );
  if (href)
    return (
      <a className={`slab slab--${variant}`} href={href} onClick={onClick}>
        {inner}
      </a>
    );
  return (
    <button className={`slab slab--${variant}`} type={type} onClick={onClick} disabled={disabled}>
      {inner}
    </button>
  );
}
