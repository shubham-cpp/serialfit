import type { Category, Family, Make, Model } from '../types.ts';
import type { SpecKind } from './kinds.ts';

/**
 * Static tables for the generator. Every maker, model and part number is invented. The four make
 * names and every model name (with its machine type) were checked against the web on 2026-12-22:
 * no equipment maker, parts brand or real machine of that name was found.
 */

export const MAKES: Make[] = [
  { id: 'brannvik', name: 'Brannvik' },
  { id: 'tolvane', name: 'Tolvane' },
  { id: 'querrin', name: 'Querrin' },
  { id: 'kestrom', name: 'Kestrom' },
];

type ModelSeed = Omit<Model, 'positionIds'>;

export const MODELS: ModelSeed[] = [
  // Forklifts
  m('bv-varde18', 'brannvik', 'forklift', 'Varde 18', 'BFA', 10000, 39999),
  m('bv-varde25', 'brannvik', 'forklift', 'Varde 25', 'BFB', 10000, 49999),
  m('bv-varde35', 'brannvik', 'forklift', 'Varde 35', 'BFC', 20000, 44999),
  m('tl-ostra15', 'tolvane', 'forklift', 'Ostra 15', 'TFA', 10000, 34999),
  m('qr-corran20', 'querrin', 'forklift', 'Corran 20', 'QFA', 40000, 69999),
  // Telehandlers
  m('bv-hollo30', 'brannvik', 'telehandler', 'Hollo 30', 'BTA', 10000, 29999),
  m('tl-reko40', 'tolvane', 'telehandler', 'Reko 40', 'TTA', 30000, 59999),
  m('qr-halden35', 'querrin', 'telehandler', 'Halden 35', 'QHA', 10000, 39999),
  m('qr-halden45', 'querrin', 'telehandler', 'Halden 45', 'QHB', 20000, 49999),
  m('ks-reach60', 'kestrom', 'telehandler', 'Reach 60', 'KTA', 10000, 34999),
  // Scissor lifts
  m('tl-lumo8', 'tolvane', 'scissor-lift', 'Lumo 8', 'TSA', 10000, 39999),
  m('tl-lumo12', 'tolvane', 'scissor-lift', 'Lumo 12', 'TSB', 20000, 49999),
  m('qr-tarn10', 'querrin', 'scissor-lift', 'Tarn 10', 'QSA', 10000, 29999),
  m('ks-lift6', 'kestrom', 'scissor-lift', 'Lift 6', 'KSA', 10000, 44999),
  m('ks-lift14', 'kestrom', 'scissor-lift', 'Lift 14', 'KSB', 30000, 54999),
  // Compact excavators
  m('bv-skarn17', 'brannvik', 'compact-excavator', 'Skarn 17', 'BEA', 50000, 69999),
  m('tl-mavo25', 'tolvane', 'compact-excavator', 'Mavo 25', 'TEA', 10000, 29999),
  m('qr-fell30', 'querrin', 'compact-excavator', 'Fell 30', 'QXA', 10000, 49999),
  m('ks-dig18', 'kestrom', 'compact-excavator', 'Dig 18', 'KDA', 10000, 39999),
  m('ks-dig35', 'kestrom', 'compact-excavator', 'Dig 35', 'KDB', 20000, 49999),
];

function m(
  id: string,
  makeId: string,
  family: Family,
  name: string,
  serialPrefix: string,
  serialFrom: number,
  serialTo: number,
): ModelSeed {
  return { id, makeId, family, name, serialPrefix, serialFrom, serialTo };
}

/** Planted duplicate-model twins: the same machine entered a second time under another spelling. */
export const TWINS = [
  { modelId: 'qr-halden35', twinId: 'qr-halden35b', twinName: 'Halden35' },
  { modelId: 'qr-tarn10', twinId: 'qr-tarn10b', twinName: 'TARN-10' },
  { modelId: 'ks-dig35', twinId: 'ks-dig35b', twinName: 'DIG35' },
];

