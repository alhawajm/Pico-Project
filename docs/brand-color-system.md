# Bahrain Brand Color System

Last updated: 2026-07-09

This project represents Bahrain and must stay visually aligned with Bahrain's official red. Red treatments should look bright, official, national, and ceremonial. They must not drift into maroon, burgundy, wine red, or Qatar-style dark red.

## Official Reds

| Token | Hex | RGB | Usage |
| --- | --- | --- | --- |
| Primary Red | `#CE1126` | `206, 17, 38` | Main red for navigation, buttons, accents, active states, and red status treatments. |
| Alternate Red | `#DA291C` | `218, 41, 28` | Secondary red for subtle gradients, highlights, hover states, and warm red overlays. |

## Allowed Treatments

- Gradients between `#CE1126` and `#DA291C`.
- Low-opacity overlays using `rgba(206, 17, 38, ...)` or `rgba(218, 41, 28, ...)`.
- Low-opacity white highlights over official-red gradients.
- Neutral black or gray overlays only when darkening photos or improving text contrast.

## Forbidden Treatments

Do not use:

- maroon,
- burgundy,
- wine red,
- purple-red,
- brown-red,
- near-black red,
- Qatar-style dark red,
- black-heavy red backgrounds.

Known forbidden legacy values are blocked by `pnpm brand:check`, including old dark red and maroon values previously used in the prototype.

## Verification

Run:

```bash
pnpm brand:check
```

The full project gate also runs this automatically:

```bash
pnpm verify
```

If the check fails, replace the flagged red with `#CE1126`, `#DA291C`, or an approved low-opacity version of those colors.
