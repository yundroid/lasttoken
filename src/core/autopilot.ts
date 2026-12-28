import type { Simulation } from './simulation';
import { maxLateralSpeed } from './pacing';

const GAIN = 6;

/** Follows the safe path using only the steering input a player has. */
export function autopilotSteer(sim: Simulation): number {
  const band = sim.paths.bandAt(sim.x);
  const lead = sim.t.player.lateralResponse;
  const z = sim.z + sim.speed * lead;
  const ahead = sim.paths.center(band, z);
  const slope = sim.paths.center(band, z + 0.5) - sim.paths.center(band, z - 0.5);
  const wanted = slope * sim.speed + GAIN * (ahead - (sim.x + sim.vx * lead));
  return Math.min(1, Math.max(-1, wanted / maxLateralSpeed(sim.t, sim.speed)));
}
