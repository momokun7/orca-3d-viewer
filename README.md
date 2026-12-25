<div align="center">

**English** · [日本語](docs/i18n/README.ja.md) · [Deutsch](docs/i18n/README.de.md) · [Español](docs/i18n/README.es.md) ·
[Français](docs/i18n/README.fr.md) · [한국어](docs/i18n/README.ko.md) · [Português](docs/i18n/README.pt-BR.md) ·
[Русский](docs/i18n/README.ru.md) · [Türkçe](docs/i18n/README.tr.md) · [简体中文](docs/i18n/README.zh-Hans.md) ·
[繁體中文](docs/i18n/README.zh-Hant.md)

# 3D Viewer for Orca

A read-only viewer for [Orca](https://github.com/stablyai/orca) that opens GLB, glTF, STL, PLY, OBJ, FBX, USD and 3MF files.
Orbit around a model, play its animations, and check at a glance that it is the size you expect.

[![CI](https://github.com/momokun7/orca-3d-viewer/actions/workflows/ci.yml/badge.svg)](https://github.com/momokun7/orca-3d-viewer/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Orca](https://img.shields.io/badge/Orca-%E2%89%A5%201.4.248-black.svg)](https://github.com/stablyai/orca)
[![Permissions](https://img.shields.io/badge/permissions-none-brightgreen.svg)](#security)

[Quick start](#quick-start) · [Formats](#formats) · [Features](#features) · [Install](#install) · [Usage](#usage) ·
[Troubleshooting](#troubleshooting) · [Security](#security) · [Development](#development) ·
[Report a bug](https://github.com/momokun7/orca-3d-viewer/issues/new?template=bug_report.yml)

<img alt="The Stanford Bunny in 3D Viewer inside Orca, sitting on a floor grid, with its size, 156 × 154 × 121 mm, in the status bar" src="https://raw.githubusercontent.com/momokun7/orca-3d-viewer/readme-media/hero.png" width="800">

</div>

## Quick start

1. In Orca, open **Settings → Plugins**, search for **3D Viewer**, choose **Review & install**, then install and enable it. The **Open in Orca** button on the [plugin page](https://www.onorca.dev/plugins/momokun7/orca-3d-viewer) opens it too.
2. Open a `.glb`, `.gltf`, `.stl`, `.ply`, `.obj`, `.fbx`, `.usdz`, `.usda`, `.usdc`, `.usd` or `.3mf` file.
3. Drag to orbit, and scroll to zoom.

No permissions are required. See [Install](#install) and [Usage](#usage) for more.

If 3D Viewer is useful to you, a [star on GitHub](https://github.com/momokun7/orca-3d-viewer) helps others find it.

## Formats

One viewer for eight formats.

<table>
  <tr>
    <td width="33%"><img alt="A Beautiful Game as GLB: a marble chessboard with glass and metal pieces" src="https://raw.githubusercontent.com/momokun7/orca-3d-viewer/readme-media/formats/glb.png"></td>
    <td width="33%"><img alt="Corset as glTF with embedded data: embroidered fabric and buckles" src="https://raw.githubusercontent.com/momokun7/orca-3d-viewer/readme-media/formats/gltf.png"></td>
    <td width="33%"><img alt="3DBenchy as STL: the small boat used to test 3D printers, in the orange color stored in the file" src="https://raw.githubusercontent.com/momokun7/orca-3d-viewer/readme-media/formats/stl.png"></td>
  </tr>
  <tr>
    <td align="center"><b>GLB</b>: A Beautiful Game</td>
    <td align="center"><b>glTF</b>: Corset</td>
    <td align="center"><b>STL</b>: 3DBenchy</td>
  </tr>
  <tr>
    <td width="33%"><img alt="The Stanford Armadillo as PLY: a 3D scan, shown in green from its vertex colors" src="https://raw.githubusercontent.com/momokun7/orca-3d-viewer/readme-media/formats/ply.png"></td>
    <td width="33%"><img alt="The Utah Teapot as OBJ, shown in purple from its vertex colors" src="https://raw.githubusercontent.com/momokun7/orca-3d-viewer/readme-media/formats/obj.png"></td>
    <td width="33%"><img alt="BoomBox as FBX, with textured buttons and speaker grilles" src="https://raw.githubusercontent.com/momokun7/orca-3d-viewer/readme-media/formats/fbx.png"></td>
  </tr>
  <tr>
    <td align="center"><b>PLY</b>: Stanford Armadillo</td>
    <td align="center"><b>OBJ</b>: Utah Teapot</td>
    <td align="center"><b>FBX</b>: BoomBox</td>
  </tr>
  <tr>
    <td width="33%"><img alt="WaterBottle as a USDZ: a gold bottle with a red cap and emblem, in a black holder" src="https://raw.githubusercontent.com/momokun7/orca-3d-viewer/readme-media/formats/usd.png"></td>
    <td width="33%"><img alt="Dodeca Chain Loop from a 3MF file: a ring of colorful linked dodecahedra" src="https://raw.githubusercontent.com/momokun7/orca-3d-viewer/readme-media/formats/3mf.png"></td>
    <td width="33%"></td>
  </tr>
  <tr>
    <td align="center"><b>USD</b>: WaterBottle</td>
    <td align="center"><b>3MF</b>: Dodeca Chain Loop</td>
    <td></td>
  </tr>
</table>

| Format | Extensions | Colors and textures | Animation | Size unit | Notes |
| --- | --- | --- | --- | --- | --- |
| glTF 2.0 | `.glb` `.gltf` | Yes | Yes | Meters (per the glTF spec) | A `.gltf` must have its data embedded |
| STL | `.stl` | Colors stored in the file, or a default color | No | Millimeters (the 3D printing convention), Z up | Binary and text |
| PLY | `.ply` | Vertex colors, or a default color | No | Shown in meters | Binary and text |
| OBJ | `.obj` | Vertex colors (`.mtl` files are not read) | No | Shown in meters | |
| FBX | `.fbx` | Embedded textures only | Yes | The unit set in the file | Binary FBX 7.0 (2011) and later |
| USD | `.usdz` `.usda` `.usdc` `.usd` | Textures packed in the `.usdz` only | Yes | The unit set in the file (centimeters when it sets none) | Text (USDA) and binary (USDC). A `.usdz` must be uncompressed, as USDZ specifies |
| 3MF | `.3mf` | Material colors, vertex colors and textures packed in the file | No | The unit set in the file (millimeters when it sets none), Z up | Triangle meshes and beam lattices. Multiproperties, which mix several properties, are not supported |

glTF files that use Draco or Meshopt compression, or KTX2 / Basis Universal textures, open too.

## Features

### Look around

<table>
  <tr>
    <td width="50%"><img alt="Dragging with the left mouse button orbits the camera around the bunny" src="https://raw.githubusercontent.com/momokun7/orca-3d-viewer/readme-media/features/orbit.gif"></td>
    <td width="50%"><img alt="Dragging with the right mouse button, then Shift-dragging with the left, moves the view sideways" src="https://raw.githubusercontent.com/momokun7/orca-3d-viewer/readme-media/features/pan.gif"></td>
  </tr>
  <tr>
    <td align="center"><b>Orbit</b>: drag</td>
    <td align="center"><b>Pan</b>: right-drag, or <kbd>Shift</kbd> + drag</td>
  </tr>
  <tr>
    <td width="50%"><img alt="Scrolling the mouse wheel zooms in on the bunny and back out again" src="https://raw.githubusercontent.com/momokun7/orca-3d-viewer/readme-media/features/zoom.gif"></td>
    <td width="50%"><img alt="The reset button returns an upside-down view to the starting view" src="https://raw.githubusercontent.com/momokun7/orca-3d-viewer/readme-media/features/reset.gif"></td>
  </tr>
  <tr>
    <td align="center"><b>Zoom</b>: scroll</td>
    <td align="center"><b>Reset the view</b>: the first toolbar button</td>
  </tr>
</table>

### Real-world size

A floor grid, X / Y / Z axes and the model's width × height × depth make a model authored in the wrong unit
obvious at once. The Stanford Bunny measures 15.6 cm across.

<img alt="The bunny on a 10 mm grid, with the status bar reading 156 × 154 × 121 mm and Grid 10 mm" src="https://raw.githubusercontent.com/momokun7/orca-3d-viewer/readme-media/features/size.gif" width="600">

### Wireframe, grid and axes

Show the mesh as a wireframe, or hide the grid and axes. The status bar shows the vertex and triangle counts.

<img alt="The wireframe button reveals the bunny's mesh, then the grid and axes button hides the floor grid" src="https://raw.githubusercontent.com/momokun7/orca-3d-viewer/readme-media/features/inspect.gif" width="600">

### Check the shape

Toolbar buttons show whether faces are flipped, what the shape looks like under its textures, and how the skeleton sits inside.

<table>
  <tr>
    <td width="33%"><img alt="The Stanford Bunny with the faces of its right half flipped; only the flipped faces are red" src="https://raw.githubusercontent.com/momokun7/orca-3d-viewer/readme-media/features/back-faces.png"></td>
    <td width="33%"><img alt="The BoomBox drawn as a plain gray surface, its textures and colors hidden" src="https://raw.githubusercontent.com/momokun7/orca-3d-viewer/readme-media/features/plain.png"></td>
    <td width="33%"><img alt="The Fox with its skeleton drawn as magenta lines inside the body" src="https://raw.githubusercontent.com/momokun7/orca-3d-viewer/readme-media/features/skeleton.png"></td>
  </tr>
  <tr>
    <td align="center"><b>Back faces in red</b>: flipped faces turn red</td>
    <td align="center"><b>Hide textures and colors</b>: the shape alone, in gray</td>
    <td align="center"><b>Skeleton</b>: the bones as lines (models with a skeleton)</td>
  </tr>
</table>

A closed, correct model shows no red. Every button works while an animation plays, and combines with wireframe.

### Animations

Play and pause animations, and choose a clip when the model has more than one.

<img alt="A fox plays its Survey clip, switches to Run from the clip menu, then pauses and resumes" src="https://raw.githubusercontent.com/momokun7/orca-3d-viewer/readme-media/features/animations.gif" width="600">

### Stays current

When you save the file, the view updates to the new version and the camera stays where it was.

<img alt="Each time the file is saved with Ctrl + S, the bunny changes color without the view moving" src="https://raw.githubusercontent.com/momokun7/orca-3d-viewer/readme-media/features/live.gif" width="600">

### Light or dark

The viewer starts in the light theme, and the moon button in the toolbar switches between light and dark. Your
last theme and wireframe, back-face, texture, skeleton and grid settings are remembered, even after Orca restarts (Orca 1.4.250 and later).

<img alt="Clicking the moon button in the toolbar switches the viewer to dark, and clicking it again switches it back to light" src="https://raw.githubusercontent.com/momokun7/orca-3d-viewer/readme-media/features/theme.gif" width="600">

### Eleven languages

The viewer uses the same language as Orca: English, 日本語, Deutsch, Español, Français, 한국어, Português,
Русский, Türkçe, 简体中文 and 繁體中文.

### Details to paste into an issue

The **i** button in the toolbar (or, on an error screen, the **Details** button below the message) opens a
summary of the viewer's version, your browser and graphics hardware, recent loads and how long they took, and
any errors. **Copy** it into an issue to show exactly what happened. It contains no model data, except what an
error message quotes.

<img alt="The Details panel, showing the viewer's version, the browser, the load history and why a file was refused, with Copy and Close buttons" src="https://raw.githubusercontent.com/momokun7/orca-3d-viewer/readme-media/details.png" width="600">

## Install

3D Viewer is listed in Orca's community plugin catalog. Installed from the catalog, it updates on its own when a new version comes out.

1. In Orca, open **Settings → Plugins** and search for **3D Viewer**.
   **Open in Orca** on the [plugin page](https://www.onorca.dev/plugins/momokun7/orca-3d-viewer) opens the same page.
2. Choose **Review & install**, check what it can access, then install and enable it. The viewer asks for no permissions.

If 3D Viewer does not show up, add the community catalog under **Add plugin → Catalog sources…** with the URL `https://github.com/stablyai/orca-community-plugins.git` and the ref `main`.

<details>
<summary>Install from a Git URL</summary>

1. Open **Settings → Plugins → Install plugin**. On the **Git URL** tab, paste this into **Repository URL**:

   ```text
   https://github.com/momokun7/orca-3d-viewer#v1.2.0
   ```

2. Choose **Continue**, then **Install**, and then **Enable plugin** in the dialog that follows.

Installed this way, the plugin does not update on its own.

</details>

> [!IMPORTANT]
> Requires the Orca desktop app, version 1.4.248 or later.

## Usage

Open a file in any of these formats to view it in 3D. Because `.gltf` and `.obj` are text files, the editor tab
lets you switch between **Source** (the text) and **3D**.

| Action | How |
| --- | --- |
| Orbit | Drag |
| Pan | Right-drag, <kbd>Shift</kbd> + drag, or the arrow keys |
| Zoom | Scroll |
| Reset the view | The first toolbar button |
| Wireframe, back faces, textures and colors, skeleton, grid and axes | The five buttons next to it |
| Light or dark | The moon button |
| Details | The **i** button |
| Animations | The play button and the clip menu (when the model has animations) |

## Limits

> [!NOTE]
> Orca plugins can read only the open file, not other files in the same folder, so data stored in separate
> files cannot be shown. A `.gltf` whose geometry is in a separate `.bin` file will not open, and textures in
> separate image files and an OBJ's `.mtl` are ignored. A `.glb`, a `.gltf` with embedded data, or an FBX with
> embedded textures shows everything. The parts a USD layer brings in from other USD files are not shown either; a `.usdz` that packs everything in one file shows in full.

- **Desktop app only.** When Orca runs in a browser, the file opens in Source view.
- **Up to 64 MiB**, Orca's limit for custom editors. A model that would decode to far more data than is safe
  to hold in memory, or that uses a feature the viewer cannot read, is refused with a message explaining why.
- **No older or text FBX files.** Export them again as binary FBX 7.0 or later.

All 152 GLB and embedded glTF models in the Khronos
[glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets) have been tested. All of them open
except three, which need an extension that three.js does not implement.

## Troubleshooting

<details>
<summary>The file opens as text instead of 3D</summary>

`.gltf` and `.obj` are text files, so they may open in Source view. Choose **3D** on the editor tab. When Orca
runs in a browser, 3D view is not available.

If every model turns gray, check that **Hide textures and colors** in the toolbar is not left on.

</details>

<details>
<summary>Textures or colors are missing</summary>

Plugins cannot read textures stored in separate image files; the status bar lists the files that could not be
read. For glTF, use a `.glb`; for FBX, export with the textures embedded; for USD, export a `.usdz` with the textures packed in. An OBJ's `.mtl` cannot be read either,
so the model is shown in its vertex colors if it has them, or in a default color if not.

3MF uses the unit the file sets; when it sets none, the model is taken to be in millimeters, as 3MF specifies.

</details>

<details>
<summary>The size looks wrong</summary>

STL, PLY and OBJ files do not store a unit, so STL is shown in millimeters and PLY and OBJ in meters. FBX and
glTF use the unit set in the file. USD uses the unit the file sets (`metersPerUnit`); when it sets none, the model is taken to be in centimeters, as USD specifies, and the status bar says so. If the size is off by a factor of 100 or 1000, check which unit the model was
exported in.

</details>

<details>
<summary>It says the model cannot be opened</summary>

The message explains why. Models that are too large, corrupt files, and models that use features the viewer
does not support are refused before they are opened. If the reason is unclear, paste the **Details** into an
issue.

</details>

<details>
<summary>Reporting a bug</summary>

Use the [bug report](https://github.com/momokun7/orca-3d-viewer/issues/new?template=bug_report.yml) template
and paste the **Details** text. If you can share the model, say where it came from. Report security problems
in a [private report](https://github.com/momokun7/orca-3d-viewer/security/advisories/new), not in an issue.

</details>

## Security

Models are untrusted input, so the viewer is built to offer as little attack surface as possible.

- **Isolated**: it runs in Orca's isolated plugin frame under a strict Content-Security-Policy, with no network
  access.
- **No permissions**: the manifest requests no capabilities (no worker, no commands, no file access).
- **Read-only**: it never edits or saves the document, and URIs inside a model are never passed to a loader.
- **Checked first**: files in every format are checked against size budgets on a separate thread before
  anything is decoded. Compressed FBX arrays are inflated in small steps, and inflation stops as soon as an
  array exceeds its declared size. Binary USD (USDC) layers are read stage by stage, and the memory and work of each stage are estimated from the file before it runs; a file over the budget is refused before it is read. A 3MF package has the sizes of its parts added up before anything is unzipped, and components that contain each other, or clones that would multiply past the budget, are refused before the model is built.
- **Tested**: CI runs the viewer under Orca's frame policy against hostile and fuzzed models, and verifies that
  the committed bundle can be reproduced from source.

See [SECURITY.md](SECURITY.md) for details.

## Development

The plugin's source code is in `build/src`. `build/build.mjs` bundles it into `editor/`, which is committed so
that Orca can load the plugin without a build step.

```sh
cd build
npm ci
npm test
npm run typecheck
npm run build
```

With [mise](https://mise.jdx.dev), `mise run check` runs the same checks as CI, and `mise tasks` lists the
other tasks.

To try your changes in Orca, run `orca plugin dev watch .` from the repository root, or add the folder under
**Settings → Plugins → Development**.

## Contributing

[CONTRIBUTING.md](CONTRIBUTING.md) describes how issues, labels, the project board, milestones and pull
requests are used. Translations other than English and Japanese were machine-drafted, so corrections from
native speakers are very welcome.

## License and credits

[MIT](LICENSE). The bundled three.js, meshoptimizer, fflate and Lucide (MIT / ISC) and the Draco decoder
(Apache-2.0) keep their own licenses; see [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt).

The models shown in the images and GIFs, the plugin icon and the images on Orca's plugin page come from the sources below. In every copy, the format conversion, the
colors and the orientation are our own changes (for 3DBenchy, the Armadillo and the Teapot, we wrote the colors
into the files ourselves). For the back-face image, we flipped the faces of the Bunny’s right half ourselves, to show the feature.

| Model | Used in | Source | License |
| --- | --- | --- | --- |
| Stanford Bunny | Hero image, feature GIFs and back-face image, plugin icon, plugin page | [Stanford 3D Scanning Repository](https://graphics.stanford.edu/data/3Dscanrep/). Source: Stanford University Computer Graphics Laboratory | Free for non-commercial use with credit |
| Stanford Armadillo | PLY | As above | As above |
| A Beautiful Game | GLB, plugin page | Khronos [glTF Sample Assets](https://github.com/KhronosGroup/glTF-Sample-Assets). Original model by the MaterialX Project, conversion to glTF by Ed Mackey | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Corset | glTF | Khronos glTF Sample Assets, Microsoft | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| BoomBox | FBX, plain-surface image, plugin page | Khronos glTF Sample Assets, Microsoft | CC0 1.0 |
| 3DBenchy | STL | [3DBenchy.com](https://www.3dbenchy.com/), Creative Tools | CC0 1.0 |
| Utah Teapot | OBJ | [McGuire Computer Graphics Archive](https://casual-effects.com/data), Martin Newell (1975), Kenzie Lamar | CC0 |
| WaterBottle | USD | Khronos glTF Sample Assets, Microsoft | CC0 1.0 |
| Dodeca Chain Loop | 3MF | [3mf-samples](https://github.com/3MFConsortium/3mf-samples), 3MF Consortium | [BSD 2-Clause](https://github.com/3MFConsortium/3mf-samples/blob/master/LICENSE) |
| Fox | Animation GIF, skeleton image, plugin page | Khronos glTF Sample Assets. Model by PixelMannen (CC0 1.0), rigging and animation by tomkranis, conversion to glTF by @AsoboStudio and @scurest | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
