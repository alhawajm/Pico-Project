# Museum Operations Guide

Last updated: 2026-09-14

This guide is for the Bahrain National Museum tablet and display installation.

## Museum Surfaces

Local development:

- Museum home: `http://localhost:3001/ar`
- Tablet console: `http://localhost:3001/ar/console`
- Screen 1, document: `http://localhost:3001/ar/display/document`
- Screen 2, interactive book: `http://localhost:3001/ar/display/photo`
- Screen 2, Chariot projection profile: `http://localhost:3001/ar/display/photo?profile=chariot`
- Screen 3, video: `http://localhost:3001/ar/display/video`

Production URLs will be provided by MOI hosting.

## Screen Mapping

| Physical screen | Route | Purpose |
| --- | --- | --- |
| Screen 1, portrait | `/ar/display/document` | Signed loyalty decree/PDF. |
| Screen 2, landscape | `/ar/display/photo` | Interactive archive book on the acrylic book display. |
| Screen 3, portrait | `/ar/display/video` | Signing ceremony video. |

The tablet runs `/ar/console` and sends selected records to all three display routes.

Screen 2 uses a touch-driven page fold with hard covers and paper shadows. Swipe left to advance in English, right in Arabic; swipe the other way to go back. The tablet and book display share the page position. Each stored scan remains one navigation step, including scans that already contain two pages. The back cover stays last. Reduced-motion settings use immediate page changes. The existing `/display/photo` URL is retained for installed kiosks; its visible label is Book.

The standard book display baseline remains `1920 x 1080` landscape. The supplied Chariot all-in-one manual specifies `1280 x 800` JPG artwork; its dedicated `?profile=chariot` view uses that 16:10 artwork ratio without forcing the projector's output resolution. The unit contains its own PC and projector, and browser/sensor compatibility is not yet confirmed. Do not assume it is an HDMI touchscreen or that it exposes USB touch. See [Chariot feasibility and on-site checks](chariot-book-display.md) before connecting or changing its software. The page-flip input check is at `/ar/display/photo?profile=chariot&check=1`.

Each dedicated display route sends a server-authenticated heartbeat every five seconds. The tablet console reports each physical role as online or offline; the three wall routes must be open and visible for the readiness indicator to show `3 of 3`.

## Thursday Showcase Setup

The installation requires independent extended-desktop outputs. An HDMI splitter is not suitable because it duplicates one image and cannot address document, photo, and video screens separately.

### One-Click Launch

For the normal showcase, no terminal sequence or manual monitor mapping is required:

1. Connect the laptop and three wall screens.
2. In Windows Display Settings, choose **Extend**, mark the laptop as the main display, and arrange the external screens left-to-right as Document, Book, Video. The launcher sets Document and Video to portrait and Book to landscape.
3. Double-click `START_MUSEUM_SHOWCASE.cmd` in the project folder.

The launcher automatically:

- checks and starts the API, public web, museum, and admin applications,
- builds the optimized applications only when build output is missing,
- requires exactly one primary laptop display and three external displays,
- maps the three external displays from left to right,
- applies portrait / landscape / portrait orientation while preserving device assignments,
- closes stale museum kiosk windows,
- opens the document, book, video, and tablet-console routes in isolated kiosk profiles,
- waits for all display heartbeats,
- runs the strict museum readiness check,
- reports `SHOWCASE READY` only after all three wall roles are online.

If the physical order cannot be inferred safely, it stops with a clear message instead of launching onto the wrong screens. To close the museum kiosks and services started by this launcher, double-click `STOP_MUSEUM_SHOWCASE.cmd`.

The equivalent command-line controls are:

```powershell
corepack pnpm showcase:start
corepack pnpm showcase:stop
```

### Manual Service Fallback

The one-click launcher already starts the application stack. Use this manual command only if the launcher reports a service-start problem:

```powershell
Set-Location 'C:\Project\Pico Project'
corepack pnpm start
```

Run `corepack pnpm build` once before showcase day, after the final approved code or content change. Do not rebuild while the audience is present.

### No-Dock HDMI Failsafe

The ThinkPad X1 Yoga Gen 8 supports its internal display plus three independent external displays through HDMI and Thunderbolt. A full docking station is therefore not required.

Use this compact Windows setup:

| Connection | Destination | Museum role |
| --- | --- | --- |
| Laptop HDMI | Wall screen 1 | Document |
| USB-C/Thunderbolt MST adapter, HDMI output 1 | Wall screen 2 | Interactive book |
| USB-C/Thunderbolt MST adapter, HDMI output 2 | Wall screen 3 | Video |
| Laptop internal display | Laptop/tablet console | Search and control |
| Remaining USB-C/Thunderbolt port | Lenovo charger | Continuous power |