export const CATEGORIES: Category[] = [
  { id: 'brk', code: 'BRK', name: 'Brakes' },
  { id: 'flt', code: 'FLT', name: 'Filters' },
  { id: 'hyd', code: 'HYD', name: 'Hydraulics' },
  { id: 'ele', code: 'ELE', name: 'Electrical' },
  { id: 'eng', code: 'ENG', name: 'Engine' },
  { id: 'trn', code: 'TRN', name: 'Transmission' },
  { id: 'str', code: 'STR', name: 'Steering' },
  { id: 'whl', code: 'WHL', name: 'Wheels and tyres' },
  { id: 'lgt', code: 'LGT', name: 'Lights and signals' },
  { id: 'cab', code: 'CAB', name: 'Cab and seat' },
  { id: 'mst', code: 'MST', name: 'Mast, boom and arms' },
  { id: 'ucg', code: 'UCG', name: 'Undercarriage' },
  { id: 'gen', code: 'GEN', name: 'General hardware' },
];

/**
 * [component, categoryId, sets, spec kind, price band in cents (optional, else the kind's)].
 * Each location is one position ('' = no location). The locations of a set (left and right, the
 * four cylinders) always take the same part and change it at the same serials; sets are independent.
 */
export type ComponentTemplate = [string, string, string[][], SpecKind, [number, number]?];

const ONE = [['']];
const LR = [['left', 'right']];
const FR = [['front'], ['rear']];
const FRONT = [['front left', 'front right']];
const CORNERS = [
  ['front left', 'front right'],
  ['rear left', 'rear right'],
];
const each = (...locations: string[]) => locations.map((location) => [location]);
/** One set of equal parts, e.g. the four spark plugs of an engine. */
const setOf = (count: number, name: (n: number) => string) => [
  Array.from({ length: count }, (_, i) => name(i + 1)),
];
/** Small hardware is named by its item number on the drawing: "O-ring, item 12". */
const items = (component: string, count: number) =>
  each(...Array.from({ length: count }, (_, i) => `${component}, item ${i + 1}`));
const named = (component: string, ...uses: string[]) =>
  each(...uses.map((use) => `${component}, ${use}`));
const CYLINDERS = setOf(4, (n) => `cylinder ${n}`);

/** Parts made in a left and a right version: two part numbers with the same specs. */
export const HANDED_COMPONENTS = new Set(['Mirror', 'Tie rod end', 'Control joystick']);

/** Commodity parts: one pool across all four families, so a fuse or beacon fits many makers. */
export const SHARED_COMPONENTS = new Set([
  'Hydraulic return filter',
  'O-ring',
  'Fuse',
  'Relay',
  'Connector',
  'Proximity sensor',
  'Beacon',
  'Work light',
  'Reverse alarm',
  'Grease nipple',
  'Hose clamp',
]);

