// Walk a body along routes through the real district with the game's own
// movement code (resolveMove), no jumping, and check it gets where a player
// should. Catches stairs that run into a ceiling and props that wall off a
// door or a passage.
//
// Excluded from this package's `tsc`, like the geometry test: it imports the
// frontend, which the root `tsc -b` type-checks.
import assert from "assert";
import * as THREE from "three";

import { buildDistrict } from "../../src/game/district.js";
import { resolveMove, type Collider } from "../../src/game/world.js";
import { PR } from "../../src/game/enemies-data.js";

/** The player's body (engine.ts). */
const RADIUS = 0.42;
const HEIGHT = 1.7;
const GRAVITY = 22;
const DT = 1 / 60;

type Point = [number, number];

/**
 * Walk from `start` (standing at height `y`) through `waypoints` at walking
 * speed. Returns where the body ended up: a waypoint counts as reached within
 * 0.3 m horizontally, and the walk gives up when the body stops making
 * progress.
 */
function walk(colliders: Collider[], start: [number, number, number], waypoints: Point[]) {
  const pos = new THREE.Vector3(...start);
  const vel = new THREE.Vector3();
  let next = 0;
  let stuck = 0;
  for (let t = 0; t < 30 && next < waypoints.length; t += DT) {
    const [tx, tz] = waypoints[next];
    const dx = tx - pos.x;
    const dz = tz - pos.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.3) {
      next++;
      continue;
    }
    vel.x = (dx / d) * PR;
    vel.z = (dz / d) * PR;
    vel.y -= GRAVITY * DT;
    const before = pos.clone();
    const r = resolveMove(pos, vel, RADIUS, HEIGHT, colliders, DT);
    if (r.onGround) vel.y = Math.max(vel.y, 0);
    stuck = Math.hypot(pos.x - before.x, pos.z - before.z) < PR * DT * 0.2 ? stuck + 1 : 0;
    if (stuck > 30) break;
  }
  return { pos, reached: next };
}

describe("district routes a player walks", () => {
  const district = buildDistrict(new THREE.Group());
  const colliders = district.colliders;

  const expectArrive = (start: [number, number, number], waypoints: Point[], floorY: number) => {
    const { pos, reached } = walk(colliders, start, waypoints);
    const at = `(${pos.x.toFixed(2)}, ${pos.y.toFixed(2)}, ${pos.z.toFixed(2)})`;
    assert.strictEqual(
      reached,
      waypoints.length,
      `stopped at ${at} before waypoint ${reached + 1} of ${waypoints.length}`,
    );
    assert.ok(Math.abs(pos.y - floorY) < 0.05, `arrived at height ${pos.y.toFixed(2)}, expected ${floorY}: ${at}`);
  };

  it("climbs the East Deck stair from the street to deck 1", () => {
    expectArrive(
      [31, 0, -24],
      [
        [31, -21],
        [31, -10.5],
      ],
      4.2,
    );
  });

  it("climbs the East Deck stair from deck 1 to deck 2", () => {
    expectArrive(
      [42, 4.2, -18],
      [
        [42, -16],
        [42, -6.5],
      ],
      8.4,
    );
  });

  it("walks down the East Deck stairs from deck 2 to the street", () => {
    expectArrive(
      [42, 8.4, -7],
      [
        [42, -16.5],
        [37, -16.5],
      ],
      4.2,
    );
    expectArrive(
      [31, 4.2, -11],
      [
        [31, -21.5],
        [31, -24],
      ],
      0,
    );
  });

  it("walks out of the West Works north door to the street", () => {
    expectArrive(
      [-36, 0, -9],
      [
        [-36, -4],
        [-36, 2],
      ],
      0,
    );
  });

  it("walks between the West Works roof stair and the west skyway stair", () => {
    expectArrive([-23.75, 0, -5], [[-23.75, -22]], 0);
  });

  it("climbs the West Works roof stair to the roof", () => {
    expectArrive(
      [-25.8, 0, -5],
      [
        [-25.8, -21.8],
        [-27.5, -21.8],
        [-30, -14],
      ],
      9,
    );
  });
});