Required equipment:

- one USB-C-to-dual-HDMI **MST** adapter that explicitly supports two independent extended displays on Windows,
- three tested HDMI cables,
- the Lenovo USB-C charger,
- optional spare USB-C-to-HDMI adapter and spare HDMI cable.

Suitable adapter classes include StarTech `MST14CD122HD` and Plugable `USBC-MSTH2`. Both expose two independent HDMI outputs through DisplayPort MST on Windows. Confirm the exact model number before purchase; a product labelled only as an HDMI splitter is not equivalent.

For the mixed-orientation showcase, use these display settings:

- Screen 1 and Screen 3: **Portrait**, `1080 x 1920`,
- Screen 2 (acrylic book): **Landscape**, `1920 x 1080`,
- refresh rate: `60 Hz`, SDR where supported by the complete cable and adapter path,
- scaling: `100%`,
- browser zoom: `100%`.

If Windows and the complete HDMI/MST path reliably expose native 4K, use `2160 x 3840` for the side screens and `3840 x 2160` for the book. Do not stretch the picture or use Duplicate mode. The launcher changes orientation, not refresh rate or resolution quality.

After connecting the cables:

1. Press `Windows + P` and choose **Extend**.
2. Open **Settings > System > Display** and confirm four separate rectangles: the laptop plus three wall screens.
3. The one-click launcher sets the side screens to **Portrait** and the book to **Landscape**, leaving the laptop unchanged. Use `-WallOrientation PortraitFlipped` for inverted side panels, or `-BookOrientation LandscapeFlipped` for an inverted book panel. Use `-WallOrientation Keep` to preserve all manually configured orientations. `-PreflightOnly` checks the mapping without rotating or launching displays.
4. Select **Identify** and arrange the screens in their physical order.
5. Run the launcher with `-ListMonitors`. Its bracketed indexes are the values used by `-MonitorIndexes`; do not assume they match the large Windows identification numbers.
6. Launch the three wall routes using the three external indexes, then launch the console on the laptop index.

Example when the laptop is index `0` and the wall screens are `1`, `2`, and `3`:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\Start-MuseumShowcase.ps1 -ListMonitors
powershell -ExecutionPolicy Bypass -File scripts\Start-MuseumShowcase.ps1 -Role all -Locale ar -MuseumBaseUrl http://localhost:3001 -MonitorIndexes 1,2,3
powershell -ExecutionPolicy Bypass -File scripts\Start-MuseumShowcase.ps1 -Role console -Locale ar -MuseumBaseUrl http://localhost:3001 -MonitorIndexes 0
pnpm museum:check
```

The launcher rejects duplicate indexes and refuses to guess when more than three displays are detected. This prevents a wall role from accidentally opening on the laptop or two roles from sharing one screen.

### Emergency Multi-Device Fallback

If no MST adapter or dock is available, use three spare Windows laptops or mini PCs. Connect one player to each wall screen by HDMI, put all players and the console laptop on the same LAN, and launch one role per player using the console laptop's reachable museum URL. The application synchronization is network-based, so the three wall routes do not have to run on the same computer.

On a Windows player connected to all three wall displays:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\Start-MuseumShowcase.ps1 -ListMonitors
powershell -ExecutionPolicy Bypass -File scripts\Start-MuseumShowcase.ps1 -Role all -Locale ar -MuseumBaseUrl http://localhost:3001 -MonitorIndexes 0,1,2
```

Use the indexes shown by the first command. The `all` command maps the supplied indexes in this exact order: document, book, video. It launches separate Edge/Chrome kiosk profiles so the windows remain independent. The book screen keeps the internal `/display/photo` route for launcher compatibility.

Open the tablet separately:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\Start-MuseumShowcase.ps1 -Role console -Locale ar -MuseumBaseUrl http://localhost:3001
```

For separate player devices, run one role per device and use the museum server's reachable LAN or production URL:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\Start-MuseumShowcase.ps1 -Role document -MuseumBaseUrl https://museum.example.gov.bh
powershell -ExecutionPolicy Bypass -File scripts\Start-MuseumShowcase.ps1 -Role photo -MuseumBaseUrl https://museum.example.gov.bh
powershell -ExecutionPolicy Bypass -File scripts\Start-MuseumShowcase.ps1 -Role video -MuseumBaseUrl https://museum.example.gov.bh
```

After all routes are open, verify the installation:

```bash
pnpm museum:check
```