const COMMON: ComponentTemplate[] = [
  ['Hydraulic return filter', 'flt', ONE, 'filter'],
  [
    'Hydraulic hose',
    'hyd',
    each(
      'Pump suction hose',
      'Pump pressure hose',
      'Control valve supply hose',
      'Tank return hose',
      'Return filter hose',
      'Case drain hose',
      'Relief valve hose',
      'Load sensing hose',
      'Oil cooler hose (inlet)',
      'Oil cooler hose (outlet)',
      'Accumulator hose',
      'Pressure gauge hose',
    ),
    'hose',
  ],
  ['Hose fitting', 'hyd', items('Hose fitting', 14), 'fitting'],
  ['O-ring', 'hyd', items('O-ring', 14), 'o-ring'],
  [
    'Fuse',
    'ele',
    named(
      'Fuse',
      'main supply',
      'ignition',
      'work lights',
      'beacon',
      'horn',
      'instrument panel',
      'control unit',
      'solenoid valves',
      'reverse alarm',
      'charging circuit',
      'power socket',
      'spare circuit',
    ),
    'fuse',
  ],
  [
    'Relay',
    'ele',
    named(
      'Relay',
      'main power',
      'work lights',
      'horn',
      'beacon',
      'reverse alarm',
      'solenoid valves',
    ),
    'relay',
  ],
  ['Wiring harness', 'ele', each('main', 'rear', 'control'), 'harness'],
  [
    'Connector',
    'ele',
    named(
      'Connector',
      'main harness',
      'control unit',
      'instrument panel',
      'work lights',
      'beacon',
      'joystick',
      'solenoid valves',
      'proximity sensors',
      'charging circuit',
      'diagnostics',
    ),
    'connector',
  ],
  [
    'Proximity sensor',
    'ele',
    named(
      'Proximity sensor',
      'height limit',
      'stowed position',
      'parking brake',
      'steering centre',
    ),
    'sensor',
  ],
  ['Beacon', 'lgt', ONE, 'light'],
  ['Work light', 'lgt', [...FRONT, ['rear']], 'light'],
  ['Reverse alarm', 'ele', ONE, 'alarm'],
  ['Grease nipple', 'gen', items('Grease nipple', 8), 'grease-nipple'],
  ['Hose clamp', 'gen', items('Hose clamp', 8), 'clamp'],
  [
    'Decal',
    'gen',
    named(
      'Decal',
      'load chart',
      'crush hazard',
      'lifting points',
      'tie-down points',
      'hydraulic oil',
      'control layout',
      'keep clear',
      'maker name',
    ),
    'decal',
  ],
  ['Pivot bushing', 'gen', items('Pivot bushing', 12), 'bushing'],
];

const ENGINE_START: ComponentTemplate[] = [
  ['Engine air filter', 'flt', each('outer', 'inner'), 'air-filter'],
  ['Engine oil filter', 'flt', ONE, 'filter'],
];
const ENGINE_END: ComponentTemplate[] = [
  ['Fan belt', 'eng', ONE, 'belt'],
  ['Water pump', 'eng', ONE, 'water-pump'],
  ['Starter motor', 'ele', ONE, 'motor'],
  ['Alternator', 'ele', ONE, 'alternator'],
  ['Radiator hose', 'eng', each('upper', 'lower'), 'coolant-hose'],
  ['Thermostat', 'eng', ONE, 'thermostat'],
  ['Exhaust gasket', 'eng', ONE, 'gasket'],
  ['Engine mount', 'eng', LR, 'mount'],
];

/** LPG engines (forklifts): spark plugs and an ignition coil, no glow plugs or injectors. */
const LPG_ENGINE: ComponentTemplate[] = [
  ...ENGINE_START,
  ['LPG filter', 'flt', ONE, 'filter'],
  ['Spark plug', 'eng', CYLINDERS, 'spark-plug'],
  ['Ignition coil', 'eng', ONE, 'coil'],
  ...ENGINE_END,
];

/** Diesel engines (telehandlers, excavators). */
const DIESEL_ENGINE: ComponentTemplate[] = [
  ...ENGINE_START,
  ['Fuel filter', 'flt', each('primary', 'secondary'), 'filter'],
  ['Glow plug', 'eng', CYLINDERS, 'glow-plug'],
  ['Injector', 'eng', CYLINDERS, 'injector'],
  ...ENGINE_END,
];

const CAB: ComponentTemplate[] = [
  ['Seat', 'cab', ONE, 'seat'],
  ['Seat belt', 'cab', ONE, 'seat-belt'],
  ['Wiper blade', 'cab', FR, 'wiper'],
  ['Mirror', 'cab', LR, 'mirror'],
];

