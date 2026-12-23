# Display support

Pinway Display and its offline driver libraries are included in the installation. Library availability and an automatic firmware profile are separate capabilities.

## Automatic profiles

The automatic color adapters support Arduino-compatible cores through Adafruit display drivers. Compilation is checked on Uno, Mega and several ESP32 families; other cores and physical modules need their own validation. Configure pin numbers for the actual board.

| Profile | Resolution | Controller |
|---|---|---|
| Waveshare 1.69-inch Touch LCD | 240 × 280 | ST7789V2 with CST816-family touch |
| ST7789 | 240 × 240 or 240 × 320 | ST7789 |
| ILI9341 | 240 × 320 | ILI9341 |
| Round TFT | 240 × 240 | GC9A01 |
| ST7735S | 128 × 160 | ST7735S |

Custom profiles use the portable Adafruit GFX adapter. Legacy LovyanGFX profile documents remain readable. Configure the display dimensions, offsets, rotation, color order and GPIO pins. Supported touch choices include CST816S, FT5x06/FT6206, GT911 and XPT2046. The configuration validates numeric pin ranges and duplicate assignments; users must choose pins available on their particular board.

Panel revisions can require different offsets, wiring or touch calibration. Compilation of a profile does not establish physical compatibility with every module using the same controller.

## Driver libraries

The package includes LovyanGFX, TFT_eSPI, U8g2, hd44780, GxEPD2, XPT2046_Touchscreen, Adafruit FT6206, Adafruit ILI9341, Adafruit ST7735/ST7789, Adafruit GC9A01A, Adafruit GFX and Adafruit BusIO. The pinned versions and checksums are recorded in [display-libraries.lock.json](../config/display-libraries.lock.json).

These libraries also cover families such as SSD1306/SH1106 OLEDs, HD44780 character displays and supported GxEPD2 e-paper panels. Those families need application-specific sketch integration when an automatic Pinway profile is unavailable.

## Firmware limits

The current generated runtime supports multiple pages, touch navigation, static graphics and one numeric Code variable with an integer range of up to 257 states. An alternative mode supports one GPIO output. Unsupported combinations are reported before compilation.

Display discovers supported global scalar definitions and local scalar declarations in the primary sketch. Local variables are listed with their function and line number. **Prepare for panel** previews a Code change before confirmation: a simple function-level numeric/boolean local becomes a reference to project-owned global storage. It then retains its value between function calls and initializes once at startup. Unknown initializers, nested/grouped declarations, constexpr and complex C++ need manual preparation. Cancel leaves Code untouched; confirmation creates one undoable Code edit and follows global autosave settings. The preview runs locally. It does not display live telemetry from the connected board.

For a complete setup workflow, see the [Waveshare guide](waveshare.md).

## Inspector

Component properties follow the same terminology as Web: Name and Text, Data, Appearance and Interaction, followed by layer visibility and locking. Position uses pixels or character cells for the selected physical display. Driver, wiring and canvas settings remain in Canvas parameters.

Code variable bindings retain missing or incompatible selections so they can be replaced deliberately. A bound component takes its initial value from Code; removing the binding restores its stored unbound value. Read-only variables are not offered for new write actions.

Interaction contains an activation method and an Event selector: Pressed, Released or Hold. Each event has its own Action: No action, Write variable, GPIO or Navigate to page. For a momentary button, set Pressed to write 1 and Released to write 0. Hold fires once per touch after the configurable 200–10000 ms threshold (default 600 ms). The original single action in older layouts remains a release action. For controls configured with separate events, Release also runs when dragging outside the button, cancelling preview or navigating away, as a safety cleanup. Legacy release-only controls keep their inside-target/debounced activation and do not fire on touch failure. Generated touch firmware runs release if fresh touch readings stop for 500 ms (controllers must continue reporting during a hold); this requires regularly servicing the Display tick and does not protect against a stalled processor. A navigation event releases the captured control before another page can receive a touch. The current hardware adapter supports one numeric Code variable, integer values within its range (default 0–255, up to 257 states), or one GPIO output, with explicit validation before generation. Data binds the component’s displayed or controlled value; Variable to write belongs to the separate activation action. Existing layout files keep the same format and actions. Legacy custom C++ actions remain visible in old layouts but are not supported by code generation. Physical-button activation in the local preview is a simulation; generated interaction requires a supported touch configuration.
