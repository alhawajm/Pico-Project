# Chariot Book Display: Feasibility And Setup

Reviewed: 2026-09-14. Status: browser profile prepared; physical hardware compatibility not yet verified.

## What The Manual Confirms

Source: `Ebook 说明书（背投一体机20180329）.pdf`, supplied by the client, eight pages.

| Manual pages | Confirmed information |
| --- | --- |
| 2-3 | All-in-one acrylic book, built-in computer and projector; USB accepts a keyboard/mouse. A proprietary e-book effect starts automatically. |
| 4-5 | Replacement artwork is JPG at **1280 x 800**, a **16:10** ratio. Screenshots show spread artwork containing both book pages. |
| 4 | The native player's main-body page count must be even; covers and its video page are outside that count. |
| 5-7 | The native player supports an MP4 video and a 1280 x 800 JPG video background, with replaceable play/stop images. |
| 8 | The appliance has vendor settings/backups. Preserve the original installation and calibration before changing its startup behaviour. |

The manual does **not** specify the acrylic surface's physical measurements, the actual projector output resolution, HDMI input capability, network configuration, browser support, a touch driver, or an API for selecting books from another application. The filename suggests a 2018 document, not the manufacturing date or software version of this particular unit.

The [manufacturer's general projection-book listing](https://www.chariotdisplay.com/projection-book/interactive-projection-ebook.html) describes camera/motion tracking and advertises SDK interfaces. It also lists **1024 x 768** display output for that product listing. This is not proof of the supplied unit's output mode. We use the client's manual's **1280 x 800 artwork ratio** as a layout target, not as a forced Windows display setting.

## Feasibility

Our searchable, synchronised Screen 2 can run on this unit **if**:

1. Its PC can run the museum application in a suitable, maintained browser and reach the museum server.
2. The projector can display browser output with the correct orientation, alignment and mapping to the two acrylic pages. Any geometry correction performed only inside the native Chariot effect needs a vendor-supported equivalent.
3. The hand/page-turn sensor delivers normal browser mouse/touch input or configurable keyboard input, **or** the supplier provides a documented, compatible SDK/adapter.

The manual only describes manually replacing files inside the stock player. That workflow alone does not provide tablet-driven selection, live archive search, or synchronisation with our other two displays. Do not promise those features inside the native player without a confirmed integration interface.

If the PC/browser/projector works but the sensor is proprietary, the tablet can still control our book display while sensor integration is investigated. This is a demonstration fallback, not completion of the visitor's hand-gesture experience.

## Prepared Profile

- Book: `/ar/display/photo?profile=chariot`
- Input/alignment check: `/ar/display/photo?profile=chariot&check=1`
- Replace `ar` with `en` for English.
- The original `/display/photo` remains the standard landscape display. Portrait Screens 1 and 3 are unaffected.

The Chariot profile:

- Fits a centred **16:10** area; other viewport shapes receive black margins rather than stretching the archive.
- Uses 640 x 800 logical leaf proportions, giving a 1280 x 800 open spread, while containing the original scans without resampling or cropping them.
- Removes the monitoring header and watermark from the projection; retains readable name, page count, previous/next controls and safe margins.
- Preserves the existing hard-cover/paper-fold animation, Arabic reading direction, ordered back cover and tablet page synchronisation.
- Accepts pointer dragging and ordinary mouse/touch interaction. `PageDown` advances and `PageUp` goes back in either language; left/right arrows follow the reading direction. These are browser controls, not an implemented Chariot SDK driver.
- Serves API-signed media through the museum origin so a separate device is not sent to the laptop's `localhost`. External CDN URLs are left unchanged. Signatures are still validated by the API.

The native player's even-page/JPG/MP4 import rules do not constrain the browser reader. This change does not convert or overwrite archive originals, generate native Chariot project files, or modify the appliance's calibration.

## On-Site Check

1. Ask the supplier to back up its installed software, licence and calibration. Keep the native player available until acceptance is complete.
2. Connect the book PC and museum server to the same approved network. On the book PC, use `http://SERVER-ADDRESS:3001/ar/display/photo?profile=chariot&check=1` (or the final museum HTTPS address), **not** `localhost` unless the server really runs on that PC. Permit the museum site through the appropriate firewall; do not expose the internal API unnecessarily.
3. Keep the actual projector's supported landscape mode and check the visible outer edges, centre fold, text direction, focus and rear-projection orientation with the supplier. The app does not change Windows resolution, projector mirroring or geometry correction.
4. In the check surface, move/drag a mouse, touch or gesture as supported by the unit, and try the mapped controller. Counters show which input reaches the browser. A moving pointer without a press/drag does not by itself prove page-turn compatibility. A keyboard/mouse test passing does not prove the hand sensor works.
5. Choose **Open book**, select a real name from the tablet, and test both directions, a held cover, release/cancel, the last page, and reset. Confirm the tablet follows page turns on the book unit.
6. Verify all three screen roles are online, artwork is uncropped and readable on the acrylic surface, and the setup recovers after a browser refresh or brief network interruption. Only then replace the native startup effect with the browser kiosk under supplier supervision.

The existing all-screens showcase launcher expects three external monitors attached to the laptop. If the book runs on its own PC, it is a network display, not a third laptop monitor. Start services with `Start-MuseumExperience.ps1 -ServicesOnly`, then open/map the two wall routes on their screens and the book route on its PC; do not pass the book PC as a Windows monitor index. A supplier-managed browser kiosk can open the book URL automatically.

Do not assume HDMI input or USB touch pass-through: neither is established by this manual. Follow the supplier's shutdown procedure for its built-in PC/projector; the application does not control appliance power.

## Supplier Confirmation Needed

- Exact unit model, Windows version, supported browser and actual output resolution.
- How to display a custom browser application without losing projection mapping/calibration.
- Whether the sensor exposes mouse drag, touch or keyboard events outside the stock player; if not, provide the SDK, protocol, licence and integration example for this exact unit.
- Available network/video ports and the supported startup/shutdown arrangement.

Browser tests are software evidence only. Actual projection clarity, sensor accuracy, latency and page geometry still require on-device acceptance.
