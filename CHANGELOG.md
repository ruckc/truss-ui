## [1.2.0](https://github.com/ruckc/truss-ui/compare/v1.1.1...v1.2.0) (2026-11-07)

### Features

* **button:** type anchor attributes in href mode ([33583a2](https://github.com/ruckc/truss-ui/commit/33583a22551adc6828469ce005e8a1e0c39f90e1)), closes [#3](https://github.com/ruckc/truss-ui/issues/3) [#7](https://github.com/ruckc/truss-ui/issues/7)
* **card:** composable surface with media, actions and valid href cards ([dbec9ea](https://github.com/ruckc/truss-ui/commit/dbec9ea875c7db723db813caf1a9aa7a4a101894)), closes [#9](https://github.com/ruckc/truss-ui/issues/9)
* **chips:** add ToggleChip and ChipGroup ([6b2e650](https://github.com/ruckc/truss-ui/commit/6b2e65079b2c4ca8b730e705b5fed4e036a84844)), closes [#5](https://github.com/ruckc/truss-ui/issues/5)
* **description-list:** add DescriptionList, DescriptionTerm and DescriptionDetail ([e7017d8](https://github.com/ruckc/truss-ui/commit/e7017d8210bf1de1fb0c8d750f104d7a033b3a3e)), closes [#17](https://github.com/ruckc/truss-ui/issues/17)
* **footer:** add Footer primitive ([9c9fe62](https://github.com/ruckc/truss-ui/commit/9c9fe62df8cf57b81afb40891b0eceb65d92dc1e)), closes [#13](https://github.com/ruckc/truss-ui/issues/13)
* **hero:** add Hero and Band, rename Section to Panel ([266a67f](https://github.com/ruckc/truss-ui/commit/266a67f33de913e78471928a681a4f896091fc87)), closes [#18](https://github.com/ruckc/truss-ui/issues/18) [#8](https://github.com/ruckc/truss-ui/issues/8)
* **icons:** accept custom { path, viewBox } icons and snippets ([05ad732](https://github.com/ruckc/truss-ui/commit/05ad732dcd6fed3d2cdcf6f4ba825cd7eae573a1)), closes [#6](https://github.com/ruckc/truss-ui/issues/6)
* **image:** add AspectRatio and Image with placeholder ([17e2f5c](https://github.com/ruckc/truss-ui/commit/17e2f5c178cc21e973420db3f3a29aa2466b5432)), closes [#16](https://github.com/ruckc/truss-ui/issues/16)
* **layout:** add Container, Stack, Cluster and Grid primitives ([ef0f2c0](https://github.com/ruckc/truss-ui/commit/ef0f2c00ae55b2ec2a69a9dcf26c16ee0946f343)), closes [#10](https://github.com/ruckc/truss-ui/issues/10)
* **nav:** add NavLink and NavList; Navbar collapses into a Drawer ([ade4e1c](https://github.com/ruckc/truss-ui/commit/ade4e1c155451932d1772fb1db674d955bec5276)), closes [#11](https://github.com/ruckc/truss-ui/issues/11)
* **navbar:** configurable height, translucent variant and no-shadow option ([1af5c48](https://github.com/ruckc/truss-ui/commit/1af5c4809da331206f171f16a1318b09f8f99d0c)), closes [#12](https://github.com/ruckc/truss-ui/issues/12)
* **navbar:** consume the display font tokens ([a6137af](https://github.com/ruckc/truss-ui/commit/a6137af8f4320b6b0e221fa09fc269d72f9ee0e0)), closes [#8](https://github.com/ruckc/truss-ui/issues/8)
* secondary colour, display font, type and spacing scales, base.css export, six icons ([1e900b5](https://github.com/ruckc/truss-ui/commit/1e900b5d0fc90465f6e9d6d8e2bfc8c1989e9a9b)), closes [#19](https://github.com/ruckc/truss-ui/issues/19) [#20](https://github.com/ruckc/truss-ui/issues/20) [#6](https://github.com/ruckc/truss-ui/issues/6) [#7](https://github.com/ruckc/truss-ui/issues/7) [#8](https://github.com/ruckc/truss-ui/issues/8)
* **skiplink:** extract SkipLink as a standalone component ([b5e3d36](https://github.com/ruckc/truss-ui/commit/b5e3d3678f00186903642b7d547f668bf142195b)), closes [#main](https://github.com/ruckc/truss-ui/issues/main) [#14](https://github.com/ruckc/truss-ui/issues/14)
* **tag,badge:** forward class and rest props, icon sources, removeLabel ([1ff1d3c](https://github.com/ruckc/truss-ui/commit/1ff1d3c3ba2800b77599f5b541719ca508029c2f)), closes [#4](https://github.com/ruckc/truss-ui/issues/4) [#7](https://github.com/ruckc/truss-ui/issues/7) [#8](https://github.com/ruckc/truss-ui/issues/8)
* **tokens:** declare --tr-navbar-h ([b052963](https://github.com/ruckc/truss-ui/commit/b052963b924c503679227b92c9d53e4a1e6cb028))
* **typography:** add Eyebrow, Overline, Heading, Text and Link ([4a8bf67](https://github.com/ruckc/truss-ui/commit/4a8bf67ab80c98780db071dbf02243018e4adb34)), closes [#15](https://github.com/ruckc/truss-ui/issues/15)

### Bug Fixes

* **breadcrumbs:** collapsed items no longer force a full page reload ([bf367ab](https://github.com/ruckc/truss-ui/commit/bf367abc98e2a9e623bd4ead8f70279a0b8b65c8)), closes [#21](https://github.com/ruckc/truss-ui/issues/21)
* **footer:** fall back to a responsive gutter when --tr-gutter is undefined ([da57561](https://github.com/ruckc/truss-ui/commit/da575614da2356ac08d6c5d8f168ab021ee89963)), closes [#13](https://github.com/ruckc/truss-ui/issues/13)
* **typography:** Eyebrow always uppercases and tracks ([698a15b](https://github.com/ruckc/truss-ui/commit/698a15b1dcfb4a6201312958b34df63a32e23642))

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
