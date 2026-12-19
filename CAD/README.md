# ANGITHI — Mechanical Design & CAD Assembly

**Concept 02: The Horizon Pebble** — a wall-mounted indoor carbon monoxide and environmental monitor enclosure, modelled as a fully parametric Autodesk Fusion 360 assembly.

<p align="center">
  <img src="Views/Isometric/ANGITHI_isometric_front34.png" alt="ANGITHI Horizon Pebble, front three-quarter view" width="720">
</p>

> **Scope note.** This folder is the *mechanical* design only: enclosure, mounting and component layout. It is a CAD concept. It is **not** safety-certified, not production-ready, and no airflow, sensor or thermal performance has been experimentally validated. ANGITHI is an early-warning aid, not a replacement for a certified CO alarm.

## Contents

- [Product overview](#product-overview)
- [Design philosophy](#design-philosophy)
- [Mechanical specifications](#mechanical-specifications)
- [Assembly architecture](#assembly-architecture)
- [Component breakdown](#component-breakdown)
- [Materials and finishes](#materials-and-finishes)
- [CO sensor placement](#co-sensor-placement)
- [Temperature and humidity sensor placement](#temperature-and-humidity-sensor-placement)
- [Airflow and ventilation concept](#airflow-and-ventilation-concept)
- [Wall mounting mechanism](#wall-mounting-mechanism)
- [Exploded assembly](#exploded-assembly)
- [Animation](#animation)
- [Downloadable CAD files](#downloadable-cad-files)
- [Opening and editing in Fusion 360](#opening-and-editing-in-fusion-360)
- [Design assumptions and limitations](#design-assumptions-and-limitations)

## Product overview

The Horizon Pebble is a soft, rounded-square ("pebble") wall unit with a slightly convex face. A thin brushed-bronze bezel follows the outline, a flush circular OLED shows the room status ("SAFE"), and an emerald light-pipe arc runs along the lower edge. Louvers around the perimeter let room air reach the sensors from every side. A twist-lock plate on the back mounts the unit to a flat wall.

The model was reconstructed from the project design sheet (panels 01–04: front three-quarter, side profile, rear and mounting, exploded view). Where the sheet does not show a detail, the detail is either omitted or flagged as an assumption below.

## Design philosophy

- **Faithful to the sheet.** The design sheet is the source of truth for shape, proportions and component order. Nothing was restyled.
- **Parametric.** Every major dimension is a named Fusion user parameter, so the enclosure can be resized without rebuilding.
- **One part, one body.** The assembly is split into independently editable components, each with a clear name and number.
- **Airflow first.** The CO sensor is placed behind a perimeter louver channel and a baffled chamber, never sealed inside the housing.

## Mechanical specifications

| Specification | Value |
|---|---|
| Product | ANGITHI – Horizon Pebble |
| Concept | 02 |
| Application | Indoor CO and environmental monitoring |
| Overall width | 120 mm |
| Overall height | 120 mm |
| Nominal body depth | 34 mm |
| Display opening | 48 mm |
| Mounting plate | 60 mm |
| Bronze bezel width | 2.5 mm |
| Shell thickness | 2 mm |
| Perimeter louvers | 120 |
| Independent components | 14 |
| Solid bodies | 35 |
| Named parameters | 106 |
| Fusion timeline items | 144 |
| CAD software | Autodesk Fusion 360 |

Width and height are design assumptions (the sheet gives only the 34 mm depth). The 48 mm display and 60 mm plate were measured from the sheet's proportions; see [`Documentation/ANGITHI_Parts_List.md`](Documentation/ANGITHI_Parts_List.md) for the comparison table.

### Standard views

| Front | Rear |
|---|---|
| <img src="Views/Orthographic/ANGITHI_front.png" alt="Front view" width="360"> | <img src="Views/Orthographic/ANGITHI_rear.png" alt="Rear view" width="360"> |
| **Side** | **Top** |
| <img src="Views/Orthographic/ANGITHI_side.png" alt="Side view" width="360"> | <img src="Views/Orthographic/ANGITHI_top.png" alt="Top view" width="360"> |

Rear three-quarter view:

<p align="center"><img src="Views/Isometric/ANGITHI_isometric_rear34.png" alt="Rear three-quarter view" width="560"></p>

## Assembly architecture

All components share one front-to-rear axis (Z). Z = 0 is the back face of the rear casing; the wall plane sits 2.5 mm behind it (plate and feet stand-off). Stack order, front to rear:

1. Front polycarbonate shell with bronze bezel
2. Circular OLED dial module
3. Emerald LED light-pipe arc
4. Ribbed mid casing (baffled airflow chamber, buzzer chamber, outlet grille)
5. Piezoelectric buzzer
6. ESP32 mainboard with RF shields and SHT31 module
7. Electrochemical CO sensor
8. Rear outer casing (louvers, cord groove, USB-C recess, battery lid, speaker mesh)
9. Twist-lock mounting plate with spirit level

Rubber feet, power cord, USB-C connector, backup battery, and screws/spacers complete the assembly.

## Component breakdown

The 14 independent components (file numbers match `STEP/Components` and `STL/Components`; there is no component 11):

| # | Component | Notes | Basis |
|---|---|---|---|
| 01 | Front Shell (with Bronze Bezel) | 115 × 115 × 15.6 mm, 2.0 mm wall; bezel ring 120 × 120 × 3.5 mm, 2.5 mm wide | Design sheet |
| 02 | OLED Dial Module | Ø47.7 × 9.3 mm; "SAFE" text and touch-dot ring as thin graphic bodies | Design sheet |
| 03 | Edge LED Light-Pipe | 2.0 mm wide arc, about 108 × 57 × 2.5 mm | Design sheet |
| 04 | Mid Casing | 108 × 108 × 12 mm; deck, lip, display seat, 4 ribs, buzzer chamber, baffled CO chamber, outlet grille | Design sheet; sizes estimated |
| 05 | Piezo Buzzer | Ø12 × 2 mm | Position from sheet; **size assumed** |
| 06 | ESP32 Mainboard | PCB 84 × 84 × 1.6 mm, 3 RF shield cans, SHT31 module 10 × 10 × 2 mm | Position from sheet; **sizes assumed** |
| 07 | Electrochemical CO Sensor | Ø17 × 7 mm | **Assumed** (not drawn on the sheet) |
| 08 | Rear Outer Casing | 115 × 115 × 18 mm; 120 louver slots, cord groove, USB-C recess, battery lid outline, speaker mesh, 4 screw bosses | Design sheet |
| 09 | Twist-Lock Mount Plate | Ø60 × 2.5 mm; 2 keyholes, bottom key slot, 3 edge notches; spirit-level vial | Design sheet |
| 10 | Rubber Feet (×4) | Ø9 × 2.5 mm | Design sheet |
| 12 | Power Cord Stub | Ø3.5 mm, 60 mm stub; braid texture not modelled | Design sheet |
| 13 | USB-C Connector | 8.9 × 3.2 × 5 mm | **Assumed** |
| 14 | Backup Battery | CR2032-size, Ø20 × 3.2 mm | **Assumed** |
| 15 | Screws and Spacers | 4 × M2 pan-head, 4 × nylon spacer | **Assumed** |

## Materials and finishes

Materials are appearance and design assumptions, not specified or tested grades.

| Component | Assumed material / finish |
|---|---|
| Front shell, rear casing | Polycarbonate, bead-blasted off-white |
| Bezel | Brushed bronze |
| OLED dial | Black glass |
| LED light-pipe | PMMA, emerald green |
| Mid casing | Polycarbonate, grey |
| Buzzer | Brass |
| Mainboard | FR4 with nickel-silver shield cans |
| CO sensor | Nylon, grey |
| Mount plate | Polycarbonate / clear acrylic (green spirit-level vial) |
| Rubber feet | Silicone rubber, grey |
| Power cord | Nylon braid (not modelled in detail) |
| USB-C, battery, screws | Stainless steel; nylon spacers |

## CO sensor placement

The electrochemical CO sensor (modelled as Ø17 × 7 mm, assumed size) sits on the mainboard, **30 mm below the centre** of the unit, in the lower part of the housing. It is positioned behind the perimeter louver channel and inside the baffled intake chamber of the mid casing, so ambient room air has a path to it. It is placed away from the RF shield cans, the main heat-producing area of the board, as far as the compact layout allows. The model does not claim any thermal separation figure.

<p align="center"><img src="Views/Sensor_Placement/ANGITHI_sensor_location.png" alt="Annotated sensor placement: CO sensor and SHT31 module" width="640"></p>

## Temperature and humidity sensor placement

The SHT31 temperature/humidity module (modelled as 10 × 10 × 2 mm, assumed size) is carried on the ESP32 mainboard, in the lower-right area of the board as seen from the front (see the annotated diagram above). Its position is a layout decision in the CAD. The housing's self-heating effect on its readings has not been analysed.

## Airflow and ventilation concept

- **Perimeter intake.** 120 louver slots run around the rear casing in a recessed channel, giving 360° access for room air.
- **Baffled chamber.** The mid casing carries a baffled chamber that leads air towards the CO sensor, with an outlet grille.
- **Buzzer chamber.** The piezo buzzer has its own chamber, with a speaker mesh on the rear.

This is a **conceptual** airflow arrangement from the design sheet. No CFD, flow measurement or sensor-response testing has been done, and nothing here represents validated sensor performance.

## Wall mounting mechanism

The twist-lock plate is a separate Ø60 × 2.5 mm component: two keyhole slots, a short bottom key slot, three edge notches, and an integrated spirit-level vial. Four Ø9 mm rubber feet and the plate hold the unit 2.5 mm off the wall, producing the shadow-gap look in the design sheet. The rear casing also includes a cord-management groove, a recessed USB-C pocket, a battery compartment lid outline and a speaker mesh.

The sheet shows two keyhole slots and one short bottom slot on the plate (not four); the model follows the sheet. Screw sizes, anchor choice and pull-out strength are not specified or tested.

## Exploded assembly

<p align="center"><img src="Views/Exploded/ANGITHI_exploded.png" alt="Exploded assembly" width="900"></p>

An alternate exploded view is in [`Views/Exploded/ANGITHI_exploded_alt.png`](Views/Exploded/ANGITHI_exploded_alt.png).

### Design sheet vs CAD model

<p align="center"><img src="Views/Design_Comparison/ANGITHI_sheet_vs_model.png" alt="Original design sheet compared with the CAD model" width="900"></p>

## Animation

A mechanical animation of the assembly exploding, reassembling and rotating. It shows **geometry and assembly order only**; it is not a functional or sensor simulation.

[![Animation preview — click to open the AVI](Views/Exploded/ANGITHI_exploded.png)](Animation/ANGITHI_Horizon_Pebble.avi)

[▶ ANGITHI_Horizon_Pebble.avi](Animation/ANGITHI_Horizon_Pebble.avi) (about 16 MB). GitHub downloads AVI files instead of playing them in the page, so open the file in a local video player.

## Downloadable CAD files

| File | Format | Link |
|---|---|---|
| Complete assembly | STEP | [`STEP/Assembly/ANGITHI_Horizon_Pebble_Assembly.step`](STEP/Assembly/ANGITHI_Horizon_Pebble_Assembly.step) |
| Native editable model | Fusion 360 (`.f3d`) | [`Fusion360/ANGITHI_Horizon_Pebble.f3d`](Fusion360/ANGITHI_Horizon_Pebble.f3d) |
| Complete assembly | STL | [`STL/Assembly/ANGITHI_Horizon_Pebble_Assembly.stl`](STL/Assembly/ANGITHI_Horizon_Pebble_Assembly.stl) |
| 14 individual components | STEP | [`STEP/Components/`](STEP/Components/) |
| 14 individual components | STL | [`STL/Components/`](STL/Components/) |
| Parts list and assumptions | Markdown | [`Documentation/ANGITHI_Parts_List.md`](Documentation/ANGITHI_Parts_List.md) |
| Animation | AVI | [`Animation/ANGITHI_Horizon_Pebble.avi`](Animation/ANGITHI_Horizon_Pebble.avi) |

## Opening and editing in Fusion 360

1. Download `Fusion360/ANGITHI_Horizon_Pebble.f3d`.
2. In Fusion 360, choose **File › Open › Open from my computer** and select the file (or upload it to a project and open it from the Data Panel).
3. Edit dimensions in **Modify › Change Parameters**. The main user parameters include `Width`, `Height`, `Depth`, `CornerR`, `ShellT`, `BezelW`, `DisplayDia`, `MountDia`, `VentCount` and `VentW`/`VentL`; the full list is in the parts list.
4. For other CAD tools, import the STEP files instead. `STEP/Assembly` is the full assembly; `STEP/Components` has one file per part.

## Design assumptions and limitations

**Verified in the CAD model** (results recorded in the parts list):
- Interference check across all 35 bodies: 0 interferences; all bodies solid; all 144 timeline features healthy.
- A flex test with changed parameters (Width 110, Height 115, CornerR 28, DisplayDia 44) rebuilt all features with 0 interferences; the model was restored to nominal values and rechecked.
- The STEP assembly re-imported into Fusion as 14 components and 35 solid bodies, with volume within 0.13 % of the source. The `.f3d` re-imported with its full parametric timeline and user parameters.

**Estimated or assumed, not verified:**
- Overall width and height (120 × 120 mm), the 48 mm display, the 60 mm plate and the louver count, slot size and channel depth are estimated from the design sheet.
- The PCB, RF shield cans, SHT31 module, buzzer and CO sensor sizes, the internal wall thicknesses and Z-stack heights are estimates. The sheet shows order and rough proportions only.
- The CO sensor body, USB-C connector, backup battery, and screws/spacers are not drawn on the sheet and are marked `ASSUMED` in their file names where applicable.
- Display icons (Wi-Fi, flame, sensor) are not modelled; the sheet resolution is too low to read them.
- The sensor window is a plain opening. The sheet shows two lens-like elements behind it.
- The "magnetic front service bezel" mentioned in the sheet callout and the faint second ring around the mount plate are not modelled.
- The battery lid outline is simplified, and the speaker mesh is a 4 × 5 grid (the sheet shows diagonal oval holes).
- The braided cord texture is not modelled.

**Not done:** manufacturing review (draft angles, tolerances, tooling), safety or EMC certification, thermal analysis, CFD, and sensor-response testing.
