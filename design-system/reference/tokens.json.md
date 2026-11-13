# tokens.json

The same tokens as structured data, with notes on where each colour may be used and its contrast pairs.

Reference only: this is the original Citadex Navy implementation, kept for its styling, motion and UI behaviour. App code is written fresh in the chosen framework from these references; do not import this file.

```json

{
  "name": "Citadex Navy",
  "version": 1,
  "color": {
    "themes": [
      {
        "id": "navy",
        "name": "Navy"
      }
    ],
    "tokens": [
      {
        "name": "bg",
        "value": "#0E1116",
        "usage": "Page background of the app shell (Home, Notebook)."
      },
      {
        "name": "bg-well",
        "value": "#111419",
        "usage": "Recessed wells inside a surface: text inputs, selects, the research box."
      },
      {
        "name": "surface-1",
        "value": "#16191F",
        "usage": "Cards, panels, list containers, suggestion cards, the composer."
      },
      {
        "name": "surface-2",
        "value": "#1C2028",
        "usage": "Tonal buttons, chips, Studio tiles, round icon buttons, card hover."
      },
      {
        "name": "surface-3",
        "value": "#242933",
        "usage": "Selected tab or segment, menus and popovers, hovered tiles, Plus badge."
      },
      {
        "name": "surface-4",
        "value": "#2F3540",
        "usage": "Switch track (off), slider track, tooltip."
      },
      {
        "name": "surface-sheet",
        "value": "#191C23",
        "usage": "Sheets and dialogs."
      },
      {
        "name": "surface-avatar",
        "value": "#2A3446",
        "usage": "Account avatar fill."
      },
      {
        "name": "chrome",
        "value": "rgba(14,17,22,0.74)",
        "usage": "Translucent app bar (with a 20px backdrop blur) over scrolling content."
      },
      {
        "name": "sheet-foot",
        "value": "rgba(14,17,22,0.32)",
        "usage": "Sheet footer band behind the usage meter and actions."
      },
      {
        "name": "scrim",
        "value": "rgba(6,8,12,0.6)",
        "usage": "Dimming layer behind a dialog (with an 8px backdrop blur)."
      },
      {
        "name": "line",
        "value": "rgba(160,172,196,0.13)",
        "usage": "Hairlines and card borders on bg and every surface."
      },
      {
        "name": "line-strong",
        "value": "rgba(160,172,196,0.24)",
        "usage": "Control borders: inputs, selects, segmented controls, option cards."
      },
      {
        "name": "line-focus",
        "value": "rgba(160,172,196,0.38)",
        "usage": "Checkbox and radio outlines, dashed dropzone, hovered chips and option cards."
      },
      {
        "name": "hover",
        "value": "rgba(160,172,196,0.08)",
        "usage": "Hover wash on ghost buttons, icon buttons, rows and menu items."
      },
      {
        "name": "ink",
        "value": "#E6E9EF",
        "usage": "Primary text and icons on bg, surface-1 to surface-4, surface-sheet and selected."
      },
      {
        "name": "ink-muted",
        "value": "#B0B7C3",
        "usage": "Secondary text, inactive tabs and segments, chip labels; on bg, surface-1 to surface-4 and surface-sheet."
      },
      {
        "name": "ink-subtle",
        "value": "#8A92A0",
        "usage": "Metadata, placeholders, hints; 4.5:1 or better on bg, bg-well, surface-1, surface-2, surface-3 and surface-sheet (4.65:1 on surface-3). Not for text on surface-4."
      },
      {
        "name": "ink-on-selected",
        "value": "#C5CCD8",
        "usage": "Description text inside a selected option card (on selected)."
      },
      {
        "name": "accent",
        "value": "#8FA9D8",
        "usage": "Focus rings, checked checkbox and radio fills, selection rings, the info status. Never a button fill."
      },
      {
        "name": "accent-ink",
        "value": "#0E1116",
        "usage": "Check marks and glyphs drawn on an accent fill."
      },
      {
        "name": "accent-deep",
        "value": "#4F6A99",
        "usage": "Avatar ring."
      },
      {
        "name": "focus-halo",
        "value": "rgba(143,169,216,0.2)",
        "usage": "Dropzone drag-over wash; shimmer highlight. Never a glow around a control (focus is a solid ring)."
      },
      {
        "name": "selected",
        "value": "#1F2A3D",
        "usage": "Fill of a selected option card or choice tile."
      },
      {
        "name": "selected-line",
        "value": "rgba(143,169,216,0.5)",
        "usage": "Border of a selected option card or choice tile."
      },
      {
        "name": "passage",
        "value": "rgba(143,169,216,0.38)",
        "usage": "The cited passage in the Source viewer and the Transcript line being played. Strong enough to read on a white PDF page and on surface-1; always paired with a shape cue (accent bar or outline)."
      },
      {
        "name": "primary",
        "value": "#3A5FD9",
        "usage": "The one primary action per screen, switch on, slider fill. White text on it is 5.6:1."
      },
      {
        "name": "primary-hover",
        "value": "#4566DE",
        "usage": "Primary button hover (white text 4.9:1)."
      },
      {
        "name": "on-primary",
        "value": "#FFFFFF",
        "usage": "Text and icons on primary, primary-hover and danger-fill."
      },
      {
        "name": "switch-knob",
        "value": "#C2C8D2",
        "usage": "Switch knob while off."
      },
      {
        "name": "mark",
        "value": "#222B3B",
        "usage": "Citadex logo tile."
      },
      {
        "name": "mark-ink",
        "value": "#A9BDE0",
        "usage": "Citadex logo waves on mark."
      },
      {
        "name": "success",
        "value": "#6CC995",
        "usage": "Success text and icons on bg, surface-1, surface-sheet and success-soft. Always paired with an icon and a word."
      },
      {
        "name": "success-soft",
        "value": "rgba(108,201,149,0.12)",
        "usage": "Success alert and badge fill."
      },
      {
        "name": "warning",
        "value": "#E5B65C",
        "usage": "Warning text and icons on bg, surface-1, surface-sheet and warning-soft. Always paired with an icon and a word."
      },
      {
        "name": "warning-soft",
        "value": "rgba(229,182,92,0.12)",
        "usage": "Warning alert and badge fill."
      },
      {
        "name": "danger",
        "value": "#F0806F",
        "usage": "Error text, invalid-field border, destructive menu items; on bg, surface-1, surface-3, surface-sheet and danger-soft. Always paired with an icon and a word."
      },
      {
        "name": "danger-soft",
        "value": "rgba(240,128,111,0.12)",
        "usage": "Danger alert and badge fill."
      },
      {
        "name": "danger-fill",
        "value": "#C2412F",
        "usage": "Destructive button fill, with on-primary text (5.3:1)."
      },
      {
        "name": "info-soft",
        "value": "rgba(143,169,216,0.12)",
        "usage": "Info alert and badge fill (text in accent)."
      },
      {
        "name": "cobalt",
        "value": "#2A4FC2",
        "usage": "Tool hue (Audio Overview): its Studio tile, its sheet header and every output it makes. Interface only — never a project or notebook colour. White icons and text pass 4.5:1."
      },
      {
        "name": "indigo",
        "value": "#4A35B8",
        "usage": "Tool hue (Mind Map): its Studio tile, its sheet header and every output it makes. Interface only — never a project or notebook colour. White icons and text pass 4.5:1."
      },
      {
        "name": "berry",
        "value": "#9A2E5E",
        "usage": "Tool hue (Slide Deck): its Studio tile, its sheet header and every output it makes. Interface only — never a project or notebook colour. White icons and text pass 4.5:1."
      },
      {
        "name": "teal",
        "value": "#0F7064",
        "usage": "Tool hue (Video Overview): its Studio tile, its sheet header and every output it makes. Interface only — never a project or notebook colour. White icons and text pass 4.5:1."
      },
      {
        "name": "brick",
        "value": "#B03E22",
        "usage": "Tool hue (Reports): its Studio tile, its sheet header and every output it makes. Interface only — never a project or notebook colour. White icons and text pass 4.5:1."
      },
      {
        "name": "forest",
        "value": "#2E7A33",
        "usage": "Tool hue (Quiz): its Studio tile, its sheet header and every output it makes. Interface only — never a project or notebook colour. White icons and text pass 4.5:1."
      },
      {
        "name": "amber",
        "value": "#B8641A",
        "usage": "Tool hue (Infographic): its Studio tile, its sheet header and every output it makes. Interface only — never a project or notebook colour. White icons pass 3:1; never white text."
      },
      {
        "name": "gold",
        "value": "#9C7A12",
        "usage": "Tool hue (Flashcards): its Studio tile, its sheet header and every output it makes. Interface only — never a project or notebook colour. White icons pass 3:1; never white text."
      },
      {
        "name": "slate",
        "value": "#4A5A7A",
        "usage": "Tool hue (Data Table): its Studio tile, its sheet header and every output it makes. Interface only — never a project or notebook colour. White icons and text pass 4.5:1."
      },
      {
        "name": "on-saturated",
        "value": "#FFFFFF",
        "usage": "Icons on every tool hue and project hue."
      },
      {
        "name": "project-ruby",
        "value": "#960F27",
        "usage": "Project hue: the project card’s cover and the AppIcon of every notebook in that project. Never used for tools or interface states. White text and icons pass 7:1."
      },
      {
        "name": "project-copper",
        "value": "#863906",
        "usage": "Project hue: the project card’s cover and the AppIcon of every notebook in that project. Never used for tools or interface states. White text and icons pass 7:1."
      },
      {
        "name": "project-bronze",
        "value": "#715405",
        "usage": "Project hue: the project card’s cover and the AppIcon of every notebook in that project. Never used for tools or interface states. White text and icons pass 7:1."
      },
      {
        "name": "project-moss",
        "value": "#3D6007",
        "usage": "Project hue: the project card’s cover and the AppIcon of every notebook in that project. Never used for tools or interface states. White text and icons pass 7:1."
      },
      {
        "name": "project-pine",
        "value": "#05593F",
        "usage": "Project hue: the project card’s cover and the AppIcon of every notebook in that project. Never used for tools or interface states. White text and icons pass 7:1."
      },
      {
        "name": "project-ocean",
        "value": "#005677",
        "usage": "Project hue: the project card’s cover and the AppIcon of every notebook in that project. Never used for tools or interface states. White text and icons pass 7:1."
      },
      {
        "name": "project-violet",
        "value": "#5D3088",
        "usage": "Project hue: the project card’s cover and the AppIcon of every notebook in that project. Never used for tools or interface states. White text and icons pass 7:1."
      },
      {
        "name": "project-plum",
        "value": "#843B7E",
        "usage": "Project hue: the project card’s cover and the AppIcon of every notebook in that project. Never used for tools or interface states. White text and icons pass 7:1."
      },
      {
        "name": "project-wine",
        "value": "#6D2545",
        "usage": "Project hue: the project card’s cover and the AppIcon of every notebook in that project. Never used for tools or interface states. White text and icons pass 7:1."
      },
      {
        "name": "project-cocoa",
        "value": "#5D3C34",
        "usage": "Project hue: the project card’s cover and the AppIcon of every notebook in that project. Never used for tools or interface states. White text and icons pass 7:1."
      },
      {
        "name": "project-none",
        "value": "#525048",
        "usage": "Warm neutral for notebooks that are not in a project. White icons pass 8:1."
      }
    ]
  },
  "type": {
    "fonts": [],
    "families": {
      "sans": "system-ui, -apple-system, BlinkMacSystemFont, \"SF Pro Text\", \"Segoe UI Variable Text\", \"Segoe UI\", Roboto, \"Helvetica Neue\", Arial, sans-serif",
      "mono": "ui-monospace, \"SF Mono\", SFMono-Regular, Menlo, Consolas, monospace"
    },
    "groups": [
      {
        "name": "Display & titles",
        "family": "sans",
        "styles": [
          {
            "name": "display",
            "fontSize": "2.5rem",
            "lineHeight": 1.1,
            "fontWeight": 600,
            "letterSpacing": "-0.022em",
            "sample": "Integrating Agile Development",
            "usage": "Notebook title, once per screen. Steps down to 30px under 600px."
          },
          {
            "name": "page-title",
            "fontSize": "1.625rem",
            "lineHeight": 1.2,
            "fontWeight": 600,
            "letterSpacing": "-0.018em",
            "sample": "Recent notebooks",
            "usage": "Section headings on a page. Steps down to 22px under 600px."
          },
          {
            "name": "sheet-title",
            "fontSize": "1.25rem",
            "lineHeight": 1.3,
            "fontWeight": 600,
            "letterSpacing": "-0.012em",
            "sample": "Customize Audio Overview",
            "usage": "Sheet and dialog titles. 18px when the sheet is narrower than 560px."
          },
          {
            "name": "project-title",
            "fontSize": "1.25rem",
            "lineHeight": 1.22,
            "fontWeight": 600,
            "letterSpacing": "-0.015em",
            "sample": "HCI Coursework",
            "usage": "Project card titles, on project-* grounds."
          },
          {
            "name": "card-title",
            "fontSize": "1.125rem",
            "lineHeight": 1.3,
            "fontWeight": 500,
            "letterSpacing": "-0.01em",
            "sample": "Wearable Stress Detection",
            "usage": "Notebook card titles (two lines at most), empty-state titles."
          },
          {
            "name": "panel-title",
            "fontSize": "1rem",
            "lineHeight": 1.3,
            "fontWeight": 600,
            "letterSpacing": "-0.008em",
            "sample": "Studio",
            "usage": "Panel headers."
          }
        ]
      },
      {
        "name": "Text",
        "family": "sans",
        "styles": [
          {
            "name": "body-lg",
            "fontSize": "1.0625rem",
            "lineHeight": 1.65,
            "fontWeight": 400,
            "sample": "Integrating Agile methodologies with HCI…",
            "usage": "Long reading text such as the notebook summary. Keep lines under 72 characters."
          },
          {
            "name": "body",
            "fontSize": "0.9375rem",
            "lineHeight": 1.5,
            "fontWeight": 400,
            "sample": "Ask a question or create something",
            "usage": "Default UI text; field labels at weight 500; inputs at 16px so phones do not zoom."
          },
          {
            "name": "label",
            "fontSize": "0.875rem",
            "lineHeight": 1.35,
            "fontWeight": 500,
            "sample": "Generate now",
            "usage": "Buttons, tabs, chips, tiles, menu items."
          },
          {
            "name": "meta",
            "fontSize": "0.8125rem",
            "lineHeight": 1.45,
            "fontWeight": 400,
            "sample": "Mar 18, 2026 · 1 source",
            "usage": "Hints and metadata (14px on cards)."
          },
          {
            "name": "field",
            "fontSize": "0.875rem",
            "lineHeight": 1.35,
            "fontWeight": 400,
            "letterSpacing": "0",
            "sample": "Ethan",
            "usage": "Text inside every field: TextField, Select and VoicePicker triggers, search boxes."
          },
          {
            "name": "field-label",
            "fontSize": "0.875rem",
            "lineHeight": 1.35,
            "fontWeight": 500,
            "letterSpacing": "0",
            "sample": "Voice",
            "usage": "The label above a field, a SegmentedControl or a group of choices."
          },
          {
            "name": "group-label",
            "fontSize": "1rem",
            "lineHeight": 1.3,
            "fontWeight": 600,
            "letterSpacing": "-0.008em",
            "sample": "Hosts",
            "usage": "The label of a group that holds labelled fields, inside a page section (Settings). Inside sheets and dialogs, groups keep field-label."
          },
          {
            "name": "row-title",
            "fontSize": "0.9375rem",
            "lineHeight": 1.35,
            "fontWeight": 600,
            "letterSpacing": "0",
            "sample": "Host 1",
            "usage": "The title of a row that holds labelled fields, such as HostRow's 'Host 1'. Sits between group-label and field-label."
          },
          {
            "name": "dialog-title",
            "fontSize": "1.0625rem",
            "lineHeight": 1.3,
            "fontWeight": 600,
            "letterSpacing": "-0.008em",
            "sample": "New project",
            "usage": "The title of every Dialog and Studio sheet."
          },
          {
            "name": "menu",
            "fontSize": "0.875rem",
            "lineHeight": 1.35,
            "fontWeight": 400,
            "sample": "Bibliographic details",
            "usage": "Rows in Menus and every floating list."
          },
          {
            "name": "caption",
            "fontSize": "0.75rem",
            "lineHeight": 1.35,
            "fontWeight": 500,
            "letterSpacing": "0.005em",
            "sample": "Already used",
            "usage": "Legends, output meta, tags."
          },
          {
            "name": "overline",
            "fontSize": "0.75rem",
            "lineHeight": 1.3,
            "fontWeight": 600,
            "letterSpacing": "0.06em",
            "sample": "SOURCES IN THIS NOTEBOOK",
            "usage": "Menu section headers, uppercase."
          },
          {
            "name": "badge",
            "fontSize": "0.6875rem",
            "lineHeight": 1,
            "fontWeight": 600,
            "letterSpacing": "0.02em",
            "sample": "New!",
            "usage": "Badges and keyboard hints."
          }
        ]
      }
    ]
  },
  "spacing": {
    "note": "A 4px grid. Insets: 16px (panels, compact sheets, phone gutters), 20px (cards), 24px (sheets, desktop gutters).",
    "tokens": [
      {
        "name": "space-1",
        "value": "4px",
        "usage": "Hairline nudges: tab gaps, badge padding."
      },
      {
        "name": "space-2",
        "value": "8px",
        "usage": "Icon-to-label gap; label-to-control gap; gaps between chips, tiles and buttons."
      },
      {
        "name": "space-3",
        "value": "12px",
        "usage": "Grid gap between cards; inner padding of chips, list rows and the research box."
      },
      {
        "name": "space-4",
        "value": "16px",
        "usage": "Panel inset; compact sheet inset; phone page gutter; input padding."
      },
      {
        "name": "space-5",
        "value": "20px",
        "usage": "Card inset (notebook, featured, option, suggestion)."
      },
      {
        "name": "space-6",
        "value": "24px",
        "usage": "Sheet inset; gap between stacked form fields; desktop page gutter."
      },
      {
        "name": "space-7",
        "value": "32px",
        "usage": "Gap between field groups placed side by side."
      },
      {
        "name": "space-8",
        "value": "40px",
        "usage": "Gap between page sections; phone empty-state padding."
      },
      {
        "name": "space-9",
        "value": "48px",
        "usage": "Large section spacing; top margin of page titles."
      },
      {
        "name": "space-10",
        "value": "64px",
        "usage": "Empty-state padding; page bottom."
      }
    ]
  },
  "radius": {
    "note": "Nested corners: an inner radius equals the outer radius minus the inset between them.",
    "tokens": [
      {
        "name": "radius-xs",
        "value": "6px",
        "usage": "Checkboxes, keyboard hints."
      },
      {
        "name": "radius-sm",
        "value": "8px",
        "usage": "28px app icons, tooltips, menu items (inside a 16px menu with an 8px inset)."
      },
      {
        "name": "radius-md",
        "value": "12px",
        "usage": "Inputs, selects, chips, 48px app icons, output rows, image tiles."
      },
      {
        "name": "radius-lg",
        "value": "16px",
        "usage": "Menus, alerts, Studio tiles, compact choices, research box, 56px app icons."
      },
      {
        "name": "radius-xl",
        "value": "20px",
        "usage": "Option cards, suggestion cards, lists, dropzone."
      },
      {
        "name": "radius-2xl",
        "value": "24px",
        "usage": "Notebook and featured cards, panels, empty states."
      },
      {
        "name": "radius-3xl",
        "value": "28px",
        "usage": "Sheets and dialogs."
      },
      {
        "name": "radius-pill",
        "value": "999px",
        "usage": "Buttons, tabs, segmented controls, pill chips, composer, toasts."
      }
    ]
  },
  "shadow": {
    "tokens": [
      {
        "name": "shadow-pop",
        "value": "0 18px 44px rgba(3,4,8,0.55)",
        "usage": "Menus, popovers, tooltips, toasts."
      },
      {
        "name": "shadow-sheet",
        "value": "0 32px 80px rgba(3,4,8,0.55)",
        "usage": "Sheets and dialogs."
      },
      {
        "name": "shadow-tile",
        "value": "inset 0 1px 0 rgba(255,255,255,0.2), 0 6px 14px -6px rgba(0,0,0,0.6)",
        "usage": "Saturated app icons: a bright top edge plus a short drop."
      },
      {
        "name": "shadow-composer",
        "value": "0 10px 30px rgba(3,4,8,0.35)",
        "usage": "The floating chat composer."
      }
    ]
  },
  "size": {
    "tokens": [
      {
        "name": "control-xs",
        "value": "28px",
        "usage": "Compact icon buttons inside dense rows and floating toolbars (row ⋯ triggers, VoicePicker previews, the NoteEditor selection toolbar)."
      },
      {
        "name": "control-sm",
        "value": "36px",
        "usage": "Compact buttons and research chips."
      },
      {
        "name": "control-md",
        "value": "40px",
        "usage": "Default buttons, chips, tabs, segments, icon buttons."
      },
      {
        "name": "control-lg",
        "value": "48px",
        "usage": "Primary sheet buttons, the send button, Studio tiles."
      },
      {
        "name": "control-xl",
        "value": "52px",
        "usage": "Text inputs and selects."
      },
      {
        "name": "touch-target",
        "value": "44px",
        "usage": "Minimum hit area; every control grows to it on touch screens."
      },
      {
        "name": "bp-compact",
        "value": "600px",
        "usage": "Below this: phone layout, 16px gutters, one column, sheets rise from the bottom."
      },
      {
        "name": "bp-medium",
        "value": "1024px",
        "usage": "Below this: tablet layout; side panels stack under the conversation below 900px."
      },
      {
        "name": "content-max",
        "value": "1440px",
        "usage": "Maximum width of page content; centred beyond it."
      },
      {
        "name": "card-min",
        "value": "15rem",
        "usage": "Minimum column width of a CardGrid (NotebookCards, ProjectCards)."
      },
      {
        "name": "tile-min",
        "value": "9.5rem",
        "usage": "Minimum column width of the StudioGrid (152px): two StudioTiles in a 360px panel, one on a narrow phone. Also FigureGrid columns."
      },
      {
        "name": "thumb-aspect",
        "value": "4 / 3",
        "usage": "Aspect ratio of image thumbnails (ImagePicker, FigureGrid)."
      },
      {
        "name": "appbar-blur",
        "value": "20px",
        "usage": "Backdrop blur behind the translucent app bar; none under reduced transparency."
      },
      {
        "name": "measure",
        "value": "45rem",
        "usage": "Maximum width of reading text and the chat column (about 72 characters)."
      },
      {
        "name": "panel-rail",
        "value": "56px",
        "usage": "Width of a collapsed panel: a rail of icon buttons."
      },
      {
        "name": "panel-min",
        "value": "280px",
        "usage": "Narrowest a side panel may get before it collapses to its rail."
      },
      {
        "name": "panel-w",
        "value": "360px",
        "usage": "Default width of a side panel (Sources, Studio)."
      },
      {
        "name": "panel-max",
        "value": "560px",
        "usage": "Widest a resizable side panel may get, while the conversation keeps conversation-min."
      },
      {
        "name": "panel-header",
        "value": "56px",
        "usage": "Minimum height of a panel header."
      },
      {
        "name": "bp-composer-narrow",
        "value": "480px",
        "usage": "Below this Composer width the source count hides; the podcast player wraps its time."
      },
      {
        "name": "bp-panel-stack",
        "value": "900px",
        "usage": "Below this, side panels stack under the conversation at full width."
      },
      {
        "name": "bp-panel-expanded",
        "value": "1280px",
        "usage": "From this width both side panels show expanded beside the conversation."
      },
      {
        "name": "menu-w",
        "value": "22rem",
        "usage": "Maximum width of a Menu or VoicePicker list."
      },
      { "name": "menu-surface", "value": "var(--surface-2)", "usage": "Fill of every floating list (Menu, Select, VoicePicker, TagPicker): the navy-grey of chat bubbles and tonal chips." },
      { "name": "menu-line", "value": "var(--line-strong)", "usage": "Hairline border of every floating list." },
      { "name": "menu-highlight", "value": "var(--selected)", "usage": "Fill of the highlighted (hovered or keyboard-focused) row in every floating list: the navy selection colour." },
      { "name": "menu-min-w", "value": "12rem", "usage": "Narrowest a Menu list gets; it otherwise sizes to its longest item." },
      { "name": "menu-inset", "value": "var(--space-1)", "usage": "Padding inside every floating list (Menu, Select, VoicePicker, TagPicker)." },
      { "name": "menu-row", "value": "36px", "usage": "Height of a row in every floating list; touch-target under pointer: coarse." },
      { "name": "menu-row-x", "value": "var(--space-2)", "usage": "Side padding of a floating-list row and of its header." },
      { "name": "menu-row-gap", "value": "var(--space-2)", "usage": "Gap between a row's icon, label and shortcut." },
      { "name": "menu-icon", "value": "16px", "usage": "Icon size in floating-list rows." },
      { "name": "menu-radius", "value": "var(--radius-md)", "usage": "Corner radius of a floating list." },
      { "name": "menu-row-radius", "value": "var(--radius-sm)", "usage": "Corner radius of a highlighted row: menu-radius minus menu-inset." },
      { "name": "zoom-field-w", "value": "5.5rem", "usage": "Fixed width of a ZoomField, so the buttons beside it never move." },
      { "name": "conversation-min", "value": "30rem", "usage": "Narrowest the Notebook conversation column may be squeezed by the side panels." },
      {
        "name": "popover-w",
        "value": "20rem",
        "usage": "Width of a hover card or small popover."
      },
      { "name": "dialog-w-sm", "value": "26rem", "usage": "Width of a confirmation, rename or create Dialog (one field or a sentence)." },
      { "name": "dialog-w-md", "value": "32rem", "usage": "Width of a form Dialog (the default)." },
      { "name": "dialog-w-lg", "value": "40rem", "usage": "Width of a Dialog that shows a list or long content, and of Studio sheets (Search your Library, Bibliographic details, Possible duplicate, Deep Dive Audio)." },
      { "name": "dialog-edge", "value": "var(--space-10)", "usage": "Smallest gap between a centred Dialog and the top and bottom of the window; a Dialog taller than the window minus twice this scrolls its body." },
      { "name": "dialog-inset", "value": "var(--space-5)", "usage": "Inset of a Dialog's header, body and footer; space-4 below bp-compact." },
      { "name": "dialog-gap", "value": "var(--space-4)", "usage": "Gap between stacked fields or groups in a Dialog body." },
      { "name": "dialog-radius", "value": "var(--radius-2xl)", "usage": "Corner radius of a Dialog." },
      { "name": "field-h", "value": "var(--control-md)", "usage": "Height of every field (TextField, Select and VoicePicker triggers, search boxes); touch-target under pointer: coarse." },
      { "name": "field-x", "value": "var(--space-3)", "usage": "Side padding inside a field." },
      { "name": "field-radius", "value": "var(--radius-md)", "usage": "Corner radius of a field." },
      { "name": "field-label-gap", "value": "var(--space-2)", "usage": "Gap between a field label and its control." },
      { "name": "float-edge", "value": "var(--space-3)", "usage": "Smallest gap between anything floating (menus, popovers, Select lists, hover cards, tooltips) and the window edge." },
      {
        "name": "figure-preview-max-h",
        "value": "16rem",
        "usage": "Maximum height and reserved loading height for a figure image in a CitationChip preview."
      },
      {
        "name": "host-container",
        "value": "30rem",
        "usage": "Container width below which a HostRow stacks its fields."
      },
      {
        "name": "source-viewer-wide",
        "value": "40rem",
        "usage": "Container width from which the SourceViewer shows its wide layout."
      },
      {
        "name": "hairline",
        "value": "1px",
        "usage": "Width of every border and divider."
      },
      {
        "name": "ring-width",
        "value": "2px",
        "usage": "Width of the solid accent focus ring."
      },
      {
        "name": "ring-offset",
        "value": "2px",
        "usage": "Gap between a control and its focus ring."
      }
    ]
  },
  "motion": {
    "tokens": [
      {
          "name": "ease-out",
          "value": "cubic-bezier(.23, 1, .32, 1)",
          "usage": "Every entrance, press and movement. Never ease-in."
        },
      {
          "name": "ease-standard",
          "value": "ease",
          "usage": "Colour and background changes on hover."
        },
      {
          "name": "dur-tooltip",
          "value": "125ms",
          "usage": "Tooltips and small popovers."
        },
      {
          "name": "dur-menu",
          "value": "150ms",
          "usage": "Menus, Selects and the VoicePicker list opening."
        },
      {
          "name": "dur-press",
          "value": "160ms",
          "usage": "Press scale and hover colour."
        },
      {
          "name": "dur-dialog-out",
          "value": "170ms",
          "usage": "Dialogs and sheets closing."
        },
      {
          "name": "dur-hover-slow",
          "value": "220ms",
          "usage": "Slower hover colour on large surfaces; overlay fades."
        },
      {
          "name": "dur-dialog-in",
          "value": "300ms",
          "usage": "Dialogs and sheets opening."
        },
      {
          "name": "dur-toast",
          "value": "320ms",
          "usage": "Toasts entering."
        },
      {
          "name": "dur-spin",
          "value": "720ms",
          "usage": "One Spinner turn."
        },
      {
          "name": "dur-indeterminate",
          "value": "1.4s",
          "usage": "One indeterminate Progress sweep."
        },
      {
          "name": "dur-shimmer",
          "value": "1.6s",
          "usage": "One pending-row shimmer sweep."
        },
      {
          "name": "stagger",
          "value": "35ms",
          "usage": "Delay per item when a list first loads."
        },
      {
          "name": "press-scale",
          "value": ".97",
          "usage": "Scale of a pressed control."
        },
      {
          "name": "press-scale-card",
          "value": ".985",
          "usage": "Scale of a pressed card."
        },
      {
          "name": "pop-from-scale",
          "value": ".96",
          "usage": "Menus and tooltips grow from this scale."
        },
      {
          "name": "pop-from-y",
          "value": "-4px",
          "usage": "Menus and tooltips start this far toward their trigger."
        },
      {
          "name": "dialog-from-scale",
          "value": ".965",
          "usage": "Dialogs grow from this scale."
        },
      {
          "name": "dialog-from-y",
          "value": "12px",
          "usage": "Dialogs rise from this offset."
        },
      {
          "name": "dialog-from-blur",
          "value": "4px",
          "usage": "Dialogs clear from this blur."
        }
    ]
  },
  "typeScale": {
    "tokens": [
      {
        "name": "type-display-size",
        "value": "2.5rem",
        "usage": "display text size."
      },
      {
        "name": "dur-progress",
        "value": "300ms",
        "usage": "Progress fill moving to a new value."
      },
      {
        "name": "dur-pulse",
        "value": "2s",
        "usage": "One Skeleton pulse."
      },
      {
        "name": "ease-linear",
        "value": "linear",
        "usage": "Constant motion only: Spinner turns, shimmer and indeterminate sweeps."
      },
      {
        "name": "weight-regular",
        "value": "400",
        "usage": "Regular text weight."
      },
      {
        "name": "weight-medium",
        "value": "500",
        "usage": "Medium weight: labels, buttons, row titles."
      },
      {
        "name": "weight-semibold",
        "value": "600",
        "usage": "Semibold: titles, badges, emphasis."
      },
      {
        "name": "icon-size",
        "value": "18px",
        "usage": "Default Icon size inside controls."
      },
      {
        "name": "icon-stroke",
        "value": "1.75",
        "usage": "Icon stroke width."
      },
      {
        "name": "icon-stroke-strong",
        "value": "2",
        "usage": "Icon stroke on saturated tiles (white icons)."
      },
      {
        "name": "type-display-size-compact",
        "value": "1.875rem",
        "usage": "display size below bp-compact."
      },
      {
        "name": "check-from-scale",
        "value": ".5",
        "usage": "The checkbox tick grows from this scale."
      },
      {
        "name": "shimmer-angle",
        "value": "100deg",
        "usage": "Angle of the pending-row shimmer gradient."
      },
      {
        "name": "page-aspect",
        "value": "0.707",
        "usage": "Width-to-height ratio of a PDF page placeholder (A4)."
      },
      {
        "name": "dur-menu-open",
        "value": "180ms",
        "usage": "Dropdown menus opening."
      },
      {
        "name": "dur-fade-slow",
        "value": "200ms",
        "usage": "Tooltip fades on slower surfaces."
      },
      {
        "name": "dur-fade",
        "value": "140ms",
        "usage": "Short opacity fades: the checkbox tick, reduced-motion toasts."
      },
      {
        "name": "type-display-leading",
        "value": "1.1",
        "usage": "display line height."
      },
      {
        "name": "type-display-weight",
        "value": "600",
        "usage": "display weight."
      },
      {
        "name": "type-display-tracking",
        "value": "-0.022em",
        "usage": "display letter spacing."
      },
      {
        "name": "type-page-title-size",
        "value": "1.625rem",
        "usage": "page-title text size."
      },
      {
        "name": "type-page-title-size-compact",
        "value": "1.375rem",
        "usage": "page-title size below bp-compact."
      },
      {
        "name": "type-page-title-leading",
        "value": "1.2",
        "usage": "page-title line height."
      },
      {
        "name": "type-page-title-weight",
        "value": "600",
        "usage": "page-title weight."
      },
      {
        "name": "type-page-title-tracking",
        "value": "-0.018em",
        "usage": "page-title letter spacing."
      },
      {
        "name": "type-sheet-title-size",
        "value": "1.25rem",
        "usage": "sheet-title text size."
      },
      {
        "name": "type-sheet-title-leading",
        "value": "1.3",
        "usage": "sheet-title line height."
      },
      {
        "name": "type-sheet-title-weight",
        "value": "600",
        "usage": "sheet-title weight."
      },
      {
        "name": "type-sheet-title-tracking",
        "value": "-0.012em",
        "usage": "sheet-title letter spacing."
      },
      {
        "name": "type-project-title-size",
        "value": "1.25rem",
        "usage": "project-title text size."
      },
      {
        "name": "type-project-title-leading",
        "value": "1.22",
        "usage": "project-title line height."
      },
      {
        "name": "type-project-title-weight",
        "value": "600",
        "usage": "project-title weight."
      },
      {
        "name": "type-project-title-tracking",
        "value": "-0.015em",
        "usage": "project-title letter spacing."
      },
      {
        "name": "type-card-title-size",
        "value": "1.125rem",
        "usage": "card-title text size."
      },
      {
        "name": "type-card-title-leading",
        "value": "1.3",
        "usage": "card-title line height."
      },
      {
        "name": "type-card-title-weight",
        "value": "500",
        "usage": "card-title weight."
      },
      {
        "name": "type-card-title-tracking",
        "value": "-0.01em",
        "usage": "card-title letter spacing."
      },
      {
        "name": "type-panel-title-size",
        "value": "1rem",
        "usage": "panel-title text size."
      },
      {
        "name": "type-panel-title-leading",
        "value": "1.3",
        "usage": "panel-title line height."
      },
      {
        "name": "type-panel-title-weight",
        "value": "600",
        "usage": "panel-title weight."
      },
      {
        "name": "type-panel-title-tracking",
        "value": "-0.008em",
        "usage": "panel-title letter spacing."
      },
      {
        "name": "type-body-lg-size",
        "value": "1.0625rem",
        "usage": "body-lg text size."
      },
      {
        "name": "type-body-lg-leading",
        "value": "1.65",
        "usage": "body-lg line height."
      },
      {
        "name": "type-body-lg-weight",
        "value": "400",
        "usage": "body-lg weight."
      },
      {
        "name": "type-body-lg-tracking",
        "value": "0",
        "usage": "body-lg letter spacing."
      },
      {
        "name": "type-body-size",
        "value": "0.9375rem",
        "usage": "body text size."
      },
      {
        "name": "type-body-leading",
        "value": "1.5",
        "usage": "body line height."
      },
      {
        "name": "type-body-weight",
        "value": "400",
        "usage": "body weight."
      },
      {
        "name": "type-body-tracking",
        "value": "0",
        "usage": "body letter spacing."
      },
      {
        "name": "type-label-size",
        "value": "0.875rem",
        "usage": "label text size."
      },
      {
        "name": "type-label-leading",
        "value": "1.35",
        "usage": "label line height."
      },
      {
        "name": "type-label-weight",
        "value": "500",
        "usage": "label weight."
      },
      {
        "name": "type-label-tracking",
        "value": "0",
        "usage": "label letter spacing."
      },
      {
        "name": "type-meta-size",
        "value": "0.8125rem",
        "usage": "meta text size."
      },
      {
        "name": "type-meta-leading",
        "value": "1.45",
        "usage": "meta line height."
      },
      {
        "name": "type-meta-weight",
        "value": "400",
        "usage": "meta weight."
      },
      {
        "name": "type-meta-tracking",
        "value": "0",
        "usage": "meta letter spacing."
      },
      {
        "name": "type-caption-size",
        "value": "0.75rem",
        "usage": "caption text size."
      },
      {
        "name": "type-caption-leading",
        "value": "1.35",
        "usage": "caption line height."
      },
      {
        "name": "type-caption-weight",
        "value": "500",
        "usage": "caption weight."
      },
      {
        "name": "type-caption-tracking",
        "value": "0.005em",
        "usage": "caption letter spacing."
      },
      {
        "name": "type-overline-size",
        "value": "0.75rem",
        "usage": "overline text size."
      },
      {
        "name": "type-overline-leading",
        "value": "1.3",
        "usage": "overline line height."
      },
      {
        "name": "type-overline-weight",
        "value": "600",
        "usage": "overline weight."
      },
      {
        "name": "type-overline-tracking",
        "value": "0.06em",
        "usage": "overline letter spacing."
      },
      {
        "name": "type-badge-size",
        "value": "0.6875rem",
        "usage": "badge text size."
      },
      {
        "name": "type-badge-leading",
        "value": "1",
        "usage": "badge line height."
      },
      {
        "name": "type-badge-weight",
        "value": "600",
        "usage": "badge weight."
      },
      {
        "name": "type-badge-tracking",
        "value": "0.02em",
        "usage": "badge letter spacing."
      }
    ]
  },
  "zIndex": {
    "tokens": [
      {
        "name": "z-sticky",
        "value": "20",
        "usage": "Sticky app bar."
      },
      {
        "name": "z-menu",
        "value": "40",
        "usage": "Menus, popovers, Select lists, hover cards and tooltips, including those opened from a Dialog."
      },
      {
        "name": "z-toast",
        "value": "50",
        "usage": "Toasts."
      },
      {
        "name": "z-dialog",
        "value": "30",
        "usage": "Dialog scrim and sheet. Below z-menu, so anything that floats from inside a Dialog shows on top."
      }
    ]
  },
  "artifactThemes": {
    "note": "How videos and slide decks look. Separate from the app UI's Theme. One Artifact theme drives both videos and slides. Shared tokens apply to every theme; each theme sets the tokens in perThemeTokens. Each theme also names its default Illustration style and the palette phrase added to every Illustration prompt, so pictures match the slides; the user may pick another Illustration style (owner, 2026-11-14). Canvas units: 1920x1080 landscape, 1080x1920 portrait.",
    "perThemeTokens": [
      {"name": "at-paper", "usage": "Scene background: the whiteboard. Every slide fills with it."},
      {"name": "at-paper-shade", "usage": "Quiet panels on the paper: the matte behind a Source figure, the caption strip."},
      {"name": "at-ink", "usage": "Titles, bullets and the cursor body. 14.9:1 on at-paper."},
      {"name": "at-ink-muted", "usage": "Captions, figure credits and secondary text. 5.9:1 on at-paper."},
      {"name": "at-line", "usage": "Hairlines: figure frame edge, dividers."},
      {"name": "at-accent", "usage": "Main marker colour: bullet marks, underlines, the emphasis ring. Text only at at-text-bullet size or larger (4.5:1 on at-paper; at-accent-2 is 4.1:1, large text only)."},
      {"name": "at-accent-2", "usage": "Second marker colour for contrast pairs (before/after, problem/result). Strokes and large text only."},
      {"name": "at-accent-3", "usage": "Third marker colour. Strokes and fills only, never text."},
      {"name": "at-accent-4", "usage": "Fourth marker colour. Strokes and fills only, never text."},
      {"name": "at-highlight", "usage": "Highlighter sweep behind a key phrase. Never behind more than one phrase at a time."},
      {"name": "at-frame-shadow", "usage": "The one shadow in a scene: under an Illustration or figure frame. Nothing else casts a shadow."},
      {"name": "at-font-display", "usage": "Slide titles and the occasional hand-written note. Kalam (OFL), bundled, never loaded from the network."},
      {"name": "at-font-body", "usage": "Bullets, captions and credits. Atkinson Hyperlegible Next (OFL), bundled."},
      {"name": "at-text-title", "usage": "Slide title. Canvas units: the canvas is 1920×1080 (landscape) or 1080×1920 (portrait)."},
      {"name": "at-weight-title", "usage": "Title weight."},
      {"name": "at-radius-frame", "usage": "Corner radius of Illustration and figure frames."}
    ],
    "shared": [
      {"name": "at-laser", "group": "colour", "value": "#E5322D", "usage": "Laser pointer dot: the bright red point the Presenter 'holds' on what they are talking about. Replaces a mouse cursor (owner, 2026-11-14)."},
      {"name": "at-laser-halo", "group": "colour", "value": "rgba(229,50,45,0.28)", "usage": "Soft halo around the laser dot, so it reads on dark figure cells as well as on paper. The halo is translucent and never hides what is under it."},
      {"name": "at-text-bullet", "group": "type", "value": "40px", "portrait": "40px", "usage": "Bullet text."},
      {"name": "at-text-caption", "group": "type", "value": "26px", "portrait": "26px", "usage": "Figure caption and Source credit."},
      {"name": "at-text-kicker", "group": "type", "value": "28px", "portrait": "28px", "usage": "Small label above a title, such as the section name."},
      {"name": "at-leading-title", "group": "type", "value": "1.1", "usage": "Title line height."},
      {"name": "at-leading-body", "group": "type", "value": "1.35", "usage": "Bullet and caption line height."},
      {"name": "at-weight-body", "group": "type", "value": "400", "usage": "Bullet and caption weight."},
      {"name": "at-weight-strong", "group": "type", "value": "700", "usage": "An emphasised word inside a bullet."},
      {"name": "at-safe-x", "group": "space", "value": "112px", "portrait": "80px", "usage": "Left and right safe margin of the canvas. Nothing but full-bleed paper sits outside it."},
      {"name": "at-safe-y", "group": "space", "value": "96px", "portrait": "128px", "usage": "Top and bottom safe margin of the canvas."},
      {"name": "at-gap-title", "group": "space", "value": "48px", "portrait": "40px", "usage": "Space below a title, before the body."},
      {"name": "at-gap-bullet", "group": "space", "value": "28px", "portrait": "24px", "usage": "Space between bullets."},
      {"name": "at-gap-column", "group": "space", "value": "64px", "portrait": "48px", "usage": "Gap between the text column and an Illustration or figure (side by side in landscape, stacked in portrait)."},
      {"name": "at-bullet-indent", "group": "space", "value": "44px", "usage": "Indent of bullet text after its marker."},
      {"name": "at-stroke", "group": "shape", "value": "6px", "usage": "Marker stroke width: underlines, bullet marks, the emphasis ring."},
      {"name": "at-laser-size", "group": "size", "value": "20px", "usage": "Diameter of the laser dot. The halo is twice this."},
      {"name": "at-emphasis-size", "group": "size", "value": "120px", "usage": "Smallest diameter of the emphasis ring. The ring always encloses its target with at-emphasis-clearance to spare, so its stroke never crosses what it marks."},
      {"name": "at-emphasis-clearance", "group": "size", "value": "16px", "usage": "Gap between the emphasis ring and the thing it circles. Rings, underlines and highlights never cover text, numbers or the part of a figure being discussed (owner, 2026-11-14)."},
      {"name": "at-ease-enter", "group": "motion", "value": "cubic-bezier(.23,1,.32,1)", "usage": "Things arriving: bullets, the cursor, the emphasis ring, the highlighter."},
      {"name": "at-ease-move", "group": "motion", "value": "cubic-bezier(.65,0,.35,1)", "usage": "Things moving across the canvas: cursor travel, push and wipe transitions. Calm, never snappy."},
      {"name": "at-ease-fade", "group": "motion", "value": "ease", "usage": "Crossfades."},
      {"name": "at-dur-bullet", "group": "motion", "value": "280ms", "usage": "A bullet fades in and rises 16px. Videos are explanatory, so entrances are slower than in the app UI. (shortened by the owner, 2026-11-14: transitions felt too slow)."},
      {"name": "at-stagger", "group": "motion", "value": "60ms", "usage": "Delay between bullets that arrive on the same sentence."},
      {"name": "at-dur-crossfade", "group": "motion", "value": "300ms", "usage": "Crossfade between slides. (shortened by the owner, 2026-11-14: transitions felt too slow)."},
      {"name": "at-dur-push", "group": "motion", "value": "340ms", "usage": "Gentle push: the new slide slides in 8% of the canvas width while the old one fades; nothing travels the full width. (shortened by the owner, 2026-11-14: transitions felt too slow)."},
      {"name": "at-dur-wipe", "group": "motion", "value": "340ms", "usage": "Soft wipe: a clip-path wipe with a feathered edge, left to right (top to bottom in portrait). (shortened by the owner, 2026-11-14: transitions felt too slow)."},
      {"name": "at-dur-laser-move", "group": "motion", "value": "450ms", "usage": "Laser dot travel between two points."},
      {"name": "at-dur-laser-fade", "group": "motion", "value": "150ms", "usage": "Laser dot appears and disappears. It is hidden whenever nothing is being emphasised."},
      {"name": "at-dur-emphasis", "group": "motion", "value": "260ms", "usage": "The emphasis ring draws itself (from 90% scale, never from 0) once the cursor arrives."},
      {"name": "at-dur-emphasis-hold", "group": "motion", "value": "900ms", "usage": "How long the laser dot and emphasis ring stay fully visible once drawn: a quick point to grab attention (owner, 2026-11-14)."},
      {"name": "at-dur-emphasis-out", "group": "motion", "value": "180ms", "usage": "Laser dot and emphasis ring fade out together, fast, so what they marked is clear again."},
      {"name": "at-dur-highlight", "group": "motion", "value": "400ms", "usage": "Highlighter sweep across a phrase."},
      {"name": "at-dur-reveal", "group": "motion", "value": "900ms", "usage": "Optional reveal: a marker uncovers an Illustration. At most once per video. (shortened by the owner, 2026-11-14: transitions felt too slow)."},
      {"name": "at-dur-whoosh", "group": "audio", "value": "450ms", "usage": "Length of the generated whoosh under a slide change."},
      {"name": "at-whoosh-gain", "group": "audio", "value": "-24dB", "usage": "Peak level of the whoosh, well under the voice."},
      {"name": "at-gap-pause", "group": "audio", "value": "300ms", "usage": "Silence added between sentences at a slide change when the sound is 'pause only'."}
    ],
    "themes": [
      {
        "id": "paper",
        "name": "Paper",
        "description": "Calm warm paper, dark ink, a hand-lettered title font. The first theme (called Whiteboard until 2026-11-14).",
        "defaultIllustrationStyle": "vector",
        "illustrationPalette": "warm off-white paper background, dark navy-grey ink, clear blue and coral red accents, small touches of green and amber",
        "tokens": [
          {"name": "at-paper", "value": "#FBFAF7"},
          {"name": "at-paper-shade", "value": "#F2F0EA"},
          {"name": "at-ink", "value": "#1F2430"},
          {"name": "at-ink-muted", "value": "#5B6272"},
          {"name": "at-line", "value": "#D9D5CB"},
          {"name": "at-accent", "value": "#2F6FDB"},
          {"name": "at-accent-2", "value": "#D9483B"},
          {"name": "at-accent-3", "value": "#2E9E6A"},
          {"name": "at-accent-4", "value": "#E3A21A"},
          {"name": "at-highlight", "value": "rgba(255,214,64,0.45)"},
          {"name": "at-frame-shadow", "value": "0 8px 24px rgba(31,36,48,0.08)"},
          {"name": "at-font-display", "value": "\"Kalam\", \"Atkinson Hyperlegible Next\", sans-serif"},
          {"name": "at-font-body", "value": "\"Atkinson Hyperlegible Next\", system-ui, sans-serif"},
          {"name": "at-text-title", "value": "72px", "portrait": "60px"},
          {"name": "at-weight-title", "value": "700"},
          {"name": "at-radius-frame", "value": "20px"}
        ]
      },
      {
        "id": "vivid",
        "name": "Vivid",
        "description": "More colour: a soft sky-tinted background, saturated friendly accents, rounded fonts.",
        "defaultIllustrationStyle": "cartoon",
        "illustrationPalette": "soft sky-blue background, deep navy ink, saturated coral, royal blue, emerald green and amber accents",
        "tokens": [
          {"name": "at-paper", "value": "#EAF4FF"},
          {"name": "at-paper-shade", "value": "#D8EAFB"},
          {"name": "at-ink", "value": "#14213D"},
          {"name": "at-ink-muted", "value": "#3D4C6B"},
          {"name": "at-line", "value": "#BFD3EA"},
          {"name": "at-accent", "value": "#E0464C"},
          {"name": "at-accent-2", "value": "#2457D6"},
          {"name": "at-accent-3", "value": "#10B981"},
          {"name": "at-accent-4", "value": "#F59E0B"},
          {"name": "at-highlight", "value": "rgba(255,214,64,0.5)"},
          {"name": "at-frame-shadow", "value": "0 10px 28px rgba(20,33,61,0.12)"},
          {"name": "at-font-display", "value": "\"Fredoka\", \"Nunito\", sans-serif"},
          {"name": "at-font-body", "value": "\"Nunito\", system-ui, sans-serif"},
          {"name": "at-text-title", "value": "76px", "portrait": "64px"},
          {"name": "at-weight-title", "value": "600"},
          {"name": "at-radius-frame", "value": "28px"}
        ]
      },
      {
        "id": "bold",
        "name": "Bold",
        "description": "Energetic: big geometric sans-serif titles, bright violet and pink accents, playful shapes.",
        "defaultIllustrationStyle": "gradient-geometric",
        "illustrationPalette": "near-white lavender background, near-black ink, vivid violet, hot pink, cyan and orange accents with smooth gradients",
        "tokens": [
          {"name": "at-paper", "value": "#F5F3FF"},
          {"name": "at-paper-shade", "value": "#EDE9FE"},
          {"name": "at-ink", "value": "#111827"},
          {"name": "at-ink-muted", "value": "#4B5563"},
          {"name": "at-line", "value": "#DDD6FE"},
          {"name": "at-accent", "value": "#7C3AED"},
          {"name": "at-accent-2", "value": "#DB2777"},
          {"name": "at-accent-3", "value": "#06B6D4"},
          {"name": "at-accent-4", "value": "#F97316"},
          {"name": "at-highlight", "value": "rgba(250,204,21,0.45)"},
          {"name": "at-frame-shadow", "value": "0 12px 32px rgba(76,29,149,0.14)"},
          {"name": "at-font-display", "value": "\"Space Grotesk\", \"Inter\", sans-serif"},
          {"name": "at-font-body", "value": "\"Inter\", system-ui, sans-serif"},
          {"name": "at-text-title", "value": "84px", "portrait": "68px"},
          {"name": "at-weight-title", "value": "700"},
          {"name": "at-radius-frame", "value": "24px"}
        ]
      },
      {
        "id": "calm",
        "name": "Calm",
        "description": "The clean explainer look: a soft cool-grey background, large plain sans-serif, minimal marks.",
        "defaultIllustrationStyle": "flat-design-illustration",
        "illustrationPalette": "soft cool-grey background, slate ink, muted cornflower blue, burnt orange and teal accents, low saturation",
        "tokens": [
          {"name": "at-paper", "value": "#F4F6F8"},
          {"name": "at-paper-shade", "value": "#E9EDF1"},
          {"name": "at-ink", "value": "#1E293B"},
          {"name": "at-ink-muted", "value": "#526075"},
          {"name": "at-line", "value": "#D5DCE3"},
          {"name": "at-accent", "value": "#3366CC"},
          {"name": "at-accent-2", "value": "#C2410C"},
          {"name": "at-accent-3", "value": "#0F766E"},
          {"name": "at-accent-4", "value": "#A16207"},
          {"name": "at-highlight", "value": "rgba(255,214,64,0.4)"},
          {"name": "at-frame-shadow", "value": "0 6px 20px rgba(30,41,59,0.08)"},
          {"name": "at-font-display", "value": "\"Plus Jakarta Sans\", \"Inter\", sans-serif"},
          {"name": "at-font-body", "value": "\"Inter\", system-ui, sans-serif"},
          {"name": "at-text-title", "value": "72px", "portrait": "60px"},
          {"name": "at-weight-title", "value": "700"},
          {"name": "at-radius-frame", "value": "16px"}
        ]
      },
      {
        "id": "whiteboard",
        "name": "Whiteboard",
        "description": "A real whiteboard: bright white board, marker lettering, hand-drawn underlines and arrows.",
        "defaultIllustrationStyle": "marker-outline",
        "illustrationPalette": "pure white background, black marker lines, a few blue, red and green marker accents",
        "tokens": [
          {"name": "at-paper", "value": "#FFFFFF"},
          {"name": "at-paper-shade", "value": "#F3F4F6"},
          {"name": "at-ink", "value": "#111111"},
          {"name": "at-ink-muted", "value": "#4A4A4A"},
          {"name": "at-line", "value": "#D1D5DB"},
          {"name": "at-accent", "value": "#1D4ED8"},
          {"name": "at-accent-2", "value": "#DC2626"},
          {"name": "at-accent-3", "value": "#15803D"},
          {"name": "at-accent-4", "value": "#EA580C"},
          {"name": "at-highlight", "value": "rgba(255,224,64,0.5)"},
          {"name": "at-frame-shadow", "value": "0 0 0 rgba(0,0,0,0)"},
          {"name": "at-font-display", "value": "\"Permanent Marker\", \"Patrick Hand\", sans-serif"},
          {"name": "at-font-body", "value": "\"Patrick Hand\", system-ui, sans-serif"},
          {"name": "at-text-title", "value": "72px", "portrait": "60px"},
          {"name": "at-weight-title", "value": "400"},
          {"name": "at-radius-frame", "value": "6px"}
        ]
      },
      {
        "id": "cozy",
        "name": "Cozy",
        "description": "Warm cream background, soft rounded fonts, gentle terracotta and sage.",
        "defaultIllustrationStyle": "soft-3d-clay",
        "illustrationPalette": "warm cream background, warm brown ink, terracotta, sage green, soft pink and honey accents, pastel and gentle",
        "tokens": [
          {"name": "at-paper", "value": "#FBF4EA"},
          {"name": "at-paper-shade", "value": "#F3E7D6"},
          {"name": "at-ink", "value": "#3B2F2A"},
          {"name": "at-ink-muted", "value": "#6B5B52"},
          {"name": "at-line", "value": "#E6D5C1"},
          {"name": "at-accent", "value": "#B45A33"},
          {"name": "at-accent-2", "value": "#5E7F62"},
          {"name": "at-accent-3", "value": "#E8B4B8"},
          {"name": "at-accent-4", "value": "#D9A441"},
          {"name": "at-highlight", "value": "rgba(255,200,120,0.5)"},
          {"name": "at-frame-shadow", "value": "0 10px 28px rgba(59,47,42,0.10)"},
          {"name": "at-font-display", "value": "\"Quicksand\", \"Nunito\", sans-serif"},
          {"name": "at-font-body", "value": "\"Nunito\", system-ui, sans-serif"},
          {"name": "at-text-title", "value": "72px", "portrait": "60px"},
          {"name": "at-weight-title", "value": "700"},
          {"name": "at-radius-frame", "value": "28px"}
        ]
      },
      {
        "id": "academic",
        "name": "Academic",
        "description": "Ivory background, serif titles, navy and burgundy: for conference and thesis talks.",
        "defaultIllustrationStyle": "monoline-spot-colour",
        "illustrationPalette": "ivory background, dark navy ink, deep navy and burgundy accents, a little forest green and ochre",
        "tokens": [
          {"name": "at-paper", "value": "#FBF9F4"},
          {"name": "at-paper-shade", "value": "#F1EDE3"},
          {"name": "at-ink", "value": "#1C2333"},
          {"name": "at-ink-muted", "value": "#555E6E"},
          {"name": "at-line", "value": "#DDD7C9"},
          {"name": "at-accent", "value": "#1F3A68"},
          {"name": "at-accent-2", "value": "#8C1C2B"},
          {"name": "at-accent-3", "value": "#3E7C59"},
          {"name": "at-accent-4", "value": "#B7862B"},
          {"name": "at-highlight", "value": "rgba(255,214,64,0.4)"},
          {"name": "at-frame-shadow", "value": "0 4px 14px rgba(28,35,51,0.08)"},
          {"name": "at-font-display", "value": "\"Source Serif 4\", \"Source Sans 3\", serif"},
          {"name": "at-font-body", "value": "\"Source Sans 3\", system-ui, sans-serif"},
          {"name": "at-text-title", "value": "68px", "portrait": "56px"},
          {"name": "at-weight-title", "value": "700"},
          {"name": "at-radius-frame", "value": "8px"}
        ]
      },
      {
        "id": "night",
        "name": "Night",
        "description": "Dark charcoal background, crisp sans-serif, bright cyan and lime accents.",
        "defaultIllustrationStyle": "tech-hard-outline",
        "illustrationPalette": "dark charcoal background, near-white lines, bright cyan, lime, pink and amber accents",
        "tokens": [
          {"name": "at-paper", "value": "#12161F"},
          {"name": "at-paper-shade", "value": "#1B2130"},
          {"name": "at-ink", "value": "#E8ECF4"},
          {"name": "at-ink-muted", "value": "#A3ADBF"},
          {"name": "at-line", "value": "#2C3445"},
          {"name": "at-accent", "value": "#22D3EE"},
          {"name": "at-accent-2", "value": "#A3E635"},
          {"name": "at-accent-3", "value": "#F472B6"},
          {"name": "at-accent-4", "value": "#FBBF24"},
          {"name": "at-highlight", "value": "rgba(250,204,21,0.32)"},
          {"name": "at-frame-shadow", "value": "0 10px 30px rgba(0,0,0,0.45)"},
          {"name": "at-font-display", "value": "\"IBM Plex Sans\", system-ui, sans-serif"},
          {"name": "at-font-body", "value": "\"IBM Plex Sans\", system-ui, sans-serif"},
          {"name": "at-text-title", "value": "72px", "portrait": "60px"},
          {"name": "at-weight-title", "value": "600"},
          {"name": "at-radius-frame", "value": "16px"}
        ]
      }
    ]
  }
}
```
