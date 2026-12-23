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

Display discovers supported global scalar definitions in the primary sketch. The preview runs locally. It does not display live telemetry from the connected board.

For a complete setup workflow, see the [Waveshare guide](waveshare.md).

## Inspector

Component properties follow the same terminology as Web: Appearance, Data and Interaction, followed by layer visibility and locking. Position uses pixels or character cells for the selected physical display. Driver, wiring and canvas settings remain in Canvas parameters.

Code variable bindings retain missing or incompatible selections so they can be replaced deliberately. A bound component takes its initial value from Code; removing the binding restores its stored unbound value. Read-only variables are not offered for new write actions.

Interaction contains an activation method and one Action selector: No action, Write variable, GPIO or Navigate to page. Only the settings for the selected action appear. Data binds the component’s displayed or controlled value; Variable to write belongs to the separate activation action. Existing layout files keep the same format and actions. Legacy custom C++ actions remain visible in old layouts but are not supported by code generation. Physical-button activation in the local preview is a simulation; generated interaction requires a supported touch configuration.
