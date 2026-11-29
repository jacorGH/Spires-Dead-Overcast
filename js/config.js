// Spires: Dead Overcast — tuning constants. Copyright (c) 2026 Jacob Cooper.
// Everything that shapes the "feel" lives here so you can tweak from your phone.

export const CFG = {
  world: {
    size: 2000,        // metres, square map
    segments: 250,     // terrain grid resolution (8 m cells)
  },

  gravity: 20,         // m/s^2 (Tribes-ish, heavier than Earth for snappy arcs)

  player: {
    radius: 0.85,      // collision sphere radius (sphere sits on the feet)
    eye: 1.65,         // camera height above feet
  },

  run: {
    speed: 13,         // top running speed, m/s
    accel: 11,         // Quake-style ground accel factor (higher = snappier)
    friction: 6,       // ground friction when running
    fastFriction: 1.7, // friction when you land fast WITHOUT skiing (bleeds speed, not instant)
    stopSpeed: 4,
  },

  ski: {
    accel: 1.6,        // steering / pushing while skiing (low = momentum wins)
    friction: 0.25,    // m/s^2 of drag while skiing (almost frictionless)
    stick: 0.08,       // how hard skiing hugs bumps; lower = launches off crests sooner
  },

  air: {
    accel: 1.3,
    wish: 12,
  },

  jump: {
    speed: 8.5,
    cooldown: 0.28,
  },

  jet: {
    up: 34,            // vertical thrust with no stick input (gravity is 20)
    upMoving: 27,      // vertical thrust while pushing a direction
    side: 21,          // horizontal thrust toward stick direction
    sideCap: 85,       // horizontal jet won't push you past this speed
    drain: 30,         // energy / second
    regen: 17,         // energy / second when not jetting
    minStart: 6,       // need this much energy to light the jets
    groundKick: 3,     // little pop when jetting off the ground
  },

  energyMax: 100,
  drag: 0.00032,       // quadratic air drag (soft speed cap)
  maxSpeed: 140,       // hard cap, m/s

  camera: {
    fov: 80,
    fovBoost: 18,      // extra FOV at high speed
    thirdPersonDist: 7,
  },

  flag: {
    grabRadius: 3.4,
    leaveHomeDist: 14, // run timer starts when you leave your roof
  },
};
