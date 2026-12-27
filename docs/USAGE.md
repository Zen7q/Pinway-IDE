# User guide

## First launch

Install Pinway from [GitHub Releases](https://github.com/Zen7q/Pinway-IDE/releases/latest). Choose a theme and optional board support in the setup wizard. Code, Build, Display, Web and Arduino AVR are included. Install ESP32 or ESP8266 board support in Settings when needed.

The application supports ten interface languages; English is the default. On macOS, open Settings from the application menu or with Command-comma. Settings includes appearance, editor preferences, installed packages and optional update checks.

## Projects and editing

Create a project and choose its folder, or open an existing `.ino` sketch or `.pw` Pinway project. The file tree and editor work without a connected board. Save with Command-S on macOS or Control-S on Windows. Recent projects, open tabs and recovery drafts help resume work after restarting.

Automatic saving is optional. Project files, board options and generated Display data stay with their project. Pinway preserves existing files when preparing the temporary Arduino-compatible compilation copy.

## Export and share a project

Choose **File → Export project (.pw)…** or press Command-Shift-E / Control-Shift-E. The `.pw` file contains the project's source files, Breadboard circuit and custom component artwork, Display layouts and images, and board options. Pinway’s saved API credentials, installed toolchains, caches and Git history are not included.

Open `.pw` using **Open project** or by double-clicking the file. Pinway opens an editable working copy; Build, Display and Web are already included. Command-S / Control-S saves the complete project back into the original `.pw`. Optional autosave also updates it. Use Export project to create another copy. If another program changes the original `.pw`, Pinway stops the save; export a separate copy instead of overwriting that file.

A standalone `.ino` contains firmware. To move the complete project between computers, share its `.pw` file.

## Save a Breadboard picture

In Build, open the **Export** menu at the top right and select **Breadboard image (.png)**. The exported image includes the entire circuit, including parts outside the current viewport, with the canvas dot grid behind it and a **Pinway IDE** signature below it. Component artwork attribution is included when applicable. **Vector image (.svg)** remains available for vector documentation.

## Boards, compilation and upload

Select the board in the title bar. Use Tools to choose the port and the parameters supported by that board. Install ESP32 support through Settings or the action at the bottom of the board selector. Search also exposes that action when no matching board is available.

| Board | Profile and settings |
|---|---|
| Arduino Uno R3 | Arduino Uno R3. |
| Arduino Nano clone | Arduino Nano, then Tools → Processor → ATmega328P (Old Bootloader) when required by the board. |
| ESP32 | ESP32 Dev Module or the exact profile for your module. |
| ESP32-C3 | ESP32C3 Dev Module or the exact profile. Native USB boards may require USB CDC On Boot. |

Click **Verify** (`Перевірити`) to compile without uploading. Click **Upload** (`Завантажити`) to compile and write firmware to the selected device. The console shows the full operation log. The Problems panel links compiler diagnostics to source lines.

USB detection may identify only a chip family or serial adapter. Check the exact board profile before uploading. Re-select the port if a device reconnects under a new port name.

## Libraries and serial tools

The Libraries sidebar searches Arduino libraries and installs them for use in sketches. The catalog refreshes in the background at startup; offline search uses the cached catalog. In **Settings → Libraries**, you can turn off startup refresh, refresh the catalog manually, or update all installed catalog libraries after confirmation. Refreshing the catalog does not change installed versions.

Use **Add custom library** to import an Arduino library ZIP or folder. Pinway copies it into its own sketchbook so all projects can use it with `#include`. Existing libraries are kept; duplicate imports report an error rather than replace files. Local imports work offline; install any dependencies separately. The settings page can also open the libraries folder. Catalog downloads, new online installations and version updates require internet access.

Serial Monitor displays output from the selected port. Choose the baud rate, open the connection and optionally send commands with the selected line ending. Pinway releases the port before uploading. Reopen the monitor after uploading.

Plotter reads numeric samples from Serial Monitor, including comma-separated values or labelled values such as `temp:24.5 humidity:60`.

## Build

Choose Pinway Build from the workspace menu. If its package is missing, Pinway offers to install it. The circuit belongs to the same project as the sketch.

Place components, connect their contacts and use Breadboard, Schematic or PCB views. Views share connectivity while preserving their own positions and routes. PCB footprints are illustrative and fabrication export is still pending. Circuit data is saved in `.pinway/circuit.json`.

## Display

### LVGL editor

New projects open the built-in LV Studio visual editor. Drag widgets from the
palette, arrange them on screens and edit their styles, variables and events.
**Run** previews the interface using LVGL locally. The editor follows Pinway's
interface theme and accent color.

**Save project** and Command-S / Control-S save the design, imported images and
fonts with the Pinway project. Exporting `.pw` includes this complete bundle;
opening it on another machine restores the design without reinstalling an editor.

**Generate code** creates LVGL C sources in `src/pinway_lvgl` and opens `ui.c` in
Pinway Code. Existing `ui_events.c` implementations are retained. Generation stops
if other generated files have manual changes. The output requires the selected
LVGL 9 version and initialized display/touch drivers; call `ui_init()` after
creating the LVGL display, and run `lv_timer_handler()` regularly. Read the
generated README for the required `lv_conf.h` options. UI generation does not
automatically install LVGL or configure physical hardware.

### Classic editor

Existing Pinway layouts open in Classic editor. Use **LVGL editor** to create a
separate LVGL design in the same project. Both designs are retained; there is no
automatic conversion of the old layout. **Classic editor** returns to it.

Choose Pinway Display. Select and configure a physical display before adding interface elements. Display supports pages, layers, previews and bindings to supported sketch variables. Supported local variables are shown with their function; **Prepare for panel** offers a confirmed Code change so their values can be shared with the panel. See the [Display catalog](display-catalog.md#inspector) for initialization changes and limits.

Press **Generate code** in the Display sidebar. Pinway saves the layout, creates drivers and graphics in `src/pinway_display`, then opens the generated code in Pinway Code. Generation needs no USB connection, board toolchain or compilation. Command-S / Control-S still saves the project. Verify and Upload remain separate actions in Code.

Configure the display pins for your actual board before generation. The portable color adapters use Adafruit drivers for ST7789, ST7735S, ILI9341 and GC9A01, including the Waveshare 1.69-inch profile. Generated sketches have been compiled for Arduino Uno/Mega and classic ESP32, ESP32-C3 and ESP32-S3. Other Arduino-compatible cores can use the portable software SPI path; physical display and touch behavior still depends on the module and wiring. Designs must fit the board's Flash/RAM; AVR uses Flash-resident graphics and a one-row buffer instead of an eight-row buffer.

Layouts are saved in `.pinway/display.json`. Manually edited generated files are checked before replacement. The main sketch remains yours: Pinway inserts Display startup and update hooks into its temporary compilation copy, so the generated files are intended to be built with Pinway.

See the [display catalog](display-catalog.md) for supported profiles and the [Waveshare guide](waveshare.md) for the 1.69-inch touch display workflow.

Legacy `.pv` project files remain readable; new exports use `.pw`.


In Code, use the **⋯** menu beside a file or folder (or right-click it) to rename it, reveal it in the system file manager, or move it to the system Trash. Existing names are never overwritten. The primary `.ino` can be renamed, but remains required by the project and cannot be trashed from this menu. Close editor tabs with **×**, middle-click, or Command/Control-W; unsaved changes prompt before closing. Closing a tab does not delete the file. The Files, Libraries and Settings controls are at the bottom of the Code sidebar.

Settings use a sidebar with Appearance, Code editor, Projects, Console & Serial, Packages, and About sections. Interface themes and code color schemes are independent; the editor section includes a live preview, font, indentation, line numbers and completion preferences. Autosave delay, session recovery, Serial history and console following are configurable. Preferences apply immediately and remain on this computer. About includes the installed version, update checks, the Pinway website and GitHub repository.

Choose **Settings → General & projects → Interface language** to switch between English (the default), Ukrainian, Russian, Spanish, German, French, Portuguese, Polish, Simplified Chinese and Japanese. Translations are bundled for offline use and apply immediately, including native menus. Code, file names, pin labels and Serial output are preserved. In Code editor settings, syntax palettes change token colors; the interface theme controls the editor background. **Follow interface theme** selects a corresponding token palette for each appearance theme.

In Build, use the star next to any component to add or remove it from **Favorites**. The Favorites button above the catalog opens a searchable list of your saved boards, sensors and custom components. Favorites belong to your local library and remain available across projects and restarts. Standard browser context menus are disabled in the desktop app; Pinway file actions and keyboard editing shortcuts remain available.

In Build, wires follow their manual bend points without snapping to the grid or automatic right-angle rerouting. Select a wire to show handles at each bend and in the middle of every segment. Drag a midpoint to add a bend, drag a bend to reposition it, double-click a wire segment to insert a point there, or double-click a bend to remove it. Endpoints remain attached to their contacts; Undo/Redo and project saving retain the shape. Custom components may have repeated visible contact names such as GND; each contact retains a separate internal identifier, so renaming it does not break existing connections.

### Manage recent projects

On Home, use the **⋯** button beside a project (or right-click its row) to open it, show its location, remove it from the recent list, or move it to the system Trash. Removing a recent entry keeps its files. Moving to Trash asks for confirmation and displays the exact path: a portable project targets its `.pw`/`.pv` archive; a standard sketch targets its own folder. An `.ino` opened in an unrelated folder targets only that file. Files can be restored using the system Trash.


### Updating Pinway

In Settings → About, choose **Update and restart**. Pinway prompts to save unsaved work, downloads and verifies the installer, then replaces and reopens the application on macOS. Run the application from a writable Applications folder, rather than directly from a disk image. Windows uses the installer’s passive update mode and restarts automatically; Windows may request installation permission. Linux continues to use the system package manager.

Build, Display, Web and offline display libraries update with the application. Installed board support, projects, settings and custom components stay in their existing locations.

### Local variables in Classic Display and Web

The Code variable list includes supported scalar globals and a separate **Local variables** list with function names and source lines. `setup() → disp` and `loop() → disp` are separate variables. **Prepare for panel** first shows the exact proposed Code changes. Confirmation creates persistent global storage and leaves the local name as a reference to it, so panel and firmware share the same value. Initialization then happens once at startup, rather than each function call. Cancel changes nothing; Code Undo can reverse preparation. Save follows the IDE’s global autosave setting. Complex declarations and initializers require manual preparation; unsupported declarations remain unavailable for automatic binding.

In Display, **Interaction → Event** selects **Pressed**, **Released** or **Hold**. Each event has its own action. To make a momentary button, set Pressed to write `1` and Released to write `0` to the same Code variable. Hold runs once after its configurable threshold. The original action in older layouts is retained as Released. Data near the component name controls the displayed value; button Text supplies the caption when there is no display binding.

### Display editor commands

LVGL Display uses Pinway's application menu: on macOS it is in the system menu bar; on Windows use the menu button in Pinway's header. **File → Save** saves the design and its assets with the project. **File → Export project (.pw)** creates a portable copy of the whole project. **Display** contains widget editing, screen/device settings, preview and canvas commands. These Display commands require the LVGL editor to be open; text fields retain their normal system Edit menu.

**Generate code** saves the design, writes LVGL C files into `src/pinway_lvgl`, and opens them in Pinway Code. There is no separate “Export code” button: it previously performed the same action. Generating C files does not initialize the physical screen or install LVGL; follow the generated README for those firmware steps.