For a remote installation, use `pnpm museum:check -- --base-url https://museum.example.gov.bh`. The command fails until the console and all routes are reachable and all three physical display roles have reported online.

Before the live audience arrives, run the full automated tablet/display rehearsal against the installed application:

```bash
pnpm museum:rehearse -- --locale ar --search "عائلة"
```

This opens isolated browser pages, verifies all three heartbeats, sends one published record from the tablet flow, confirms the same record is fixed on every display, and returns the installation to attract mode.

## Normal Visitor Flow

1. Visitor approaches the tablet.
2. Operator or visitor types a name.
3. Tablet shows matching published records.
4. If there is more than one match, select the intended record.
5. Displays move from attract mode to reveal mode:
   - Screen 1 shows document content.
   - Screen 2 opens the selected record's archive book at page 1.
   - Screen 3 shows video content.
6. The visitor swipes the tablet book, presses its arrows, or touches Screen 2 directly to move through the selected record's pages. Every control updates the same shared page.
7. If specific media is missing, the screen shows a composed national panel instead of going blank.

## Attract Mode

When no record is selected, all screens remain active in attract mode. This is intentional.

Attract mode should be visible:

- before opening,
- between visitors,
- after clearing/resetting a session,
- if the selected record becomes unavailable.

## Before Opening Checklist

1. Confirm network connection on tablet and all displays.
2. Open the tablet console route.
3. Open all three display routes.
4. Confirm the tablet reports `3 of 3` displays online.
5. Run `pnpm museum:check` and require a passing result.
6. Confirm no screen is blank and each physical screen has the correct role.
7. Search for a known published record.
8. Select the record and confirm all three displays update to the same name.
9. Confirm Screen 1 shows the document, Screen 2 shows the book and responds to a tablet swipe, and Screen 3 shows video or the composed fallback.
10. Return to attract mode and confirm the document exhibition resumes smoothly.

## During Operation

- Keep the tablet on the console page.
- Keep display browsers full screen.
- Treat the tablet's live display status as the first operational health check.
- Do not open admin pages on public-facing museum screens.
- If a display is refreshed, it should recover by reading the current museum session from the API.
- The active selection is persisted in PostgreSQL, so displays recover after an API or browser restart.
- If no visitor is using the installation, screens should continue showing attract content.

## Resetting The Experience

The tablet clears the session through the museum application's protected server route. An authorised infrastructure operator can also clear it directly through the API:

```bash
curl -X DELETE -H "x-wathiqa-museum-token: $MUSEUM_CONTROL_TOKEN" "$API_BASE_URL/v1/museum/session"
```

After reset, displays return to attract mode.

`MUSEUM_CONTROL_TOKEN` is server-only. It must not be placed in browser-visible variables, kiosk bookmarks, screenshots, or operator notes.

## Content Rules

- Museum search returns published records only.
- Ingested, verified, or withheld records are not selectable in public museum search.
- Missing document/book/video media does not block the reveal experience.
- Media quality and final content approval are MOI/archive-owner responsibilities.

## Hardware Notes

MOI or museum operations should confirm:

- tablet browser kiosk mode,
- display browser full-screen mode,
- display resolution and scaling,
- stable wired or managed wireless network,
- power and auto-wake settings,
- browser cache refresh policy,
- physical mapping of screen 1, 2, and 3.
- Windows display mode set to **Extend these displays**, never Duplicate.
- four independent rectangles appear in Windows Display Settings when one laptop drives the full installation.
- browser autoplay permission for the museum origin.
- display sleep, screen saver, notifications, and automatic OS updates disabled during museum hours.

## Troubleshooting Quick Checks

If tablet search does not work:

```bash
curl -f "$API_BASE_URL/v1/health"
curl -f "$API_BASE_URL/v1/search?q=Mohamed&type=ALL"
```

If displays are not updating:

```bash
curl -f "$API_BASE_URL/v1/museum/session"
```

If a screen is blank:

1. Refresh the screen route.
2. Confirm it is the correct route for that physical screen.
3. Confirm API health.
4. Confirm the display browser can reach the museum URL.
5. Reset the museum session if needed.

## Acceptance Evidence

For acceptance, capture:

- photo of tablet console search,
- photo of all three screens in attract mode,
- photo of all three screens in reveal mode,
- selected record ID/name,
- timestamp,
- operator name,
- API health output.

The full operator session run sheet is `docs/operator-walkthrough-playbook.md`. Run `pnpm walkthrough:prep -- --strict` before museum acceptance to verify the tablet and all three display routes are reachable.
