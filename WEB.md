# Pinway Web

Web is included in Pinway IDE. It builds a mobile web control panel served by the device itself. The panel runs offline in a browser. Its files and firmware run independently of Pinway after USB upload.

Create or open a sketch, select a Wi-Fi board in Code, then choose Web. Start with an empty panel and add text, images, buttons, toggles, sliders, inputs, selection lists, value indicators, charts and joysticks. Group components into responsive rows or columns. Buttons, text, images, value indicators and charts can link to pages. Input controls keep their editing gestures; use a separate navigation component or optional bottom navigation. Each page has a ⋯ menu with Delete page; deleting the last page creates an empty replacement, and Undo restores the deleted page and its contents. The map shows these transitions. The same panel remains centered on wider screens.

The editor shows a phone viewport with scrollable content. Click a component to select it; right-click for copy, duplicate, reorder and delete. Delete/Backspace removes the selected component, and Undo restores it. The toolbar provides editor, preview, map, zoom and fit controls, following Display. In narrow windows, toolbar groups wrap so all actions remain visible. Blocking generation issues and a shortcut to board selection appear beside Generate code. Web uses the IDE language; authored panel text is preserved when the IDE language changes.

Preview simulates values and navigation locally. Function calls are described without executing C++. Changes use the IDE's global autosave preference. Save and Command/Ctrl+S also save the Web document. Unsaved work is recoverable and belongs to its project.

## Bindings

Pinway suggests scalar global variables and simple free functions found in the primary sketch. The discovery intentionally skips conditional or ambiguous definitions, namespaces, pointers and overloaded functions. Add symbols manually when their declarations are available to the sketch through your own headers. The compiler checks the resulting integration.

Function arguments can use constants, a component's current value or joystick x/y. Types and ranges are checked. Buttons have press, release, one-shot hold and disconnect actions. GPIO actions address only explicitly configured pins. Conflicts detected in Code, Build and Display require a different pin or an explicit sharing confirmation. Display bus pins remain reserved.

Web reads and writes the sketch's actual variables. Display bindings to the same variables therefore share their state. GPIO controls read the physical pin state. Restarted controls start from firmware state, without restoring previous browser values.

## Applying and editing

Choose **Generate code** in the left panel to review proposed changes. The preview includes the main sketch's setup/loop integration and separate files in `src/pinway_web`. Each file with manual changes requires confirmation. A file changed after review stops the operation and requires a fresh review.

HTML, CSS, JavaScript, JSON, firmware adapters and private configuration remain editable in Code. Pinway does not reverse-parse arbitrary edits back into the visual document. Keep manual changes or explicitly replace them when applying a new layout.

Pinway rebuilds embedded resources in its temporary compile copy. For Arduino IDE, run `python3 src/pinway_web/embed_assets.py` after editing resources, then open and compile the sketch normally. Install the corresponding ESP32 or ESP8266 Arduino Core. Web uses the core's standard Wi-Fi, HTTP, mDNS and configuration libraries.

## Network and access

Choose a protected device AP or an existing Wi-Fi network. AP and panel passwords are separate. Panel authentication is enabled by default with username `pinway`. Passwords are stored in the project and private firmware configuration. Remove credentials before sharing a project or committing generated configuration.

The device's `/network` page can scan networks, accept a hidden SSID and configure Wi-Fi. A failed station connection falls back to the configured protected AP. The device prints its actual IP to Serial. mDNS and captive portal behavior depend on the client OS and network. There is no guaranteed automatic opening.

The built-in server uses HTTP authentication on the local network. HTTP does not provide TLS transport encryption. Use a trusted Wi-Fi network or the protected device AP and avoid exposing the panel directly to the Internet.

ESP32 stores provisioning credentials in its own NVS namespace. ESP8266 uses an existing LittleFS partition, with a core Wi-Fi credential fallback when no filesystem is available. Without a filesystem, that fallback is used on boot when the compiled SSID is empty. Pinway never formats an existing filesystem automatically. Saved provisioning settings are used only while their original firmware Wi-Fi configuration matches the current one; changing credentials in Pinway and uploading by USB takes precedence. Legacy ESP8266 files without that provenance are used only for first-run configurations with an empty compiled SSID.

All upload operations use USB. There is no OTA update endpoint.

## Board budgets and connection handling

| Profile | Clients | Minimum update interval | Components | Chart channels | Samples per channel | Resource budget |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| ESP32 with Wi-Fi | 4 | 100 ms | 80 | 8 | 120 | 256 KiB |
| ESP8266 | 2 | 250 ms | 30 | 4 | 60 | 96 KiB |

These are Pinway limits. Flash use and static RAM use come from the actual compiler output. They do not measure available heap during operation. Boards without built-in Wi-Fi need an additional network adapter. ESP32-H2/P4 are not standalone Wi-Fi servers in these profiles.

Chart history is bounded RAM for the current ESP session. Browser clients synchronize actual state without reloading. A joystick is owned by the first client until release. Other clients cannot take it during that touch. Commands are not retained across disconnection. Reconnection fetches actual state.

The server expires inactive control leases after 1800 ms of inactivity when serviced. Joysticks return to configured neutral values and run the explicitly bound disconnect action. Buttons run release and disconnect actions. The generated loop and delay helpers service the server. Long blocking loops must call `pinwayWebTick()` regularly. HTTP processing and user firmware affect service latency. Motor safety also requires an appropriate hardware stop mechanism and verification on the actual device.
