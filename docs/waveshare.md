# Waveshare displays with LVGL

Create a design in Pinway Display using the resolution of your module (for example 240 × 280 for the 1.69-inch LCD). Generate LVGL C files with **Generate code**.

Before compiling firmware, configure LVGL 9 and the display and touch drivers for your exact module and wiring. Initialize LVGL and the screen, call `ui_init()`, and regularly service `lv_timer_handler()`. Follow the generated README and the module manufacturer’s documentation. Pinway does not currently configure this hardware automatically.
