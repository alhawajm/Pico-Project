# page-flip 2.0.7

The museum book reader uses StPageFlip's DOM page-turn engine. The pinned pnpm
patch releases its animation frame loop and resize listener when `destroy()` is
called. Upstream 2.0.7 leaves these active, which accumulates readers during
repeated museum searches and resets.

The patch also retains the centered book rectangle's horizontal and vertical
offsets when drawing hard covers and their shadows. Upstream hard-cover drawing
assumes an origin of zero, unlike its resting pages and soft-page renderer. This
causes covers to jump during opening or closing in letterboxed layouts. The
hinge, page dimensions, timing, and fold calculations are otherwise unchanged.

The browser bundle is formatted in the patch so these changes
can be reviewed. Both the package `main` and `browser` entries use this bundle.
Recheck cleanup and museum book browser tests before upgrading the dependency.
After changing the patch, clear `apps/museum/.next/cache` before rebuilding;
Next's dependency cache can otherwise retain the previous bundle.
`museum-book-cover-position.spec.ts` checks the hinge and shadow coordinates
through front/back cover gestures in Arabic and English, in both the compact
preview and landscape display.
