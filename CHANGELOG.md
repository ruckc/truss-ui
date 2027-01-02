## [1.99.2](https://github.com/ruckc/truss-ui/compare/v1.99.1...v1.99.2) (2027-01-02)

### Bug Fixes

* **network:** arrowheads keep one fill each; tests for pixels, theme, order and zoom ([#458](https://github.com/ruckc/truss-ui/issues/458)) ([fb10ac4](https://github.com/ruckc/truss-ui/commit/fb10ac492f182b39f4402ae8970e23a25f098e89))

### Performance Improvements

* **network:** overview drag and zoom frames well inside the frame budget ([#458](https://github.com/ruckc/truss-ui/issues/458)) ([9de932e](https://github.com/ruckc/truss-ui/commit/9de932e01e87618e25670579a8eef464ef68b011))

## [1.99.1](https://github.com/ruckc/truss-ui/compare/v1.99.0...v1.99.1) (2027-01-02)

### Bug Fixes

* **menu:** limit menus and submenus to the room they have and scroll inside it ([#455](https://github.com/ruckc/truss-ui/issues/455)) ([dd3ceb1](https://github.com/ruckc/truss-ui/commit/dd3ceb1eb5ed50b312f595a1e362372b163c59db))
* **menu:** submenus close on scroll with focus kept, viewport handling from review ([#455](https://github.com/ruckc/truss-ui/issues/455)) ([846aa15](https://github.com/ruckc/truss-ui/commit/846aa1567423d9b428f0ad5f84d55582f8d2b7d1))
* **menu:** touch taps open submenus without choosing from them; deeper levels keep their parent's direction ([#455](https://github.com/ruckc/truss-ui/issues/455)) ([a7fffb5](https://github.com/ruckc/truss-ui/commit/a7fffb5591b17954604f29550c2ff5f8aeb79d4e))

## [1.99.0](https://github.com/ruckc/truss-ui/compare/v1.98.1...v1.99.0) (2027-01-02)

### Features

* **datatable:** onexport also reports Control+C row copies, with a source ([#454](https://github.com/ruckc/truss-ui/issues/454)) ([6d37159](https://github.com/ruckc/truss-ui/commit/6d37159ea5a432c4353d67b9bf818afb5f0a58e1))
* **datatable:** onexport reports each copy or download from the Copy / Export menu ([#454](https://github.com/ruckc/truss-ui/issues/454)) ([74867a5](https://github.com/ruckc/truss-ui/commit/74867a5c22088f670bed394ae57ef36fdf6f6adc))

### Bug Fixes

* **datatable:** an onexport callback that throws is logged, not fatal ([#454](https://github.com/ruckc/truss-ui/issues/454)) ([a5ee2e0](https://github.com/ruckc/truss-ui/commit/a5ee2e047903fdc59d6b226f9104155a850c5108))
* **datatable:** formatted negative numbers stay numbers in CSV and TSV ([#453](https://github.com/ruckc/truss-ui/issues/453)) ([64fec48](https://github.com/ruckc/truss-ui/commit/64fec4820993382fbb81e482b1126fd44538de05))
* **datatable:** guard CSV and TSV exports against spreadsheet formula injection ([#453](https://github.com/ruckc/truss-ui/issues/453)) ([24a508e](https://github.com/ruckc/truss-ui/commit/24a508eb09204c504ede5d56cc089011d5839c2b))
* **datatable:** guard CSV fields after a ";" for Excel in ;-separator locales ([#453](https://github.com/ruckc/truss-ui/issues/453)) ([982b5c4](https://github.com/ruckc/truss-ui/commit/982b5c443ddd9ebeaadbe8f52c5578532e23346a))
* **datetimepicker:** a form reset clears the "could not parse" state ([#452](https://github.com/ruckc/truss-ui/issues/452)) ([98ac2e0](https://github.com/ruckc/truss-ui/commit/98ac2e0b3403be93afd55a94bce7b33db63c03e2))
* **datetimepicker:** announce each failed time commit through the live region ([#452](https://github.com/ruckc/truss-ui/issues/452)) ([4f1fff3](https://github.com/ruckc/truss-ui/commit/4f1fff37f7c941e1e2e4a093772f32f5f17efde4))
* **datetimepicker:** DateTimeRangePicker reports end-before-start only when focus leaves the range ([#452](https://github.com/ruckc/truss-ui/issues/452)) ([bb2b587](https://github.com/ruckc/truss-ui/commit/bb2b58710ef94b9c0e373bc1019ac633f70c7d35))
* **datetimepicker:** picking the same time from the list, or Now, clears the invalid state ([#452](https://github.com/ruckc/truss-ui/issues/452)) ([848f7ff](https://github.com/ruckc/truss-ui/commit/848f7ff0e90891c778b1876830b98157f0a97db3))
* **datetimepicker:** select the time on click with setSelectionRange, for iOS Safari ([#452](https://github.com/ruckc/truss-ui/issues/452)) ([5c316a2](https://github.com/ruckc/truss-ui/commit/5c316a246cb2e942e6004257866e3f3fe19c28cd))
* **datetimepicker:** typing a time replaces the filled-in 00:00, and unparseable text is reported ([#452](https://github.com/ruckc/truss-ui/issues/452)) ([f8542dc](https://github.com/ruckc/truss-ui/commit/f8542dc472d85461edab4a97b93f6885aeafc44f))

## [1.98.1](https://github.com/ruckc/truss-ui/compare/v1.98.0...v1.98.1) (2027-01-02)

### Bug Fixes

* **network:** a link with a hidden end draws no overlays and takes no focus ([#447](https://github.com/ruckc/truss-ui/issues/447)) ([db4d167](https://github.com/ruckc/truss-ui/commit/db4d167ef971725036632684e2cb1b7b9d184ebf))

## [1.98.0](https://github.com/ruckc/truss-ui/compare/v1.97.0...v1.98.0) (2027-01-02)

### Features

* **network:** time axis: mapping, placement, ruler, time editing and export ([5061f5d](https://github.com/ruckc/truss-ui/commit/5061f5d4cfc7ac89bc070d7ed91fa713c3ac5c3b)), references [#447](https://github.com/ruckc/truss-ui/issues/447)

### Bug Fixes

* **network:** keyboard reach of bounded theme lines, the ruler band, link ends and the mapping's upkeep ([016c10d](https://github.com/ruckc/truss-ui/commit/016c10de7491fb197dd42aad7d95eb4b97100b11))
* **network:** local mean time ticks, tick-to-tick hour nudges, Shift+F10 above the view ([a25ec50](https://github.com/ruckc/truss-ui/commit/a25ec50d89253a633627ff5cf5280c15b91d4fc5))
* **network:** the ruler at the ends of time, across DST overlaps and calendar ends, and cached in ordered mode ([7166c4b](https://github.com/ruckc/truss-ui/commit/7166c4b6137fe56b1dec097e2f98b4ff04cbac72))

## [1.97.0](https://github.com/ruckc/truss-ui/compare/v1.96.1...v1.97.0) (2027-01-02)

### Features

* **map:** referrerPolicy on basemap tile layers, OSM strict-origin-when-cross-origin by default ([#451](https://github.com/ruckc/truss-ui/issues/451)) ([8707d30](https://github.com/ruckc/truss-ui/commit/8707d30b20987b21ff6a96648fc878f1ad44e47c))

### Bug Fixes

* **sidebar:** route-following hardening from review ([#450](https://github.com/ruckc/truss-ui/issues/450)) ([bd19870](https://github.com/ruckc/truss-ui/commit/bd198702d4aecf260eda8837895ffe58db23c54d))
* **sidebar:** the current link item follows the route reached, not the click ([#450](https://github.com/ruckc/truss-ui/issues/450)) ([a0e8bab](https://github.com/ruckc/truss-ui/commit/a0e8babb19cdb641c400c7396270fc8de5ac91fb))

## [1.96.1](https://github.com/ruckc/truss-ui/compare/v1.96.0...v1.96.1) (2027-01-01)

### Bug Fixes

* **network:** a connected chart lays out exactly as before parts ([#447](https://github.com/ruckc/truss-ui/issues/447)) ([146379e](https://github.com/ruckc/truss-ui/commit/146379e2827be46de33f1880d92e0dbf7dd9f732))
* **network:** force and minimize-crossings pack connected parts instead of letting them drift ([#447](https://github.com/ruckc/truss-ui/issues/447)) ([cacc61f](https://github.com/ruckc/truss-ui/commit/cacc61ff28a603b9f99115b619148d21c96aeb62))
* **network:** free parts settle, keep their spacing, and stay put past sixteen parts ([#447](https://github.com/ruckc/truss-ui/issues/447)) ([d91e0cf](https://github.com/ruckc/truss-ui/commit/d91e0cfb14fb27cef0f296c87ef2b2ec78102636))
* **network:** free parts stay where they were, and re-running force moves nothing ([#447](https://github.com/ruckc/truss-ui/issues/447)) ([4de7dc3](https://github.com/ruckc/truss-ui/commit/4de7dc3ca6e4f03eb7786b2653a38d46e99d2b1e))

## [1.96.0](https://github.com/ruckc/truss-ui/compare/v1.95.0...v1.96.0) (2027-01-01)

### Features

* **network:** exportSvg, exportPng and print ([0c10cc2](https://github.com/ruckc/truss-ui/commit/0c10cc2a4a8eab51e15af4f7d7cf86df585e830f))

### Bug Fixes

* **network:** a box with a negative or non-numeric radius draws square instead of throwing ([db64f20](https://github.com/ruckc/truss-ui/commit/db64f2069088f51893a37a28625f3a16b7622f19))
* **network:** a label beside a short line clears the entities at its ends and selects its link ([46521fe](https://github.com/ruckc/truss-ui/commit/46521feeae69c054719679fe4f702c0be05ae306))
* **network:** a short link keeps its line; its label moves beside it instead of gapping it ([2fa75c9](https://github.com/ruckc/truss-ui/commit/2fa75c996a119863e947c0e7c4d2f9740ee56b21))
* **network:** export and print hardening from review ([8734641](https://github.com/ruckc/truss-ui/commit/87346410d58b1c70733d8cc25356f500bd439417))
* **network:** hierarchical rows keep their label room plus the line ends' clearance, and stay straight ([acf95cf](https://github.com/ruckc/truss-ui/commit/acf95cf117ecc0b02c0c1c9548314b38d99da191))
* **network:** layouts leave room for a link's label and a stub of line on each side ([b99a16e](https://github.com/ruckc/truss-ui/commit/b99a16e8decc51954cd69749e213886d211b2d9f))
* **network:** the fallback [@page](https://github.com/page) margin applies only while a chart print is pending ([11ccc8f](https://github.com/ruckc/truss-ui/commit/11ccc8fde5eda01c4d698c80241dea78e4fa250b))

## [1.95.0](https://github.com/ruckc/truss-ui/compare/v1.94.0...v1.95.0) (2027-01-01)

### Features

* **network:** layout() with six kinds in a CSP-safe Web Worker ([#447](https://github.com/ruckc/truss-ui/issues/447)) ([31c1af4](https://github.com/ruckc/truss-ui/commit/31c1af4928f57bb3c27b0ab0369dfa060d7ea737))

### Bug Fixes

* **network:** a selected link leaves its label gap ([f799fbe](https://github.com/ruckc/truss-ui/commit/f799fbe96ba689f08c841356dab0631da5c03759))
* **network:** Ctrl/Cmd+A selects every visible entity and link ([b0b0be5](https://github.com/ruckc/truss-ui/commit/b0b0be565c984db97435cbbaabd2840310083c1c))
* **network:** edits made while a layout runs win; no orphaned layout worker ([d9bbaf6](https://github.com/ruckc/truss-ui/commit/d9bbaf6e9abe904695c6d74f1353730098ec8e9c))
* **network:** themeline-order keeps distinct heights and runs fast; layouts ignore input order and odd coordinates ([a22cf99](https://github.com/ruckc/truss-ui/commit/a22cf990084cd38ee89d814f3baea8df837bdafc))

## [1.94.0](https://github.com/ruckc/truss-ui/compare/v1.93.0...v1.94.0) (2027-01-01)

### Features

* **network:** controlled editing through the op stream ([6787369](https://github.com/ruckc/truss-ui/commit/6787369fd39e1cd6f7e3cc4ddecb64d485f4c243))
* **network:** docs page with live examples, and an SSR test ([c1206dd](https://github.com/ruckc/truss-ui/commit/c1206ddd6b1eb9ac79925e0644f592ccb2ef5005))
* **network:** keyboard, screen-reader and presence behaviour ([89dbf1e](https://github.com/ruckc/truss-ui/commit/89dbf1e43bb3a0615b024b1578865fcf79f913ec))
* **network:** new @ruckc/truss-network package with a canvas 2D renderer ([8df2800](https://github.com/ruckc/truss-ui/commit/8df2800bd2393e9ada87d926e6f9275c1f4e2578)), references [truss-ui#447](https://github.com/truss-ui/issues/447)
* **table:** stacked rows below a container width for Table and DataTable ([#449](https://github.com/ruckc/truss-ui/issues/449)) ([7cf1ac0](https://github.com/ruckc/truss-ui/commit/7cf1ac09ea3c224c55da6c99e17eae456c153f17))

### Bug Fixes

* **network:** gesture teardown, time-axis contract, shown positions, keyboard links, resize redraw ([80b482d](https://github.com/ruckc/truss-ui/commit/80b482dafb3a48b95c80e5e454f091166d58b20c)), references [#447](https://github.com/ruckc/truss-ui/issues/447)
* **network:** package README, prepack and sideEffects; ships outside npm for now; CI frame-budget step ([7441734](https://github.com/ruckc/truss-ui/commit/744173456dade10fb604472e38a829df0da63b0d)), references [#447](https://github.com/ruckc/truss-ui/issues/447)
* **network:** self-loops, linear applyOps removals, stable overview while dragging, link ends clear labels ([8fd3460](https://github.com/ruckc/truss-ui/commit/8fd346042e7db2f2e6be2dfaec384122330ce5d3)), references [#447](https://github.com/ruckc/truss-ui/issues/447)
* **network:** version in lockstep with the other packages (1.93.0) ([669389c](https://github.com/ruckc/truss-ui/commit/669389c7388853b489310c6648186c8fb75979b3))
* **table:** keep small buttons in action cells at least 24px in every density ([#449](https://github.com/ruckc/truss-ui/issues/449)) ([d2f7a23](https://github.com/ruckc/truss-ui/commit/d2f7a2316a55b3b728494dd15e0df9164013edaf)), references [#443](https://github.com/ruckc/truss-ui/issues/443)
* **table:** stacked state read from the container query, scoped observers, role and sort fixes ([#449](https://github.com/ruckc/truss-ui/issues/449)) ([9eea3fb](https://github.com/ruckc/truss-ui/commit/9eea3fb8bce1f89b97149a17628aa85bdb55b55d))

## [1.93.0](https://github.com/ruckc/truss-ui/compare/v1.92.2...v1.93.0) (2027-01-01)

### Features

* **button:** 10px inline-end overhang on icon-only badges, countMax and a dot count ([#448](https://github.com/ruckc/truss-ui/issues/448)) ([d93aca4](https://github.com/ruckc/truss-ui/commit/d93aca459abebb83e9463408dafd3f8cd41536c1))

### Bug Fixes

* **button:** forced-colors badge, countMax up to 999, start clamp, 6px at sm, floor before the cap ([#448](https://github.com/ruckc/truss-ui/issues/448)) ([572b8d7](https://github.com/ruckc/truss-ui/commit/572b8d76a7e7e0737e10025c82133bf134fe60b8))
* **docs:** de-duplicate union members when a prop is declared in several branches ([#448](https://github.com/ruckc/truss-ui/issues/448)) ([69ca230](https://github.com/ruckc/truss-ui/commit/69ca230f66e11aa448eb15144f1774a1a00e311f))

## [1.92.2](https://github.com/ruckc/truss-ui/compare/v1.92.1...v1.92.2) (2026-12-31)

### Bug Fixes

* **bottomsheet:** read flick velocity from coalesced pointer moves; replay test gestures on event time ([#446](https://github.com/ruckc/truss-ui/issues/446)) ([c77b24f](https://github.com/ruckc/truss-ui/commit/c77b24f24ba5c7afc95da2e6d713f457d020c636))

## [1.92.1](https://github.com/ruckc/truss-ui/compare/v1.92.0...v1.92.1) (2026-12-31)

### Bug Fixes

* **button:** a count below 1 shows no badge, as documented ([#442](https://github.com/ruckc/truss-ui/issues/442)) ([ef8bf20](https://github.com/ruckc/truss-ui/commit/ef8bf20ab6ce500e3bd0fe4938e913bc565c0490))
* **button:** sit an icon-only count badge on the icon's corner and grow it outward ([#442](https://github.com/ruckc/truss-ui/issues/442)) ([e97de8a](https://github.com/ruckc/truss-ui/commit/e97de8a6200e8d11880f7ac7d3202cbbff972e49)), references [#440](https://github.com/ruckc/truss-ui/issues/440)

## [1.92.0](https://github.com/ruckc/truss-ui/compare/v1.91.1...v1.92.0) (2026-12-31)

### Features

* **floatingpanel:** surface="bare", a shadow-only surface ([#441](https://github.com/ruckc/truss-ui/issues/441)) ([09cb71a](https://github.com/ruckc/truss-ui/commit/09cb71a49eeb3198cb6396769003f3b7b915eb5b))

### Bug Fixes

* **code:** DiffEditor cancels an unfinished diff when it unmounts ([e9853d1](https://github.com/ruckc/truss-ui/commit/e9853d1569968cce0ac1f88efbb749f55a7157d0))
* **floatingpanel:** bare surface shadow is a ring-free drop-shadow filter ([#441](https://github.com/ruckc/truss-ui/issues/441)) ([2fd754a](https://github.com/ruckc/truss-ui/commit/2fd754ae498f0586f7bfd254a977bb59239d740f))
* **tree:** keep node action buttons 24px in compact density (WCAG 2.5.8) ([69d7840](https://github.com/ruckc/truss-ui/commit/69d7840ab19495ac58c9b63d945b0d40bea81c34))

## [1.91.1](https://github.com/ruckc/truss-ui/compare/v1.91.0...v1.91.1) (2026-12-30)

### Bug Fixes

* **button:** anchor the count badge to the icon so touch targets keep it on screen ([#440](https://github.com/ruckc/truss-ui/issues/440)) ([4797cb7](https://github.com/ruckc/truss-ui/commit/4797cb70f3e2ba78f2590d6edb8878a392ebc902))
* **button:** keep the count badge within its old 6px overhang ([#440](https://github.com/ruckc/truss-ui/issues/440)) ([c87a14c](https://github.com/ruckc/truss-ui/commit/c87a14c383d2f7eb6e0e259086678ff1acced56e))

## [1.91.0](https://github.com/ruckc/truss-ui/compare/v1.90.0...v1.91.0) (2026-12-30)

### Features

* **datatable:** pin columns to the start or end while the rows scroll sideways ([#436](https://github.com/ruckc/truss-ui/issues/436)) ([6fec0fb](https://github.com/ruckc/truss-ui/commit/6fec0fb30774b86a8813ab3225985a9b3a247737))
* **file-upload:** compact button variant ([#435](https://github.com/ruckc/truss-ui/issues/435)) ([b006833](https://github.com/ruckc/truss-ui/commit/b0068337cb91977e6773cc99aa22a22961bb0814))
* **floatingpanel:** minWidth and a compact pill shape; stacked panels keep their anchor edge in RTL ([#438](https://github.com/ruckc/truss-ui/issues/438)) ([0ab9475](https://github.com/ruckc/truss-ui/commit/0ab9475aeaa880f2b5397607b1e1f5544efc6e2e))
* **responsive-panel:** resizable side panel with a bindable width ([#437](https://github.com/ruckc/truss-ui/issues/437)) ([022ec51](https://github.com/ruckc/truss-ui/commit/022ec517ba8360f0d0528074f8524c04b33a8e2a))
* **tree:** actionsVisibility, clickAction, nodeStatus and a tooltip for cut labels ([#434](https://github.com/ruckc/truss-ui/issues/434)) ([7114d5f](https://github.com/ruckc/truss-ui/commit/7114d5f7ef93c383cd112eb865d77a50b1d08677))

### Bug Fixes

* **code:** DiffFiles shows its status letter in the tree's nodeStatus ([#434](https://github.com/ruckc/truss-ui/issues/434)) ([d842981](https://github.com/ruckc/truss-ui/commit/d84298134cfc7be5276196178574a538ce44eeff))
* **datatable:** pinned columns on narrow tables, rounded bands, the selected edge and declaration-order anchors ([#436](https://github.com/ruckc/truss-ui/issues/436)) ([cb4d549](https://github.com/ruckc/truss-ui/commit/cb4d549cfeab521066ae6c4ff417dee4b37a178d))
* **file-upload:** review fixes for the button variant ([#435](https://github.com/ruckc/truss-ui/issues/435)) ([f3cfd44](https://github.com/ruckc/truss-ui/commit/f3cfd4417988d9d47b50dd1d41dc1a449ee9b795))
* **floatingpanel:** pill review fixes: computed-direction edges, own min-width, wrapping, naming ([#438](https://github.com/ruckc/truss-ui/issues/438)) ([e1980fb](https://github.com/ruckc/truss-ui/commit/e1980fb39701ac998fd1882471c507e8ef01f6f5))
* **responsive-panel:** a late resize report no longer rolls the width back ([#437](https://github.com/ruckc/truss-ui/issues/437)) ([d8c66d5](https://github.com/ruckc/truss-ui/commit/d8c66d5ce4f23318de7bdf37c846710083fe33a8))
* **responsive-panel:** review fixes for the resizable side panel ([#437](https://github.com/ruckc/truss-ui/issues/437)) ([d883f1d](https://github.com/ruckc/truss-ui/commit/d883f1d30de4168d74cf89a76046e526e0224f7e))
* **tree:** keep main's row name and description semantics ([#434](https://github.com/ruckc/truss-ui/issues/434)) ([d776980](https://github.com/ruckc/truss-ui/commit/d77698016233838c122b562dc341c67073c80ba0)), references [#79](https://github.com/ruckc/truss-ui/issues/79)
* **tree:** keep the description as real text, in the row's name ([#434](https://github.com/ruckc/truss-ui/issues/434)) ([324dea8](https://github.com/ruckc/truss-ui/commit/324dea8828e9bdf342288b43d7c3dd09c5227d65))
* **tree:** review fixes for the row options ([#434](https://github.com/ruckc/truss-ui/issues/434)) ([e3d3666](https://github.com/ruckc/truss-ui/commit/e3d36664a1472848c7bc20b547feaee93fa50157))

## [1.90.0](https://github.com/ruckc/truss-ui/compare/v1.89.0...v1.90.0) (2026-12-29)

### Features

* **gallery:** thumbnail item actions, lightboxActions and id keys ([#433](https://github.com/ruckc/truss-ui/issues/433)) ([a7c652a](https://github.com/ruckc/truss-ui/commit/a7c652a51760e17838c923465ca30864479c215b))
* **lightbox:** per-picture actions in the bar, and a list that shrinks while open ([#433](https://github.com/ruckc/truss-ui/issues/433)) ([b4f7d7c](https://github.com/ruckc/truss-ui/commit/b4f7d7c7c7d4e7eaaaf48d69bb7f4d08b5fee086))

### Bug Fixes

* **gallery:** focus after a thumbnail delete, safe id keys, old DOM and touch targets ([#433](https://github.com/ruckc/truss-ui/issues/433)) ([f916427](https://github.com/ruckc/truss-ui/commit/f916427bc656591ce07d9eef5544887f1ec03e23))
* **lightbox:** page from plain action buttons, report and keep the clamp on close, survive unmount ([#433](https://github.com/ruckc/truss-ui/issues/433)) ([2d77194](https://github.com/ruckc/truss-ui/commit/2d77194b2358cd61c3b014661ff281a04db4ceb0))

## [1.89.0](https://github.com/ruckc/truss-ui/compare/v1.88.0...v1.89.0) (2026-12-29)

### Features

* **avatar:** referrerpolicy and crossorigin on Avatar and every avatar object ([#431](https://github.com/ruckc/truss-ui/issues/431)) ([1e63503](https://github.com/ruckc/truss-ui/commit/1e635038ce206d35dafa22614b6ae86111560cb8))
* **map:** scaleUnits picks the scale line's units or hides it ([#430](https://github.com/ruckc/truss-ui/issues/430)) ([fd4c304](https://github.com/ruckc/truss-ui/commit/fd4c304d4d7f921982574d64cd4a10ca7fb0ccb3))
* **map:** selectDrawn selects a newly drawn feature ([#432](https://github.com/ruckc/truss-ui/issues/432)) ([74ba061](https://github.com/ruckc/truss-ui/commit/74ba06106c8d7ced016c2e65db7ffead2e65faa2))

### Bug Fixes

* **avatar:** a loaded picture keeps its img when src changes ([#431](https://github.com/ruckc/truss-ui/issues/431)) ([1dc1ccf](https://github.com/ruckc/truss-ui/commit/1dc1ccf9860a142694a6e418b9dd39d8d3ba7bf2))
* **map:** selectDrawn skips a feature already selected and a Map that went ([#432](https://github.com/ruckc/truss-ui/issues/432)) ([b10ee03](https://github.com/ruckc/truss-ui/commit/b10ee0320188e42bcc9b2e9adc0adbe21c42d4d5))
* **map:** the press that finishes a draw is never a selection click ([#432](https://github.com/ruckc/truss-ui/issues/432)) ([1a569f6](https://github.com/ruckc/truss-ui/commit/1a569f6788dd9dcdf8a884f9b068fb17c44f0ce7))
* **map:** the scale line put back after scaleUnits=false sits after the attribution in the DOM ([#430](https://github.com/ruckc/truss-ui/issues/430)) ([e455e5f](https://github.com/ruckc/truss-ui/commit/e455e5f7d484eb11085057d0fa5fc74fd7e67525))

## [1.88.0](https://github.com/ruckc/truss-ui/compare/v1.87.0...v1.88.0) (2026-12-26)

### Features

* **schema-fieldset:** listSeparators and x-truss-separators for list fields ([#428](https://github.com/ruckc/truss-ui/issues/428)) ([4336436](https://github.com/ruckc/truss-ui/commit/4336436bb6ac14c648ae6e3283e934df35e747fe))

### Bug Fixes

* **schema-fieldset:** read options.listSeparators when the prop is unset, ignore an empty x-truss-separators ([#428](https://github.com/ruckc/truss-ui/issues/428)) ([2082a9e](https://github.com/ruckc/truss-ui/commit/2082a9e005455899c8df64be383c3eab7bc73016))
* **tag-input:** line breaks always split a paste, Enter always commits, suggestions stay whole ([#428](https://github.com/ruckc/truss-ui/issues/428)) ([cc4e016](https://github.com/ruckc/truss-ui/commit/cc4e01616c4f31b92a08f28e0e721c5b9a145cf7))
* **tag-input:** split pasted and committed text on the separators, not always on commas ([#428](https://github.com/ruckc/truss-ui/issues/428)) ([2b1e197](https://github.com/ruckc/truss-ui/commit/2b1e197e1b6bf360a0e0db0de9c06184805ca6ab))

## [1.87.0](https://github.com/ruckc/truss-ui/compare/v1.86.0...v1.87.0) (2026-12-26)

### Features

* **datatable:** maxHeight="viewport" fits a page-level table to the viewport ([#427](https://github.com/ruckc/truss-ui/issues/427)) ([fc19c62](https://github.com/ruckc/truss-ui/commit/fc19c62b363a6aeeb7988c4ca1af67fdf15296eb))
* **edtf:** wording of your own for historicalRangeLabel, and a minYear that clamps ([#423](https://github.com/ruckc/truss-ui/issues/423)) ([1025f42](https://github.com/ruckc/truss-ui/commit/1025f42f483850ff7f6bfd1980fa8a73d853a3d7))
* **form-dialog:** <testid>-error on the form-level error, and rows on textarea fields ([#425](https://github.com/ruckc/truss-ui/issues/425)) ([3ad71a3](https://github.com/ruckc/truss-ui/commit/3ad71a3df711b29c6967d10ce1678341e71cb5c0))
* **graph:** fit() clears the legend and the minimap, and autoFit refits on the app's changes ([#426](https://github.com/ruckc/truss-ui/issues/426)) ([4a42907](https://github.com/ruckc/truss-ui/commit/4a429078186dedd7321f423273d2f957c82194ee))
* **historical-date-input:** clampMinYear, emptyValue and setHistoricalDateDefaults ([#423](https://github.com/ruckc/truss-ui/issues/423), [#424](https://github.com/ruckc/truss-ui/issues/424)) ([ce95951](https://github.com/ruckc/truss-ui/commit/ce959518d131f353d9ea288cd6d15d9fc4b93c63))

### Bug Fixes

* **datatable:** maxHeight="viewport" in a dialog or fixed panel, after an animation or an insertion, and short on the first paint ([#427](https://github.com/ruckc/truss-ui/issues/427)) ([050bd6c](https://github.com/ruckc/truss-ui/commit/050bd6ce36011d836489669bf826fc27f8af2fa0))
* **graph:** autoFit tells the graph's own arrays from the app's, and the mount fit and fit() edge cases ([#426](https://github.com/ruckc/truss-ui/issues/426)) ([ad7935c](https://github.com/ruckc/truss-ui/commit/ad7935cd03fed53a6396c761b4c3b1660a41d282))
* **historical-date-input:** an explicit undefined prop wins over the defaults, text merges over configureLabels, no date to no date is no change ([#424](https://github.com/ruckc/truss-ui/issues/424)) ([9391122](https://github.com/ruckc/truss-ui/commit/939112267182524db0eac8aa62c0c6749c1ec530))
* **historical-date-input:** the error that appears on blur no longer moves Save from under the pointer ([#424](https://github.com/ruckc/truss-ui/issues/424)) ([d59cc21](https://github.com/ruckc/truss-ui/commit/d59cc21b8047b1bace5a3120f590e236810147bb))

## [1.86.0](https://github.com/ruckc/truss-ui/compare/v1.85.0...v1.86.0) (2026-12-26)

### Features

* **edtf:** point and spaced range labels, unknown month/day wording, more phrasings, minYear ([#418](https://github.com/ruckc/truss-ui/issues/418)) ([a7b22a7](https://github.com/ruckc/truss-ui/commit/a7b22a7e4442c0e8d76a5142c00496de9e8be927))
* **form-dialog:** richer fields: function labels, searchable select, Combobox options, content, columns and when ([#419](https://github.com/ruckc/truss-ui/issues/419)) ([aba5cc3](https://github.com/ruckc/truss-ui/commit/aba5cc3ad8706b061d33652563a67533e3e6718e))
* **graph:** the legend hides node categories, the primary node keeps its accent, and a narrow graph folds the legend ([82905d4](https://github.com/ruckc/truss-ui/commit/82905d40923698c68b4b5d5950294f63855a4e63)), closes [#420](https://github.com/ruckc/truss-ui/issues/420)
* **historical-date:** bind:valid and onvalidity, minYear, and no repeated date in the preview ([#417](https://github.com/ruckc/truss-ui/issues/417)) ([8707410](https://github.com/ruckc/truss-ui/commit/87074108d10b07d8784eaa4259a4a7e29474fcd6))

### Bug Fixes

* **datatable:** a percentage maxHeight stays on the scroller, as documented ([a492ac6](https://github.com/ruckc/truss-ui/commit/a492ac660c76a7055b0725236c82b21232259408))
* **datatable:** maxHeight caps the whole table with the pager under it, and the pager is a footer joined to the table ([7955fd4](https://github.com/ruckc/truss-ui/commit/7955fd4a5606a98aa24825fa60ee1aa8126ad1b7))
* **datatable:** the pager has its own space under the table instead of floating over the last visible rows ([a3a072b](https://github.com/ruckc/truss-ui/commit/a3a072b15ec781f1ff3079ca2f823dc266ea257c)), closes [#421](https://github.com/ruckc/truss-ui/issues/421)
* **edtf:** open ranges in historicalRangeLabel, and minYear by the year a date names ([1dd69e1](https://github.com/ruckc/truss-ui/commit/1dd69e108b6e3f798ae30245dcc75ce6f771e475)), references [#418](https://github.com/ruckc/truss-ui/issues/418)
* **form-dialog:** review of [#419](https://github.com/ruckc/truss-ui/issues/419): formText export, optional ctx.label, when typing, attrs aria-describedby, step of content, sections in columns ([e8ff997](https://github.com/ruckc/truss-ui/commit/e8ff99715a9612f20e6658774a004ea18775839a))
* **graph:** review of [#420](https://github.com/ruckc/truss-ui/issues/420): the primary node stays, a hidden edge is unselected, legendAttrs id, Escape and outside press close the folded legend ([874608b](https://github.com/ruckc/truss-ui/commit/874608bbd58e3b13af762180a934675c264c1043))
* **historical-date-input:** minYear counts a stored approximate value by the year it names ([109d12f](https://github.com/ruckc/truss-ui/commit/109d12fe9b4b0433696af4cb4d483b30e6f8cd75))
* **playback-controls:** keep the 440px wrap width in the stylesheet, not a style directive (CSP) ([ffe9d7e](https://github.com/ruckc/truss-ui/commit/ffe9d7e8a0f29887d6310cf4e4bcd9ff07857236))
* **playback-controls:** the controls wrap on a narrow container instead of overflowing a touch phone ([3304c38](https://github.com/ruckc/truss-ui/commit/3304c3801847a67a2cb3b40e3eb1d7f3f9b7e529)), closes [#422](https://github.com/ruckc/truss-ui/issues/422)
* **playback-controls:** wrap without inline-size containment, so a shrink-to-fit parent gets one row at content width ([c3d2a64](https://github.com/ruckc/truss-ui/commit/c3d2a6430d379a55b51483a59f75431c36561245))

## [1.85.0](https://github.com/ruckc/truss-ui/compare/v1.84.0...v1.85.0) (2026-12-26)

### Features

* **datatable:** server paging for remote tables (total, bindable page and pageSize, onquery) ([b090b1a](https://github.com/ruckc/truss-ui/commit/b090b1ab2abf96a940266830764d533badb0d547)), closes [#414](https://github.com/ruckc/truss-ui/issues/414)
* **form-dialog:** fields that depend on other fields (dependsOn, values in loadOptions) ([c18b730](https://github.com/ruckc/truss-ui/commit/c18b730eba418d953efb8469edd5bbdf464ccb5b)), closes [#411](https://github.com/ruckc/truss-ui/issues/411)
* **graph:** edge kinds of your own with labels and colours; coloured categories in the legend ([#409](https://github.com/ruckc/truss-ui/issues/409)) ([300bb7a](https://github.com/ruckc/truss-ui/commit/300bb7ae85c9831d48f99a11c441d28dc65cd602))
* **historical-date:** @ruckc/truss-ui/edtf, a Svelte-free reader and formatter for fuzzy historical dates ([#408](https://github.com/ruckc/truss-ui/issues/408)) ([cb96a03](https://github.com/ruckc/truss-ui/commit/cb96a03ce0e6ebbe0f772f3bed0b226b553f4803))
* **historical-date:** HistoricalDateInput, a free-text field for fuzzy historical dates stored as EDTF ([#408](https://github.com/ruckc/truss-ui/issues/408)) ([d983b40](https://github.com/ruckc/truss-ui/commit/d983b408f5d791ed5acb496dd0baf937fb9b24e1))
* **historical-date:** typed year ranges, open ranges that match their words, lifespan labels ([#408](https://github.com/ruckc/truss-ui/issues/408)) ([7832fed](https://github.com/ruckc/truss-ui/commit/7832fed7cdd421585cbcde59a8897ebb4a54d1b3))
* **icon:** text glyphs as icons, { text: '📜' }, anywhere an IconSource is accepted ([#412](https://github.com/ruckc/truss-ui/issues/412)) ([156986c](https://github.com/ruckc/truss-ui/commit/156986c30ed230b850366ba2f34605ed7bf0b8df))
* **map:** pass rest attributes to the Map's root element ([#413](https://github.com/ruckc/truss-ui/issues/413)) ([34e875b](https://github.com/ruckc/truss-ui/commit/34e875b148accee736efb93c85d9d935dea926d7))
* **rrule:** FREQ=YEARLY and BYMONTH in the rrule helpers and RRuleInput ([#407](https://github.com/ruckc/truss-ui/issues/407)) ([c309a68](https://github.com/ruckc/truss-ui/commit/c309a6811ac1f54d4cf2fbc6360a84561660f03d))
* **timeline:** title links (href per item) and a title snippet ([#415](https://github.com/ruckc/truss-ui/issues/415)) ([d26cf11](https://github.com/ruckc/truss-ui/commit/d26cf11dbe4694c43c560a8374c9e5f55a748d80))

### Bug Fixes

* **app-shell:** the brand truncates instead of overlapping center content at phone widths ([#416](https://github.com/ruckc/truss-ui/issues/416)) ([28d84bd](https://github.com/ruckc/truss-ui/commit/28d84bd59c2c913d3ff682554336dc6ee6a5f3db))
* **color:** brackets balance, calc arithmetic and an empty var() fallback pass, and DonutChart slice colours go through safeColor ([188ddce](https://github.com/ruckc/truss-ui/commit/188ddce2e0abb63c7b44501379187820d5d2e2be))
* **datatable:** a page restored from the URL survives until the server answers, and alongside restored filters ([030b3c6](https://github.com/ruckc/truss-ui/commit/030b3c612fcbbcb1eb591069c947aba4e4b20937))
* **datatable:** server-paged, only the table's own filter, sort and search changes return to page 1 ([b56d168](https://github.com/ruckc/truss-ui/commit/b56d168ffc601f3eb4418233b9b5eb77959250fd))
* **docs:** the Icon and Timeline recipes link to pages that prerender, and 1.85.0 notes on IconSource ([2c973f1](https://github.com/ruckc/truss-ui/commit/2c973f1711581cecadd9e2d999cc449d85ff8433)), references [#412](https://github.com/ruckc/truss-ui/issues/412) [#415](https://github.com/ruckc/truss-ui/issues/415)
* **form-dialog:** a slow revalidation started for an old value no longer overwrites a newer one ([1f65fe5](https://github.com/ruckc/truss-ui/commit/1f65fe57c19c4b91a52232a695a5d0cee481bcc9))
* **form-state:** removing a row drops only that rows field's pending revalidations ([cfe9999](https://github.com/ruckc/truss-ui/commit/cfe9999dc66bf043dcbec01b48958dd7e031802f))
* **graph:** a large graph mounts as fast as before the edge kinds ([8d3d160](https://github.com/ruckc/truss-ui/commit/8d3d160b172636daabc34797071f08592624f7e4))
* **graph:** colours from app data cannot restyle the page through the server-rendered stylesheet ([b9ddde4](https://github.com/ruckc/truss-ui/commit/b9ddde4d7664236362eed32434823915e11d52b3))
* **historical-date:** flag stored values that are not EDTF, hydrate without a locale, report commits only, and parser fixes ([cef4bb7](https://github.com/ruckc/truss-ui/commit/cef4bb7e66c87e190295cb93242cd2e7c022bc3b))
* **historical-date:** text over 200 characters is refused before the reader runs ([42f9aa2](https://github.com/ruckc/truss-ui/commit/42f9aa2b037ca62dabdd88ca0113de4bf5c8c1e8))
* **navbar:** end content shrinks when the bar is too narrow, and only the brand name is clipped ([af8a082](https://github.com/ruckc/truss-ui/commit/af8a082e22604f473f18cb85840c211bcb4d3606)), references [#416](https://github.com/ruckc/truss-ui/issues/416)
* **navbar:** tight mode follows content changes, and a bare-text brand is clipped ([dc97cdf](https://github.com/ruckc/truss-ui/commit/dc97cdf71e9fc24bab9a2865b0086d4c5c18513c))
* **provider-button:** a custom provider's font and metrics are checked before they reach the stylesheet ([a9317ca](https://github.com/ruckc/truss-ui/commit/a9317cac5a3aff636aa3ba972a7b5383f4c3abee))
* **rrule-input:** keep the label defaults in the API reference ([fa2daa4](https://github.com/ruckc/truss-ui/commit/fa2daa44c95388f273ba266fcd96603c65e4b5e8))
* **rrule-input:** Yearly is opt-in, and the label keys added for it are optional ([2028d80](https://github.com/ruckc/truss-ui/commit/2028d80db67f99fcdf214581742bc84d53e0a2d3))

## [1.84.0](https://github.com/ruckc/truss-ui/compare/v1.83.1...v1.84.0) (2026-12-24)

### Features

* deprecate the mask action in favour of the maskInput attachment ([8c02792](https://github.com/ruckc/truss-ui/commit/8c02792a2697ca2b1a40430c8cc0eda87c4e87eb))
* require svelte ^5.63.0 (raised from ^5.20.0) and add esm-env as a dependency ([8813b4c](https://github.com/ruckc/truss-ui/commit/8813b4cf0aec088ab2b6facd7870587812f1c390))
* require Svelte 5.63 and use its declaration tags, class objects and attachments ([d55272b](https://github.com/ruckc/truss-ui/commit/d55272baf57529cc28631ad3e78ba6480f6193cf))

### Bug Fixes

* **icon:** a malformed viewBox renders the 16-unit box instead of reaching the browser ([c37bf6d](https://github.com/ruckc/truss-ui/commit/c37bf6db81ed21f655a90dffc08d728476e810d0))

## [1.83.1](https://github.com/ruckc/truss-ui/compare/v1.83.0...v1.83.1) (2026-12-24)

### Bug Fixes

* **ol:** --trm-inset-top fits clamp on short maps, follow a late inset, cap over-tall popup pans ([#405](https://github.com/ruckc/truss-ui/issues/405)) ([d2cfcf2](https://github.com/ruckc/truss-ui/commit/d2cfcf2009f049e3ec40dd039f0e86c86286dd86))
* **ol:** popup auto-pan and fit keep clear of --trm-inset-top (Closes [#405](https://github.com/ruckc/truss-ui/issues/405)) ([316a9c7](https://github.com/ruckc/truss-ui/commit/316a9c73a4faffd4b844b3a01e15e0aee42cf378))

## [1.83.0](https://github.com/ruckc/truss-ui/compare/v1.82.2...v1.83.0) (2026-12-24)

### Features

* **ol:** --trm-inset-top moves the map's top-edge chrome below a floating bar ([653a2e5](https://github.com/ruckc/truss-ui/commit/653a2e59ac3be6bef817e5162f92a93b3ce2d2f9)), closes [#403](https://github.com/ruckc/truss-ui/issues/403)
* **theme:** --tr-chrome-clearance, how far the top chrome reaches down ([58dad59](https://github.com/ruckc/truss-ui/commit/58dad59c23cccfc2d4f2d2777ee5956df57a3317)), closes [#404](https://github.com/ruckc/truss-ui/issues/404)
* **theme:** Shell measures --tr-chrome-clearance; nested themes inherit it ([11193b3](https://github.com/ruckc/truss-ui/commit/11193b3efce15642e1d9be5760916ec887cee411)), references [#404](https://github.com/ruckc/truss-ui/issues/404)

## [1.82.2](https://github.com/ruckc/truss-ui/compare/v1.82.1...v1.82.2) (2026-12-23)

### Bug Fixes

* **markdown:** many unclosed **, ~~ or __ openers parse in linear time ([491ab4b](https://github.com/ruckc/truss-ui/commit/491ab4bb12ab7314e11363312b2794b1b650426b))

## [1.82.1](https://github.com/ruckc/truss-ui/compare/v1.82.0...v1.82.1) (2026-12-23)

### Bug Fixes

* **markdown:** headings, fences and bare URLs parse in linear time (CWE-1333) ([7e68a55](https://github.com/ruckc/truss-ui/commit/7e68a553342dadb8d58d948f7f8def10d8d51fe0))

## [1.82.0](https://github.com/ruckc/truss-ui/compare/v1.81.0...v1.82.0) (2026-12-18)

### Features

* **number-input:** 2,5 is read as two and a half, not 25; a locale prop shows its decimal separator ([985313c](https://github.com/ruckc/truss-ui/commit/985313c32c7f5c2a3a1591ae9343f512b39d53ca))

### Bug Fixes

* **forms:** an optional select that holds a value can be emptied again ([9c6cb1a](https://github.com/ruckc/truss-ui/commit/9c6cb1acce8975f02c4bdb74094fcb13c355c75d))
* **number-input:** reject mixed separators that do not group in threes; read a locale's own separators and digits ([17d7ba8](https://github.com/ruckc/truss-ui/commit/17d7ba8354cb640ab05d921c8a75ee30e700a8b5))

### Performance Improvements

* **charts:** ScatterChart points carry a short class, not the whole colour ([951b554](https://github.com/ruckc/truss-ui/commit/951b5541c7ca68674ec48d0c524038d4fa73b75f))

## [1.81.0](https://github.com/ruckc/truss-ui/compare/v1.80.0...v1.81.0) (2026-12-18)

### Features

* **app-shell:** asideCloseOnEscape and asideReturnFocus, for a docked aside that behaves like the drawer ([#386](https://github.com/ruckc/truss-ui/issues/386)) ([c258da3](https://github.com/ruckc/truss-ui/commit/c258da329641b4f22739e0ee3c2e864b2fd1a4a4))
* **app-shell:** tab-style navigation row, and a menu and center in the bar ([#380](https://github.com/ruckc/truss-ui/issues/380)) ([30dc943](https://github.com/ruckc/truss-ui/commit/30dc943ec40e7075cb7082f7f90b3089d5a90c37))
* **charts:** Histogram takes bins counted elsewhere and draws a time axis ([#390](https://github.com/ruckc/truss-ui/issues/390)) ([8c95562](https://github.com/ruckc/truss-ui/commit/8c955624e1249a8619bb0714818f1e459f901550))
* **chat:** ChatSessions ondelete, delete from the row menu after a confirmation ([#389](https://github.com/ruckc/truss-ui/issues/389)) ([0f5f9d6](https://github.com/ruckc/truss-ui/commit/0f5f9d617b895a567a658269d80362d49367e38c))
* **csp:** GeneratedStyle and cspNonce() are public: a nonced <style> from runtime data ([#394](https://github.com/ruckc/truss-ui/issues/394)) ([3685d88](https://github.com/ruckc/truss-ui/commit/3685d886ef8ec7b105f655db71f6af87a8067ba3))
* **data-table:** onrowhover and highlighted rows, to sync hover with a map or chart ([#383](https://github.com/ruckc/truss-ui/issues/383)) ([184e507](https://github.com/ruckc/truss-ui/commit/184e507f88104d15359b9b0314b15df9163c13ea))
* **map:** choose which features are on top, name categories in the legend, and style layers from data ([#379](https://github.com/ruckc/truss-ui/issues/379)) ([d179515](https://github.com/ruckc/truss-ui/commit/d17951552f0444d16673ea42e7121023e50bd4a2))
* **markdown:** allowRelative, links within your site in Markdown and the chat components ([#381](https://github.com/ruckc/truss-ui/issues/381)) ([b5383e6](https://github.com/ruckc/truss-ui/commit/b5383e61cc480a3714ab83d5430bd4eb680a9d65))
* **markdown:** MarkdownEditor, a lightweight Markdown field with a toolbar and a preview ([#393](https://github.com/ruckc/truss-ui/issues/393)) ([985c39e](https://github.com/ruckc/truss-ui/commit/985c39eb0c94b191ba820a0e3fac0ff367178779))
* **multi-select:** onchange(value) on MultiSelect and TagInput ([#384](https://github.com/ruckc/truss-ui/issues/384)) ([7872cb9](https://github.com/ruckc/truss-ui/commit/7872cb92d4a016fd6fd3e7cb3f5e1965c10b0246))
* **schema-form:** SchemaFieldset renders a schema's fields inline, JsonControl is public ([#382](https://github.com/ruckc/truss-ui/issues/382)) ([8347179](https://github.com/ruckc/truss-ui/commit/8347179d16f42784c655d330fab2165f57e1a779))

### Bug Fixes

* an Escape that cancels a drag or a cut, or leaves a table cell, no longer closes the drawer around it ([a1a5729](https://github.com/ruckc/truss-ui/commit/a1a572932a079526fdc3c0104483d790aff3fc13))
* **app-shell:** the account button's name contains the initials it shows ([#395](https://github.com/ruckc/truss-ui/issues/395)) ([7c54392](https://github.com/ruckc/truss-ui/commit/7c54392f9f70da993847a601fc2076b151c5d294))
* **button:** a long touch press on a link opens the browser's link menu, and a slow tap still clicks ([1d5c7dd](https://github.com/ruckc/truss-ui/commit/1d5c7dd96c37ed32ffbd647383faf6ee3a12cef8))
* **button:** infer the event of an inline handler when there is no href ([#398](https://github.com/ruckc/truss-ui/issues/398)) ([cae88a1](https://github.com/ruckc/truss-ui/commit/cae88a10880118f7dc4af497a043d38ed78723a4))
* **carousel:** next, previous, dots, arrow keys, swipes and autoplay work right to left ([#366](https://github.com/ruckc/truss-ui/issues/366)) ([6572c78](https://github.com/ruckc/truss-ui/commit/6572c780756212afc54e19c2801386e0abc265b0))
* **charts:** charts bring their palette, so a missing charts.css no longer draws them in black ([#388](https://github.com/ruckc/truss-ui/issues/388)) ([28f5640](https://github.com/ruckc/truss-ui/commit/28f5640f99a29386f4df9a7d9d76d89e1146e355))
* **chat:** ChatSessions' onselect is typed as its own callback, not merged with the DOM event ([#385](https://github.com/ruckc/truss-ui/issues/385)) ([a162997](https://github.com/ruckc/truss-ui/commit/a162997176fc50a83ba7b6c96567c1a51bf35e9f))
* **data-table:** a decimal typed into an editable number cell is saved as typed, not rounded ([e343127](https://github.com/ruckc/truss-ui/commit/e3431272a05e9f03aa5791d21307f8ec8a89e96c))
* **data-table:** a table whose rows expand is a treegrid ([#397](https://github.com/ruckc/truss-ui/issues/397)) ([484a9ca](https://github.com/ruckc/truss-ui/commit/484a9ca52c75fa158426c527f51306101797b819))
* **form-dialog:** Add works on a rows field that appears while the dialog is open ([b235c67](https://github.com/ruckc/truss-ui/commit/b235c678192ecf5a920e15645c2d6944ffef84cf))
* **graph:** cards that grow to fit their text no longer cover the card below ([#387](https://github.com/ruckc/truss-ui/issues/387)) ([28512f8](https://github.com/ruckc/truss-ui/commit/28512f8a59016f0cde96a326da6492f145d85594))
* **harness:** reset() restores [#stage](https://github.com/ruckc/truss-ui/issues/stage) and <html> dir, lang and attributes ([#377](https://github.com/ruckc/truss-ui/issues/377)) ([8b86613](https://github.com/ruckc/truss-ui/commit/8b8661395ddaa3b7b179214cc071ff94bb80c760))
* **image-cropper:** ImageCropper, Image and Avatar render no inline onload / onerror on the server ([#373](https://github.com/ruckc/truss-ui/issues/373)) ([03e8672](https://github.com/ruckc/truss-ui/commit/03e8672ed31d4c81cfec0dcdcdb31099f00a7bfc))
* **infinite-scroll:** announce "loaded" only once a page returned without a promise has arrived ([#369](https://github.com/ruckc/truss-ui/issues/369)) ([d801fbf](https://github.com/ruckc/truss-ui/commit/d801fbfaa61c34786b1a5b32a54807b998b8a4a0))
* **map:** a wide control in the `toolbar` snippet no longer stretches the built-in buttons ([#378](https://github.com/ruckc/truss-ui/issues/378)) ([50eaed3](https://github.com/ruckc/truss-ui/commit/50eaed3b5342c7027d22c08ab49e0a3192edd74c))
* **markdown:** no inline-code chip inside fenced code blocks ([#363](https://github.com/ruckc/truss-ui/issues/363)) ([2700e96](https://github.com/ruckc/truss-ui/commit/2700e965902e766e670c5277da5dbebc6edb6e28))
* **menu:** name an item after everything it shows, so speech input can activate it ([#396](https://github.com/ruckc/truss-ui/issues/396)) ([1b02598](https://github.com/ruckc/truss-ui/commit/1b02598905f18ffe66f6ddf7644fe0b3057e4d2b))
* **number-input:** moving through a NumberInput no longer changes a value outside min / max or between steps ([b5169d8](https://github.com/ruckc/truss-ui/commit/b5169d8db0d5a02782e4e8a2fd0ec9bda119d89c))
* **number-input:** step="any" keeps decimals, and schema numbers are no longer rounded to whole numbers ([abee923](https://github.com/ruckc/truss-ui/commit/abee923bb7e90cf19c2184e2c5350587d136b6f6))
* **pdf,code:** `vite dev` starts with truss-pdf or truss-code installed ([#391](https://github.com/ruckc/truss-ui/issues/391)) ([8e87840](https://github.com/ruckc/truss-ui/commit/8e878409c4c631d06d076b820b095b518c9ac8f0))
* **schema-form:** values the user did not touch are submitted exactly as they were ([6a2e48c](https://github.com/ruckc/truss-ui/commit/6a2e48ca4973868750bf7cde08ae451a1a58547f))
* **schema:** a property key with a dot no longer collides with a nested path in schemaToFields ([#392](https://github.com/ruckc/truss-ui/issues/392)) ([04815be](https://github.com/ruckc/truss-ui/commit/04815be94767b386c7c70b54384a662fc84f60fe))
* **tabs:** a Tabs nested in the panel of a pill, iconOnly or collapseLabelBelow Tabs keeps its own look ([#368](https://github.com/ruckc/truss-ui/issues/368)) ([ea02e51](https://github.com/ruckc/truss-ui/commit/ea02e51f759f976c39eaf4f8be43ad22bceead9a)), closes [#367](https://github.com/ruckc/truss-ui/issues/367)
* **time-picker:** time options follow touch targets and density ([#364](https://github.com/ruckc/truss-ui/issues/364)) ([5125825](https://github.com/ruckc/truss-ui/commit/512582528a1cf229aa57a20c946ae9390527e3b3))

## [1.80.0](https://github.com/ruckc/truss-ui/compare/v1.79.0...v1.80.0) (2026-12-11)

### Features

* **markdown:** Math, TeX as native MathML with Temml; opt-in $…$ and $$…$$ in Markdown ([#376](https://github.com/ruckc/truss-ui/issues/376)) ([f3d1d76](https://github.com/ruckc/truss-ui/commit/f3d1d76d2185d226a89b487c50fefc0e2eab3426)), closes [#251](https://github.com/ruckc/truss-ui/issues/251)

### Bug Fixes

* **markdown:** harden Math/TeX and Markdown math after review ([#376](https://github.com/ruckc/truss-ui/issues/376)) ([7556d53](https://github.com/ruckc/truss-ui/commit/7556d530806c05f6e659ee27a6cd39fae069e9ab))
* **markdown:** linear math blocks, scoped equation numbers, safer math autolinks ([#376](https://github.com/ruckc/truss-ui/issues/376)) ([c7e8c76](https://github.com/ruckc/truss-ui/commit/c7e8c76bc4894f3c3e1386eab46a158035088f8d))

## [1.79.0](https://github.com/ruckc/truss-ui/compare/v1.78.0...v1.79.0) (2026-12-11)

### Features

* PlaybackControls, a transport for animations and timelines, sharing MediaPlayer's slider and menu ([#375](https://github.com/ruckc/truss-ui/issues/375)) ([f93f336](https://github.com/ruckc/truss-ui/commit/f93f336f790c75d8cf64fad1e371215024b960a2))

### Bug Fixes

* **playback-controls:** CSS-only RTL from the dir attribute, primary-button hold, announcements read when spoken ([#375](https://github.com/ruckc/truss-ui/issues/375)) ([e6a36c2](https://github.com/ruckc/truss-ui/commit/e6a36c2c7b1ed440466ca8baf49b0cd618a3d6ab))
* **playback-controls:** review fixes: a group with declared shortcuts, announcements, a clock that holds for the slider; MediaPlayer slider fill now right to left in RTL ([#375](https://github.com/ruckc/truss-ui/issues/375)) ([1069c7e](https://github.com/ruckc/truss-ui/commit/1069c7e6ce8e1939c8c91ea300853853f2fb6235))

## [1.78.0](https://github.com/ruckc/truss-ui/compare/v1.77.0...v1.78.0) (2026-12-11)

### Features

* **charts:** LineChart x reference lines, a bindable cursor, and axis titles ([#374](https://github.com/ruckc/truss-ui/issues/374)) ([d345c4a](https://github.com/ruckc/truss-ui/commit/d345c4afaa21abd69ee67a334383429b26991677))

### Bug Fixes

* **charts:** fill re-measures through the figure, deferred a frame; readout slots sized from the data ([#374](https://github.com/ruckc/truss-ui/issues/374)) ([6318ff3](https://github.com/ruckc/truss-ui/commit/6318ff31623bd4ecbdcc4b5e5fceab80561d1b42))
* **charts:** LineChart cursor re-review fixes ([#374](https://github.com/ruckc/truss-ui/issues/374)) ([076ebab](https://github.com/ruckc/truss-ui/commit/076ebabbc33712d1141356e6b33b9183bc152cdd))
* **charts:** LineChart cursor review fixes ([#374](https://github.com/ruckc/truss-ui/issues/374)) ([53331cb](https://github.com/ruckc/truss-ui/commit/53331cbd2b3acb85887dd9731640bb6de8f57345))
* **charts:** LineChart readout measuring and test isolation, review round 5 ([#374](https://github.com/ruckc/truss-ui/issues/374)) ([3e8158a](https://github.com/ruckc/truss-ui/commit/3e8158a3f5165106a9e4167222d27da7d29bf375))
* **charts:** LineChart review round 4 ([#374](https://github.com/ruckc/truss-ui/issues/374)) ([d8200b9](https://github.com/ruckc/truss-ui/commit/d8200b97b59cbc8172ed765bc32835c570752246))
* **charts:** tabular advance from layout width, not cached at 0; keyword font-stretch passed through ([#374](https://github.com/ruckc/truss-ui/issues/374)) ([bfc7a61](https://github.com/ruckc/truss-ui/commit/bfc7a619c2c773f9c033c9bf6731aeb4345e88f6))

## [1.77.0](https://github.com/ruckc/truss-ui/compare/v1.76.0...v1.77.0) (2026-12-11)

### Features

* **image-cropper:** redact regions with filled rectangles burned into the export ([#372](https://github.com/ruckc/truss-ui/issues/372)) ([57b64c1](https://github.com/ruckc/truss-ui/commit/57b64c15d54bd1d2d3405ca83ceebad3444f5a56))

### Bug Fixes

* **image-cropper:** redaction follow-ups ([#372](https://github.com/ruckc/truss-ui/issues/372)) ([a25dbf4](https://github.com/ruckc/truss-ui/commit/a25dbf42a8d1db7e2688f4a75f6e993e7214a476))
* **image-cropper:** redaction review fixes ([#372](https://github.com/ruckc/truss-ui/issues/372)) ([be8b40c](https://github.com/ruckc/truss-ui/commit/be8b40c027382e0713402cb4e0f47cbe870a4869))
* **pdf:** ReviewPanel no longer calls onnavigate after it is destroyed ([59a1970](https://github.com/ruckc/truss-ui/commit/59a1970fa0f0e0f4b53467c01a9819ebcfb920a0)), closes [#372](https://github.com/ruckc/truss-ui/issues/372)
* **pdf:** ReviewPanel reports only the latest navigation, and outlives nothing after destroy ([ee030d6](https://github.com/ruckc/truss-ui/commit/ee030d6548ecab3d2371df4547a8c9072a3fb0dc))

## [1.76.0](https://github.com/ruckc/truss-ui/compare/v1.75.1...v1.76.0) (2026-12-11)

### Features

* **select:** popoverWidth, popoverMinWidth, popoverMaxWidth and wrapLabels for Select, TreeSelect and MultiSelect ([#371](https://github.com/ruckc/truss-ui/issues/371)) ([20c243f](https://github.com/ruckc/truss-ui/commit/20c243f2dad5143dd4469f2dac91802220245d1b))

## [1.75.1](https://github.com/ruckc/truss-ui/compare/v1.75.0...v1.75.1) (2026-12-11)

### Bug Fixes

* **tabs:** the document variant's selected tab no longer takes the theme's pill colours ([#367](https://github.com/ruckc/truss-ui/issues/367)) ([97cdeaa](https://github.com/ruckc/truss-ui/commit/97cdeaa285c5838a3ddc95c4417fc36228ae979f))

## [1.75.0](https://github.com/ruckc/truss-ui/compare/v1.74.0...v1.75.0) (2026-12-10)

### Features

* **shell:** asideMaximized; AppShell forwards aside props; panel mode drops .as-panel ([#360](https://github.com/ruckc/truss-ui/issues/360)) ([6fbe12e](https://github.com/ruckc/truss-ui/commit/6fbe12e49f35ad4f829b2fca9da40099ffccbd7f)), closes [#358](https://github.com/ruckc/truss-ui/issues/358)

### Bug Fixes

* **shell:** in RTL, ArrowRight widens the aside and its grip sits on the inline-start edge ([be8e93d](https://github.com/ruckc/truss-ui/commit/be8e93df82996a3a43e908cc42fbc6eb7f4224e6))

## [1.74.0](https://github.com/ruckc/truss-ui/compare/v1.73.1...v1.74.0) (2026-12-10)

### Features

* **chat:** ProposalCard for agent-proposed actions ([#361](https://github.com/ruckc/truss-ui/issues/361)) ([90c70b3](https://github.com/ruckc/truss-ui/commit/90c70b3447378537d4b7ef73d6ec354bbec9133b))
* **popover:** fitContent sizes the popup to its content ([#359](https://github.com/ruckc/truss-ui/issues/359)) ([534962f](https://github.com/ruckc/truss-ui/commit/534962f6deb24f37cdeb1b17ad8b0599183e3d28))

### Bug Fixes

* **carousel:** a slide move the carousel makes itself never sets `index` before it arrives ([7291c97](https://github.com/ruckc/truss-ui/commit/7291c976791bcecdd9452fbfbe720a3093fe74ba))
* **carousel:** follow a settled scroll on scrollend, not after a 90 ms pause in scroll events ([1643b13](https://github.com/ruckc/truss-ui/commit/1643b1345598d3403c649a7c1dabc7fe3dfc022c))
* **carousel:** track the carousel's own move as a slide, and don't treat a plain press as a swipe ([d7b2544](https://github.com/ruckc/truss-ui/commit/d7b25441439e1769d7390adaab4c165c96e7c5be))
* **code:** a second useMonaco() no longer registers the SQLite language twice ([cf430fe](https://github.com/ruckc/truss-ui/commit/cf430fe5bb7205caaf7b818aaf64a44c1d48b4f0))
* **docs:** docs prose styles no longer reach live examples ([#359](https://github.com/ruckc/truss-ui/issues/359)) ([5a7d619](https://github.com/ruckc/truss-ui/commit/5a7d61974072a4dec705b21e07c08cc4fdd0aa1e))
* **docs:** playgrounds open in English ([#359](https://github.com/ruckc/truss-ui/issues/359)) ([9b6d4ad](https://github.com/ruckc/truss-ui/commit/9b6d4ad80325bdce53fb711a7610e35b92d46d7c))
* **hovercard:** a touch leaving the lifted card does not close it; test the lifted card at the default closeDelay ([bdd8cfc](https://github.com/ruckc/truss-ui/commit/bdd8cfc143f8667e90f9c76ccb6fcc1d85f46536))
* **hovercard:** keep the card open while the pointer or focus is on it when a host lifts it out of the wrapper ([d9aa4b2](https://github.com/ruckc/truss-ui/commit/d9aa4b298fa953ca70dd70cc3c8535764f45b677))
* **popover:** align start/end follow the text direction in RTL ([#359](https://github.com/ruckc/truss-ui/issues/359)) ([98d0059](https://github.com/ruckc/truss-ui/commit/98d0059bad34668caa283d4d301aeb3ce824a5ff))
* **rrule-input:** Daily uses a TimePicker; multi-hour Daily rules load as Custom rule; atHours/minute labels deprecated ([#359](https://github.com/ruckc/truss-ui/issues/359)) ([2034535](https://github.com/ruckc/truss-ui/commit/20345355b35744891b69e94700cb7005ef993774))
* **shell:** restore main's scroll on navigation via shellNavigated ([#358](https://github.com/ruckc/truss-ui/issues/358)) ([1fcdd12](https://github.com/ruckc/truss-ui/commit/1fcdd122e4c024f2d52696a3eb80b4dfdbdac378)), closes [#hash](https://github.com/ruckc/truss-ui/issues/hash) [#hash](https://github.com/ruckc/truss-ui/issues/hash) [#hash](https://github.com/ruckc/truss-ui/issues/hash) [#hash](https://github.com/ruckc/truss-ui/issues/hash) [#hash](https://github.com/ruckc/truss-ui/issues/hash)
* **time-picker:** the time popup sizes to its content ([#359](https://github.com/ruckc/truss-ui/issues/359)) ([09ed558](https://github.com/ruckc/truss-ui/commit/09ed558ae94d6d4c3fde96aa5dafd99bcf307fa4))

## [1.73.1](https://github.com/ruckc/truss-ui/compare/v1.73.0...v1.73.1) (2026-12-09)

### Bug Fixes

* **release:** publish to npm without provenance from self-hosted runners ([c9462ed](https://github.com/ruckc/truss-ui/commit/c9462ed7d33d6c45479737d78bb9445fcc735f12)), closes [#357](https://github.com/ruckc/truss-ui/issues/357)

## [1.73.0](https://github.com/ruckc/truss-ui/compare/v1.72.1...v1.73.0) (2026-12-09)

### Features

* RRuleInput, an RFC 5545 recurrence picker, and a Svelte-free rrule helper ([#357](https://github.com/ruckc/truss-ui/issues/357)) ([125d208](https://github.com/ruckc/truss-ui/commit/125d208bda77732be21a7eec88c3ba2cf149fd8c))

### Bug Fixes

* rrule review findings ([#357](https://github.com/ruckc/truss-ui/issues/357)) ([8265927](https://github.com/ruckc/truss-ui/commit/82659273fa6b47f952f06d0406014b333cd41ec9))

## [1.72.1](https://github.com/ruckc/truss-ui/compare/v1.72.0...v1.72.1) (2026-12-04)

### Bug Fixes

* **charts:** hour-only en-US tick labels and 2-digit hours in 24-hour locales (closes [#354](https://github.com/ruckc/truss-ui/issues/354)) ([6c63fbb](https://github.com/ruckc/truss-ui/commit/6c63fbb9eb3542291de1a24b55469f4320b75cb4))
* **peek:** Escape restores focus only to a rendered, focusable rail item, falling back to the row's link (closes [#353](https://github.com/ruckc/truss-ui/issues/353)) ([f707b21](https://github.com/ruckc/truss-ui/commit/f707b2195f8958ce5b57b64ab7d882e8a5bef051))

## [1.72.0](https://github.com/ruckc/truss-ui/compare/v1.71.0...v1.72.0) (2026-12-04)

### Features

* **charts:** x-axis labels are thinned to fit (time, category and numeric axes), recomputed on resize (closes [#351](https://github.com/ruckc/truss-ui/issues/351)) ([b7413a5](https://github.com/ruckc/truss-ui/commit/b7413a59c5e791edbcefd37ead20f84c9c498386))

### Bug Fixes

* **peek:** the overlay opens at the rail's scroll, Escape closes only the topmost layer inside it, and a drag doesn't reopen it (closes [#352](https://github.com/ruckc/truss-ui/issues/352)) ([b9f7957](https://github.com/ruckc/truss-ui/commit/b9f7957b5a44da9d9097befb0db45d59aed3cc9b))

## [1.71.0](https://github.com/ruckc/truss-ui/compare/v1.70.0...v1.71.0) (2026-12-04)

### Features

* **app-shell:** navToggle="always" also collapses the docked sidebar from the start of the bar (closes [#349](https://github.com/ruckc/truss-ui/issues/349)) ([06b8ba9](https://github.com/ruckc/truss-ui/commit/06b8ba9b70d1761530f4f89b0dc636214b992073))

### Bug Fixes

* **checkbox:** a hovered checked box keeps its primary fill, so the tick stays legible (it turned grey: 1.1:1 in dark, 1.2:1 in light) ([616dd6c](https://github.com/ruckc/truss-ui/commit/616dd6c653d65c704668588de7dd98403369c556))
* **sidebar:** item icons keep their position across collapsed, expanded and peek states (closes [#350](https://github.com/ruckc/truss-ui/issues/350)) ([a0dce6a](https://github.com/ruckc/truss-ui/commit/a0dce6ac0f58a639b981b1494fade37705ef7fd9))

## [1.70.0](https://github.com/ruckc/truss-ui/compare/v1.69.0...v1.70.0) (2026-12-04)

### Features

* **shell, sidebar:** opt-in peekOnHover shows a collapsed sidebar as an overlay without reflowing main (closes [#347](https://github.com/ruckc/truss-ui/issues/347)) ([82f7a32](https://github.com/ruckc/truss-ui/commit/82f7a3205ada01f9469a92eefd205ef71454a219))

### Bug Fixes

* **popover:** top-layer surfaces reset inherited text styles (white-space, alignment, case, spacing) from their anchor (closes [#348](https://github.com/ruckc/truss-ui/issues/348)) ([834af6b](https://github.com/ruckc/truss-ui/commit/834af6bbb52165d8db4ec89fff063ca99e461e25))

## [1.69.0](https://github.com/ruckc/truss-ui/compare/v1.68.1...v1.69.0) (2026-12-04)

### Features

* **app-shell:** opt-in navToggle, a start-side hamburger for the drawer sidebar, and a start slot (closes [#346](https://github.com/ruckc/truss-ui/issues/346)) ([f30452b](https://github.com/ruckc/truss-ui/commit/f30452b416d5497efcc0a3010935b02b5b3fa908))

## [1.68.1](https://github.com/ruckc/truss-ui/compare/v1.68.0...v1.68.1) (2026-12-03)

### Bug Fixes

* **bottom-sheet:** a flick goes one snap further however fast it is (the velocity nudge is bounded to the next snap) ([a0f5425](https://github.com/ruckc/truss-ui/commit/a0f54254f95b6f16da1977e6b42c1941aceff673))
* **bottom-sheet:** read the release position once (no second unreachable null branch) ([d005582](https://github.com/ruckc/truss-ui/commit/d005582464889fe9bc0c0b95e4e66a0bae899c4c))
* **release:** publish @ruckc/truss-pdf, non-fatal until its first OIDC publish validates the trusted publisher ([1918008](https://github.com/ruckc/truss-ui/commit/1918008ed7d13899ae7935b7c051ffe1726e30c4))

## [1.68.0](https://github.com/ruckc/truss-ui/compare/v1.67.0...v1.68.0) (2026-12-03)

### Features

* **pdf:** ReviewPanel and PdfReview, next/previous review with host actions, confirmation and auto-advance (closes [#345](https://github.com/ruckc/truss-ui/issues/345)) ([1dd9a87](https://github.com/ruckc/truss-ui/commit/1dd9a87d5408235667eebb38ceb297103d0555fd))

## [1.67.0](https://github.com/ruckc/truss-ui/compare/v1.66.0...v1.67.0) (2026-12-03)

### Features

* **pdf:** @ruckc/truss-pdf, a hardened pdf.js viewer with paging, jump-to and annotations (part of [#345](https://github.com/ruckc/truss-ui/issues/345)) ([828c869](https://github.com/ruckc/truss-ui/commit/828c869a4cef768278d01fc82e6bc5b8a5d7bace))

## [1.66.0](https://github.com/ruckc/truss-ui/compare/v1.65.1...v1.66.0) (2026-12-03)

### Features

* **log-view:** LogView, a compact log viewer with error highlighting, ANSI, tail and virtualization; markdown log fences (closes [#298](https://github.com/ruckc/truss-ui/issues/298)) ([941875f](https://github.com/ruckc/truss-ui/commit/941875f1b74a3c62540cf378e89af985e6d6e553))

### Bug Fixes

* **deps:** support svelte 5.60 and monaco-editor 0.58 (supersedes [#344](https://github.com/ruckc/truss-ui/issues/344)) ([657f0be](https://github.com/ruckc/truss-ui/commit/657f0bef9c2351fdcd16cbb6d26b4c27fee0f73a))
* **markdown:** console fences stay shell-highlighted code blocks; log and output render LogView ([f89545e](https://github.com/ruckc/truss-ui/commit/f89545e649f50a647520912550ea709cb0908fb4))
* **navbar:** nav items yield to the actions instead of running into them (closes [#297](https://github.com/ruckc/truss-ui/issues/297)) ([a5e28fe](https://github.com/ruckc/truss-ui/commit/a5e28fed2ab0b8ac6b4b5c792945a25df31b963d))

## [1.65.1](https://github.com/ruckc/truss-ui/compare/v1.65.0...v1.65.1) (2026-12-03)

### Bug Fixes

* **app-shell:** installPrompt accepts createPwa() as is (install may return anything) (closes [#343](https://github.com/ruckc/truss-ui/issues/343)) ([b960bea](https://github.com/ruckc/truss-ui/commit/b960beae1ca3fa966dca1c75093ff8514ba38ffa))

## [1.65.0](https://github.com/ruckc/truss-ui/compare/v1.64.4...v1.65.0) (2026-12-03)

### Features

* **app-shell:** AppShell, the signed-in app frame on Shell with brand, account menu, sign in/out, install and actions (closes [#342](https://github.com/ruckc/truss-ui/issues/342)) ([429e389](https://github.com/ruckc/truss-ui/commit/429e389ec910e945008f07f3a3af151a965fa976))
* **pwa:** createPwa store for install, online state and update prompts ([3f281f8](https://github.com/ruckc/truss-ui/commit/3f281f82feb908e6f34eab70baba5305a37788f5))

## [1.64.4](https://github.com/ruckc/truss-ui/compare/v1.64.3...v1.64.4) (2026-12-02)

### Bug Fixes

* **csp:** build SsrStyle rules on both sides (rendered on the server only), and cover GeneratedStyle in the browser ([9e577a3](https://github.com/ruckc/truss-ui/commit/9e577a3cba933bcef181b9621e39df88bfd4a0d7)), closes [#341](https://github.com/ruckc/truss-ui/issues/341)

### Performance Improvements

* **csp:** render SsrStyle rules on the server only and look up the CSP meta tag in <head> (closes [#341](https://github.com/ruckc/truss-ui/issues/341)) ([5c52562](https://github.com/ruckc/truss-ui/commit/5c52562c3e9907c65e2495c8da14e84b6bee5f7d))

## [1.64.3](https://github.com/ruckc/truss-ui/compare/v1.64.2...v1.64.3) (2026-12-01)

### Bug Fixes

* **map:** a resize during an edit or draw gesture keeps the coordinate under the pointer, so the dragged feature stays under it (closes [#339](https://github.com/ruckc/truss-ui/issues/339)) ([8d06966](https://github.com/ruckc/truss-ui/commit/8d06966514f50874c8c9540213ff752e6586b356))
* **multiselect, tag-input:** disabled chips stay readable (4.5:1) and are exposed as disabled (closes [#340](https://github.com/ruckc/truss-ui/issues/340)) ([d45a030](https://github.com/ruckc/truss-ui/commit/d45a030192618d33408ea9633f62be58bda43ac1))

## [1.64.2](https://github.com/ruckc/truss-ui/compare/v1.64.1...v1.64.2) (2026-12-01)

### Bug Fixes

* **types:** export LoadPage, LoadResult and OptionsLoader for typing paged loaders (closes [#338](https://github.com/ruckc/truss-ui/issues/338)) ([d4eaf78](https://github.com/ruckc/truss-ui/commit/d4eaf7872b1e967a4842b43f342356175b1e7d1b))

## [1.64.1](https://github.com/ruckc/truss-ui/compare/v1.64.0...v1.64.1) (2026-12-01)

### Bug Fixes

* **map:** openPopup's auto-pan waits for the release of a press that selects and drags an editable feature (closes [#337](https://github.com/ruckc/truss-ui/issues/337)) ([addd90a](https://github.com/ruckc/truss-ui/commit/addd90a6eb63d05aa5619becc1c92e299e714050))

## [1.64.0](https://github.com/ruckc/truss-ui/compare/v1.63.1...v1.64.0) (2026-12-01)

### Features

* **combobox, multiselect:** a match count and listMaxHeight, with scroll fades (closes [#332](https://github.com/ruckc/truss-ui/issues/332)) ([92cd91a](https://github.com/ruckc/truss-ui/commit/92cd91a024de3860e44b711a2e147721c218b36e))
* **combobox, multiselect:** paged loadOptions with auto-loading, retry and resolveLabels (closes [#333](https://github.com/ruckc/truss-ui/issues/333)) ([b21b3b3](https://github.com/ruckc/truss-ui/commit/b21b3b395a7edbae38220a1556f4ca28eeea962d))
* **split-pane:** only shows a single pane at full size and keeps the other mounted (closes [#334](https://github.com/ruckc/truss-ui/issues/334)) ([e7d0825](https://github.com/ruckc/truss-ui/commit/e7d08254d8f1fbc4046602617b2b1630182a4eaa))

### Bug Fixes

* **map:** a press on an unselected editable feature selects it at once, so tap-then-drag moves it (closes [#335](https://github.com/ruckc/truss-ui/issues/335)) ([eba7e9f](https://github.com/ruckc/truss-ui/commit/eba7e9f3b3475fe9cc7f3b09b1ca4391ca1dd873))
* **option-list:** hovering a row no longer scrolls a virtualized list back to it ([81adc1c](https://github.com/ruckc/truss-ui/commit/81adc1c880c0dfb57d4bcb6057795f80fb7e5c3d))

## [1.63.1](https://github.com/ruckc/truss-ui/compare/v1.63.0...v1.63.1) (2026-12-01)

### Bug Fixes

* **datatable:** Column.hidden applies to columns that appear later; persist stores per-column user choices (closes [#329](https://github.com/ruckc/truss-ui/issues/329)) ([3791291](https://github.com/ruckc/truss-ui/commit/379129101bb3097b84e3a676d8962cfdb3d9fa03))
* **map:** editSelected defers a mid-drag data replacement and rebinds editing to the new feature (closes [#330](https://github.com/ruckc/truss-ui/issues/330)) ([8bd7dfa](https://github.com/ruckc/truss-ui/commit/8bd7dfa2a36e7ea6a92bafee177c9f012c820612))
* **map:** no selection auto-pan between a press and an edit drag; the popup clears the marker (closes [#331](https://github.com/ruckc/truss-ui/issues/331)) ([d7ad215](https://github.com/ruckc/truss-ui/commit/d7ad215cd64d0ccc2213ab97b7229cada6711884))

## [1.63.0](https://github.com/ruckc/truss-ui/compare/v1.62.0...v1.63.0) (2026-12-01)

### Features

* **map:** compact attribution, a one-line strip that expands on hover, focus or tap (closes [#328](https://github.com/ruckc/truss-ui/issues/328)) ([98dd41b](https://github.com/ruckc/truss-ui/commit/98dd41b6fe58474523628f3d3694634fa0c734e8))
* **map:** crossOrigin on tile sources, anonymous for the Esri presets (closes [#327](https://github.com/ruckc/truss-ui/issues/327)) ([b0ec67d](https://github.com/ruckc/truss-ui/commit/b0ec67ddd60f40546d4b7018d1ce0f362d616a58))

### Bug Fixes

* **grid-layout:** the pointer is captured only once a drag moves, and only the handle shows the grab cursor (closes [#326](https://github.com/ruckc/truss-ui/issues/326)) ([fe82a30](https://github.com/ruckc/truss-ui/commit/fe82a30d728c945db6e418de4d49552ba40f3928))

## [1.62.0](https://github.com/ruckc/truss-ui/compare/v1.61.2...v1.62.0) (2026-12-01)

### Features

* **datatable:** an app-set selected row scrolls into view; scrollToRow(key) (closes [#323](https://github.com/ruckc/truss-ui/issues/323)) ([8196cdb](https://github.com/ruckc/truss-ui/commit/8196cdb698ba757bce2e27015522644ca254a99f))
* **datatable:** column visibility as API: Column.hidden, bind:hiddenColumns, persisted with the widths (closes [#320](https://github.com/ruckc/truss-ui/issues/320)) ([3d753a2](https://github.com/ruckc/truss-ui/commit/3d753a269caddca2ec3f10d43b71ca330b64b084))
* **datatable:** headerMenu(column) appends app entries to the column heading menu (closes [#321](https://github.com/ruckc/truss-ui/issues/321)) ([3b4600c](https://github.com/ruckc/truss-ui/commit/3b4600c5cbf12c7f07b6bf895cbe451e45519313))
* **datatable:** onfocusrow fires on every change of the focused row, once per change (closes [#322](https://github.com/ruckc/truss-ui/issues/322)) ([807f033](https://github.com/ruckc/truss-ui/commit/807f0339fddc434f4aad982a054a90850cf57b8d))
* **datatable:** quick search across the visible columns (search prop, searchable toolbar field) (closes [#324](https://github.com/ruckc/truss-ui/issues/324)) ([d072e9d](https://github.com/ruckc/truss-ui/commit/d072e9de2467bf2e6df9357cdafe7c4237b23c0e)), closes [#323](https://github.com/ruckc/truss-ui/issues/323)
* **map:** editSelected, direct editing of the selected feature with vertex and midpoint handles (closes [#316](https://github.com/ruckc/truss-ui/issues/316)) ([4011bea](https://github.com/ruckc/truss-ui/commit/4011bea9cfa8aaafed1dd841df6cf2c678ab9586))
* **map:** openPopup focus option keeps focus where it is (closes [#325](https://github.com/ruckc/truss-ui/issues/325)) ([e60b667](https://github.com/ruckc/truss-ui/commit/e60b667a8833f8af1108c5464c68a31cca8dd6de))
* **split-pane:** persist saves collapsed; collapsedSize keeps a visible bar with the expand control (closes [#318](https://github.com/ruckc/truss-ui/issues/318), closes [#319](https://github.com/ruckc/truss-ui/issues/319)) ([8423423](https://github.com/ruckc/truss-ui/commit/84234230a359726ffabb525ac296d9e700756015))

## [1.61.2](https://github.com/ruckc/truss-ui/compare/v1.61.1...v1.61.2) (2026-11-30)

### Bug Fixes

* **grid-layout:** pitch canvas keeps free columns to the right and auto-scrolls sideways while dragging or resizing (closes [#315](https://github.com/ruckc/truss-ui/issues/315)) ([29d29a2](https://github.com/ruckc/truss-ui/commit/29d29a26b3868f229904ae689167f5472abe21bd))
* **menu:** a named link target counts as a new tab for the icon and hint; rel stays _blank-only (closes [#317](https://github.com/ruckc/truss-ui/issues/317)) ([f39e19a](https://github.com/ruckc/truss-ui/commit/f39e19a6d35ecf466c86d279997a4aa50c5ebeec))

## [1.61.1](https://github.com/ruckc/truss-ui/compare/v1.61.0...v1.61.1) (2026-11-30)

### Bug Fixes

* **grid-layout:** a control inside the handle keeps its press and never starts a drag (closes [#314](https://github.com/ruckc/truss-ui/issues/314)) ([246ecac](https://github.com/ruckc/truss-ui/commit/246ecacf561c321cf4354c63350d7f2b4d6aee81))
* **map:** the wheel zooms without a click first; wheelZoom always|focus|modifier (closes [#313](https://github.com/ruckc/truss-ui/issues/313)) ([237e858](https://github.com/ruckc/truss-ui/commit/237e858214d25c1f7dc54eee7f2385feb7e27e43))

## [1.61.0](https://github.com/ruckc/truss-ui/compare/v1.60.0...v1.61.0) (2026-11-30)

### Features

* **grid-layout:** pitch mode, a fixed-cell canvas with free placement, no clamping and keyboard steps (closes [#312](https://github.com/ruckc/truss-ui/issues/312)) ([5db4ff3](https://github.com/ruckc/truss-ui/commit/5db4ff3bbd36203ecfa4af869880ebec79356d34))

## [1.60.0](https://github.com/ruckc/truss-ui/compare/v1.59.2...v1.60.0) (2026-11-30)

### Features

* **multiselect:** keepQuery keeps the filter text and open list while picking several (closes [#310](https://github.com/ruckc/truss-ui/issues/310)) ([bd796c6](https://github.com/ruckc/truss-ui/commit/bd796c661022d7edf76e4ac9c71d33f693b29bd4))

## [1.59.2](https://github.com/ruckc/truss-ui/compare/v1.59.1...v1.59.2) (2026-11-29)

### Bug Fixes

* **menu:** submenus flip and clamp to stay inside the viewport (closes [#309](https://github.com/ruckc/truss-ui/issues/309)) ([04c8254](https://github.com/ruckc/truss-ui/commit/04c8254b59c60304de6325150e0dea21eaf1b2c3))

## [1.59.1](https://github.com/ruckc/truss-ui/compare/v1.59.0...v1.59.1) (2026-11-29)

### Bug Fixes

* **i18n:** provider credits are named *_CREDIT and skipped by the scanner, so the i18n baseline stays empty ([#308](https://github.com/ruckc/truss-ui/issues/308)) ([a568711](https://github.com/ruckc/truss-ui/commit/a568711d4bfc3c9013cd0b88db2d7ed9e8af260d))

## [1.59.0](https://github.com/ruckc/truss-ui/compare/v1.58.0...v1.59.0) (2026-11-29)

### Features

* **map:** featurePopup={false}, popup: false per layer, popupAutoPan, and lonLat in onselect (closes [#305](https://github.com/ruckc/truss-ui/issues/305)) ([0ca0421](https://github.com/ruckc/truss-ui/commit/0ca04219ec81ebccab4e5773b9fa68ffac4d08b9))

### Bug Fixes

* **context-menu:** children is optional; with none no trigger wrapper or listeners render and open(x, y, target?) is the only way in (closes [#307](https://github.com/ruckc/truss-ui/issues/307)) ([badcaca](https://github.com/ruckc/truss-ui/commit/badcaca0a7394edfcb222cce4e9fec44899f28f5))
* **map:** popup maxWidth and --trm-popup-max-width; drawMode switches no longer drop input (closes [#306](https://github.com/ruckc/truss-ui/issues/306)) ([07123c5](https://github.com/ruckc/truss-ui/commit/07123c5be532807f4ccd90e1de0ecc44f67d8448))
* **map:** stacked basemap credits are separate attribution items, shared fragments shown once (closes [#308](https://github.com/ruckc/truss-ui/issues/308)) ([96313a2](https://github.com/ruckc/truss-ui/commit/96313a25bf781123733de7267ea21b8d6bdc4e38))

## [1.58.0](https://github.com/ruckc/truss-ui/compare/v1.57.0...v1.58.0) (2026-11-29)

### Features

* **map:** layers, basemap stacks and switcher, themed basemaps, complete simplestyle (closes [#302](https://github.com/ruckc/truss-ui/issues/302)) ([b1e3291](https://github.com/ruckc/truss-ui/commit/b1e3291de985904f92871c15198dd4c8941957c8)), closes [#300](https://github.com/ruckc/truss-ui/issues/300)

## [1.57.0](https://github.com/ruckc/truss-ui/compare/v1.56.0...v1.57.0) (2026-11-29)

### Features

* **context-menu:** touch long-press, imperative open(x, y) / close(), onopen entries and viewport-safe submenus ([#304](https://github.com/ruckc/truss-ui/issues/304)) ([b35bfc4](https://github.com/ruckc/truss-ui/commit/b35bfc488cecfc4bd8acdb60edba7907807357cf)), closes [#10](https://github.com/ruckc/truss-ui/issues/10)
* **map:** openPopup/closePopup, drawMode with editLayer, a locate control and oncontextmenu (closes [#303](https://github.com/ruckc/truss-ui/issues/303)) ([ef532a0](https://github.com/ruckc/truss-ui/commit/ef532a07d2dd17e283147a9008e6d218f5ff54ce))
* **menu:** MenuItem target and rel on link items, in Menu, MenuButton, ContextMenu and SplitButton ([#304](https://github.com/ruckc/truss-ui/issues/304)) ([1968ceb](https://github.com/ruckc/truss-ui/commit/1968cebe816eb5625d5856837ac5e998c4408ae7)), closes [#11](https://github.com/ruckc/truss-ui/issues/11)
* **responsive-panel:** ResponsivePanel, a side panel that is a draggable bottom sheet on narrow screens (closes [#304](https://github.com/ruckc/truss-ui/issues/304)) ([3038cb5](https://github.com/ruckc/truss-ui/commit/3038cb582eab4608a19311901ec06b1a8e92eaad)), closes [#if](https://github.com/ruckc/truss-ui/issues/if) [#15](https://github.com/ruckc/truss-ui/issues/15)

### Bug Fixes

* **release:** add-ons require at least the core of their own release, not just the same major ([ad036c3](https://github.com/ruckc/truss-ui/commit/ad036c3506a0bd0dd542d2d97e5d558dcd278f53))

## [1.56.0](https://github.com/ruckc/truss-ui/compare/v1.55.1...v1.56.0) (2026-11-29)

### Features

* **map:** controls, fitTarget/onfit, responsive attribution, variant="bare" and initialView (closes [#301](https://github.com/ruckc/truss-ui/issues/301)) ([8e35a58](https://github.com/ruckc/truss-ui/commit/8e35a58f578898bcbaf528fc06282698ffa660eb))

### Bug Fixes

* **map:** hit-test only the map's own layers and trussInteractive ones, add select(), keep the attribution's tokens over ol.css (closes [#300](https://github.com/ruckc/truss-ui/issues/300)) ([55c9e1f](https://github.com/ruckc/truss-ui/commit/55c9e1ff9937911328a7e69b9e88eaddb357e45c))

## [1.55.1](https://github.com/ruckc/truss-ui/compare/v1.55.0...v1.55.1) (2026-11-28)

### Bug Fixes

* **code:** convert Monaco's view-overlay markup under a strict style-src (closes [#296](https://github.com/ruckc/truss-ui/issues/296)) ([182d8ce](https://github.com/ruckc/truss-ui/commit/182d8ce393d689d9514d7dd8b5613dcb593c0dcd))
* **code:** the Monaco overlay svg exception is capped below 100px tall, so it can cover a line-height strip but never the page ([#296](https://github.com/ruckc/truss-ui/issues/296)) ([aef0b27](https://github.com/ruckc/truss-ui/commit/aef0b27c4895033e2872694e6c2e8111824f3617))
* **themes:** small UI text uses the UI face and never negative tracking (closes [#295](https://github.com/ruckc/truss-ui/issues/295)) ([a7459f3](https://github.com/ruckc/truss-ui/commit/a7459f3c9317caff007c84acc18be2a030177e51))

## [1.55.0](https://github.com/ruckc/truss-ui/compare/v1.54.1...v1.55.0) (2026-11-28)

### Features

* **themes:** inverse toast and staggered entry hooks, used by Expressive ([#294](https://github.com/ruckc/truss-ui/issues/294)) ([0e5891e](https://github.com/ruckc/truss-ui/commit/0e5891ef8771db7434650326e16c005548b673e2))

## [1.54.1](https://github.com/ruckc/truss-ui/compare/v1.54.0...v1.54.1) (2026-11-28)

### Bug Fixes

* **a11y:** compact density meets WCAG 2.5.8 target size in 8 components (closes [#292](https://github.com/ruckc/truss-ui/issues/292)) ([50c7342](https://github.com/ruckc/truss-ui/commit/50c73428a2e3807aee6a4518c0ca7891bbb31d1d))
* **datatable:** fill spans the content box inside a theme's inset and the toolbar wraps, so no theme overflows the page (closes [#293](https://github.com/ruckc/truss-ui/issues/293)) ([f7c8157](https://github.com/ruckc/truss-ui/commit/f7c81572d96ba48f75ff0f10450475bbd167bc60))

## [1.54.0](https://github.com/ruckc/truss-ui/compare/v1.53.0...v1.54.0) (2026-11-28)

### Features

* **themes:** Architectural chart palette, ink axes, square bars and inverted segment; Expressive legend pills; drop the hex blocks ([#291](https://github.com/ruckc/truss-ui/issues/291)) ([b8127b8](https://github.com/ruckc/truss-ui/commit/b8127b8ded85838fc32fdfcf57e4c720ab7709ab))
* **themes:** field, header, menu, toast, button, tab-track, table-inset and load-orchestration hooks ([#291](https://github.com/ruckc/truss-ui/issues/291)) ([cea6596](https://github.com/ruckc/truss-ui/commit/cea65968148abfbb6f70c7e70be6a8aa9971bb99))

### Bug Fixes

* **datatable:** the inset padding read skips a table that is being torn down ([#291](https://github.com/ruckc/truss-ui/issues/291)) ([df6ea41](https://github.com/ruckc/truss-ui/commit/df6ea412bbd32e02f8b9e4e3d457937b84e5df19))
* **graph:** custom-node fixtures paint with tokens, so dark mode passes axe (closes [#289](https://github.com/ruckc/truss-ui/issues/289)) ([e6fbb62](https://github.com/ruckc/truss-ui/commit/e6fbb624f6474b502e91369f99db4d53e16f5878))
* **navbar:** only the brand takes the display font, so controls in the bar keep the UI face ([#291](https://github.com/ruckc/truss-ui/issues/291)) ([d320cea](https://github.com/ruckc/truss-ui/commit/d320cea23ab3cfd78a5357cac99c60219a616257))
* **themes:** isolate nested theme scopes, so a theme inside another theme renders as itself (closes [#290](https://github.com/ruckc/truss-ui/issues/290)) ([f2b55ea](https://github.com/ruckc/truss-ui/commit/f2b55ea9b75f54e624e2299dd91b077902249f38))

## [1.53.0](https://github.com/ruckc/truss-ui/compare/v1.52.0...v1.53.0) (2026-11-28)

### Features

* **datatable:** row states paint the cells, --tr-row-radius and --tr-row-rule-color hooks ([#288](https://github.com/ruckc/truss-ui/issues/288)) ([d085da2](https://github.com/ruckc/truss-ui/commit/d085da2b5be79349cb424a7e35224302ff66674b))
* **motion:** press/release timing, enter-animation and switch-thumb hooks ([#288](https://github.com/ruckc/truss-ui/issues/288)) ([4780ba8](https://github.com/ruckc/truss-ui/commit/4780ba82ab4f64d6c0eb1b433e478b01a395913a))
* **shell:** floating chrome hooks for Navbar and Sidebar ([#288](https://github.com/ruckc/truss-ui/issues/288)) ([3bca48c](https://github.com/ruckc/truss-ui/commit/3bca48c0938ac21428ff5d0a942c5e961783f92d))
* **tabs:** sliding selection indicator for line Tabs and SegmentedControl ([#288](https://github.com/ruckc/truss-ui/issues/288)) ([13e9220](https://github.com/ruckc/truss-ui/commit/13e9220a55d3028a6e059e57bd07fd064d3574f0))
* **themes:** canvas and parsed-colour readers resolve any CSS colour through the browser ([#288](https://github.com/ruckc/truss-ui/issues/288)) ([e5f58ef](https://github.com/ruckc/truss-ui/commit/e5f58ef01df82ac815ef0f223bec459e60e247cd)), closes [#hex](https://github.com/ruckc/truss-ui/issues/hex)
* **themes:** chart, StatTile, Badge dot and Avatar hooks ([#288](https://github.com/ruckc/truss-ui/issues/288)) ([cfd413f](https://github.com/ruckc/truss-ui/commit/cfd413f7896bb3b71ff31f07cea6ec58d4c4540c))
* **themes:** press-transform, active-item shadow, Tree selected and Slider rail hooks ([#288](https://github.com/ruckc/truss-ui/issues/288)) ([4a97e33](https://github.com/ruckc/truss-ui/commit/4a97e3300723a2e628c007a0e55d8eb6607698cc))
* **themes:** the Architectural theme ([#288](https://github.com/ruckc/truss-ui/issues/288)) ([c47c3e4](https://github.com/ruckc/truss-ui/commit/c47c3e46e8da7a36743433e47585c22f8c90af18))
* **themes:** the Expressive theme ([#288](https://github.com/ruckc/truss-ui/issues/288)) ([2c4ed0b](https://github.com/ruckc/truss-ui/commit/2c4ed0b1de0801184e580c531cafe477cc69eae2))
* **themes:** the Tactile theme ([#288](https://github.com/ruckc/truss-ui/issues/288)) ([52b5d25](https://github.com/ruckc/truss-ui/commit/52b5d2510c60c798e18dc695588d1e21abb04fe0))

### Bug Fixes

* **datatable:** a sortable header follows the label text-transform ([#288](https://github.com/ruckc/truss-ui/issues/288)) ([fb5b10d](https://github.com/ruckc/truss-ui/commit/fb5b10d9c31a4734449bf740fbb89f0e41d71af7))

## [1.52.0](https://github.com/ruckc/truss-ui/compare/v1.51.1...v1.52.0) (2026-11-27)

### Features

* **themes:** theme hooks, data-truss-theme and per-theme CSS/font entry points ([#288](https://github.com/ruckc/truss-ui/issues/288)) ([f523493](https://github.com/ruckc/truss-ui/commit/f5234933f2c8e642da1dcd135d3531575226024e))

## [1.51.1](https://github.com/ruckc/truss-ui/compare/v1.51.0...v1.51.1) (2026-11-27)

### Bug Fixes

* **a11y:** scrollable code, markdown and chart regions are keyboard-focusable (closes [#284](https://github.com/ruckc/truss-ui/issues/284)) ([082d1f0](https://github.com/ruckc/truss-ui/commit/082d1f0ac5115f6cbf42ef2e6c0986f54f667c24))
* **chat:** the scrolling conversation log is a tab stop, so keyboard users can scroll it (axe scrollable-region-focusable) ([11f8b94](https://github.com/ruckc/truss-ui/commit/11f8b94bbf294a5997e7c1bf2edc650bf1f21598))
* **density:** Tabs, Dialog and Widget headers, toasts and badges follow density; toast glyph and fullscreen scrim use their tokens (closes [#286](https://github.com/ruckc/truss-ui/issues/286)) ([9f3e69a](https://github.com/ruckc/truss-ui/commit/9f3e69afad3b732fb357f60c38a4cdb28af28b71))
* **motion:** reduced motion removes travel but keeps fades, and apps can override it (closes [#287](https://github.com/ruckc/truss-ui/issues/287)) ([56d92ec](https://github.com/ruckc/truss-ui/commit/56d92ec3571436882edc0d6272093f36307f641c))
* **sidebar:** section headings are plain list items, so the list holds only list items (axe list) ([9bda6d3](https://github.com/ruckc/truss-ui/commit/9bda6d344f8fdccf5a0be69ae2a9b6272545834a))
* **tokens:** a focus ring that meets 3:1, -text tokens for every intent, one source for the dark theme (closes [#285](https://github.com/ruckc/truss-ui/issues/285)) ([98355c5](https://github.com/ruckc/truss-ui/commit/98355c5700afc93e1606917adadc6fb70684b628))

## [1.51.0](https://github.com/ruckc/truss-ui/compare/v1.50.1...v1.51.0) (2026-11-27)

### Features

* **grid-layout:** forward rest attributes; document that breakpoints measure the container (closes [#281](https://github.com/ruckc/truss-ui/issues/281)) ([3b09ef1](https://github.com/ruckc/truss-ui/commit/3b09ef1d2308c9c683da718dfe0cc5ca5b2142bd))
* **grid-layout:** overflow="container" lets the app's scroll area carry the horizontal scrollbar (closes [#280](https://github.com/ruckc/truss-ui/issues/280)) ([9d45782](https://github.com/ruckc/truss-ui/commit/9d4578284121318a6f3b9a471a035cd016be4cc0))

### Bug Fixes

* **code:** judge detached Monaco-shaped markup on the parsed nodes, not the string ([#279](https://github.com/ruckc/truss-ui/issues/279)) ([747be15](https://github.com/ruckc/truss-ui/commit/747be15bf2b2b872c24fc721daf6e812eb9ec4d3))
* **code:** the Monaco CSP shim converts styles only inside Monaco's own DOM (closes [#279](https://github.com/ruckc/truss-ui/issues/279)) ([2121026](https://github.com/ruckc/truss-ui/commit/212102620aee44d615e5e4597256a7ed4055c3a7))

## [1.50.1](https://github.com/ruckc/truss-ui/compare/v1.50.0...v1.50.1) (2026-11-26)

### Bug Fixes

* **file-upload:** file ids no longer need crypto.randomUUID, so selection works on plain-HTTP origins (closes [#278](https://github.com/ruckc/truss-ui/issues/278)) ([2e11b1c](https://github.com/ruckc/truss-ui/commit/2e11b1cdce231e008d2c40178c4eefcbf8d52e0e))

## [1.50.0](https://github.com/ruckc/truss-ui/compare/v1.49.0...v1.50.0) (2026-11-26)

### Features

* **breadcrumbs:** current={false} ancestors-only trail and a trailing chevron (closes [#276](https://github.com/ruckc/truss-ui/issues/276)) ([ca4147a](https://github.com/ruckc/truss-ui/commit/ca4147aeb69e81e603aa10f14f96ed83dc46e934))
* **grid-layout:** fixed column width via colWidth, with horizontal scroll and edge auto-scroll (closes [#265](https://github.com/ruckc/truss-ui/issues/265)) ([aeda422](https://github.com/ruckc/truss-ui/commit/aeda4229423dd335e253aba2270bd9659d540b1c))

### Bug Fixes

* **button:** soft-disabled buttons keep their focus ring (closes [#267](https://github.com/ruckc/truss-ui/issues/267)) ([13a3f77](https://github.com/ruckc/truss-ui/commit/13a3f7707a0d0d15b9ed7e194508a8de5d8cda5a))
* **chat:** QuestionForm keeps line breaks in the question text (closes [#272](https://github.com/ruckc/truss-ui/issues/272)) ([711144e](https://github.com/ruckc/truss-ui/commit/711144eb367d94ca72ea8a8f9dbf279eae3f2907))
* **menu:** keyboard-focused Menu and SplitButton items draw a focus ring (closes [#268](https://github.com/ruckc/truss-ui/issues/268)) ([902ce05](https://github.com/ruckc/truss-ui/commit/902ce05be170ec30db803d6f34c214c333436197))
* **page:** keyboard-scrollable overflowing bodies in Page and other scroll containers (closes [#269](https://github.com/ruckc/truss-ui/issues/269)) ([1ec01c1](https://github.com/ruckc/truss-ui/commit/1ec01c1dbdd5854f345cd5f701659d39926826fb))
* **pickers:** DatePicker, TimePicker and DurationInput inputs are ARIA 1.2 comboboxes with a dialog popup (closes [#266](https://github.com/ruckc/truss-ui/issues/266)) ([fceb0f7](https://github.com/ruckc/truss-ui/commit/fceb0f739748fc2cff7c12c98d8b4168542bb817))
* **toaster:** announce toasts through two persistent live regions (closes [#271](https://github.com/ruckc/truss-ui/issues/271)) ([6d8b216](https://github.com/ruckc/truss-ui/commit/6d8b21614d332da98e9a87beaf52e149856727df))
* **tooltip:** close every tip when a modal opens, and do not reopen it on press or returned focus (closes [#270](https://github.com/ruckc/truss-ui/issues/270)) ([ae1a0a1](https://github.com/ruckc/truss-ui/commit/ae1a0a1f736c3c0d9d25951e599561b59c005abf))
* **tooltip:** the page-wide tip listeners come off when the last tip source unmounts ([#270](https://github.com/ruckc/truss-ui/issues/270)) ([448fafd](https://github.com/ruckc/truss-ui/commit/448fafd72e88f53aad60008ef8f7dd7ecaddece2))

### Reverts

* undo the unpublished 1.50.0 release commit ([2ba3e20](https://github.com/ruckc/truss-ui/commit/2ba3e206c70d83d1260adf84d2c0395881f3d399))
* undo the untagged 1.50.0 release commit ([e8dd02a](https://github.com/ruckc/truss-ui/commit/e8dd02ad6dfe43c0b7cb30a848e921e5684cf8bc))

## [1.49.0](https://github.com/ruckc/truss-ui/compare/v1.48.1...v1.49.0) (2026-11-25)

### Features

* **i18n:** labels prop, configureLabels and setLabels for translatable built-in strings ([#274](https://github.com/ruckc/truss-ui/issues/274)) ([03f6d5f](https://github.com/ruckc/truss-ui/commit/03f6d5fd452e4b8768b9c6f6f334683da1c7a3d1))
* **i18n:** translatable labels for data, dashboards and media components ([#274](https://github.com/ruckc/truss-ui/issues/274)) ([15f9e4d](https://github.com/ruckc/truss-ui/commit/15f9e4df13f151773c688f229bdeef1e054da97a))
* **i18n:** translatable labels for forms and pickers ([#274](https://github.com/ruckc/truss-ui/issues/274)) ([2b06c62](https://github.com/ruckc/truss-ui/commit/2b06c620032f862e4ea0b7ad5367c44a934d880e))
* **i18n:** translatable labels for overlays, navigation and layout components ([#274](https://github.com/ruckc/truss-ui/issues/274)) ([52e7c80](https://github.com/ruckc/truss-ui/commit/52e7c80f8f6e282d1d53810befb22b4883550262))
* **i18n:** translatable labels for Rating, Wizard, FloatingPanel, password strength, key names and dialog defaults; scanner closes the LABELS/lone-word gap ([#274](https://github.com/ruckc/truss-ui/issues/274)) ([3622715](https://github.com/ruckc/truss-ui/commit/362271558fec92194e80736a440be719aa84d237))
* **i18n:** translatable labels for the six side packages ([#274](https://github.com/ruckc/truss-ui/issues/274)) ([949163d](https://github.com/ruckc/truss-ui/commit/949163dfcc77b734919764a8df193b1c3cc38134))
* **page:** a nav line above the title, set once for every page with setPageNav (closes [#275](https://github.com/ruckc/truss-ui/issues/275)) ([2d82cd9](https://github.com/ruckc/truss-ui/commit/2d82cd900800c393103ea0332c28c129d0853f14))

## [1.48.1](https://github.com/ruckc/truss-ui/compare/v1.48.0...v1.48.1) (2026-11-25)

### Bug Fixes

* **card:** round the header and footer corners so their background no longer covers the card's border (closes [#273](https://github.com/ruckc/truss-ui/issues/273)) ([43e621b](https://github.com/ruckc/truss-ui/commit/43e621bbb14f5542dfb251596cd446e792bc19aa))

## [1.48.0](https://github.com/ruckc/truss-ui/compare/v1.47.0...v1.48.0) (2026-11-25)

### Features

* **breadcrumbs:** label and moreLabel props for the nav and hidden-path button names (closes [#262](https://github.com/ruckc/truss-ui/issues/262)) ([aef49e3](https://github.com/ruckc/truss-ui/commit/aef49e32fcbe19f69c1ec72bb0d588a00cb4e94d))
* **text:** wrap="anywhere" breaks long unbreakable values on narrow screens (closes [#260](https://github.com/ruckc/truss-ui/issues/260)) ([2af34b8](https://github.com/ruckc/truss-ui/commit/2af34b8364088468d364302a0dd872938511e8c5)), closes [#262](https://github.com/ruckc/truss-ui/issues/262) [#261](https://github.com/ruckc/truss-ui/issues/261)
* **tooltip:** touch long-press shows the tip, without activating the control (closes [#264](https://github.com/ruckc/truss-ui/issues/264)) ([ad3f86a](https://github.com/ruckc/truss-ui/commit/ad3f86a0d0b60cd8f3cd1811de938a1fd623cb95))

### Bug Fixes

* **code:** Monaco editors work under a strict style-src nonce policy (closes [#257](https://github.com/ruckc/truss-ui/issues/257)) ([0a591d8](https://github.com/ruckc/truss-ui/commit/0a591d886977ac18a76e0daff751935e9af861ee))
* **copy-button:** explicit props type so consumers' svelte-check no longer hits 'union type too complex' (closes [#259](https://github.com/ruckc/truss-ui/issues/259)) ([09b8256](https://github.com/ruckc/truss-ui/commit/09b825693866e5c69dd86419a01663a0dc474f2e))
* **tooltip:** a name-only tip keeps its text so role=tooltip is named (closes [#263](https://github.com/ruckc/truss-ui/issues/263)) ([47deada](https://github.com/ruckc/truss-ui/commit/47deadaf3782eb033f18c5775a2c26bf159f0987))

## [1.47.0](https://github.com/ruckc/truss-ui/compare/v1.46.0...v1.47.0) (2026-11-24)

### Features

* **csp:** dashboards and data views without style attributes (refs [#251](https://github.com/ruckc/truss-ui/issues/251)) ([3d0c4ee](https://github.com/ruckc/truss-ui/commit/3d0c4ee6a24d1b470913526b6409e5a02e3c2097))
* **csp:** first-paint rules for Slider, Tree, Skeleton, Gantt, EventCalendar, ImageCompare, the charts, Map and truss-code (refs [#251](https://github.com/ruckc/truss-ui/issues/251)) ([6437aaf](https://github.com/ruckc/truss-ui/commit/6437aaf3c2ac82c0254513b97e7fb5ec11ad7dbe))
* **csp:** form controls without style attributes (refs [#251](https://github.com/ruckc/truss-ui/issues/251)) ([9604d26](https://github.com/ruckc/truss-ui/commit/9604d2693aedc5e36b103cd593284606257ef681))
* **csp:** nonce for generated <style> elements and a CSSOM-based app shell (refs [#251](https://github.com/ruckc/truss-ui/issues/251)) ([dc638f7](https://github.com/ruckc/truss-ui/commit/dc638f72db370ae97c9bf94b79d72317dcf048a3))
* **csp:** SplitPane, Tabs and the remaining components without style attributes (refs [#251](https://github.com/ruckc/truss-ui/issues/251)) ([2412a6b](https://github.com/ruckc/truss-ui/commit/2412a6becef41329ef99dc73fe8daea8cb8d5556)), closes [#247](https://github.com/ruckc/truss-ui/issues/247)
* **csp:** strict-CSP route covers Dashboard and chat, first-paint test, docs (refs [#251](https://github.com/ruckc/truss-ui/issues/251)) ([34da7fc](https://github.com/ruckc/truss-ui/commit/34da7fc95ae17305ee5a857b142519e8d27600f4))
* **csp:** strict-CSP test route, docs and first-paint rules for the remaining components (refs [#251](https://github.com/ruckc/truss-ui/issues/251)) ([3ef02e2](https://github.com/ruckc/truss-ui/commit/3ef02e22e1c757c47553abce05ecff620d283ac5))
* **csp:** tighten the CSSOM helpers and the Graph first-paint rules, cover them (refs [#251](https://github.com/ruckc/truss-ui/issues/251)) ([63bbc2b](https://github.com/ruckc/truss-ui/commit/63bbc2b6d8e95f00b6c0a0e7d2b968fe93b307bd))
* **csp:** unconditional CSSOM helpers for the chart and map packages, cover kindColor (refs [#251](https://github.com/ruckc/truss-ui/issues/251)) ([919e743](https://github.com/ruckc/truss-ui/commit/919e7433ef6c435ecdde9fa95e5665fb10adc930))

## [1.46.0](https://github.com/ruckc/truss-ui/compare/v1.45.0...v1.46.0) (2026-11-24)

### Features

* **forms:** grouped options in select, combobox and multiselect fields (closes [#255](https://github.com/ruckc/truss-ui/issues/255)) ([9e9f32e](https://github.com/ruckc/truss-ui/commit/9e9f32e4cee7ef5d18a7602bc9b067b280fa46cb))

## [1.45.0](https://github.com/ruckc/truss-ui/compare/v1.44.0...v1.45.0) (2026-11-24)

### Features

* **button:** soft disabled mode with disabledReason and focusableWhenDisabled (closes [#248](https://github.com/ruckc/truss-ui/issues/248)) ([997f5df](https://github.com/ruckc/truss-ui/commit/997f5dff8833d8e05ea1b68a64417d096eff5347)), closes [#252](https://github.com/ruckc/truss-ui/issues/252) [#254](https://github.com/ruckc/truss-ui/issues/254)
* **chat:** CommentThread, Comment and ThreadEvent for issue-style conversations (closes [#250](https://github.com/ruckc/truss-ui/issues/250)) ([1e7bf61](https://github.com/ruckc/truss-ui/commit/1e7bf614c258750397bdfdcd3c36a5644c7a6527))
* **combobox:** grouped options in Combobox and MultiSelect, group/label shape shared with Select (closes [#253](https://github.com/ruckc/truss-ui/issues/253)) ([3a6253b](https://github.com/ruckc/truss-ui/commit/3a6253bbe06cacec570053ea2be9bf4bf4b3d221))
* **tag:** inline icon actions, href and ellipsis for chips (closes [#254](https://github.com/ruckc/truss-ui/issues/254)) ([13a368e](https://github.com/ruckc/truss-ui/commit/13a368ef29c8e0260ddddab2675b290d1de836b0))

### Bug Fixes

* **docs:** the Tag recipe's demo links point at an anchor that exists ([ff5d936](https://github.com/ruckc/truss-ui/commit/ff5d9364eb8e38537f83d5dd0e47c078c85ee920))
* **heading:** levels 3 to 6 default to compact sizes; size is independent of level (closes [#252](https://github.com/ruckc/truss-ui/issues/252)) ([01ebc3f](https://github.com/ruckc/truss-ui/commit/01ebc3f5d92c80f2284114d24d27ac35f0f20f02))

## [1.44.0](https://github.com/ruckc/truss-ui/compare/v1.43.0...v1.44.0) (2026-11-20)

### Features

* **menu:** MenuItem.time, a live narrow relative time on Menu, MenuButton and ContextMenu rows (closes [#246](https://github.com/ruckc/truss-ui/issues/246)) ([9935e31](https://github.com/ruckc/truss-ui/commit/9935e318ede54996be1e40216b50fed9631b1a77))

### Bug Fixes

* **collapse:** generated collapse media rules win over scoped styles regardless of stylesheet order (closes [#247](https://github.com/ruckc/truss-ui/issues/247)) ([5296c59](https://github.com/ruckc/truss-ui/commit/5296c59c4ed9ec1045afc891a06add4b07d31553))

## [1.43.0](https://github.com/ruckc/truss-ui/compare/v1.42.0...v1.43.0) (2026-11-20)

### Features

* **button:** Button and MenuButton labels truncate with an ellipsis, with a tooltip while cut (closes [#244](https://github.com/ruckc/truss-ui/issues/244)) ([08e280c](https://github.com/ruckc/truss-ui/commit/08e280c9bb20df320102c5980788d527544ba43d))
* **charts:** onselect callback on bar, line, scatter, donut and histogram charts (closes [#241](https://github.com/ruckc/truss-ui/issues/241)) ([f0a3a8d](https://github.com/ruckc/truss-ui/commit/f0a3a8ddced4a80c934ea1b79065592c5d68088d))
* **chat:** ChatSessions time, a right-aligned live narrow relative time on the title line (closes [#243](https://github.com/ruckc/truss-ui/issues/243)) ([1bc9b93](https://github.com/ruckc/truss-ui/commit/1bc9b939b1bb5f99e921e7751d4bfd16eb06ec3b))
* **menu:** a secondary action button on a menu row, shown on hover and focus, always on touch (closes [#242](https://github.com/ruckc/truss-ui/issues/242)) ([d4a39f0](https://github.com/ruckc/truss-ui/commit/d4a39f0bf8396f959dbec37575ddea363d99e4db))
* **time:** narrow style for relativeTime and RelativeTime (now, 5m, 3h, 2d, 3w, 2mo, 1y), localised through Intl.NumberFormat ([c871072](https://github.com/ruckc/truss-ui/commit/c871072b2f654b5321e663e9918c51f62308fa22))

### Bug Fixes

* **tabs:** truncate long tab labels with an ellipsis and a tooltip when cut (closes [#245](https://github.com/ruckc/truss-ui/issues/245)) ([f03eb0a](https://github.com/ruckc/truss-ui/commit/f03eb0a8d1475c7a1253249c9eb9f4d2c4aced52))
* **time:** RelativeTime takes format="narrow" instead of style, so an inline style still reaches the <time> ([eb9de60](https://github.com/ruckc/truss-ui/commit/eb9de601e1fe76bd115be0b452c5c39c94387a4c))

## [1.42.0](https://github.com/ruckc/truss-ui/compare/v1.41.0...v1.42.0) (2026-11-19)

### Features

* **charts:** ScatterChart xScale/yScale log, yFormat/xFormat on axis ticks (closes [#230](https://github.com/ruckc/truss-ui/issues/230)) ([603d703](https://github.com/ruckc/truss-ui/commit/603d703d7056e26782b07416ae874d5b693d11e5))
* **chat:** ToolCall status="skipped" (not run) with a reason (closes [#240](https://github.com/ruckc/truss-ui/issues/240)) ([d2f0cd9](https://github.com/ruckc/truss-ui/commit/d2f0cd9b48485f0a0a4cfcc1a8bee31e31c3b335))
* **navbar:** menuPosition left drawer with start-side menu button, menuFooter (closes [#231](https://github.com/ruckc/truss-ui/issues/231)) ([8e813ce](https://github.com/ruckc/truss-ui/commit/8e813ce1227110adcc7776f5af3fb38e58e9fbf6))

### Bug Fixes

* **docs:** keep the navbar-left test route out of the prerendered site ([c7f6c70](https://github.com/ruckc/truss-ui/commit/c7f6c708a2533dddbc56a64a52b620ae65c49bcc)), closes [#231](https://github.com/ruckc/truss-ui/issues/231) [#alpha](https://github.com/ruckc/truss-ui/issues/alpha)
* **gantt:** keyboard navigation into a not-yet-rendered row scrolls both panes together, then focuses it ([dd6f917](https://github.com/ruckc/truss-ui/commit/dd6f9174b02817e6f83de74e0ef87ecf9e66ba8a))
* **lightbox:** onclose runs exactly once for every way of closing ([61bbecd](https://github.com/ruckc/truss-ui/commit/61bbecd885b6c8efafe4b40830bd175874218175))
* **virtual:** keep a scrollToIndex target until measurements go quiet, and make the layout tests wait for the settled layout ([f0436ea](https://github.com/ruckc/truss-ui/commit/f0436ea5a89d0486dd2cabf551c2698325f0340a))

## [1.41.0](https://github.com/ruckc/truss-ui/compare/v1.40.0...v1.41.0) (2026-11-19)

### Features

* **calendar:** EventCalendar with month, week and agenda views, overlap layout and drag to move and resize (closes [#236](https://github.com/ruckc/truss-ui/issues/236)) ([64d52c6](https://github.com/ruckc/truss-ui/commit/64d52c6d1cea90d334922461a3ed7fad76506394))
* **components:** Pagination, SearchField, PasswordInput, CopyButton, ShowMore and ConfirmPopover (closes [#232](https://github.com/ruckc/truss-ui/issues/232)) ([b3fb21a](https://github.com/ruckc/truss-ui/commit/b3fb21a714586247a8341e93be085317b20d3736))
* **dashboard:** Dashboard and Widget components ([81f41d9](https://github.com/ruckc/truss-ui/commit/81f41d9bde898e88d40fa51e0ecb083e56d93d8c))
* **dashboard:** docs recipe, harness and tests (closes [#238](https://github.com/ruckc/truss-ui/issues/238)) ([f3b16fd](https://github.com/ruckc/truss-ui/commit/f3b16fdff2b96335a569167818fb56d288f9485a))
* **forms:** caret-safe masks, PhoneInput, CurrencyInput, CardInput, TreeSelect and TransferList (closes [#234](https://github.com/ruckc/truss-ui/issues/234)) ([50fea2e](https://github.com/ruckc/truss-ui/commit/50fea2e99695fd4640505cde132c4ef450f72c43))
* **gantt:** GanttChart with task table, timeline, drag edit, dependencies and keyboard editing (closes [#239](https://github.com/ruckc/truss-ui/issues/239)) ([fb04b5b](https://github.com/ruckc/truss-ui/commit/fb04b5b5baa4423a1e7c82c9f52ce5c3ca4ab6d9))
* **grid-layout:** allowed tile sizes, grid guides and a minimum row count ([fcaabc4](https://github.com/ruckc/truss-ui/commit/fcaabc448299e7528f13759febd216e2b76c792d))
* **infinite-scroll:** InfiniteScroll loads the next page from an IntersectionObserver sentinel ([e83da02](https://github.com/ruckc/truss-ui/commit/e83da023db2ef95ff84f0b8873cb421105c48bba))
* **kanban:** KanbanBoard with drag-and-drop, keyboard moves, WIP limits and collapsible columns ([4024253](https://github.com/ruckc/truss-ui/commit/4024253414509bde0bda3fc75ebe46194d19cdb3))
* **masonry:** Masonry layout, exports, docs and tests for VirtualList, InfiniteScroll and Masonry (closes [#235](https://github.com/ruckc/truss-ui/issues/235)) ([b817f15](https://github.com/ruckc/truss-ui/commit/b817f1542b29f004bababbf89df9292588337818))
* **media:** Lightbox, Gallery, Carousel, ImageCropper and MediaPlayer (closes [#237](https://github.com/ruckc/truss-ui/issues/237)) ([474e5c8](https://github.com/ruckc/truss-ui/commit/474e5c892612eb912062399c3cd683c0a63f6e1b))
* **media:** pure helpers for zoom, swipe, crop geometry and media time, plus volume, captions, zoom and crop icons ([c0db8ed](https://github.com/ruckc/truss-ui/commit/c0db8edf220ae90104c300ad50675726cee8b3ac))
* **pin-input:** PinInput split one-time-code boxes with paste, autofill and SSR-safe markup ([3675469](https://github.com/ruckc/truss-ui/commit/3675469b72239f105a3a7414f33a5c743c3d80a9))
* **rating:** star Rating slider with half steps, readonly average display and keyboard support ([482adab](https://github.com/ruckc/truss-ui/commit/482adab0862ff93064f9f02a67d735978c39a116))
* **toc:** TableOfContents with scroll-spy, docs-site on-this-page list, exports, docs and tests (closes [#233](https://github.com/ruckc/truss-ui/issues/233)) ([3524476](https://github.com/ruckc/truss-ui/commit/3524476233478b070db4afce7a506d395e5f857d))
* **virtual-list:** VirtualList, and windowed List, OptionList, Select, Combobox and MultiSelect ([8625097](https://github.com/ruckc/truss-ui/commit/8625097fdb8a8acf968e39b904b597d4a7bd4eda))
* **wizard:** multi-step Wizard on the FormDialog field model with per-step validation and Stepper ([3ec3d2c](https://github.com/ruckc/truss-ui/commit/3ec3d2ca32f2cd3063bb149cdc4f96cd0edb8124))

### Bug Fixes

* **toc:** a heading in the top quarter of the view is the current section ([edd3390](https://github.com/ruckc/truss-ui/commit/edd33904773657fd4657fd2355fbd272529f6270))

## [1.40.0](https://github.com/ruckc/truss-ui/compare/v1.39.1...v1.40.0) (2026-11-18)

### Features

* **forms:** SchemaForm and schemaToFields build a FormDialog from a JSON Schema (closes [#229](https://github.com/ruckc/truss-ui/issues/229)) ([224b9d5](https://github.com/ruckc/truss-ui/commit/224b9d5bdd8e26d7734620292c7d6f2da592b51b))

### Bug Fixes

* **datatable,checkbox:** checked rows get a selected style and aria-selected; checkbox boxes keep 3:1 in both states (closes [#228](https://github.com/ruckc/truss-ui/issues/228)) ([5275a5a](https://github.com/ruckc/truss-ui/commit/5275a5a61b8a8afc5c96728ecdea4f7ca085394c))
* **tooltip:** Escape cancels a tooltip still waiting out its open delay ([aa43e26](https://github.com/ruckc/truss-ui/commit/aa43e26d61cebf7fbfb7ccbaf01d6bf3865b9c30))

## [1.39.1](https://github.com/ruckc/truss-ui/compare/v1.39.0...v1.39.1) (2026-11-18)

### Bug Fixes

* **split-pane:** narrow first/second fills the container height so fill-height children work (closes [#227](https://github.com/ruckc/truss-ui/issues/227)) ([19f4649](https://github.com/ruckc/truss-ui/commit/19f464960444e76ad46cffbb3963f48b04de9621))

## [1.39.0](https://github.com/ruckc/truss-ui/compare/v1.38.0...v1.39.0) (2026-11-17)

### Features

* **datatable:** width="fill" and Column.flex distribute leftover container width ([c2039e0](https://github.com/ruckc/truss-ui/commit/c2039e07cba749c43fc2f7618fa5572a8c7f10a3))
* **editable-text:** at-rest affordance (icon | underline | none) (closes [#226](https://github.com/ruckc/truss-ui/issues/226)) ([494528c](https://github.com/ruckc/truss-ui/commit/494528cfad0a5be1504382e80a42ecfc3085837a))

## [1.38.0](https://github.com/ruckc/truss-ui/compare/v1.37.2...v1.38.0) (2026-11-17)

### Features

* **button:** variant="fab", a round elevated icon-only floating action button ([9f6d34c](https://github.com/ruckc/truss-ui/commit/9f6d34c19f4ba4f703625d4236c17804234eedbb))
* **chips:** color="[#rrggbb](https://github.com/ruckc/truss-ui/issues/rrggbb)" on Tag, ToggleChip and ChipGroup with 4.5:1 text in light and dark ([79d83aa](https://github.com/ruckc/truss-ui/commit/79d83aa9831c8bea1f919409763dce129cac6628))
* **datatable:** groupBy header/span grouping and detail rows (closes [#225](https://github.com/ruckc/truss-ui/issues/225)) ([d9b6208](https://github.com/ruckc/truss-ui/commit/d9b62083871cad46fd2d993e44a8cc29f537f37b))
* **map:** multi-colour pie markers, onviewchange/extent, basemap and empty-click tests (closes [#223](https://github.com/ruckc/truss-ui/issues/223)) ([127287c](https://github.com/ruckc/truss-ui/commit/127287cc36594f96b01499d3391bc93dc5e4a438))
* **time-diff:** RelativeTime with relativeTime(), and TextDiff with diffWords() (closes [#224](https://github.com/ruckc/truss-ui/issues/224)) ([46ce88b](https://github.com/ruckc/truss-ui/commit/46ce88b6620b63538d801b73e372b2a096597ea2))

## [1.37.2](https://github.com/ruckc/truss-ui/compare/v1.37.1...v1.37.2) (2026-11-17)

### Bug Fixes

* **desktop-only:** render the server markup on the hydrating pass, then the settled device (closes [#221](https://github.com/ruckc/truss-ui/issues/221)) ([e201160](https://github.com/ruckc/truss-ui/commit/e20116080ac6d5a44fdad23e129564d7a575509b))

## [1.37.1](https://github.com/ruckc/truss-ui/compare/v1.37.0...v1.37.1) (2026-11-15)

### Bug Fixes

* **chat:** Jump to latest steps aside for a QuestionForm card (closes [#219](https://github.com/ruckc/truss-ui/issues/219)) ([1312975](https://github.com/ruckc/truss-ui/commit/1312975056d780d8b1909c6696604136561195ae))
* **page-header:** compact title keeps priority over a Toolbar overflow menu; add titleMin ([b2d8577](https://github.com/ruckc/truss-ui/commit/b2d8577c5d6def31bacbd1ecc099f88a8a9b81fd))
* **split-pane:** defaultSize applies when size is unset (both sizeFrom modes, SSR first paint) ([68a005f](https://github.com/ruckc/truss-ui/commit/68a005fde552cd1fb56e242daa0a371067eea481))

## [1.37.0](https://github.com/ruckc/truss-ui/compare/v1.36.1...v1.37.0) (2026-11-15)

### Features

* **bottom-sheet:** non-modal snap-point BottomSheet, public useVisualViewport() and --tr-keyboard-inset (closes [#215](https://github.com/ruckc/truss-ui/issues/215)) ([28c9bad](https://github.com/ruckc/truss-ui/commit/28c9bad1f79e0bbd9d83a9eb6aa00f4802d7e6f2))
* **breakpoints:** app-wide narrow breakpoint via configureBreakpoints (closes [#217](https://github.com/ruckc/truss-ui/issues/217)) ([a8991a0](https://github.com/ruckc/truss-ui/commit/a8991a0874827bf53ca9aaea90858f2d5d46f4c3))
* **menu:** keepOpen on checkbox items for multi-select menus (closes [#218](https://github.com/ruckc/truss-ui/issues/218)) ([c6ba8c3](https://github.com/ruckc/truss-ui/commit/c6ba8c305c82067d7a3fe54a6e70b8cfc56bd5d6))
* **page-header:** inset prop and --tr-page-header-pad, header padding follows the Page body ([ab71b22](https://github.com/ruckc/truss-ui/commit/ab71b22796f30d59c204cc28cae141703b839207))
* **split-pane:** sizeFrom="second" and max, sizing a right-hand pane ([14ead6a](https://github.com/ruckc/truss-ui/commit/14ead6abf7cbbca7e1222c226c8c96e08c74beac))
* **tabs:** iconOnly, collapseLabelBelow and a priority-plus overflow menu ([e128681](https://github.com/ruckc/truss-ui/commit/e128681096a7911a1634dd4152cfb2821af856f6))
* **timeline:** timeWidth prop, auto sizing via subgrid and --tr-timeline-time-width ([ad8caf7](https://github.com/ruckc/truss-ui/commit/ad8caf7ed3bc5b1d03f9cde7c3f11ce3258204f1))
* **toolbar:** overflow wrap, scroll or menu (priority-plus more menu) ([8faed48](https://github.com/ruckc/truss-ui/commit/8faed485fb3cd5f03ad6d98214e6218aa8e863e7))

### Bug Fixes

* **drag:** ignore the implicit-capture handoff on touch and document the target option ([f898142](https://github.com/ruckc/truss-ui/commit/f89814223e79824ecd125d4a2818bbda01ed77bd))
* **toolbar,tabs:** count separator margins when measuring overflow, widen test coverage (closes [#218](https://github.com/ruckc/truss-ui/issues/218)) ([747b8f2](https://github.com/ruckc/truss-ui/commit/747b8f2dfdc76dfeb4a62966c8d5e4c9b137f4dc))
* **tooltip:** track touch page-wide and close on any tap (closes [#216](https://github.com/ruckc/truss-ui/issues/216)) ([db6d4ae](https://github.com/ruckc/truss-ui/commit/db6d4ae0180455249264e691896b9d469fdeb48e))

## [1.36.1](https://github.com/ruckc/truss-ui/compare/v1.36.0...v1.36.1) (2026-11-15)

### Bug Fixes

* **menu,tooltip:** reset open menu and stale tooltip when an unkeyed each reuses the instance ([aa57713](https://github.com/ruckc/truss-ui/commit/aa577139af79ca82fb6539532a886d5c4f337e2c))

## [1.36.0](https://github.com/ruckc/truss-ui/compare/v1.35.0...v1.36.0) (2026-11-14)

### Features

* **attrs:** Page bodyAttrs/headerAttrs, DesktopOnly rest + copyAttrs/shareAttrs, ItemList rowAttrs/linkAttrs, Input mono (closes [#211](https://github.com/ruckc/truss-ui/issues/211)) ([ab08ae2](https://github.com/ruckc/truss-ui/commit/ab08ae290cd5de7361baa883619a9bef76fe7845))

### Bug Fixes

* **hotkeys:** treat role=textbox, EditContext hosts and Monaco as text entry; tests for [#210](https://github.com/ruckc/truss-ui/issues/210)-[#213](https://github.com/ruckc/truss-ui/issues/213) (closes [#213](https://github.com/ruckc/truss-ui/issues/213)) ([f3a419a](https://github.com/ruckc/truss-ui/commit/f3a419a1ca871435776b96927006d54674c8cae2))
* **page-header:** wrap the meta row and title line on phones, add headerAttrs (closes [#210](https://github.com/ruckc/truss-ui/issues/210)) ([8817cee](https://github.com/ruckc/truss-ui/commit/8817cee4915d2033f978f4f61c9ef0361348fca0))
* **split-pane:** stacked panes share the height, narrowSize for the first pane (closes [#212](https://github.com/ruckc/truss-ui/issues/212)) ([15b71ab](https://github.com/ruckc/truss-ui/commit/15b71abe1c69afa152cf238da6592792da8c8bbe))

## [1.35.0](https://github.com/ruckc/truss-ui/compare/v1.34.0...v1.35.0) (2026-11-14)

### Features

* **chat:** ChatComposer inputAttrs, sendAttrs, onstop and minRows (closes [#198](https://github.com/ruckc/truss-ui/issues/198)) ([14f570a](https://github.com/ruckc/truss-ui/commit/14f570ab02f7b7fb7d180442fdca217afbaf595b))
* **chat:** ChatSessions conversation list and ChatTitle row (closes [#201](https://github.com/ruckc/truss-ui/issues/201)) ([2694944](https://github.com/ruckc/truss-ui/commit/269494411c1b57b48565a40ef6e84fee4753fa7b))
* **chat:** forward Markdown code and link snippets from ChatMessage and ChatThread (closes [#200](https://github.com/ruckc/truss-ui/issues/200)) ([2d3904e](https://github.com/ruckc/truss-ui/commit/2d3904eab3b51e6b01954ac490663b6516f524e3))
* **chat:** ToolCall summary and awaiting status (closes [#199](https://github.com/ruckc/truss-ui/issues/199)) ([28f0fda](https://github.com/ruckc/truss-ui/commit/28f0fda6dba2064228bd4589ea6c996a0f5231bb))
* **code:** optional Copy button on CodeBlock and Markdown fences through it (closes [#197](https://github.com/ruckc/truss-ui/issues/197)) ([776f05a](https://github.com/ruckc/truss-ui/commit/776f05a2c8ef7fb210a0168326af26764083775f))
* **device:** device capability store and DesktopOnly gate for complex editors on phones (closes [#202](https://github.com/ruckc/truss-ui/issues/202)) ([497643a](https://github.com/ruckc/truss-ui/commit/497643a78bfa8f7d5f7d154dbb64127e7cebad42))
* **dnd:** drag between DataTable rows and Tree nodes with a shared payload protocol (closes [#207](https://github.com/ruckc/truss-ui/issues/207)) ([62bd28f](https://github.com/ruckc/truss-ui/commit/62bd28f09daf89bda40c658fdf2bacdff5ee9c05))
* **item-list:** ItemList, a bordered list of link rows with badges, meta and actions (closes [#206](https://github.com/ruckc/truss-ui/issues/206)) ([43d5207](https://github.com/ruckc/truss-ui/commit/43d520778fc22638ebf9151c65c9a7b3fa0771fa))
* **page:** Page, PageHeader and IconTile for the app page anatomy (closes [#203](https://github.com/ruckc/truss-ui/issues/203)) ([84e3005](https://github.com/ruckc/truss-ui/commit/84e3005ddf7900b227c20adfe9cc5ee1bd87112a))
* **primitives:** Text mono/numeric, Badge status, Button count, CommandPaletteTrigger, Combobox showDetail (closes [#205](https://github.com/ruckc/truss-ui/issues/205)) ([ad9eabd](https://github.com/ruckc/truss-ui/commit/ad9eabdff0f6c3af671ef9594148612d00cd5ad5)), closes [#187](https://github.com/ruckc/truss-ui/issues/187) [#204](https://github.com/ruckc/truss-ui/issues/204)
* **shell:** persisted theme/density, touch targets, urlState, icon registry, copy/share helpers (closes [#208](https://github.com/ruckc/truss-ui/issues/208)) ([f8401b6](https://github.com/ruckc/truss-ui/commit/f8401b6f7369afb9f92df0036c7a7ec581552c9e))
* **sidebar:** collapsible prop, hidden automatically in Shell's narrow-layout drawer (closes [#192](https://github.com/ruckc/truss-ui/issues/192)) ([6d8fed9](https://github.com/ruckc/truss-ui/commit/6d8fed922e46cb4cf08b2c5bfce78bd30dc09eaf))
* **split-pane:** phone layout, stack or show one pane below a breakpoint (closes [#191](https://github.com/ruckc/truss-ui/issues/191)) ([a1b86eb](https://github.com/ruckc/truss-ui/commit/a1b86ebb779d8b427e080025ba452e7dda795e2f))
* **tokens:** accent (tertiary) colour role, --tr-accent* and intent="accent" (closes [#187](https://github.com/ruckc/truss-ui/issues/187)) ([dc7d6d5](https://github.com/ruckc/truss-ui/commit/dc7d6d543cddf854507478f073373e59b4b3b4b6))
* **typeglyph:** TypeGlyph, --tr-type-* colour tokens, kindOfType/kindOfValue and DataTable Column.dataType (closes [#204](https://github.com/ruckc/truss-ui/issues/204)) ([2d84dd7](https://github.com/ruckc/truss-ui/commit/2d84dd7afc6608923ccbdd7677a0719f2284259f))

### Bug Fixes

* **code:** CodeBlock colours with the built-in highlighter unless Monaco is already loaded (closes [#196](https://github.com/ruckc/truss-ui/issues/196)) ([22b41f9](https://github.com/ruckc/truss-ui/commit/22b41f95a9f9490c4a3a11bc78451b05396a71bb))
* **datatable:** keep the coarse-pointer resize grip off the header label (closes [#194](https://github.com/ruckc/truss-ui/issues/194)) ([c8f0464](https://github.com/ruckc/truss-ui/commit/c8f04641c1853177fe8c3717fba23abb320e2ba7))
* **dnd:** tag the live region; test isolation for clipboard stubs and the Button count name ([7de7a02](https://github.com/ruckc/truss-ui/commit/7de7a02bd8035c1c89986dabd556df5623a76522)), closes [#205](https://github.com/ruckc/truss-ui/issues/205)
* **docs:** DataTable link on the utilities page; coverage merges across dev servers ([6edc86a](https://github.com/ruckc/truss-ui/commit/6edc86a9fdc31dd91a584b936fa7257bfa9829a8))
* **docs:** ItemList demo rows link to real pages ([52486f6](https://github.com/ruckc/truss-ui/commit/52486f642f3f6c71c1e83f35b8091bdc47feba0d)), closes [#r1](https://github.com/ruckc/truss-ui/issues/r1) [#r2](https://github.com/ruckc/truss-ui/issues/r2)
* **shell:** render the bottomNav snippet inside .shell; type the coverage normalizer ([fd2ab4c](https://github.com/ruckc/truss-ui/commit/fd2ab4c34fb8ba4eee40923bdc66824143575694))
* **tooltip:** do not open on tap on touch screens, including icon-only button tips (closes [#193](https://github.com/ruckc/truss-ui/issues/193)) ([fa71d55](https://github.com/ruckc/truss-ui/commit/fa71d552baa5f3363c5bcb3320185b97433393d6))

## [1.34.0](https://github.com/ruckc/truss-ui/compare/v1.33.1...v1.34.0) (2026-11-13)

### Features

* MenuButton trigger, Menu header entry, Card media placeholder, auto tooltips on icon-only buttons and new icons (closes [#190](https://github.com/ruckc/truss-ui/issues/190)) ([fd1a26d](https://github.com/ruckc/truss-ui/commit/fd1a26d2f91c2a83e85788dafa73d298e9cff732))

## [1.33.1](https://github.com/ruckc/truss-ui/compare/v1.33.0...v1.33.1) (2026-11-13)

### Bug Fixes

* **toaster:** clear BottomNav and the on-screen keyboard (closes [#189](https://github.com/ruckc/truss-ui/issues/189)) ([896e955](https://github.com/ruckc/truss-ui/commit/896e9556394f2166dad4733d1698989a073579fb))

## [1.33.0](https://github.com/ruckc/truss-ui/compare/v1.32.1...v1.33.0) (2026-11-13)

### Features

* **dialog:** keep Dialog, Drawer and FormDialog usable above the on-screen keyboard (closes [#188](https://github.com/ruckc/truss-ui/issues/188)) ([184d04f](https://github.com/ruckc/truss-ui/commit/184d04f7999f0833db2e626ecc8497eb6350762e))

### Bug Fixes

* **test:** keep each SSR test file's coverage instead of the last one's ([b9badf8](https://github.com/ruckc/truss-ui/commit/b9badf89fd0807bd7723a0c3c5b73628c0c03b50)), closes [#188](https://github.com/ruckc/truss-ui/issues/188)

## [1.32.1](https://github.com/ruckc/truss-ui/compare/v1.32.0...v1.32.1) (2026-11-13)

### Bug Fixes

* **shell:** contain absolute descendants of scroll panes and harden visually-hidden (closes [#186](https://github.com/ruckc/truss-ui/issues/186)) ([3ccfbdb](https://github.com/ruckc/truss-ui/commit/3ccfbdb843fb80a93d983fcb20e756c519f36b15))

## [1.32.0](https://github.com/ruckc/truss-ui/compare/v1.31.0...v1.32.0) (2026-11-13)

### Features

* **provider-button:** add Microsoft, Apple, Facebook and GitHub providers and custom provider specs (closes [#185](https://github.com/ruckc/truss-ui/issues/185)) ([92afea2](https://github.com/ruckc/truss-ui/commit/92afea28d8f21a1febb288c59dfcc620003de0ad))
* **provider-button:** add ProviderButton with Google sign-in branding (closes [#184](https://github.com/ruckc/truss-ui/issues/184)) ([e217130](https://github.com/ruckc/truss-ui/commit/e2171302781913ea27a137e49d5bf6eabcf936b3))

## [1.31.0](https://github.com/ruckc/truss-ui/compare/v1.30.0...v1.31.0) (2026-11-13)

### Features

* **bottomnav:** BottomNav, Shell bottomNav slot, --tr-bottomnav-h, Navbar menuHiddenBelow, NARROW_BREAKPOINT, book and cart icons (closes [#181](https://github.com/ruckc/truss-ui/issues/181)) ([22ea497](https://github.com/ruckc/truss-ui/commit/22ea4979776bc8946b7733bdbf5461b397bf6f52))
* **button:** collapseLabelBelow accepts true, no {[@html](https://github.com/html)}, passes through MenuButton and SplitButton (closes [#182](https://github.com/ruckc/truss-ui/issues/182)) ([d04e819](https://github.com/ruckc/truss-ui/commit/d04e81982414fa238c576a98a4c633dbaee302a9))
* **button:** collapseLabelBelow collapses the label to an icon-only button on narrow viewports (closes [#182](https://github.com/ruckc/truss-ui/issues/182)) ([8e40d43](https://github.com/ruckc/truss-ui/commit/8e40d436e07232804d48d6edb4b82b3bc19cf42d))
* **forms:** accept remote form() .as() spreads and an issues prop on form controls (closes [#183](https://github.com/ruckc/truss-ui/issues/183)) ([092612f](https://github.com/ruckc/truss-ui/commit/092612f3af7fa4e4bbcbc0fbeae4b7ca893a1487))

## [1.30.0](https://github.com/ruckc/truss-ui/compare/v1.29.0...v1.30.0) (2026-11-13)

### Features

* **datatable:** inline header icon and header snippet (closes [#180](https://github.com/ruckc/truss-ui/issues/180)) ([08f383d](https://github.com/ruckc/truss-ui/commit/08f383dbc6a7f4d99f7781d37a2f20ac051c21d0))
* **map:** fit-safe view props, label declutter, tooltips, cluster styling, legend titles, geometry type and idBy ([090124e](https://github.com/ruckc/truss-ui/commit/090124ee6f5d4d0a6773e0d36c4cae21b3c1a273)), closes [#179](https://github.com/ruckc/truss-ui/issues/179)

## [1.29.0](https://github.com/ruckc/truss-ui/compare/v1.28.0...v1.29.0) (2026-11-13)

### Features

* **map:** data-driven styling and clustering/heatmap for large point sets ([c5f7b1b](https://github.com/ruckc/truss-ui/commit/c5f7b1bf61acd26a9e514c8d6b68ac037359b9ff))
* **map:** per-feature GeoJSON styles, feature popups and selection ([5d3f406](https://github.com/ruckc/truss-ui/commit/5d3f4060b3f4f4e8419bf6af939962d442db7120))
* **map:** README in the package, docs and demo for the new map features ([e372774](https://github.com/ruckc/truss-ui/commit/e3727748704e243e9d26d2739b6c0540a0924024))
* **map:** regenerate API docs for the new truss-ol props ([e7aa1b1](https://github.com/ruckc/truss-ui/commit/e7aa1b1beb098255a8fc1c785e77d7e2507e9a3d)), closes [#178](https://github.com/ruckc/truss-ui/issues/178)

## [1.28.0](https://github.com/ruckc/truss-ui/compare/v1.27.0...v1.28.0) (2026-11-13)

### Features

* selectable list rows with trailing actions ([e2e5b0a](https://github.com/ruckc/truss-ui/commit/e2e5b0ad618c027d0241e5d6f9ea04473c8a11cb)), closes [#177](https://github.com/ruckc/truss-ui/issues/177)

### Bug Fixes

* **form-dialog:** no derived reads after unmount ([47fea67](https://github.com/ruckc/truss-ui/commit/47fea676dead4341c37285ac87274cb96dc8cf33))

## [1.27.0](https://github.com/ruckc/truss-ui/compare/v1.26.1...v1.27.0) (2026-11-12)

### Features

* **form-dialog:** steps ([db22f4f](https://github.com/ruckc/truss-ui/commit/db22f4f81f3a26daf07007832961ca2bf2a6023d))
* rest attributes on ProgressBar, EmptyState and MultiSelect ([3dd5fac](https://github.com/ruckc/truss-ui/commit/3dd5fac27dbdf17bf21578f98cc33278d7ac39d8))

### Bug Fixes

* **select:** accept aria-label, keep option descriptions out of option names ([ec80cb9](https://github.com/ruckc/truss-ui/commit/ec80cb941cee564fee60d872fd2df14c17c63d59)), closes [#176](https://github.com/ruckc/truss-ui/issues/176)

## [1.26.1](https://github.com/ruckc/truss-ui/compare/v1.26.0...v1.26.1) (2026-11-12)

### Bug Fixes

* **charts:** robust brush and pan drags ([a6b9275](https://github.com/ruckc/truss-ui/commit/a6b92753996ccf5e43fa7125af53bae8c3523be4))
* **code:** robust DiffView overview ruler drag ([e6485c6](https://github.com/ruckc/truss-ui/commit/e6485c6f1a6312b8c09005114039a241ff30f6a9)), closes [#174](https://github.com/ruckc/truss-ui/issues/174)
* **form-dialog:** server render with derive and rows fields together ([4dee7b0](https://github.com/ruckc/truss-ui/commit/4dee7b0206159994ee20003d0c6a7054ac7f6d1f)), closes [#176](https://github.com/ruckc/truss-ui/issues/176)
* **graph:** robust pointer drags ([77ad252](https://github.com/ruckc/truss-ui/commit/77ad2526f03ddfac7b40b0d5f37d757108c09661))

## [1.26.0](https://github.com/ruckc/truss-ui/compare/v1.25.0...v1.26.0) (2026-11-12)

### Features

* shared startDrag helper ([12af49a](https://github.com/ruckc/truss-ui/commit/12af49a575cf6819606677a68bc7755f748f28c8)), closes [#174](https://github.com/ruckc/truss-ui/issues/174)

### Bug Fixes

* **graph:** keep back-edge and self-loop labels off the cards ([8bb58c5](https://github.com/ruckc/truss-ui/commit/8bb58c5d9c39a682fb1797af166ca4440cde790a)), closes [#175](https://github.com/ruckc/truss-ui/issues/175)
* robust pointer drags in GridLayout, ReorderList, Tabs, Tree, SplitPane, ImageCompare, Slider, ColorPicker, Shell, FloatingPanel, DataTable ([ef7f6de](https://github.com/ruckc/truss-ui/commit/ef7f6de0ad95a09c77a8971c41c26c1470cb4d15)), closes [#174](https://github.com/ruckc/truss-ui/issues/174)

## [1.25.0](https://github.com/ruckc/truss-ui/compare/v1.24.0...v1.25.0) (2026-11-12)

### Features

* **form-dialog:** derived fields ([d430369](https://github.com/ruckc/truss-ui/commit/d430369d0d9e15d5ff319d4c5909afb75104ee87))
* **form-dialog:** repeatable rows ([ce1d724](https://github.com/ruckc/truss-ui/commit/ce1d724c74a864b541c1b8670a68698bbcc4a6f6))
* FormDialog file field, MenuItem tooltip, defineField helpers ([96a9659](https://github.com/ruckc/truss-ui/commit/96a96592320485c6c6b784bd2390bf9ecf33cb08)), closes [#171](https://github.com/ruckc/truss-ui/issues/171)
* **graph:** layered layout widens rank gaps to fit edge labels, layout() takes gapX/gapY ([caee5cf](https://github.com/ruckc/truss-ui/commit/caee5cf69b13a7a7e7f2d0313565053e4be831f4)), closes [#172](https://github.com/ruckc/truss-ui/issues/172)
* **icons:** folder-plus and file-plus ([43c998f](https://github.com/ruckc/truss-ui/commit/43c998f181a41a8acb49f8aa879dbcae51219c85)), closes [#161](https://github.com/ruckc/truss-ui/issues/161)

### Bug Fixes

* **graph:** keep the zoom controls off the nodes with fit="width" ([a99aa02](https://github.com/ruckc/truss-ui/commit/a99aa026b4652725add10a2e388e052d1d9d8312)), closes [#173](https://github.com/ruckc/truss-ui/issues/173)

## [1.24.0](https://github.com/ruckc/truss-ui/compare/v1.23.1...v1.24.0) (2026-11-12)

### Features

* **graph:** static scroll-through mode, wrapped card text, small-screen minimap ([50f10b7](https://github.com/ruckc/truss-ui/commit/50f10b79f2e7014636ee0c31d591055cee5f0e29)), closes [#164](https://github.com/ruckc/truss-ui/issues/164) [#165](https://github.com/ruckc/truss-ui/issues/165) [#169](https://github.com/ruckc/truss-ui/issues/169)
* **table:** sticky first column and header snippets ([8390acc](https://github.com/ruckc/truss-ui/commit/8390accb96edf31daa517b2afed553ad4f22a768)), closes [#170](https://github.com/ruckc/truss-ui/issues/170)

### Bug Fixes

* **code:** DiffFiles and DiffView roots no longer shrink in a scrolling flex column ([50f2965](https://github.com/ruckc/truss-ui/commit/50f2965ae5bcb2a84159c4fe4499582ed188a138)), closes [#159](https://github.com/ruckc/truss-ui/issues/159)
* **graph:** autoLayout keeps the forward order through cycles ([37c3914](https://github.com/ruckc/truss-ui/commit/37c39143acaff2c5ec7eca8237a609388bdf3811)), closes [#167](https://github.com/ruckc/truss-ui/issues/167)
* **graph:** spread edge labels so fan-outs do not overlap ([74d57e4](https://github.com/ruckc/truss-ui/commit/74d57e44ec9aef7b02e6a92c85cbfcd64e9bfdcb)), closes [#168](https://github.com/ruckc/truss-ui/issues/168)
* **graph:** straight TB edges and obstacle-aware step routing ([2781e6d](https://github.com/ruckc/truss-ui/commit/2781e6d410aa9ca05034e2aa12aa7befed026187)), closes [#166](https://github.com/ruckc/truss-ui/issues/166)
* **tabs:** line underline no longer overflows the tab list ([db3d970](https://github.com/ruckc/truss-ui/commit/db3d970bd5f2a6f498f95e0404c00c677c6b2dd3)), closes [#163](https://github.com/ruckc/truss-ui/issues/163) [#162](https://github.com/ruckc/truss-ui/issues/162)

## [1.23.1](https://github.com/ruckc/truss-ui/compare/v1.23.0...v1.23.1) (2026-11-12)

### Bug Fixes

* **sidebar:** no horizontal scrollbar when collapsed ([d2917f8](https://github.com/ruckc/truss-ui/commit/d2917f891ce9e3d4cb0c604b53c9b5e4be490ae9)), closes [#160](https://github.com/ruckc/truss-ui/issues/160)

## [1.23.0](https://github.com/ruckc/truss-ui/compare/v1.22.0...v1.23.0) (2026-11-12)

### Features

* **datatable:** persist column widths ([f151b27](https://github.com/ruckc/truss-ui/commit/f151b2780f9ff93ca0125c4e347a16563b5a838f)), closes [#159](https://github.com/ruckc/truss-ui/issues/159)

### Bug Fixes

* **panel:** do not shrink inside a scrolling flex column ([e1b23b9](https://github.com/ruckc/truss-ui/commit/e1b23b9bdcb6e357ca3175252d0d5da6125fbd9f))

## [1.22.0](https://github.com/ruckc/truss-ui/compare/v1.21.0...v1.22.0) (2026-11-12)

### Features

* **code:** MergeView modify/delete conflicts, deletable={false} in binary, auto height in flex parents ([d3a02dc](https://github.com/ruckc/truss-ui/commit/d3a02dc82fe55642748a0d3cf5c2017cf0e928a5)), closes [#156](https://github.com/ruckc/truss-ui/issues/156)

### Bug Fixes

* **datatable:** column resize ends on pointercancel/lost capture, exposes its value, gains maxWidth, bind:widths and oncolumnresize ([f65cf74](https://github.com/ruckc/truss-ui/commit/f65cf7489f792cd54de5a8c88e5d7b6808629519))
* infer string for a select with empty or load-provided options ([9abb4f9](https://github.com/ruckc/truss-ui/commit/9abb4f9b16ebc1d4eaf6e5f1b4bcb7603fd50b29))

## [1.21.0](https://github.com/ruckc/truss-ui/compare/v1.20.1...v1.21.0) (2026-11-10)

### Features

* **code:** MergeView height, delete and binary resolutions, loadAll; /lite configureCodeEditor; CodeBlock follow and maxLines; FormDialog load options; per-fold ids ([12b5225](https://github.com/ruckc/truss-ui/commit/12b5225dbcaa05d6a64f785b3ee7ede8da1fcd67)), closes [#153](https://github.com/ruckc/truss-ui/issues/153) [#154](https://github.com/ruckc/truss-ui/issues/154)

## [1.20.1](https://github.com/ruckc/truss-ui/compare/v1.20.0...v1.20.1) (2026-11-10)

### Bug Fixes

* **navbar:** stop the collapse rule hiding MenuButtons in the bar ([65d9d67](https://github.com/ruckc/truss-ui/commit/65d9d672f1c352619f395931adf75303467f31b4)), closes [#155](https://github.com/ruckc/truss-ui/issues/155)

## [1.20.0](https://github.com/ruckc/truss-ui/compare/v1.19.0...v1.20.0) (2026-11-09)

### Features

* **code:** configureCodeEditor() app-wide editor defaults ([5370aed](https://github.com/ruckc/truss-ui/commit/5370aed4004c5123f0e11ab31ee59339a391e2fe)), closes [#134](https://github.com/ruckc/truss-ui/issues/134)
* **code:** MergeView load(side), stable ids on the diff Expand buttons ([d38c874](https://github.com/ruckc/truss-ui/commit/d38c87446021d767eb267ec19262866278011883))
* **formdialog:** testid prefix, async load on open, document required select default ([ab6513d](https://github.com/ruckc/truss-ui/commit/ab6513db9bdd16390d4439510fcbcb1f8ea23a98))

## [1.19.0](https://github.com/ruckc/truss-ui/compare/v1.18.4...v1.19.0) (2026-11-09)

### Features

* **callout:** forward rest attributes and allow a role override ([2df8e6c](https://github.com/ruckc/truss-ui/commit/2df8e6c7cf1b515ae14ad5fd6cad2989e05ac196)), closes [#139](https://github.com/ruckc/truss-ui/issues/139)
* **chat:** ChatComposer focus(), select(), onkeydown hook and trim option ([0964124](https://github.com/ruckc/truss-ui/commit/09641246e1cdbed20e387eb3302e9f5c3def7f88)), closes [#136](https://github.com/ruckc/truss-ui/issues/136)
* **chat:** QuestionAnswers read-only answered state ([58ad3fb](https://github.com/ruckc/truss-ui/commit/58ad3fb3853750567932cb8f4fdde81a83b69eb0)), closes [#152](https://github.com/ruckc/truss-ui/issues/152)
* **chat:** QuestionForm tabs mode, review option and attention frame ([ababc89](https://github.com/ruckc/truss-ui/commit/ababc89e9413dd328dd683b54bdf082adb6eb70d)), closes [#138](https://github.com/ruckc/truss-ui/issues/138) [#151](https://github.com/ruckc/truss-ui/issues/151)
* **chat:** ToolCall leading snippet, maxOutputLines and inputOpen ([ff04ad5](https://github.com/ruckc/truss-ui/commit/ff04ad54a1db59ebd8eb546431132bce0e5925ac)), closes [#137](https://github.com/ruckc/truss-ui/issues/137)
* **checkbox-group:** labelled fieldset of checkboxes (plus shared harness, tests and docs for [#143](https://github.com/ruckc/truss-ui/issues/143)/[#144](https://github.com/ruckc/truss-ui/issues/144)) ([5d45fdb](https://github.com/ruckc/truss-ui/commit/5d45fdb1ac81bd7398ecc9d869ec090139684f0c)), closes [#149](https://github.com/ruckc/truss-ui/issues/149)
* **code:** make monaco-editor optional and add PatchText ([03e18e1](https://github.com/ruckc/truss-ui/commit/03e18e12dafbbdd2ea9f89bb88d04ed444dab072)), closes [#142](https://github.com/ruckc/truss-ui/issues/142) [#150](https://github.com/ruckc/truss-ui/issues/150)
* **combobox:** bind:text, oninput and onkeydown for typed text ([19ca474](https://github.com/ruckc/truss-ui/commit/19ca474437e59ae7d1c0aacee505e4370a99e22c)), closes [#144](https://github.com/ruckc/truss-ui/issues/144)
* **dialog:** closable, closeOnBackdrop, closeOnEscape and a beforeclose veto ([afc25c9](https://github.com/ruckc/truss-ui/commit/afc25c9211128189872644c4100e47f194e2c021)), closes [#135](https://github.com/ruckc/truss-ui/issues/135)
* **progressbar:** role=meter and valueText (aria-valuetext) ([3415981](https://github.com/ruckc/truss-ui/commit/3415981f56e13a13ca6e28e34c4a1ee382fc1354)), closes [#146](https://github.com/ruckc/truss-ui/issues/146) [#135](https://github.com/ruckc/truss-ui/issues/135) [#140](https://github.com/ruckc/truss-ui/issues/140) [#139](https://github.com/ruckc/truss-ui/issues/139) [#148](https://github.com/ruckc/truss-ui/issues/148)
* **reorder-list:** add a selectable, reorderable ReorderList ([19ddc49](https://github.com/ruckc/truss-ui/commit/19ddc49f1a50e0dd3877983b7de3df7cc25f363f)), closes [#145](https://github.com/ruckc/truss-ui/issues/145)
* **select:** option groups, and ariaLabel wins over a visible label ([3b6a383](https://github.com/ruckc/truss-ui/commit/3b6a383771955f24198e007dfefc44e3fd17ee07)), closes [#140](https://github.com/ruckc/truss-ui/issues/140)
* **table:** add a static Table primitive ([bad8a37](https://github.com/ruckc/truss-ui/commit/bad8a37704fcdabc1947b5cd437a4226179cdd89)), closes [#141](https://github.com/ruckc/truss-ui/issues/141)
* **tabs:** tabId prop exposes tab DOM ids for headless panels ([d6f6f75](https://github.com/ruckc/truss-ui/commit/d6f6f754fc7c98e672235166e8195235eacf08fc)), closes [#147](https://github.com/ruckc/truss-ui/issues/147)
* **tag-input:** suggestion chips and per-tag note/warn ([17af033](https://github.com/ruckc/truss-ui/commit/17af03383f342201e3da8199e1980b86604f3315)), closes [#143](https://github.com/ruckc/truss-ui/issues/143)

### Bug Fixes

* Select, Popover and Dialog mount and open in jsdom; add @ruckc/truss-ui/testing ([3185bf9](https://github.com/ruckc/truss-ui/commit/3185bf95c6e612700cdc5443c49759fc66cb7615)), closes [#146](https://github.com/ruckc/truss-ui/issues/146)

## [1.18.4](https://github.com/ruckc/truss-ui/compare/v1.18.3...v1.18.4) (2026-11-09)

### Bug Fixes

* **line-chart:** size-aware direct labels with leaders, width-aware margin and legend fallback ([d0f5912](https://github.com/ruckc/truss-ui/commit/d0f5912a5678acd043938fc9c51fd620e8c46389)), closes [#133](https://github.com/ruckc/truss-ui/issues/133)

## [1.18.3](https://github.com/ruckc/truss-ui/compare/v1.18.2...v1.18.3) (2026-11-09)

### Bug Fixes

* **card:** clip only the media to the rounded corners ([c161d19](https://github.com/ruckc/truss-ui/commit/c161d19813cc85f3758227adb41cc8a231cd0fbf))
* **colorpicker:** name the swatch after its label ([e833dad](https://github.com/ruckc/truss-ui/commit/e833dadaa0cc358fec95f3d0760c5103aa51f3d7)), closes [#132](https://github.com/ruckc/truss-ui/issues/132)
* field and menu popovers escape clipping ancestors ([d01d3e7](https://github.com/ruckc/truss-ui/commit/d01d3e75c55ff1dafb8a1c05baa2a2b4512470b7))

## [1.18.2](https://github.com/ruckc/truss-ui/compare/v1.18.1...v1.18.2) (2026-11-09)

## [1.18.1](https://github.com/ruckc/truss-ui/compare/v1.18.0...v1.18.1) (2026-11-09)

## [1.18.0](https://github.com/ruckc/truss-ui/compare/v1.17.1...v1.18.0) (2026-11-09)

### Features

* **menu:** meta and description on menu items ([4bf8fbf](https://github.com/ruckc/truss-ui/commit/4bf8fbf1679dca3e2b75f41600a1d65b4ff46c2d)), closes [#131](https://github.com/ruckc/truss-ui/issues/131)

## [1.17.1](https://github.com/ruckc/truss-ui/compare/v1.17.0...v1.17.1) (2026-11-09)

### Bug Fixes

* **accordion:** keep native items opened before hydration ([027d2a9](https://github.com/ruckc/truss-ui/commit/027d2a923d368e1c715ce4289807afa20fddd538)), closes [#130](https://github.com/ruckc/truss-ui/issues/130)

## [1.17.0](https://github.com/ruckc/truss-ui/compare/v1.16.0...v1.17.0) (2026-11-09)

### Features

* **accordion:** native <details> mode, title snippet, ontoggle; header grows with wrapped titles ([a91b7c1](https://github.com/ruckc/truss-ui/commit/a91b7c1b27ad795fa3c0569fad9934ebdca5c4b3)), closes [#127](https://github.com/ruckc/truss-ui/issues/127) [#129](https://github.com/ruckc/truss-ui/issues/129)
* **image:** accept a custom picture child, add position, and stay visible before hydration ([c45aada](https://github.com/ruckc/truss-ui/commit/c45aadae714f24f47752fb7c918b3a0d69b78f72)), closes [#123](https://github.com/ruckc/truss-ui/issues/123)
* **prose:** token-styled wrapper for raw HTML ([ff3625a](https://github.com/ruckc/truss-ui/commit/ff3625a340fa95012fa2ecc1fdeb81f709a5a4ca)), closes [#126](https://github.com/ruckc/truss-ui/issues/126)
* **scroller:** horizontal scroll-snap strip for screenshots and media ([26c17b0](https://github.com/ruckc/truss-ui/commit/26c17b0339c25fceadeeeac6cb04406242c69e9f)), closes [#124](https://github.com/ruckc/truss-ui/issues/124)
* **stat:** marketing-style value and label ([d256e3c](https://github.com/ruckc/truss-ui/commit/d256e3c13a3dd639dcdf329d9b088cf1145a8518)), closes [#125](https://github.com/ruckc/truss-ui/issues/125)

### Bug Fixes

* **navbar:** lazy-load the Drawer and paint collapseBelow correctly on first render ([3c11ef0](https://github.com/ruckc/truss-ui/commit/3c11ef07f98dac4a3c582ebeb75d47b8965339b4)), closes [#128](https://github.com/ruckc/truss-ui/issues/128)

## [1.16.0](https://github.com/ruckc/truss-ui/compare/v1.15.0...v1.16.0) (2026-11-09)

### Features

* **tour:** curved connectors, group targets, re-measuring, stepper and view switching ([c34e76d](https://github.com/ruckc/truss-ui/commit/c34e76de5499e841cb13415debab40100d933a0c)), closes [#122](https://github.com/ruckc/truss-ui/issues/122)

### Bug Fixes

* Escape closes only the topmost layer (docked Drawer and Shell sheet) ([63f696d](https://github.com/ruckc/truss-ui/commit/63f696df1fed1a089a4097f8b1e21cbb3dcd2770)), closes [#121](https://github.com/ruckc/truss-ui/issues/121)

## [1.15.0](https://github.com/ruckc/truss-ui/compare/v1.14.0...v1.15.0) (2026-11-09)

### Features

* **textarea:** mono variant and minRows/maxRows ([d320499](https://github.com/ruckc/truss-ui/commit/d320499ac348732723c21209e2e6534eee6a66ce)), closes [#120](https://github.com/ruckc/truss-ui/issues/120)

## [1.14.0](https://github.com/ruckc/truss-ui/compare/v1.13.0...v1.14.0) (2026-11-08)

### Features

* **code:** CodeEditor trigger characters, rest attributes, files API and auto-surround props ([b03f93f](https://github.com/ruckc/truss-ui/commit/b03f93f07ea3ff3cbffaaf1c13ca544e05e6faff)), closes [#116](https://github.com/ruckc/truss-ui/issues/116)
* **code:** content-sized diff gutters, wrap, status-only file tree, and load/fileExtra/attrs for DiffFiles ([fa6bacb](https://github.com/ruckc/truss-ui/commit/fa6bacbc6aa6113a59e2354efa74f7c08d4a2779)), closes [#115](https://github.com/ruckc/truss-ui/issues/115) [#117](https://github.com/ruckc/truss-ui/issues/117)
* **code:** export the CompletionsOption type ([d527012](https://github.com/ruckc/truss-ui/commit/d52701250475d533a895fb9932f6d1cc838762a2))
* **floating-panel:** cap the height to the parent, scroll the body ([a89572a](https://github.com/ruckc/truss-ui/commit/a89572a62856fcb32cfd9309caa83159a76139b9)), closes [#111](https://github.com/ruckc/truss-ui/issues/111)
* **form-dialog:** button attrs, xl/full sizes, function defaults, all in custom; fix testid and select ([8f9ef88](https://github.com/ruckc/truss-ui/commit/8f9ef88b8a74fa79065c735919e8580af279a003)), closes [#117](https://github.com/ruckc/truss-ui/issues/117)
* **icon:** strokeWidth 'match' for icons from other viewBoxes ([48b12cf](https://github.com/ruckc/truss-ui/commit/48b12cf5cf6c66292b58835b2c1c80661afb0dcf)), closes [#118](https://github.com/ruckc/truss-ui/issues/118)
* **map:** segmented ScaleBar with ratio line (and zone helpers in util) ([a219d6f](https://github.com/ruckc/truss-ui/commit/a219d6f0286ccbbdc4557b43ab264ed7e7a05a61)), closes [#109](https://github.com/ruckc/truss-ui/issues/109)
* **map:** ZoomControl proximity from the map corner ([96c7224](https://github.com/ruckc/truss-ui/commit/96c7224258bd80a6579454fd127191d1be577261)), closes [#114](https://github.com/ruckc/truss-ui/issues/114)
* popover markers, isInside and FloatingPanel closeOnOutside ([72345b0](https://github.com/ruckc/truss-ui/commit/72345b05d71f1b16e12318368d02cbaab7184956)), closes [#112](https://github.com/ruckc/truss-ui/issues/112)
* **shell:** docked bottom-sheet aside and a flush aside body ([cf5b7b6](https://github.com/ruckc/truss-ui/commit/cf5b7b6b465be31c79d3352a4fb461e030de5159)), closes [#119](https://github.com/ruckc/truss-ui/issues/119)
* **tour:** overview header, footer and children; steps without a target ([76f6f57](https://github.com/ruckc/truss-ui/commit/76f6f57b555a7d737ef221c231e1b061824ee37d)), closes [#108](https://github.com/ruckc/truss-ui/issues/108)

### Bug Fixes

* **drawer:** resolve a percentage size against the parent, keep the body scrolling ([565434b](https://github.com/ruckc/truss-ui/commit/565434b8270e82ed43d3be07ac23de1f6ce9da02)), closes [#113](https://github.com/ruckc/truss-ui/issues/113)
* **progressbar:** explicit indeterminate, aria-busy, visible under reduced motion ([f9b7827](https://github.com/ruckc/truss-ui/commit/f9b7827f54065935abe96fc28f6cb71b5b277d0d)), closes [#110](https://github.com/ruckc/truss-ui/issues/110)

## [1.13.0](https://github.com/ruckc/truss-ui/compare/v1.12.1...v1.13.0) (2026-11-08)

### Features

* **code:** DiffView virtual rendering, moved blocks, selection, copy hunk, overview ruler, go to line, inline-word layout ([6c476b3](https://github.com/ruckc/truss-ui/commit/6c476b3461e8fd0d5201bf7d73bed64f2d02265e)), closes [#107](https://github.com/ruckc/truss-ui/issues/107)
* **code:** document dialects, schema, TypeScript setup, widget theming, hotkeys and the adapter-node check ([f0a3cfe](https://github.com/ruckc/truss-ui/commit/f0a3cfea955dd3d4e71600a4d084d0d4ce368dc6)), closes [#106](https://github.com/ruckc/truss-ui/issues/106)
* **code:** MergeView three-way merge ([316cad4](https://github.com/ruckc/truss-ui/commit/316cad4221b74ae086d6d5217d85137f6fe1fc26)), closes [#107](https://github.com/ruckc/truss-ui/issues/107)
* **code:** pure helpers for moved blocks, line selection, inline-word diffs and virtual windows ([ad5cca7](https://github.com/ruckc/truss-ui/commit/ad5cca7847ae86a94ebbb1043036f20e2d3704a6)), closes [#107](https://github.com/ruckc/truss-ui/issues/107)
* **code:** SQL dialects, JSON schema, TypeScript setup, popover-styled widgets, truss hotkeys ([796256f](https://github.com/ruckc/truss-ui/commit/796256f731fa65ea9561bae3ce83e039ff27da4c)), closes [#106](https://github.com/ruckc/truss-ui/issues/106)

### Bug Fixes

* **toaster:** honour prefers-reduced-motion for the toast slide ([508f5f2](https://github.com/ruckc/truss-ui/commit/508f5f2b4224878a55726cede8b4dad0bf3261df))

## [1.12.1](https://github.com/ruckc/truss-ui/compare/v1.12.0...v1.12.1) (2026-11-08)

## [1.12.0](https://github.com/ruckc/truss-ui/compare/v1.11.0...v1.12.0) (2026-11-08)

### Features

* **chat:** add @ruckc/truss-chat with thread, messages, tool calls, composer, status and question form ([b02e13a](https://github.com/ruckc/truss-ui/commit/b02e13aca221296963563d2f0c5f5edcbe255a50)), closes [#105](https://github.com/ruckc/truss-ui/issues/105)
* **chat:** tool call chips with a details dialog, and reasoning blocks ([936c1f5](https://github.com/ruckc/truss-ui/commit/936c1f5f38b37471583958aee7b5afd413edcd5a)), closes [#105](https://github.com/ruckc/truss-ui/issues/105)
* **code:** add @ruckc/truss-code with CodeEditor, CodeBlock, DiffView, DiffFiles and DiffEditor ([d8d4b94](https://github.com/ruckc/truss-ui/commit/d8d4b945dd38ce1c2ba5e6a59c38dad64c1b373a)), closes [#103](https://github.com/ruckc/truss-ui/issues/103) [#104](https://github.com/ruckc/truss-ui/issues/104)
* **dialogs:** dialogs.form() and a declarative <FormDialog> ([3fa0a7a](https://github.com/ruckc/truss-ui/commit/3fa0a7a3646f6c7773ecff4451217e2b79663f82)), closes [#102](https://github.com/ruckc/truss-ui/issues/102)
* **markdown:** add @ruckc/truss-markdown with a safe AST renderer and code highlighting ([7293273](https://github.com/ruckc/truss-ui/commit/729327365ccd475ca86722d2201cf3ade39379c9))
* **markdown:** GFM tables, strikethrough and autolinks ([184ae1f](https://github.com/ruckc/truss-ui/commit/184ae1f49b7be8526878196e8a97a49c9d35fa11)), closes [#105](https://github.com/ruckc/truss-ui/issues/105)

### Bug Fixes

* **chat:** keep following when streamed content outruns the pin's scroll event ([56d90a9](https://github.com/ruckc/truss-ui/commit/56d90a9be125144fa03adeac946614efa33d36f0))
* **tour:** Next and Back act on the page as it is when pressed ([4f3e467](https://github.com/ruckc/truss-ui/commit/4f3e467c6c634de5a5619445ed0159fae0d146ef))

## [1.11.0](https://github.com/ruckc/truss-ui/compare/v1.10.0...v1.11.0) (2026-11-08)

### Features

* **button:** pressed toggle state ([b319c60](https://github.com/ruckc/truss-ui/commit/b319c607f8278d278f0004f976dd0100cd57fcaa)), closes [#91](https://github.com/ruckc/truss-ui/issues/91)
* **dialog:** xl and full sizes and a width prop ([1484314](https://github.com/ruckc/truss-ui/commit/14843148d3635182095e36d815ef66c4aa5bf8d9)), closes [#90](https://github.com/ruckc/truss-ui/issues/90)
* **drawer:** non-modal docked mode ([2ce3ce6](https://github.com/ruckc/truss-ui/commit/2ce3ce630eadbf5c37aae6edf495fe9f24b5eca2)), closes [#88](https://github.com/ruckc/truss-ui/issues/88)
* **floating-panel:** padding option ([c9b19a4](https://github.com/ruckc/truss-ui/commit/c9b19a4d374a6665a92fa06e3407389ddf065d2b)), closes [#95](https://github.com/ruckc/truss-ui/issues/95)
* forward rest props on Graph root; fieldClass/fieldAttrs on field components ([7267989](https://github.com/ruckc/truss-ui/commit/72679892c93bc5cb0c52a9413d8398d469e6b4ea)), closes [#100](https://github.com/ruckc/truss-ui/issues/100)
* **icon:** per-icon strokeWidth on IconDef and Icon prop ([6fdb08c](https://github.com/ruckc/truss-ui/commit/6fdb08cde1da44d526371d9d8ca3c769624db9e4))
* **icons:** expand the built-in set ([80816e7](https://github.com/ruckc/truss-ui/commit/80816e72a5083e4a2a890cfe267684fa5bc39e30)), closes [#97](https://github.com/ruckc/truss-ui/issues/97) [#93](https://github.com/ruckc/truss-ui/issues/93)
* **icons:** sun, moon, monitor, chat, sign-in and sign-out ([83235e9](https://github.com/ruckc/truss-ui/commit/83235e9de9ad9f184447de0b01f66e38a3df85cf)), closes [#86](https://github.com/ruckc/truss-ui/issues/86)
* label and description on Switch and Checkbox ([1462732](https://github.com/ruckc/truss-ui/commit/14627324318405667d55b1512159617276d5b5c6)), closes [#92](https://github.com/ruckc/truss-ui/issues/92)
* **map:** standalone ZoomControl, Compass, ScaleBar and Attribution ([bc73d33](https://github.com/ruckc/truss-ui/commit/bc73d33f11a7bbff7ea40291e6fc124e87f9855a)), closes [#96](https://github.com/ruckc/truss-ui/issues/96)
* **shell:** asideNarrow panel mode, restore aside on widen, storageKey ([39b2f3c](https://github.com/ruckc/truss-ui/commit/39b2f3cc3ea0ad553baa6e2a14947ed1cb04c7f0)), closes [#98](https://github.com/ruckc/truss-ui/issues/98)
* **stat-tile:** size="auto" follows its container ([9fd12b5](https://github.com/ruckc/truss-ui/commit/9fd12b5542951e7de831f4821f8c5a0e2c4cf98a)), closes [#101](https://github.com/ruckc/truss-ui/issues/101)
* Tour component with spotlight and callouts ([500fdca](https://github.com/ruckc/truss-ui/commit/500fdcaf772667d9b6181cdc066b0238ebefa6a2)), closes [#89](https://github.com/ruckc/truss-ui/issues/89)

### Bug Fixes

* 16px field text on touch screens ([c2394f0](https://github.com/ruckc/truss-ui/commit/c2394f0c0c48cb5cc6f2154376e990122b6da3e4)), closes [#94](https://github.com/ruckc/truss-ui/issues/94)
* **icons:** redraw cog as a gear ([c49a840](https://github.com/ruckc/truss-ui/commit/c49a8401e477d6423bbf78b9c445415b90856e73))
* **list:** no marker indent when marker="none" ([f326395](https://github.com/ruckc/truss-ui/commit/f326395af637bab32e4b03e594cabc11ca29d81a)), closes [#87](https://github.com/ruckc/truss-ui/issues/87)
* **types:** omit DOM handler types that collide with custom callback props ([85d2e04](https://github.com/ruckc/truss-ui/commit/85d2e04cfcf98100a33b0313f4741ad12e37e548)), closes [#99](https://github.com/ruckc/truss-ui/issues/99)

## [1.10.0](https://github.com/ruckc/truss-ui/compare/v1.9.0...v1.10.0) (2026-11-08)

### Features

* **charts:** ColorScale custom gradient and stops ([1864a95](https://github.com/ruckc/truss-ui/commit/1864a95bd1451de6db6b029cb1f24b0a20a23da6)), closes [#80](https://github.com/ruckc/truss-ui/issues/80)
* **charts:** height="fill" on every chart ([21f2f30](https://github.com/ruckc/truss-ui/commit/21f2f309818c62b33688a88032a36078e944c85e)), closes [#84](https://github.com/ruckc/truss-ui/issues/84)
* forward rest attributes and class on Combobox ([db98008](https://github.com/ruckc/truss-ui/commit/db9800811f01a849eacab57e2c2bcf620239593f)), closes [#82](https://github.com/ruckc/truss-ui/issues/82)
* **icon:** any px size and spin ([87a012f](https://github.com/ruckc/truss-ui/commit/87a012f4443c785ce2750300f4f1fe7c677d8dfc))
* onchange on Tabs and SegmentedControl, narrower Select onchange type ([db09d25](https://github.com/ruckc/truss-ui/commit/db09d251b4a99a1ecb65b7d5cbdefc1d1089fcf0)), closes [#83](https://github.com/ruckc/truss-ui/issues/83) [#82](https://github.com/ruckc/truss-ui/issues/82)
* option descriptions on ChipGroup and RadioGroup ([2c39b6a](https://github.com/ruckc/truss-ui/commit/2c39b6a9e424f126bde5822732226f96567dcebf)), closes [#85](https://github.com/ruckc/truss-ui/issues/85) [#82](https://github.com/ruckc/truss-ui/issues/82)
* typed rest and test-id forwarding on remaining components ([efcd332](https://github.com/ruckc/truss-ui/commit/efcd33218c0be17a512d7fa0a0ceea1773f201ad)), closes [#82](https://github.com/ruckc/truss-ui/issues/82)

## [1.9.0](https://github.com/ruckc/truss-ui/compare/v1.8.0...v1.9.0) (2026-11-07)

### Features

* **charts:** DensityChart highlights, custom tooltip, fill height and colour key ([7a5f7d0](https://github.com/ruckc/truss-ui/commit/7a5f7d07fd8dcd1f9e8e6d7a09066ce1656f6fa4)), closes [#81](https://github.com/ruckc/truss-ui/issues/81)

## [1.8.0](https://github.com/ruckc/truss-ui/compare/v1.7.0...v1.8.0) (2026-11-07)

### Features

* async undoable toasts and busy confirm dialogs ([483b9fe](https://github.com/ruckc/truss-ui/commit/483b9fe2e4e3d85238f6839f054878ec3a1a025e)), closes [#75](https://github.com/ruckc/truss-ui/issues/75)
* **datatable:** height="fill" to fill the parent's height ([eb79855](https://github.com/ruckc/truss-ui/commit/eb798552bf8e47a679735a2fc5b5f4e4e1558aaa)), closes [#77](https://github.com/ruckc/truss-ui/issues/77)
* **datatable:** inline cell editing ([f320f1a](https://github.com/ruckc/truss-ui/commit/f320f1a632e68ae0e6a3ee57c9154873ecd1288a)), closes [#77](https://github.com/ruckc/truss-ui/issues/77)
* **graph:** incremental layout with pinned nodes ([e407e1f](https://github.com/ruckc/truss-ui/commit/e407e1fdb2da40dd71c4eda04168679a7eb48770))
* **graph:** node callbacks, categorical colours, overlays inside nodes ([5dc1799](https://github.com/ruckc/truss-ui/commit/5dc1799e847fc41616d3b3bf46f695851d8db1de)), closes [#78](https://github.com/ruckc/truss-ui/issues/78)
* IconSource everywhere and TreeNode badge, description and data ([ada41a9](https://github.com/ruckc/truss-ui/commit/ada41a9c0c6fdd04f0674fff9b54ffa01235d412)), closes [#79](https://github.com/ruckc/truss-ui/issues/79)
* **split-pane:** pixel sizes, persistence and collapsible panes ([65b9cc2](https://github.com/ruckc/truss-ui/commit/65b9cc26cc74b14e65a8ca313dd4a37d61162b53)), closes [#76](https://github.com/ruckc/truss-ui/issues/76)
* **tabs:** headless strip and fill mode ([5681bb4](https://github.com/ruckc/truss-ui/commit/5681bb4f5184a22e8389e7dcc2fa58b9173c9c10)), closes [#74](https://github.com/ruckc/truss-ui/issues/74)
* value onchange callbacks on Select, Switch and Checkbox ([34fa0ac](https://github.com/ruckc/truss-ui/commit/34fa0acdef38c9253c8768196a736af78effb271)), closes [#73](https://github.com/ruckc/truss-ui/issues/73)

## [1.7.0](https://github.com/ruckc/truss-ui/compare/v1.6.0...v1.7.0) (2026-11-07)

### Features

* **charts:** BarChart reference lines and per-bar details ([f60fc23](https://github.com/ruckc/truss-ui/commit/f60fc23732333edabc81bda189c5762fd3597de8)), closes [#68](https://github.com/ruckc/truss-ui/issues/68)
* **charts:** ColorScale legend and sequential/diverging palettes ([45cbd63](https://github.com/ruckc/truss-ui/commit/45cbd631b24b6826f9b454c05e788602d5490309)), closes [#70](https://github.com/ruckc/truss-ui/issues/70)
* **charts:** DensityChart canvas plot for large point sets ([3586839](https://github.com/ruckc/truss-ui/commit/3586839c25092ab4ad90f63600aa295a3001aaf6)), closes [#69](https://github.com/ruckc/truss-ui/issues/69)
* **charts:** LineChart band, fill height, xFormat, reference lines and log scales ([e4b3879](https://github.com/ruckc/truss-ui/commit/e4b38793ae6b54882c880bdda9858818dadcfcb5)), closes [#67](https://github.com/ruckc/truss-ui/issues/67)
* **charts:** StatTile size and value-size token ([4611dbd](https://github.com/ruckc/truss-ui/commit/4611dbde2f6cf71c469941175a4d086810b8b112)), closes [#66](https://github.com/ruckc/truss-ui/issues/66)
* **file-upload:** paste, onfiles, list and prompt options ([e6bbf55](https://github.com/ruckc/truss-ui/commit/e6bbf55cea5f249e4652d8fa30857e4cde83f528)), closes [#64](https://github.com/ruckc/truss-ui/issues/64)
* FloatingPanel overlay with autohide ([4c4b844](https://github.com/ruckc/truss-ui/commit/4c4b84474babc3bfe4dadfbf75aab9f821ec0e96)), closes [#72](https://github.com/ruckc/truss-ui/issues/72)
* FloatingTip pointer-following tooltip ([6a0281c](https://github.com/ruckc/truss-ui/commit/6a0281cb6982ab970e1f012c36bb3a36fcb675ae)), closes [#71](https://github.com/ruckc/truss-ui/issues/71)
* ImageCompare before/after slider ([602e859](https://github.com/ruckc/truss-ui/commit/602e8595c99d281c113f225bd20aa9c6303192fb)), closes [#63](https://github.com/ruckc/truss-ui/issues/63)
* **slider:** nullable value with an enable switch ([28c48c2](https://github.com/ruckc/truss-ui/commit/28c48c22c008fbe8756375294392a7295ea20c87)), closes [#65](https://github.com/ruckc/truss-ui/issues/65)

### Bug Fixes

* **charts:** DensityChart redraws when the OS colour scheme changes ([36772b0](https://github.com/ruckc/truss-ui/commit/36772b071e35902a1e5871f8cdc3151f62cd86e0))

## [1.6.0](https://github.com/ruckc/truss-ui/compare/v1.5.1...v1.6.0) (2026-11-07)

### Features

* accept IconSource for every icon prop ([b14030c](https://github.com/ruckc/truss-ui/commit/b14030c0be3724a5b80c7b565a3124be462f7be4)), closes [#55](https://github.com/ruckc/truss-ui/issues/55)
* **charts:** per-series colour override ([5f2a0f8](https://github.com/ruckc/truss-ui/commit/5f2a0f859fa132a694e28a3bb03b8ed5785397af)), closes [#56](https://github.com/ruckc/truss-ui/issues/56)
* **commands:** hide inline shortcuts and a > command mode ([b0fdc83](https://github.com/ruckc/truss-ui/commit/b0fdc835b58dbed2b4e86871027dba8c6e3ef05d)), closes [#53](https://github.com/ruckc/truss-ui/issues/53)
* **datatable:** per-column cell snippets and a default fallback ([8512332](https://github.com/ruckc/truss-ui/commit/85123326cab898f910060a089680dbe3db38ba24)), closes [#57](https://github.com/ruckc/truss-ui/issues/57)
* **file-upload:** replace mode and handled failures ([1531a7c](https://github.com/ruckc/truss-ui/commit/1531a7c7084ef246f9566bc1e09ed298cd64d7f5)), closes [#60](https://github.com/ruckc/truss-ui/issues/60)
* forward test ids and rest attributes on composites ([5f76aec](https://github.com/ruckc/truss-ui/commit/5f76aecc207300c4561c1b7ca3c352423f1f8d5e)), closes [#54](https://github.com/ruckc/truss-ui/issues/54)
* **navbar:** brand slot ([08b2aee](https://github.com/ruckc/truss-ui/commit/08b2aee12daf25abaf11b3ff26a3e4106c28b11a)), closes [#51](https://github.com/ruckc/truss-ui/issues/51)
* **number-input:** onchange and allowEmpty ([54c83c5](https://github.com/ruckc/truss-ui/commit/54c83c506210045379d7cae3bf8c57e9ca6e26ec)), closes [#58](https://github.com/ruckc/truss-ui/issues/58)
* **select:** nullable option value ([f7f5ce2](https://github.com/ruckc/truss-ui/commit/f7f5ce2903f3255012d9dec939a4c7d1ee2e2a4c)), closes [#59](https://github.com/ruckc/truss-ui/issues/59)
* **sidebar:** shortcut tooltip, IconSource icons and per-item attrs ([68ba33c](https://github.com/ruckc/truss-ui/commit/68ba33cfb46d98f68d55e4622b78af4cc8a73d72)), closes [#51](https://github.com/ruckc/truss-ui/issues/51)
* **slider:** synced number input ([d9a4d66](https://github.com/ruckc/truss-ui/commit/d9a4d666fd35335a903fd724517725d9f47a7ca6)), closes [#61](https://github.com/ruckc/truss-ui/issues/61)
* **tabs:** tabExtra snippet for document tabs ([09494e4](https://github.com/ruckc/truss-ui/commit/09494e41cbe65f8571f97ba1afe3481e1bef9cb9)), closes [#52](https://github.com/ruckc/truss-ui/issues/52)

## [1.5.1](https://github.com/ruckc/truss-ui/compare/v1.5.0...v1.5.1) (2026-11-07)

### Bug Fixes

* **charts:** donut shows 0% instead of NaN% when the visible total is 0 ([e40cd12](https://github.com/ruckc/truss-ui/commit/e40cd12db1b2f26ee7e7f5333291df3bcfd27914))
* **graph:** anchor default ports in the middle of their side ([3b9bb29](https://github.com/ruckc/truss-ui/commit/3b9bb2902cb0c1d915a1b3a3aadc6f1f505b7b18))
* **graph:** skip the post-layout fit when the graph is already unmounted ([679e49e](https://github.com/ruckc/truss-ui/commit/679e49ea16a726dbb372e312a6762ced23827466))
* **keys:** spell camel-cased keys correctly in aria-keyshortcuts ([994b735](https://github.com/ruckc/truss-ui/commit/994b735c43d4b5a7318a60c02825254ab7dc16d4))
* **Slider:** keep the thumb focused after a pointer press on the track ([61da2af](https://github.com/ruckc/truss-ui/commit/61da2af20d1507c39725a9b262fef5c3d68ff585))

## [1.5.0](https://github.com/ruckc/truss-ui/compare/v1.4.0...v1.5.0) (2026-11-07)

### Features

* **list:** lead-in for list items ([e323b2a](https://github.com/ruckc/truss-ui/commit/e323b2a50c71369d51fdfe7115debd65e4553dd8)), closes [#50](https://github.com/ruckc/truss-ui/issues/50)
* **navlink:** inline variant for footer link groups ([0ae4652](https://github.com/ruckc/truss-ui/commit/0ae4652a79bdec9986891f73327f978c6dc5ae04)), closes [#49](https://github.com/ruckc/truss-ui/issues/49)

### Bug Fixes

* **tokens:** route remaining primary text through --tr-primary-text ([1310dbf](https://github.com/ruckc/truss-ui/commit/1310dbff166bf62cac63c0aaffca2a1dca9baf7c)), closes [#48](https://github.com/ruckc/truss-ui/issues/48)

## [1.4.0](https://github.com/ruckc/truss-ui/compare/v1.3.0...v1.4.0) (2026-11-07)

### Features

* **footer:** add contained option and brand, meta, links snippets ([d4b70a5](https://github.com/ruckc/truss-ui/commit/d4b70a5d44663a507843ca0e09b51918dcba1c5a)), closes [#41](https://github.com/ruckc/truss-ui/issues/41) [#42](https://github.com/ruckc/truss-ui/issues/42)
* **list:** List and ListItem prose list primitives ([256df2e](https://github.com/ruckc/truss-ui/commit/256df2ed9317691048f7bf3b2e04fefeb256bec5)), closes [#43](https://github.com/ruckc/truss-ui/issues/43)
* **navbar:** add menuAlign and contained options ([a035f68](https://github.com/ruckc/truss-ui/commit/a035f682ef13540276e29231c83de032059cb4be)), closes [#40](https://github.com/ruckc/truss-ui/issues/40)
* **tokens:** text colour roles for primary and secondary ([d461e19](https://github.com/ruckc/truss-ui/commit/d461e19f56c8b0039576a5ec843c3e4fe7d3ba36)), closes [#44](https://github.com/ruckc/truss-ui/issues/44)

### Bug Fixes

* **docs:** API tables for union-typed props (Button, Card) ([dddf90d](https://github.com/ruckc/truss-ui/commit/dddf90da8be5556e71f4738e22fe9fe8a8cb3502))
* **footer:** keep end right-aligned when there is no center region ([9fae4cf](https://github.com/ruckc/truss-ui/commit/9fae4cf857102e07f035ef8b9923f645e23de1a1))
* **tokens:** leave text colour roles unset so subtree re-theming still works ([668474a](https://github.com/ruckc/truss-ui/commit/668474ae5e9ba81cde7ebffc8f14e641ce70bfa8))

## [1.3.0](https://github.com/ruckc/truss-ui/compare/v1.2.0...v1.3.0) (2026-11-07)

### Features

* **charts:** ScatterChart and StatTile ([b52b502](https://github.com/ruckc/truss-ui/commit/b52b5024a984c0507ee7f5d0708e7b23dc4b6689)), closes [#36](https://github.com/ruckc/truss-ui/issues/36)
* **charts:** stacked and 100% stacked LineChart area ([b9c6b2d](https://github.com/ruckc/truss-ui/commit/b9c6b2dee4748f59c26ff7ebf4be92868aff7a43)), closes [#36](https://github.com/ruckc/truss-ui/issues/36)
* **commands:** hotkey registry, command palette and shortcut sheet ([68f0396](https://github.com/ruckc/truss-ui/commit/68f039642092da6410ed228b030475a4c6a471b4)), closes [#23](https://github.com/ruckc/truss-ui/issues/23)
* **datatable:** typed columns, row actions, copy/export, streaming state ([ce885b1](https://github.com/ruckc/truss-ui/commit/ce885b1174ddf81c7faca59a9558363cf03187db)), closes [#27](https://github.com/ruckc/truss-ui/issues/27) [#28](https://github.com/ruckc/truss-ui/issues/28) [#29](https://github.com/ruckc/truss-ui/issues/29) [#30](https://github.com/ruckc/truss-ui/issues/30)
* **density:** global compact/default/comfortable density modes ([4e504e5](https://github.com/ruckc/truss-ui/commit/4e504e51cba20d2dae48024b5314e6f62ce1f829)), closes [#31](https://github.com/ruckc/truss-ui/issues/31)
* **graph:** explorer mode (viewer API, shapes, legend, read-only traversal, large graphs) ([c2cd8b7](https://github.com/ruckc/truss-ui/commit/c2cd8b7d20a0a8ec623070924445d62aec9c6585)), closes [#35](https://github.com/ruckc/truss-ui/issues/35)
* **graph:** force and radial layouts ([12582f5](https://github.com/ruckc/truss-ui/commit/12582f510fb71198abaea096cd18ad8edf9eb297)), closes [#35](https://github.com/ruckc/truss-ui/issues/35)
* **grid-layout:** GridLayout drag/resize tile grid ([a1fffc5](https://github.com/ruckc/truss-ui/commit/a1fffc536bbc463bf09a643283f2158e0049ac46)), closes [#37](https://github.com/ruckc/truss-ui/issues/37)
* **grid-layout:** pure layout engine ([d4235ad](https://github.com/ruckc/truss-ui/commit/d4235adc716fb71de0e060f5ca368553bf0145b5)), closes [#37](https://github.com/ruckc/truss-ui/issues/37)
* **hovercard:** preview card with hover intent, async load and long-press ([74e5f82](https://github.com/ruckc/truss-ui/commit/74e5f82815de1ed8bc8196e6ec852012909ce044)), closes [#33](https://github.com/ruckc/truss-ui/issues/33)
* **kbd:** keys utilities and a Kbd component ([c7db8c9](https://github.com/ruckc/truss-ui/commit/c7db8c9232010cd67ae9e366bc41ad56aabdd7b5))
* **popover:** placement prop ([91c77b9](https://github.com/ruckc/truss-ui/commit/91c77b9d68ec90e88eede6487b499cf25902fb6c))
* **skeleton:** table, tree, card and header layout presets ([c78cdfd](https://github.com/ruckc/truss-ui/commit/c78cdfdd8f5e5e9d8a62973dd8b66f039034a8c3)), closes [#38](https://github.com/ruckc/truss-ui/issues/38)
* **tabs:** document-tab variant ([afabe99](https://github.com/ruckc/truss-ui/commit/afabe999d2e0e6b0f7bae0401f86d8ac85bb0bb5)), closes [#25](https://github.com/ruckc/truss-ui/issues/25)
* **toasts:** action button, pause on hover, undoable helper ([2fe75eb](https://github.com/ruckc/truss-ui/commit/2fe75ebe108c0b0409752e4bdb587f4d570efb93)), closes [#26](https://github.com/ruckc/truss-ui/issues/26)
* **toolbar:** ARIA toolbar with roving focus ([1d37be2](https://github.com/ruckc/truss-ui/commit/1d37be200eb7c69110ef11715939ecf8340b3e80)), closes [#34](https://github.com/ruckc/truss-ui/issues/34)
* **tooltip:** shortcut prop, rich content and Button shortcut ([de4737b](https://github.com/ruckc/truss-ui/commit/de4737b8ededa5b8600c84dc2706ddf632bc524f)), closes [#24](https://github.com/ruckc/truss-ui/issues/24)
* **tree:** node menu/actions, multi-select, virtualization and drag-and-drop ([2dca337](https://github.com/ruckc/truss-ui/commit/2dca337566a4690771fb9135269d38845b62a9a6)), closes [#32](https://github.com/ruckc/truss-ui/issues/32)

### Bug Fixes

* **commands:** ignore a stale dialog close event after reopening ([a18de01](https://github.com/ruckc/truss-ui/commit/a18de01df4e46ae888fc687d6ede50ee66744c44))
* **drawer:** ignore a stale close event after reopening ([c981e74](https://github.com/ruckc/truss-ui/commit/c981e74044e4580a5d12bdfabf939dd09723359f))
* **grid-layout:** don't animate tiles into their first layout ([2290cc0](https://github.com/ruckc/truss-ui/commit/2290cc07d597cdde41815b44302b87294d06e079))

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
