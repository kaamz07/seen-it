# Seen It: design system

Mobbin collection (private, 32 screens): https://mobbin.com/collections/77485c52-698b-4896-88a9-954f16036829/mobile/screens

Patterns are adapted, never copied. No branding, icons, or assets from any referenced app are used.
Flighty returns no screens or flows from Mobbin's search (iOS and web), so it is not cited.

## 1. References by flow

### Flow 1: Capture ("What did you see?")
| Reference | What we take |
|---|---|
| [Klarna visual search](https://mobbin.com/screens/359eeab2-4839-42ec-8ffa-cc9dd1fe412c) | Rounded corner brackets as the only viewfinder chrome; one line of guidance; shutter centred with gallery on its left. |
| [Shopee camera](https://mobbin.com/screens/ec47a1b5-1d3b-41c0-8968-d5230114adb0) | Camera and "from album" live on one screen; no mode switch needed to upload. |
| [Corner search](https://mobbin.com/screens/2b758b3e-6f6e-4b84-a62d-30c28a739675) | Big lowercase question as the hero; two rows of horizontally scrolling example chips above a dark pill input. |
| [Careem trending searches](https://mobbin.com/screens/1932d0fa-b97d-417b-bc9b-f701c4658a61) | Chips carry a small leading glyph and wrap naturally; tap runs the search immediately. |
| [Shazam home](https://mobbin.com/screens/fa8df9a1-a1fa-45ba-a2f3-7711cce9e830) | One oversized primary action with concentric pulse rings; everything else is secondary. |
| [Google Lens](https://mobbin.com/screens/fce278a0-4a62-4851-b08e-b667289033c1) | After capture the image stays on screen with a crop frame while a sheet rises with results. |

### Flow 2: Results ("Is this the one you saw?")
| Reference | What we take |
|---|---|
| [Apple Store search](https://mobbin.com/screens/55453494-e3e6-4eb1-8a2e-0a02d71cd9af) | "Top Result" as its own large card, then "More Results"; floating search pill pinned at the bottom for refining. |
| [Shazam video result](https://mobbin.com/screens/fc83e833-194d-41a7-bc0b-bf67c83d27aa) | Pinned video is a wide media card with a play affordance; a horizontal strip of timestamped tiles sits below it (our frame strip). |
| [Vinted search results](https://mobbin.com/screens/f5b782b0-b5de-4293-bd39-5db1d7cc39aa) | Two-column media grid, minimal meta under each tile, result count and a row of filter pills on top. |
| [Google Lens results](https://mobbin.com/screens/eb077028-017e-4c90-80a4-234f5e120237) | Query image shown as a thumbnail inside the search pill; "Exact / Visual matches" tabs map to our Seen / Mentioned labels. |
| [Yuka scan sheet](https://mobbin.com/screens/eee5a97d-2edb-440a-b8d7-85b477b27da1) | Result peeks up as a bottom sheet with a coloured dot and one-word rating; same dot language used on our match badges. |

### Flow 3: Verdict
| Reference | What we take |
|---|---|
| [Lovi "People say"](https://mobbin.com/screens/c0ed17b9-f3e0-4501-9126-4154cb0fee61) | Score chip, one-paragraph summary, visible sources, then positive and negative points in two columns with +/- glyphs. |
| [Airbnb guest favourite](https://mobbin.com/screens/ef142c80-906b-4c1f-b6d4-c3a632008ddf) | A very large number/line as the hero, a one-sentence explanation, then a three-cell stat row split by hairlines. |
| [Oura activity score](https://mobbin.com/screens/fda4b4c2-f0f4-49db-b785-dfa89ecc7754) | Thin full-width contributor bars with a label left and a value right; used for the Creators say / Comments say meters. |
| [Meetup rating](https://mobbin.com/screens/3bd84777-e9ac-4868-b1a1-ed23ae6630f5) | "What people liked" / "What went wrong" as horizontally scrolling cards with counts. |
| [Amazon "Customers say"](https://mobbin.com/screens/24893e65-0c6c-4923-b9ff-a8dee7cd8c69) | Explicit "generated from" disclosure under the summary; we show videos and views analysed and label LLM-scored sentiment. |
| [Revolut detail](https://mobbin.com/screens/f4e3b120-5492-4171-97c6-be853b4b899d) | Grouped rounded cells on a dark surface, label left and value right, for the organic vs sponsored split. |

### States (all flows)
| Reference | What we take |
|---|---|
| [Hers loading results](https://mobbin.com/screens/44f7a26e-46b8-4512-a432-598171fb7885) | Step pills that tick off one by one under a segmented progress bar. |
| [CapCut processing](https://mobbin.com/screens/292da231-da03-40fe-a540-7c5c7f88db54) | Vertical stepper: done steps dim, current step glows, future steps muted. |
| [ChatGPT research plan](https://mobbin.com/screens/1b34f932-9df1-4d93-8e27-c9a7ac490ba5) | Steps are written in plain language about this query, not generic "Loading". |
| [Arc Search "Reading 9 web pages"](https://mobbin.com/screens/dcd4aa61-5754-4bab-9573-de8c820a6241) | Loading shows the real sources being read, fading in as a list, under the query as the title. |
| [Arc Search summarizing](https://mobbin.com/screens/eab25767-7bce-4b7b-a338-5c2f459ae3cd) | The thing being analysed stays visible as a small card while one status line sits under it. |
| [Revolut Business no results](https://mobbin.com/screens/52ede146-a46a-46aa-954a-23290f455865) | Empty state is a single card: glyph, one line, one action. |
| [Tabby no results](https://mobbin.com/screens/1718d054-28a9-46c1-86e6-13beb717f970) | Empty state names the cause (filters) and offers "Clear all". |
| [Oura can't load](https://mobbin.com/screens/9dbf6e35-9643-449f-9d0f-c89cc6248a49) | Error: calm title, one sentence, one pill "Try again". No illustration, no error codes. |
| [Oura no score yet](https://mobbin.com/screens/f2b123f2-bf28-4fc4-83b7-b4d4a7f91ab1) | "Not enough to judge" keeps the verdict layout and replaces the score with a dash and a reason. |

## 2. Tokens

### Type
Family: Geist Sans (UI), Geist Mono (numbers, timestamps). Numbers use tabular figures.

| Token | Size / line | Weight | Tracking | Use |
|---|---|---|---|---|
| display | 40 / 44 | 600 | -0.03em | Capture question, verdict line |
| title | 28 / 32 | 600 | -0.02em | Screen titles |
| heading | 20 / 26 | 600 | -0.01em | Card titles, section heads |
| body | 16 / 24 | 400 | 0 | Default text, quotes |
| label | 14 / 20 | 500 | 0 | Chips, buttons, meta |
| caption | 12 / 16 | 500 | 0.01em | Badges, timestamps, counts |

### Spacing
4px base: 4, 8, 12, 16, 20, 24, 32, 40, 56. Screen gutter 20. Card padding 16. Section gap 32. Minimum touch target 44.

### Radii
chip 999, control 16, card 24, sheet 32 (top corners), media 16, frame-tile 10.

### Colour
| Token | Light | Dark |
|---|---|---|
| bg | #F5F4F0 | #0A0A0B |
| surface | #FFFFFF | #151517 |
| surface-2 | #ECEAE4 | #1F1F23 |
| ink | #0B0B0C | #F5F4F0 |
| ink-2 | #5C5B57 | #A3A29D |
| ink-3 | #9A9892 | #6B6A66 |
| line | rgba(11,11,12,0.08) | rgba(245,244,240,0.10) |
| accent | #4B3BFF | #8478FF |
| on-accent | #FFFFFF | #0A0A0B |
| seen | #4B3BFF | #8478FF |
| mentioned | #B25E00 | #F0A54A |
| good | #12805C | #3DD6A0 |
| mixed | #B07A00 | #F2C14E |
| bad | #C2362B | #FF7A6E |
| sponsored | #8A8780 | #77756F |

Dark follows `prefers-color-scheme`. Camera viewfinder is always dark. Text contrast is at least 4.5:1 on its surface.

### Elevation
| Token | Light | Dark |
|---|---|---|
| e0 | none, 1px line | none, 1px line |
| e1 (cards) | 0 1px 2px rgba(0,0,0,.04), 0 8px 24px rgba(0,0,0,.06) | 1px line only |
| e2 (sheet, floating pill) | 0 -8px 40px rgba(0,0,0,.12) | 0 -8px 40px rgba(0,0,0,.6) + 1px line |

Floating elements use `backdrop-filter: blur(20px)` over 80% surface.

## 3. Motion
Library: Motion (`motion/react`). Animate only `transform` and `opacity` to hold 60fps.

| Token | Value | Use |
|---|---|---|
| spring-snappy | stiffness 500, damping 35 | Press release, chips, toggles |
| spring-smooth | stiffness 260, damping 30 | Sheets, shared element, page transitions |
| spring-gentle | stiffness 120, damping 20 | Meters filling, score count-up |
| fade | 180ms ease-out | Text and skeleton cross-fades |

Rules:
- Press states: scale to 0.97 on pointer down (spring-snappy), back on release. Shutter scales to 0.92. No hover-only affordances.
- Shared element: a grid card's thumbnail uses `layoutId` and expands into the detail sheet's media; the sheet body fades in 80ms later. Reverse on close.
- Sheets: rise from the bottom with spring-smooth, drag to dismiss, backdrop fades to 40% black.
- Lists: stagger children by 40ms, max 8 items staggered, each rises 12px and fades in.
- Loading is progressive: steps tick in order with real pipeline events; skeletons match final layout, shimmer at 1.4s; results replace skeletons in place with no layout shift.
- Meters fill from 0 with spring-gentle once in view; numbers count up in Geist Mono.
- `prefers-reduced-motion`: springs become 150ms fades, no scale, no stagger.

## 4. Layout
Designed at 390px. On desktop the app is a centred 430px phone column with 40px radius on a tinted backdrop; the pitch sits to the left above 1024px. Safe-area insets are respected top and bottom.
