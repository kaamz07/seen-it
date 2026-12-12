// Motion tokens from DESIGN.md section 3.
export const spring = {
  snappy: { type: "spring", stiffness: 500, damping: 35 },
  smooth: { type: "spring", stiffness: 260, damping: 30 },
  gentle: { type: "spring", stiffness: 120, damping: 20 },
} as const;

export const fade = { duration: 0.18, ease: "easeOut" } as const;
export const press = { scale: 0.97 } as const;
export const STAGGER_SECONDS = 0.04;
