# EduVix interface

Use English for copy, metadata and accessibility labels. Preserve user content verbatim. Display money in rubles, store integer kopecks and format dates in the studio time zone. Use local Inter Variable, Lucide icons, 24–30 px headings, 14 px body text and tabular digits for money.

| Token | Light | Dark |
|---|---|---|
| --bg | #F7F5EB | #141C19 |
| --surface | #FFFEF9 | #1B2621 |
| --hover | #EFEFE6 | #26352D |
| --accent | #185840 | #A9DFB6 |
| --ink | #192F26 | #F7F3E5 |
| --muted | #59675D | #B6C1B6 |
| --line | #D6DACF | #36473C |
| --positive | #15803D | #4ADE80 |
| --warning | #B45309 | #FBBF24 |
| --danger | #DC2626 | #F87171 |

The planner theme in paper.css uses Georgia for editorial headings and Inter for controls. The orange bookmark is decorative. Pair every state colour with text or an icon. The book and sleeping cat are local SVG artwork. Regenerate social and app icons with node generate-assets.mjs from web after changing the logo.

Studio styles live in studio.css and journal.css. Learning views use style.css. The sidebar collapses to a drawer at 1050 px. At 720 px use bottom navigation and sheet dialogs. Provide form alternatives for drag actions and respect reduced motion.

Use Select from web/app/select.tsx with native options and a visible label or aria-label. Search is automatic above eight items and can be requested with searchable. Short touch lists use the system picker. Enter, Space or arrows open the menu. Escape dismisses the menu inside a dialog. Tab advances focus. Student names open records, times open lessons and balances open transactions.