/** Family-specific positions come first, so the forklift brake positions are fk001 to fk004. */
export const COMPONENT_TEMPLATES: Record<Family, ComponentTemplate[]> = {
  forklift: [
    ['Brake pad', 'brk', FRONT, 'friction'],
    ['Brake disc', 'brk', FRONT, 'disc'],
    ['Parking brake cable', 'brk', ONE, 'cable'],
    ['Brake master cylinder', 'brk', ONE, 'master-cylinder'],
    ['Transmission filter', 'flt', ONE, 'filter'],
    ['Clutch pack', 'trn', each('forward', 'reverse'), 'clutch'],
    ['Drive shaft', 'trn', ONE, 'shaft'],
    ['Differential seal', 'trn', LR, 'shaft-seal'],
    ['Lift cylinder seal kit', 'hyd', LR, 'seal-kit'],
    ['Tilt cylinder seal kit', 'hyd', LR, 'seal-kit'],
    ['Control valve', 'hyd', ONE, 'valve', [60000, 180000]],
    [
      'Hydraulic hose',
      'hyd',
      [
        ['Lift cylinder hose (left)', 'Lift cylinder hose (right)'],
        ['Tilt cylinder hose (left, rod side)', 'Tilt cylinder hose (right, rod side)'],
        ['Tilt cylinder hose (left, base side)', 'Tilt cylinder hose (right, base side)'],
        ['Free lift cylinder hose'],
        ['Mast hose (outer section)'],
        ['Mast hose (inner section)'],
        ['Side shift hose (left port)', 'Side shift hose (right port)'],
        ['Fork positioner hose (open)', 'Fork positioner hose (close)'],
        ['Attachment hose (first line)', 'Attachment hose (second line)'],
        ['Steering supply hose'],
        ['Steering return hose'],
        ['Steering cylinder hose (left turn)', 'Steering cylinder hose (right turn)'],
        ['Transmission cooler hose (inlet)'],
        ['Transmission cooler hose (outlet)'],
      ],
      'hose',
    ],
    ['Mast lift chain', 'mst', LR, 'chain'],
    [
      'Mast roller',
      'mst',
      [
        ['outer mast, left', 'outer mast, right'],
        ['inner mast, left', 'inner mast, right'],
        ['carriage, upper left', 'carriage, upper right'],
        ['carriage, lower left', 'carriage, lower right'],
      ],
      'roller',
    ],
    ['Fork', 'mst', LR, 'fork'],
    ['Chain anchor pin', 'mst', LR, 'pin'],
    ['Drive tyre', 'whl', LR, 'tyre'],
    ['Steer tyre', 'whl', LR, 'tyre'],
    ['Wheel bearing', 'whl', CORNERS, 'bearing'],
    ['Steering cylinder', 'str', ONE, 'cylinder'],
    ['Kingpin', 'str', LR, 'pin'],
    ['Tie rod end', 'str', LR, 'tie-rod'],
    ['Steering wheel', 'str', ONE, 'steering-wheel'],
    ...LPG_ENGINE,
    ...CAB,
    ...COMMON,
  ],
  telehandler: [
    ['Brake disc', 'brk', FR, 'disc'],
    ['Brake pad', 'brk', FR, 'friction'],
    ['Parking brake actuator', 'brk', ONE, 'brake-unit'],
    ['Transmission filter', 'flt', ONE, 'filter'],
    ['Torque converter seal', 'trn', ONE, 'shaft-seal'],
    ['Axle shaft', 'trn', CORNERS, 'shaft'],
    [
      'Boom cylinder seal kit',
      'hyd',
      each('lift', 'extension', 'tilt', 'compensation'),
      'seal-kit',
    ],
    ['Hydraulic pump', 'hyd', ONE, 'pump'],
    ['Load sensing valve', 'hyd', ONE, 'valve'],
    [
      'Hydraulic hose',
      'hyd',
      [
        ['Boom lift cylinder hose (rod side)'],
        ['Boom lift cylinder hose (base side)'],
        ['Boom extension hose (out)'],
        ['Boom extension hose (in)'],
        ['Fork tilt cylinder hose (rod side)'],
        ['Fork tilt cylinder hose (base side)'],
        ['Compensation cylinder hose (rod side)'],
        ['Compensation cylinder hose (base side)'],
        ['Quick coupler hose'],
        ['Attachment hose (first line)', 'Attachment hose (second line)'],
        ['Front steering hose (left)', 'Front steering hose (right)'],
        ['Rear steering hose (left)', 'Rear steering hose (right)'],
        ['Brake hose (front axle)'],
        ['Brake hose (rear axle)'],
        ['Stabiliser hose (left)', 'Stabiliser hose (right)'],
      ],
      'hose',
    ],
    [
      'Boom wear pad',
      'mst',
      [
        ['section 1, top'],
        ['section 1, bottom'],
        ['section 1, left', 'section 1, right'],
        ['section 2, top'],
        ['section 2, bottom'],
        ['section 2, left', 'section 2, right'],
      ],
      'wear-pad',
    ],
    ['Boom pivot pin', 'mst', ONE, 'pin'],
    ['Quick coupler pin', 'mst', LR, 'pin'],
    ['Tyre', 'whl', CORNERS, 'tyre'],
    ['Wheel bearing', 'whl', CORNERS, 'bearing'],
    ['Steering cylinder', 'str', FR, 'cylinder'],
    ['Steering mode valve', 'str', ONE, 'valve'],
    ['Joystick', 'ele', ONE, 'joystick'],
    ['Load moment sensor', 'ele', ONE, 'sensor'],
    ...DIESEL_ENGINE,
    ...CAB,
    ...COMMON,
  ],
  'scissor-lift': [
    ['Drive motor brake', 'brk', LR, 'brake-unit'],
    ['Drive motor', 'ele', LR, 'motor', [90000, 250000]],
    ['Pump motor', 'ele', ONE, 'motor', [60000, 150000]],
    ['Battery', 'ele', setOf(4, (n) => `${n} of 4`), 'battery'],
    ['Battery charger', 'ele', ONE, 'charger'],
    ['Tilt sensor', 'ele', ONE, 'sensor'],
    ['Pothole guard sensor', 'ele', LR, 'sensor'],
    ['Platform joystick', 'ele', ONE, 'joystick'],
    ['Emergency stop switch', 'ele', each('platform', 'base'), 'switch'],
    ['Lift cylinder seal kit', 'hyd', ONE, 'seal-kit'],
    ['Lowering valve', 'hyd', ONE, 'valve', [8000, 30000]],
    ['Hydraulic pump', 'hyd', ONE, 'pump'],
    [
      'Hydraulic hose',
      'hyd',
      [
        ['Lift cylinder hose (rod side)'],
        ['Lift cylinder hose (base side)'],
        ['Lowering valve hose'],
        ['Emergency lowering hose'],
        ['Steering cylinder hose (left turn)', 'Steering cylinder hose (right turn)'],
        ['Brake release hose (left)', 'Brake release hose (right)'],
        ['Pothole guard hose (left)', 'Pothole guard hose (right)'],
        ['Hand pump hose'],
      ],
      'hose',
    ],
    [
      'Scissor arm pin',
      'mst',
      [1, 2, 3, 4].flatMap((level) => [
        [`level ${level}, centre`],
        [`level ${level}, left end`, `level ${level}, right end`],
      ]),
      'pin',
    ],
    [
      'Slide block',
      'mst',
      [
        ['base, left', 'base, right'],
        ['platform, left', 'platform, right'],
      ],
      'wear-pad',
    ],
    ['Platform gate spring', 'mst', ONE, 'spring'],
    ['Platform extension roller', 'mst', CORNERS, 'roller'],
    ['Wheel', 'whl', CORNERS, 'tyre'],
    ['Wheel bearing', 'whl', FRONT, 'bearing'],
    ['Steering cylinder', 'str', ONE, 'cylinder'],
    ['Tie rod end', 'str', LR, 'tie-rod'],
    ...COMMON,
  ],
  'compact-excavator': [
    [
      'Track roller',
      'ucg',
      [['left', 'right'].flatMap((side) => [1, 2, 3, 4].map((n) => `${side}, ${n} of 4`))],
      'roller',
      [9000, 25000],
    ],
    ['Carrier roller', 'ucg', LR, 'roller', [7000, 18000]],
    ['Idler', 'ucg', LR, 'roller', [25000, 60000]],
    ['Sprocket', 'ucg', LR, 'sprocket'],
    ['Rubber track', 'ucg', LR, 'track'],
    ['Track adjuster seal', 'ucg', LR, 'shaft-seal'],
    ['Bucket tooth', 'mst', setOf(5, (n) => `${n} of 5`), 'tooth'],
    ['Bucket pin', 'mst', each('upper', 'lower'), 'pin'],
    ['Boom cylinder seal kit', 'hyd', ONE, 'seal-kit'],
    ['Arm cylinder seal kit', 'hyd', ONE, 'seal-kit'],
    ['Bucket cylinder seal kit', 'hyd', ONE, 'seal-kit'],
    ['Swing motor seal kit', 'hyd', ONE, 'seal-kit'],
    [
      'Hydraulic hose',
      'hyd',
      [
        ['Boom cylinder hose (rod side)'],
        ['Boom cylinder hose (base side)'],
        ['Arm cylinder hose (rod side)'],
        ['Arm cylinder hose (base side)'],
        ['Bucket cylinder hose (rod side)'],
        ['Bucket cylinder hose (base side)'],
        ['Dozer blade cylinder hose (rod side)'],
        ['Dozer blade cylinder hose (base side)'],
        ['Swing motor hose (left turn)', 'Swing motor hose (right turn)'],
        ['Travel motor hose (left, forward)', 'Travel motor hose (right, forward)'],
        ['Travel motor hose (left, reverse)', 'Travel motor hose (right, reverse)'],
        ['Pilot supply hose'],
        ['Breaker hose (supply)'],
        ['Breaker hose (return)'],
      ],
      'hose',
    ],
    ['Travel motor', 'hyd', LR, 'hydraulic-motor'],
    ['Pilot filter', 'flt', ONE, 'filter'],
    ['Swing brake', 'brk', ONE, 'brake-unit'],
    ['Travel brake', 'brk', LR, 'brake-unit'],
    ['Control joystick', 'ele', LR, 'joystick'],
    ['Dozer blade cutting edge', 'mst', ONE, 'cutting-edge'],
    ['Swing bearing', 'trn', ONE, 'slew-ring'],
    ['Final drive seal', 'trn', LR, 'shaft-seal'],
    ...DIESEL_ENGINE,
    ...CAB,
    ...COMMON,
  ],
};

