# Pinway IDE: third-party notices

- Pinway Display includes adapted [LV Studio 0.8.2](https://github.com/georgewoodall82/lv-studio) and LVGL 9.6.0 (MIT). Revision and resource hashes: `assets/lv-studio/source.json`; adaptation: `scripts/lv-studio-pinway.patch`. Original licenses and notices accompany the bundled editor resources. These components retain their original permissions, including commercial redistribution.

The Pinway license in `LICENSE` covers original project material. Each component
below retains its own license and permissions, including commercial rights granted
by its authors. Preserve their license texts, attribution and applicable source
distribution rights when redistributing those components.

- [Tauri](https://github.com/tauri-apps/tauri) (MIT or Apache-2.0) hosts the desktop UI in the operating system’s WebView. `Cargo.lock` records the Rust dependencies and versions.
- [CodeMirror 6 and Lezer](https://codemirror.net/) and their browser dependencies: MIT notices are collected in `Contents/Resources/legal/npm-notices.txt`. The lockfile records the exact editor versions.
- [Arduino CLI 1.5.1](https://github.com/arduino/arduino-cli/tree/v1.5.1) (GPL-3.0): official macOS ARM64 executable and accompanying license in `Contents/Resources/arduino`. It runs as a separate process.
- [Arduino AVR Boards 1.8.8](https://github.com/arduino/ArduinoCore-avr/tree/1.8.8) (core LGPL-2.1 or later; see individual source and bootloader headers), [Arduino AVR GCC 7.3.0-atmel3.6.1-arduino7](https://github.com/arduino/toolchain-avr), [AVRDUDE 8.0.0-arduino1](https://github.com/arduino/avrdude/tree/8.0.0-arduino1), [ArduinoOTA](https://github.com/arduino/arduinoOTA), [dfu-util](https://dfu-util.sourceforge.net/).
- Arduino CLI support tools: [Arduino ctags](https://github.com/arduino/ctags), [serial-discovery](https://github.com/arduino/serial-discovery), [mdns-discovery](https://github.com/arduino/mdns-discovery), [dfu-discovery](https://github.com/arduino/dfu-discovery), [serial-monitor](https://github.com/arduino/serial-monitor). The Arduino package index identifies the distributed archives and versions.
- [Arduino ESP32 3.3.12](https://github.com/espressif/arduino-esp32/tree/3.3.12) (LGPL-2.1), [ESP-IDF 5.5.5](https://github.com/espressif/esp-idf/tree/v5.5.5), [Arduino ESP32 SDK packaging](https://github.com/espressif/esp32-arduino-lib-builder), [esptool 5.3.1](https://github.com/espressif/esptool/tree/v5.3.1) (GPL-2.0 or later), [Espressif GCC toolchains](https://github.com/espressif/crosstool-NG), [Espressif GDB](https://github.com/espressif/binutils-gdb), [OpenOCD](https://github.com/espressif/openocd-esp32), [mkspiffs](https://github.com/igrr/mkspiffs), [mklittlefs](https://github.com/earlephilhower/mklittlefs).

The board archives retain their upstream files, including component-specific licenses and notices, under `Contents/Resources/arduino/seed/packages`. The accompanying package indexes record upstream archive URLs, versions and checksums. Libraries installed through the Library Manager are provided separately by their authors.

- The app-owned offline display/touch library pack is distributed as original Arduino library source in the optional Display package. Exact upstream repositories, tags, archive and source SHA256 values are recorded in `config/display-libraries.lock.json` and the bundled `manifest.json`. Each library retains its original license files and source notices; an index with root license texts is provided in `libraries/THIRD_PARTY.txt`. These sources are inputs to user sketch compilation and are not linked into the Pinway IDE executable.


## Breadboard component illustrations

The optional Build library includes SVG board, sensor, module and component illustrations and adapted connector metadata from [Fritzing parts](https://github.com/fritzing/fritzing-parts) and [Adafruit Fritzing Library](https://github.com/adafruit/Fritzing-Library), licensed under [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/). The artwork has been optimized and connector coordinates adapted for Pinway. Per-board authors and pinned source links are listed in `assets/build-boards/ATTRIBUTION.md` in the source distribution; the Build package includes `BOARD-ATTRIBUTION.md` and `fritzing-graphics-LICENSE.txt`. This asset license applies to the attributed artwork and derived diagrams, not to unrelated Pinway source code.


The ESP board additions use existing illustrations from Wokwi, Plum Fritzing Parts and ELMA-IoT (MIT), fritzing-parts-langhua (CC BY-SA 3.0), and Seeed Studio's official Fritzing library (CC BY-SA 4.0). Per-board source revisions, authors and licenses are listed in `assets/build-esp/README.md`; the Build package includes `ESP-BOARDS.md` and `esp-board-licenses/`. Pinway adapts contact names/coordinates and removes underside-only contact overlays where marked, without redrawing the board illustrations.
