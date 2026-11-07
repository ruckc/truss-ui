## [1.1.1](https://github.com/ruckc/truss-ui/compare/v1.1.0...v1.1.1) (2026-11-07)

## [1.1.0](https://github.com/ruckc/truss-ui/compare/v1.0.0...v1.1.0) (2026-11-07)

### Features

* add dialogs.alert/confirm/prompt and DialogHost ([43f17ac](https://github.com/ruckc/truss-ui/commit/43f17ace19c755c56c4b9617563bf0b724786a3b))

### Bug Fixes

* bump versions ([f1db76c](https://github.com/ruckc/truss-ui/commit/f1db76c8bce1bcda560e36680a649b79c9f28c97))
* pin conventional-changelog preset to v8 for semantic-release ([bb38d46](https://github.com/ruckc/truss-ui/commit/bb38d46a6ec5f98ee59f12ecdc6f0345c711b00c))

# Changelog

## 1.0.0

First stable release.

### Packages
- `@ruckc/truss-ui`: core tokens, bundled fonts, icons and 60+ components.
- `@ruckc/truss-chart`: `LineChart`, `BarChart` (grouped, stacked, 100%, horizontal, negatives), `DonutChart`, `Histogram` (drag-to-brush), `Sparkline`.
- `@ruckc/truss-graph`: `Graph` with custom node components, named ports, five edge routers (`bezier`, `straight`, `step`, `smoothstep`, `avoid`), minimap, auto-layout.
- `@ruckc/truss-ol`: OpenLayers `Map` styled by the design tokens.

### Components
- **Forms**: `Input`, `Textarea`, `NumberInput`, `EditableText`, `Select`, `Combobox`, `MultiSelect`, `TagInput`, `Checkbox`, `RadioGroup`, `Switch`, `Slider`, `ColorPicker`, `FileUpload`, `FormGroup`, `InputGroup`/`InputAddon`.
- **Date and time**: `Calendar`, `DatePicker`, `DateRangePicker`, `TimePicker`, `DateTimePicker`, `DateTimeRangePicker`, `TimeRangePicker`, `DurationInput`.
- **Data**: `DataTable` (virtual scrolling, infinite loading, optional pagination, per-column filters via row or heading menu, remote mode), `Tree`, `Timeline`.
- **Layout and navigation**: `Shell`, `Navbar`, `Sidebar`, `Tabs`, `Accordion`, `SplitPane`, `Stepper`, `Breadcrumbs`, `Card`, `Section`.
- **Overlays and feedback**: `Dialog`, `Alert`, `Drawer`, `Popover`, `Tooltip`, `Menu`/`MenuButton`/`ContextMenu`, `Toaster`, `Callout`, `Spinner`, `ProgressBar`, `Skeleton`, `EmptyState`.

### Quality
- A real-browser test suite: every component is mounted in every enumerated combination of its optional features (full cartesian product, or all-pairs for large spaces) and audited for accessibility and structure, plus behavioural specs per component family and unit tests for the pure helpers.
- Documentation site with a generated API reference and live playgrounds, published at https://truss.ruck.io.
