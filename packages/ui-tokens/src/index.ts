export const colors = {
  red: "#CE1126",
  alternateRed: "#DA291C",
  white: "#FFFFFF",
  redSoft: "#FCE8EA",
  deepred: "#DA291C",
  maroon: "#CE1126",
  maroonDeep: "#CE1126",
  gold: "#B68A3E",
  goldLight: "#D4A855",
  ink: "#1A1A1A",
  muted: "#5B6573",
  paper: "#FAF7F3",
  card: "#FFFFFF",
  line: "#E0D6D6",
  night: "#080808"
} as const;

export const radii = {
  sm: 6,
  md: 8,
  card: 8,
  pill: 999
} as const;

export const motion = {
  ceremonialFade: "700ms ease",
  gentle: "400ms ease"
} as const;

export const spacing = {
  pageX: "clamp(1rem, 4vw, 4rem)",
  sectionY: "clamp(3rem, 8vw, 7rem)"
} as const;