/**
 * "Brake pad (front left)", "Beacon". A location that starts with a capital letter is the whole
 * name: "Side shift hose (left port)", "Fuse, work lights", "O-ring, item 12".
 */
const positionName = (component: string, location: string) =>
  location === '' ? component : /^[A-Z]/.test(location) ? location : `${component} (${location})`;

/** Positions that always take the same part (or a left and a right version of it). */
export type PositionSet = Readonly<{
  template: ComponentTemplate;
  positions: readonly Readonly<{ id: string; name: string }>[];
}>;

/** The positions of a family with their ids (fk001, fk002, ...), as sets, in catalogue order. */
export function positionSets(family: Family): PositionSet[] {
  let count = 0;
  return COMPONENT_TEMPLATES[family].flatMap((template) =>
    template[2].map((locations) => ({
      template,
      positions: locations.map((location) => ({
        id: `${FAMILY_CODES[family]}${String(++count).padStart(3, '0')}`,
        name: positionName(template[0], location),
      })),
    })),
  );
}

/**
 * The planted conflict to show first: a part everyone knows. The generator always gives this
 * position two or more parts, so there is a change of part to put the conflict on.
 */
export const KNOWN_CONFLICT = { modelId: 'bv-varde35', component: 'Starter motor' };

export const FAMILY_CODES: Record<Family, string> = {
  forklift: 'fk',
  telehandler: 'th',
  'scissor-lift': 'sl',
  'compact-excavator': 'ex',
};

export const FAMILY_LABELS: Record<Family, string> = {
  forklift: 'forklifts',
  telehandler: 'telehandlers',
  'scissor-lift': 'scissor lifts',
  'compact-excavator': 'compact excavators',
};

export const TAGS = ['heavy-duty', 'fast-moving', 'oem-equivalent', 'cold-climate', 'low-noise'];
