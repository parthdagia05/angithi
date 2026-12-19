# ANGITHI – Concept 02 "Horizon Pebble" – Fusion model parts list

Source of truth: design sheet `angithi_device.png` (panels 01–04). Units: mm. Coordinate frame: X right, Y up (as seen from the front), Z out of the front face; Z = 0 is the back face of the rear casing; the wall plane is at Z = −2.5 (plate/feet stand-off).

## Key sizes checked against the sheet
| Item | Brief | Measured from sheet | Used |
|---|---|---|---|
| Outline W × H | 120 × 120 (assumed) | aspect ≈ 1:1 | 120 × 120 (`Width`, `Height`) |
| Body depth | 34 | label "34mm" | 34 back face → front crown (`Depth`) + 2.5 wall stand-off |
| OLED display Ø | 40 | ≈ 0.40 × face height ≈ **47–48** | **48** (`DisplayDia`), centre 3 below middle |
| Twist-lock plate Ø | 60 | ≈ 56 (horizontal) to 62 (vertical, perspective) | 60 (`MountDia`) |
| Sensor window | – | ≈ 18 × 9, centre 44 above middle | 18 × 9 at Y+44 |

## Parts (front → rear, shared Z axis)
| # | Component / body | Size (bounding box) | Z range | Material (appearance) | Source |
|---|---|---|---|---|---|
| 1 | 01_Front_Shell / Front_Shell_PC | 115 × 115 × 15.6, 2.0 wall | 18 – 33.6 | Polycarbonate (bead-blasted off-white) | Panels 01/04 |
| 1 | 01_Front_Shell / Bezel_Bronze | 120 × 120 × 3.5, 2.5 wide ring | 18 – 21.5 | Bronze (brushed) | Panels 01/02 |
| 2 | 02_OLED_Dial_Module (+ "SAFE" text, touch-dot ring as 0.05 graphics) | Ø47.7 × 9.3 | 24 – 33.35 (flush with dome at rim) | Glass (black) | Panels 01/04 |
| 3 | 03_Edge_LED_LightPipe | 2.0 wide arc, 107.7 × 56.5 × 2.5 | 22.5 – 25 | PMMA (emerald green) | Panels 01/02/04 |
| 4 | 04_Mid_Casing (deck, perimeter lip, display seat ring, 4 ribs, buzzer chamber, baffled CO intake chamber, outlet grille) | 108 × 108 × 12 | 14 – 26 | PC (grey) | Panel 04 |
| 5 | 05_Piezo_Buzzer | Ø12 × 2 | 20 – 22 | Brass | Panel 04 (size assumed) |
| 6 | 06_ESP32_Mainboard: PCB 84 × 84 × 1.6, 3 RF shield cans (20×18, 16×16, 12×12 × 2.5), SHT31 module 10 × 10 × 2 | – | 7 – 11.1 | FR4 / nickel-silver | Panel 04 (sizes assumed) |
| 7 | 07_Electrochemical_CO_Sensor | Ø17 × 7 | 8.6 – 15.6 | Nylon (grey) | **Assumed** – not drawn on the sheet |
| 8 | 08_Rear_Outer_Casing (tapered shell, shadow-gap step, recessed louver channel, 120 louver slots 1.4 × 9, cord groove, USB-C recess + port, battery lid outline + finger notch, speaker mesh 4×5 Ø1.2, 4 screw bosses, locating ring) | 115 × 115 × 18 | 0 – 18 | PC (bead-blasted off-white) | Panels 02/03/04 |
| 9 | 09_TwistLock_Mount_Plate (2 keyholes, bottom key slot, 3 edge notches) + Spirit_Level_Vial 20 × 8 | Ø60 × 2.5 | −2.5 – 0 | PC / clear acrylic (green) | Panels 03/04 |
| – | 10_Rubber_Feet ×4 | Ø9 × 2.5 at (±35, ±35) | −2.5 – 0 | Silicone rubber (grey) | Panel 03 |
| – | 12_Power_Cord_Stub (braid not modelled) | Ø3.5, 60 long stub | −2.5 – 1.0 | Nylon (fabric grey) | Panels 02/03 |
| A | 13_USB_C_Connector_ASSUMED | 8.9 × 3.2 × 5 | 2 – 7 | Stainless steel | **Assumed** |
| A | 14_Backup_Battery_ASSUMED (CR2032) | Ø20 × 3.2 | 2 – 5.2 | Steel | **Assumed** |
| A | 15_Screws_Spacers_ASSUMED: 4 × M2 pan-head (Ø3.8 head, 17.3 long), 4 × spacer Ø4.5/Ø2.4 × 9.4 | – | 4 – 21.3 | Stainless / nylon | **Assumed** |

## Main named parameters (Fusion › Modify › Change Parameters)
Width, Height, Depth, CornerR, SideCrown, ShellT, BezelW, BezelT, SplitZ, RearTaper, GapInset, GapDepth, DomeR, FrontFillet, DisplayDia, DisplayOffsetY, SensorWinW/H/Y, LEDW, LEDInset, LEDEndAngle, LEDH, VentW, VentL, VentZ, VentCount, ChannelDepth, MountDia, MountT, KeyholeX/Dia/W, KeySlotL/W/Y, SpiritL/W/Y, FootDia, FootOffset, FootH, UsbX, UsbPocketW/H/D, UsbPortW/L, LidX, LidY, MeshX/Y/Hole/Pitch, CordDia, CordGrooveW/D, PcbZ, PcbT, PcbW/H/R, ScrewXY, BuzzerX/Y/Dia/T, COY, CODia, COH, BattDia/T/X/Y.

## Interpretations / not visible on the sheet (not invented, or flagged)
- Orientation: USB-C, battery lid and speaker mesh are placed as seen in the **rear** view (rear-view right = model −X).
- Panel 03 shows **two** keyhole slots + one short bottom slot (not four); modelled as seen. Three small rectangular notches on the plate edge are modelled as seen.
- Display icons (Wi-Fi, flame, sensor) are not modelled – glyphs are not legible at the sheet resolution. "SAFE" text and the touch-dot ring are thin graphic bodies.
- The sensor window is a plain opening (the sheet shows two lens-like elements behind it).
- The battery lid outline is simplified (the sheet shows a stepped lid with a latch tab); speaker mesh is a 4 × 5 grid (sheet shows diagonal oval holes).
- The faint second ring around the plate in panel 03 and the "magnetic front service bezel" mentioned in the callout are not modelled.
- Internal sizes (PCB, cans, SHT31, buzzer, CO sensor, wall thickness, Z stack heights) are estimates; panel 04 gives order and rough proportions only. The CO sensor body itself is not drawn on the sheet.
- The sheet places the buzzer chamber upper-left on the mid casing (panel 04) but the speaker mesh lower-left on the rear (panel 03); both are modelled where shown.
- Louver count (120), slot size and channel depth are estimated from the sheet.

## Verification performed
- Interference analysis over all 35 bodies: 0 interferences; all bodies solid; timeline 144 features, all healthy.
- Flex test (Width 110, Height 115, CornerR 28, DisplayDia 44): all features rebuilt, 0 interferences; restored to nominal and re-checked.
- STEP assembly re-imported into Fusion: 14 components, 35 solid bodies, volume within 0.13 % of source. F3D re-imported: full parametric timeline and user parameters present.
