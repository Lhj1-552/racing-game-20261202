// config.js — every tunable number, car and track definition for Ember Circuit.
// One file, one job: data and constants. No logic lives here.

export const VIEW_WIDTH = 1280;
export const VIEW_HEIGHT = 720;
export const TOTAL_LAPS = 3;
export const RACER_COUNT = 6;
export const FIXED_STEP = 1 / 120;

// Car bodies: each silhouette is drawn from a small outline so cars are told
// apart at a glance. `shape` picks the outline, `stats` tune how it drives.
export const CARS = [
  {
    id: 'comet',
    name: 'Comet S',
    shape: 'wedge',
    color: '#ffcf3f',
    dark: '#c78d00',
    topSpeed: 62,
    accel: 34,
    grip: 3.4,
    turn: 2.9,
    blurb: 'Balanced wedge. Quick everywhere.',
  },
  {
    id: 'badger',
    name: 'Badger Hatch',
    shape: 'hatch',
    color: '#3fa7ff',
    dark: '#1663b8',
    topSpeed: 57,
    accel: 42,
    grip: 4.1,
    turn: 3.4,
    blurb: 'Leaps off corners, tops out early.',
  },
  {
    id: 'falcon',
    name: 'Falcon GT',
    shape: 'longtail',
    color: '#ff5a4e',
    dark: '#a82318',
    topSpeed: 69,
    accel: 29,
    grip: 3.0,
    turn: 2.6,
    blurb: 'Slow to wake, fastest on a straight.',
  },
  {
    id: 'dart',
    name: 'Dart Open',
    shape: 'dart',
    color: '#7dff5e',
    dark: '#2f9e1e',
    topSpeed: 64,
    accel: 36,
    grip: 3.2,
    turn: 3.1,
    blurb: 'Open-wheeler. Darts through gaps, twitchy at the limit.',
  },
  {
    id: 'turtle',
    name: 'Turtle Van',
    shape: 'box',
    color: '#c98cff',
    dark: '#7a3fd1',
    topSpeed: 55,
    accel: 38,
    grip: 3.8,
    turn: 3.0,
    blurb: 'A van. Somehow quick. Nobody knows why.',
  },
  {
    id: 'ember',
    name: 'Ember Coupe',
    shape: 'wedge',
    color: '#ff8a3f',
    dark: '#b34d00',
    topSpeed: 60,
    accel: 35,
    grip: 3.5,
    turn: 3.0,
    blurb: 'Home-team coupe. Honest, loud, orange.',
  },
];

// Tracks: a closed loop of control points (world metres, y down) plus a width.
// The loop is smoothed into a spline in track.js. Ember Loop is the twisty
// home circuit; Harbor Sprint is the fast one with long straights.
export const TRACKS = [
  {
    id: 'ember-loop',
    name: 'Ember Loop',
    width: 26,
    par: '3:10.000',
    blurb: 'Hairpin, esses, one brave flat-out kink.',
    points: [
      [0, -260], [150, -250], [260, -180], [300, -60], [250, 40],
      [300, 160], [220, 260], [80, 250], [10, 330], [-120, 330],
      [-220, 250], [-300, 140], [-260, 20], [-330, -90], [-260, -200],
      [-130, -260],
    ],
  },
  {
    id: 'harbor-sprint',
    name: 'Harbor Sprint',
    width: 30,
    par: '2:40.000',
    blurb: 'Long straights, two sweepers, one late-braking hairpin.',
    points: [
      [-320, -140], [-140, -190], [60, -200], [240, -160], [330, -60],
      [300, 90], [160, 170], [40, 90], [-40, 180], [-180, 200],
      [-320, 120], [-360, -20],
    ],
  },
];

export const AI_NAMES = ['Mara', 'Juno', 'Kip', 'Rosa', 'Tariq'];
