// Presentation-only description of the house on the Home screen. It is NOT part of the API contract.
//
// - A "slot" is a room position in the drawn house (a 4x4 square of the 8x8 floor plan).
// - `deviceId` links a slot to a room returned by GET /rooms. A slot without a match is shown
//   as "No sensor connected": we never invent a reading for a room that has no device.
// - `sensor` is where a sensor is physically mounted. It is optional and intentionally unset for
//   every room: nobody has told us where the sensors are, so nothing is drawn. Set it (in plan
//   units, 0-8) only when the real position is known.

export type RoomKind = 'bedroom' | 'kitchen' | 'living' | 'study';

export interface Slot {
  kind: RoomKind;
  label: string; // used only when no live room is linked
  col: 0 | 1; // 0 = left half of the plan, 1 = right half
  row: 0 | 1; // 0 = back half, 1 = front half
  deviceId?: string;
  sensor?: { x: number; y: number };
  /** Where the leader line from the room meets its info label (viewBox units). The label hangs off that point: 'top' = above it, 'left' = to its right, etc. */
  labelAt: { x: number; y: number; align: 'top' | 'bottom' | 'left' | 'right' };
}

export const SLOTS: Slot[] = [
  { kind: 'bedroom', label: 'Bedroom', col: 0, row: 0, deviceId: 'room-01', labelAt: { x: 700, y: 120, align: 'top' } },
  { kind: 'kitchen', label: 'Kitchen', col: 1, row: 0, deviceId: 'room-03', labelAt: { x: 1195, y: 452, align: 'left' } },
  { kind: 'living', label: 'Living room', col: 0, row: 1, deviceId: 'room-02', labelAt: { x: 205, y: 452, align: 'right' } },
  { kind: 'study', label: 'Study', col: 1, row: 1, labelAt: { x: 930, y: 650, align: 'left' } },
];

// ---- drawing geometry (shared by House.tsx) ----
export const VB = { w: 1400, h: 830 };
export const PLAN = 8; // floor is PLAN x PLAN units
const A = 46; // screen px per unit along each floor axis (horizontal)
const B = 26.5; // screen px per unit along each floor axis (vertical)
const H = 46; // screen px per unit of height
const OX = 700;
const OY = 260;

/** Isometric projection: plan (x right-down, y left-down) + height z -> viewBox point. */
export const iso = (x: number, y: number, z = 0): [number, number] => [OX + (x - y) * A, OY + (x + y) * B - z * H];

export const roomOrigin = (s: Pick<Slot, 'col' | 'row'>) => ({ x: s.col * (PLAN / 2), y: s.row * (PLAN / 2) });
export const roomCenter = (s: Pick<Slot, 'col' | 'row'>) => {
  const o = roomOrigin(s);
  return iso(o.x + PLAN / 4, o.y + PLAN / 4, 0);
};
