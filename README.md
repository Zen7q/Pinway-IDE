<img src="assets/Pinway.png" width="88" height="88" alt="Pinway logo">

# Pinway IDE

**English** · [Українська](README.uk.md) · [Русский](README.ru.md)

[![Build and test](https://github.com/Zen7q/Pinway-IDE/actions/workflows/build.yml/badge.svg)](https://github.com/Zen7q/Pinway-IDE/actions/workflows/build.yml)
[![Latest release](https://img.shields.io/github/v/release/Zen7q/Pinway-IDE?color=75dfbc&label=release)](https://github.com/Zen7q/Pinway-IDE/releases/latest)
[![License](https://img.shields.io/badge/license-source--available-75dfbc)](LICENSE)
[![Downloads](https://img.shields.io/github/downloads/Zen7q/Pinway-IDE/total)](https://github.com/Zen7q/Pinway-IDE/releases)

### The Swiss Army knife for embedded & IoT engineers and developers.

Write firmware, wire a prototype, design a device screen, and build a web control panel — in one desktop application. Pinway keeps your Arduino C++ code, circuit, display layout, and browser interface together in the same project.

**[Download](https://github.com/Zen7q/Pinway-IDE/releases/latest)** · [Website](https://pinway.a-binio.dev) · [User guide](docs/USAGE.md) · [Report a bug](https://github.com/Zen7q/Pinway-IDE/issues)

![Pinway IDE home screen](docs/images/home.png)

## From firmware to a working interface

| Tool | What you can do |
| --- | --- |
| **Pinway Code** | Write Arduino C++, manage libraries, compile and upload firmware, inspect serial output, and plot sensor readings. |
| **Pinway Build** | Plan breadboard wiring with boards, sensors, and components; import your own board artwork and export circuit images. |
| **Pinway Display** | Visually design interfaces for supported physical displays, preview pages and interactions, and generate firmware graphics and drivers. |
| **Pinway Web** | Design a browser-based control panel, bind it to firmware variables and actions, and serve it directly from a Wi-Fi-equipped ESP32 or ESP8266. |
| **Pinway PCB — in development** | Schematic and PCB views are currently unavailable in the menu. Manufacturing-ready fabrication export is not available. |

> **Alpha software.** This README describes the current `main` branch. Published installers can lag behind it; check the release notes for what is included. In particular, the published **0.4.1** release does not include the working Web editor described here.

## Pinway Web: your ESP serves the interface

Build a control panel in a visual editor rather than writing every page by hand. Add buttons, toggles, sliders, inputs, value indicators, charts, images, and joysticks. Arrange responsive rows and columns, create pages, and try the layout in a local phone-style preview.

Bind controls to your sketch's variables, supported functions, or explicitly configured GPIOs. Show sensor readings, change a setting, or trigger an action from a phone or laptop.

1. Open your sketch and select a supported **ESP32 with Wi-Fi** or **ESP8266** board.
2. Open **Web**, design the panel, and configure its bindings.
3. Choose the network mode:
   - **Device access point:** the ESP creates a protected Wi-Fi network. Connect to it and open the panel at the IP printed in Serial Monitor.
   - **Existing Wi-Fi:** the ESP joins your network and serves the panel at its local IP. A failed connection falls back to the configured device access point.
4. Choose **Generate code**, review the proposed changes, then compile and **upload over USB** from Code.
5. Open the panel in a browser. The ESP serves the website and runs the firmware itself — no running IDE, cloud service, or Internet connection is required for local operation.

The visual preview simulates data; it is not live telemetry from the board. Generated HTML, CSS, JavaScript, and firmware files remain editable in Code. There is no OTA upload endpoint.

**Use a trusted local network.** Panel authentication is enabled by default, but the device server uses HTTP, not HTTPS. Remove Wi-Fi and panel credentials before sharing a project. Do not expose the panel directly to the Internet.

See the [Web guide](WEB.md) for supported boards, generation, connection handling, and resource limits.

## The rest of your workbench

### Code

- C++ syntax highlighting, Arduino completions, and compiler diagnostics linked to source lines.
- Standard `.ino` sketches, a file tree, recent projects, and draft recovery.
- Arduino CLI compilation and upload, with board, processor, and port settings.
- Library Manager, Serial Monitor, and a Plotter for numeric or labelled sensor data.

### Build

- A searchable catalog of boards, sensors, displays, drivers, relays, and other components, plus favorites.
- Breadboard wiring with editable wire bends and contacts.
- Import PNG/JPEG board photos, set dimensions, and mark contacts for reusable custom components.
- Export circuits as PNG or SVG for documentation.

Optional illustration generation uses Cloudflare Workers AI and your own account. Images are sent to Cloudflare and may incur usage charges. Always verify generated artwork and contacts against the actual hardware.

### Display

- Pages, layers, text, images, buttons, toggles, sliders, and indicators.
- Local previews, navigation, Code-variable bindings, and press/release/hold actions.
- Code generation for supported display profiles, including ST7789, ILI9341, GC9A01, ST7735S, and the Waveshare 1.69-inch touch LCD.

Configure the actual wiring and check your board's memory budget. The current generated hardware runtime supports **one numeric variable with up to 257 integer states, or one GPIO output**; it is not an unrestricted UI runtime. See the [Display catalog](docs/display-catalog.md) for profiles and limits.

### One project, your files

Keep working with `.ino` sketches, or export a portable **`.pw`** project with firmware, circuit data, artwork, Display and Web layouts, and board settings. Legacy `.pv` files remain readable. Review project files for credentials before sharing.

Light, dark, and system themes, editor preferences, optional autosave, and interface scaling are available in Settings. The current interface includes English, Ukrainian, Russian, and other language choices; README translations are linked above.

## Install

Get an installer from [GitHub Releases](https://github.com/Zen7q/Pinway-IDE/releases/latest):

| Platform | Installation |
| --- | --- |
| **macOS · Apple Silicon** | Open the `.dmg` and drag Pinway IDE into Applications. Requires macOS 13+ and Rosetta 2 for the AVR compiler and Arduino ctags. |
| **Windows · x64** | Run the `.exe` installer. Requires a Windows version supported by WebView2. Physical USB testing on Windows is still pending. |
| **Linux / Docker** | Build the desktop application from source, or use the firmware-only Docker container below. |

The macOS application is ad-hoc signed and not notarized by Apple. Install ESP32 or ESP8266 board support in Settings when needed. The current source includes Code, Build, Display, and Web; consult release notes when using a published installer.

## First sketch

1. Create a project and choose its folder, or open an existing `.ino`.
2. Select the exact board profile and install its board support if needed.
3. Paste this sketch and click **Verify**:

```cpp
void setup() {
  Serial.begin(115200);
}

void loop() {
  Serial.println("Hello from Pinway!");
  delay(1000);
}
```

4. Connect the board, check the port, and click **Upload**.
5. Open **Serial Monitor** at **115200 baud**.

For a Nano with the old bootloader, choose **Tools → Processor → ATmega328P (Old Bootloader)**. USB detection may identify only a chip family or serial adapter; confirm the board profile before uploading.

## Screenshots

**Pinway Code — firmware editing and serial tools**

![Pinway Code editor](docs/images/code.png)

**Pinway Build — breadboard wiring**

![Pinway Build breadboard workspace](docs/images/build.png)

**Pinway Display — device screen design**

![Pinway Display editor](docs/images/display.png)

**Pinway Web — visual web-panel builder and local preview**

![Pinway Web editor showing a phone-style local panel preview](docs/images/web.png)

## Build from source

Requires **Node.js 24**, **Python 3.12+**, **Rust stable**, and the [Tauri platform prerequisites](https://v2.tauri.app/start/prerequisites/). On macOS, install Xcode Command Line Tools.

```sh
git clone https://github.com/Zen7q/Pinway-IDE.git
cd Pinway-IDE
npm ci
npm run dev
```

To build a DMG or Windows EXE, run `npm run package:tauri` on the corresponding operating system. Output goes to a new `dist/release-<timestamp>` directory. The first run downloads the base Arduino tools. See [packaging and releases](docs/RELEASE.md).

## Docker · firmware builds

The container provides Arduino CLI, **not the desktop interface**.

```sh
docker build -t pinway-cli .
docker run --rm pinway-cli version
docker run --rm -v "$PWD:/workspace" pinway-cli compile --fqbn arduino:avr:uno /workspace/Blink
```

The last command expects `Blink/Blink.ino` in your current directory. For ESP32 support, build with `docker build --build-arg ESP32=true -t pinway-cli-esp .`. Releases also provide a Linux x86_64 image archive; load it with `docker load -i pinway-cli-docker.tar.gz`.

## Contributing & support

Found a bug or have an idea? Open an [issue](https://github.com/Zen7q/Pinway-IDE/issues). For pull requests, read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md).

Created by [Andrii Binio · @Zen7q](https://github.com/Zen7q). [Creator website](https://a-binio.dev/#en) · [README badges for your projects](https://pinway.a-binio.dev/badges).

## License

Pinway is **source-available**, under the [Pinway IDE Source-Available License 1.0](LICENSE). It permits source inspection, modification, free redistribution, and commercial firmware development. Selling the IDE or derivative versions requires written permission. Third-party components retain their own licenses; see [THIRD_PARTY.md](THIRD_PARTY.md).
