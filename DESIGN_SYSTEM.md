# EduVix interface

Use English for copy, metadata and accessibility labels. Preserve user content verbatim. Display money in rubles, store integer kopecks and format dates in the studio time zone. Use local Inter Variable, Lucide icons, 24–30 px headings, 14 px body text and tabular digits for money.

| Token | Light | Dark |
|---|---|---|
| --bg | #F7F8FA | #0D0E12 |
| --surface | #FFFFFF | #15161B |
| --hover | #F1F3F7 | #22242C |
| --accent | #5B5BD6 | #9291FF |
| --ink | #18181B | #F4F4F5 |
| --muted | #62646E | #A1A1AA |
| --line | #E5E7EB | #292B33 |
| --positive | #15803D | #4ADE80 |
| --warning | #B45309 | #FBBF24 |
| --danger | #DC2626 | #F87171 |

Studio styles live in studio.css and journal.css. Learning views use style.css. The sidebar collapses to a drawer at 1050 px. At 720 px use bottom navigation and sheet dialogs. Provide form alternatives for drag actions and respect reduced motion.

Use Select from web/app/select.tsx with native options and a visible label or aria-label. Search is automatic above eight items and can be requested with searchable. Short touch lists use the system picker. Enter, Space or arrows open the menu. Escape dismisses the menu inside a dialog. Tab advances focus. Student names open records, times open lessons and balances open transactions.
