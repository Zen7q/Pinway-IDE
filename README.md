<img src="assets/Pinway.png" width="88" height="88" alt="Pinway logo">

# Pinway IDE

[![Build and test](https://github.com/Zen7q/Pinway-IDE/actions/workflows/build.yml/badge.svg)](https://github.com/Zen7q/Pinway-IDE/actions/workflows/build.yml)
[![Version](https://img.shields.io/badge/version-0.4.2_alpha-75dfbc)](https://github.com/Zen7q/Pinway-IDE/releases)
[![License](https://img.shields.io/badge/license-source--available-75dfbc)](LICENSE)
[![Downloads](https://img.shields.io/github/downloads/Zen7q/Pinway-IDE/total)](https://github.com/Zen7q/Pinway-IDE/releases)

**The Swiss Army knife for IoT development.** Pinway brings firmware editing, flashing, serial monitoring, data plotting, breadboard prototyping, schematic and PCB planning, and device display design into one modular desktop workspace. Start with Arduino C++ and ESP32 in Code, then open Build, PCB or Display as your project grows.

**[Download Pinway IDE](https://github.com/Zen7q/Pinway-IDE/releases/tag/v0.4.2)** · [User guide](docs/USAGE.md) · [Report a bug](https://github.com/Zen7q/Pinway-IDE/issues)

**0.4.2 alpha** makes Pinway Build and Pinway Display part of every installation, including the pinned offline Display libraries. Pinway Code now accepts complete large pastes and supports Tab/Shift+Tab indentation. The first-run setup only asks about appearance and optional board packages such as ESP32.

## Install

- **macOS, Apple Silicon** — open the release `.dmg` and drag Pinway IDE into Applications. Requires macOS 13+ and Rosetta 2 for the AVR compiler and Arduino ctags.
- **Windows x64** — run the release `.exe` installer. Requires a Windows version supported by WebView2. The installer is built on Windows through GitHub Actions.
- **Linux / Docker** — use the firmware compilation container below. Desktop Linux packaging is available from source.

The current development build includes **Code, Build, Display and Web**, together with Arduino AVR support. Choose your theme and board support on first launch. ESP32 and ESP8266 board cores can be installed in Settings. Web itself requires no additional workspace package. Published installers follow their release notes.

The macOS build uses an ad-hoc signature and has not been notarized by Apple. The Windows build still needs USB testing on physical hardware. The CI badge above shows the current automated build and test status. The current application interface is in Ukrainian.

## Quick start

1. Create a project, such as `SerialHello`, and choose a folder.
2. Paste the sketch below, select your board and click **Verify** (`Перевірити`).
3. Connect your board, check the selected port and click **Upload** (`Завантажити`).
4. Open **Serial Monitor** at 115200 baud.

```cpp
void setup() {
  Serial.begin(115200);
}

void loop() {
  Serial.println("Hello from Pinway!");
  delay(1000);
}
```

For a Nano with the old bootloader, select **Tools → Processor → ATmega328P (Old Bootloader)**. Install the ESP32 board package before working with ESP boards. If USB detection identifies only the chip or serial adapter, select the exact board profile manually.

## Features

- C++ editor with syntax highlighting, Arduino completions and compiler diagnostics linked to source lines.
- Standard `.ino` projects, file navigation, recent projects and draft recovery.
- Arduino CLI compilation and upload, with board and port settings in Tools.
- Library Manager, Serial Monitor and Plotter.
- **Build** — breadboard prototyping. **Pinway PCB** is temporarily disabled in the top workspace menu and marked **Coming soon**. Its Schematic and PCB views will return in a future update. In Breadboard, use **Import board photo** to create a reusable component from a local PNG or JPEG, optionally redrawing it with Cloudflare Workers AI, set its physical size and mark contacts for wiring. Browse **Boards → Arduino boards / ESP boards**, **Sensors → Environment / Motion / Distance**, and the other categories in the sidebar. Search finds components across all categories. The sidebar includes 406 detailed, attributed illustrations with connector positions: boards, environmental and motion sensors, distance sensors, displays, motor drivers, relays, power modules, switches and other components. **Generate illustration** uses Cloudflare Workers AI (FLUX.2 klein 4B) with a Cloudflare Account ID and Workers AI API token. **Save credentials** securely stores both in the operating system credential store; **Remove saved** deletes them. The token stays available after a failed request. Photos are sent to Cloudflare and usage counts toward your account allowance or billing. Create a token in **Cloudflare → Workers AI → Use REST API**, with Workers AI Read and Edit permissions. Review AI artwork and verify contacts against your hardware. Imported boards appear in **My components → Imported components**. Use **Edit** to change their name, artwork, dimensions and contacts, or **Delete** to remove them from the library. Deleting a library component keeps instances already placed in projects. Edits update instances in the current project; connected pin names must remain valid. Imported components travel with the project; photo boards currently support Breadboard only. Current PCB footprints are illustrative. Fabrication export is still pending.
- **Display** — device interface layouts, local previews and firmware generation for supported displays. See the [display catalog](docs/display-catalog.md) for supported profiles and implementation limits.
- **Web** — offline mobile web panels served by ESP32/ESP8266, with local interactive preview, typed firmware bindings and reviewed generation. See [Pinway Web](WEB.md) for USB deployment, board budgets, network settings and runtime limits.
- Optional packages and user-controlled application updates.
- Light, dark and system themes, a green default accent and interface scaling.

Updates are optional. **Update IDE** downloads and verifies the platform installer, then opens it so you can complete installation when ready. Automatic checks can be disabled in Settings.

## Portable projects and images

Use **File → Export project (.pw)…** (Command/Control-Shift-E) to package firmware, Breadboard wiring, project-owned component artwork, Display layouts and board settings into one portable file. Open a `.pw` through **Open project** or by double-clicking it, then save changes with Command/Control-S. Missing Build/Display tools can be installed when prompted. Opening a standalone `.ino` opens the firmware; use `.pw` to transfer the complete Pinway project.

In **Pinway Build**, open the top **Export** menu and choose **Breadboard image (.png)** to save the complete circuit with a **Pinway IDE** footer. Vector SVG export remains available.

## Preview

![Pinway IDE home screen](docs/images/home.png)

![Pinway Code editor](docs/images/code.png)

![Pinway Build breadboard workspace](docs/images/build.png)

![Pinway Display editor](docs/images/display.png)

## Why Pinway?

One project, many tools. Move between firmware, circuits and device screens without starting over in a separate application. Pinway is built to grow into a versatile IoT toolkit: Code is included, and optional workspaces let you add the tools you need.

| Environment | Workflow |
|---|---|
| Pinway IDE | A standalone application with Code and optional Build/Display workspaces in one project. |
| Arduino IDE | The official Arduino sketch environment, with board and library management and Serial Monitor. |
| PlatformIO IDE | A VS Code extension for embedded development using PlatformIO project configuration. |

For details on the alternatives, see the official [Arduino IDE documentation](https://docs.arduino.cc/software/ide-v2/) and [PlatformIO IDE documentation](https://docs.platformio.org/en/latest/integration/ide/vscode.html).

## Build from source

Requires Node.js 24, Python 3.12+, Rust stable and the platform dependencies for Tauri. On macOS, install Xcode Command Line Tools as well.

```sh
npm ci
npm run dev
```

To create a DMG or Windows EXE, run `npm run package:tauri` on the corresponding operating system. The installer is written to a new `dist/release-<timestamp>` directory. The first run downloads the base Arduino tools. See [packaging, packages and updates](docs/RELEASE.md).

## Docker

```sh
docker build -t pinway-cli .
docker run --rm pinway-cli version
```

A prebuilt Linux x86_64 `pinway-cli-docker.tar.gz` is also provided in Releases. Load it with `docker load -i pinway-cli-docker.tar.gz`.

To compile `Blink/Blink.ino` inside your current directory, run the following command.

```sh
docker run --rm -v "$PWD:/workspace" pinway-cli compile --fqbn arduino:avr:uno /workspace/Blink
```

Include ESP32 support with `docker build --build-arg ESP32=true -t pinway-cli-esp .`. The image provides Arduino CLI for firmware builds. Install the desktop interface using the DMG or EXE.

## Contributing

Use [Issues](https://github.com/Zen7q/Pinway-IDE/issues) for bugs and proposals, and pull requests for changes. Read [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md) before contributing.

## License

The [Pinway IDE Source-Available License 1.0](LICENSE) permits source inspection, modification, free redistribution and commercial firmware development. Selling the IDE or derivative versions requires written permission. Third-party components retain their own licenses. See [third-party notices](THIRD_PARTY.md) for bundled components.

Legacy `.pv` project files remain readable; new exports use `.pw`.
