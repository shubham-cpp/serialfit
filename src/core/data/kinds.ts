import { int, pick, type Rng } from '../random.ts';
import type { Family } from '../types.ts';

type Price = [min: number, max: number];
type Spec = {
  /** Appended to the component name, e.g. "40 x 80 x 23 mm" ('' for none). */
  label: string;
  specs: Record<string, string>;
  /** Overrides the kind's price band, when the band depends on the spec (fuses, tyres). */
  price?: Price;
};
export type Kind = {
  make: (rng: Rng, family: Family) => Spec;
  /** Euro cents. A component template can override it. */
  price: Price;
  notes: string[];
};

/** Draws one value of a spec table. */
type Draw = (rng: Rng, family: Family) => string;

const oneOf = (values: readonly (string | number)[], unit = ''): Draw => {
  return (rng) => `${pick(rng, values)}${unit}`;
};
/** A number from `min` to `max`, in steps of `by`. */
const range = (min: number, max: number, by: number, unit = ''): Draw => {
  return (rng) => `${int(rng, min / by, max / by) * by}${unit}`;
};
const mm = (...values: number[]) => oneOf(values, ' mm');
const mmRange = (min: number, max: number, by: number) => range(min, max, by, ' mm');

/** "40 mm" and "80 mm" as "40 x 80 mm". */
const size = (...lengths: string[]) => `${lengths.map(parseFloat).join(' x ')} mm`;
const sizeOf = (...draws: Draw[]): Draw => {
  return (rng, family) => size(...draws.map((draw) => draw(rng, family)));
};

/**
 * A kind as a table: its price band, its notes and its specs. The specs are drawn from top to
 * bottom, so their order decides the data. `label` is the first spec, unless it is given.
 */
function kind<Key extends string>(
  price: Price,
  notes: string[],
  table: Record<Key, string | Draw>,
  label: (specs: Record<Key, string>) => string = (specs) => Object.values<string>(specs)[0] ?? '',
): Kind {
  const make = (rng: Rng, family: Family) => {
    // SAFETY: the entries have the keys of `table`.
    const specs = Object.fromEntries(
      Object.entries<string | Draw>(table).map(([name, value]) => [
        name,
        typeof value === 'string' ? value : value(rng, family),
      ]),
    ) as Record<Key, string>;
    return { label: label(specs), specs };
  };
  return { make, price, notes };
}

const PAIRS = 'Replace in pairs for even wear.';
const SERVICE = 'Change at every service.';
const OIL = 'Lightly oil before fitting.';
const CALIBRATE = 'Calibrate after fitting.';
const SHAPES = ['straight', '45 degree', '90 degree'];

export const GENERIC_NOTES = [
  'Supplied with fitting instructions.',
  'Check the position before ordering.',
  'Sold as a single unit.',
];

const TYRES: Record<Family, { sizes: string[]; types: string[]; price: Price }> = {
  forklift: {
    sizes: ['18x7-8', '21x8-9', '23x9-10', '28x9-15', '6.50-10'],
    types: ['pneumatic', 'solid resilient'],
    price: [9000, 40000],
  },
  telehandler: {
    sizes: ['405/70-20', '405/70-24', '400/80-24', '460/70-24'],
    types: ['industrial tread', 'agricultural tread'],
    price: [50000, 140000],
  },
  'scissor-lift': {
    sizes: ['15x5', '16x5', '406x125'],
    types: ['non-marking solid'],
    price: [8000, 26000],
  },
  'compact-excavator': {
    sizes: ['10-16.5', '12-16.5'],
    types: ['solid'],
    price: [20000, 60000],
  },
};

const FUSES: Record<'blade' | 'maxi' | 'bolt-down', { amps: number[]; price: Price }> = {
  blade: { amps: [5, 7.5, 10, 15, 20, 25, 30], price: [200, 600] },
  maxi: { amps: [40, 50, 60], price: [500, 1200] },
  'bolt-down': { amps: [100, 150, 200, 250], price: [900, 2500] },
};

/** A ring round a shaft, e.g. "40 x 80 x 23 mm": the outer diameter follows from the inner one. */
function sleeve(
  price: Price,
  notes: string[],
  ring: { inner: [string, Draw]; wall: number[]; width: [string, Draw]; last: [string, Draw] },
): Kind {
  const make = (rng: Rng, family: Family) => {
    const inner = ring.inner[1](rng, family);
    const outer = `${Number.parseFloat(inner) + pick(rng, ring.wall)} mm`;
    const width = ring.width[1](rng, family);
    const specs = {
      [ring.inner[0]]: inner,
      'Outer diameter': outer,
      [ring.width[0]]: width,
      [ring.last[0]]: ring.last[1](rng, family),
    };
    return { label: size(inner, outer, width), specs };
  };
  return { make, price, notes };
}

/**
 * What a part's name label, spec table, price band and notes look like. Every component template
 * names one kind, so a bearing gets bearing sizes and a fuse costs a few euros.
 */
export const KINDS = {
  friction: kind(
    [3500, 14000],
    [PAIRS, 'Check the disc for wear when fitting.'],
    {
      Width: mmRange(50, 150, 5),
      Thickness: mmRange(10, 20, 1),
      Material: oneOf(['sintered', 'organic', 'semi-metallic']),
    },
    (s) => size(s.Width, s.Thickness),
  ),
  disc: {
    price: [6000, 26000],
    notes: [PAIRS],
    make: (rng) => {
      const diameter = `${int(rng, 18, 36) * 10} mm`;
      const thickness = int(rng, 10, 22);
      const specs = {
        Diameter: diameter,
        Thickness: `${thickness} mm`,
        'Minimum thickness': `${thickness - 2} mm`,
      };
      return { label: diameter, specs };
    },
  },
  cable: kind([2500, 9000], [], {
    Length: mmRange(800, 3000, 50),
    Ends: oneOf(['eye and thread', 'clevis and thread']),
  }),
  cylinder: kind(
    [15000, 90000],
    ['Bleed the circuit after fitting.'],
    {
      Bore: mm(20, 25, 32, 40, 50, 63),
      Stroke: mmRange(50, 400, 10),
      'Working pressure': oneOf([160, 210, 250], ' bar'),
    },
    (s) => size(s.Bore, s.Stroke),
  ),
  'master-cylinder': kind([9000, 30000], ['Bleed the brakes after fitting.'], {
    Bore: mm(19, 20.6, 22.2, 23.8, 25.4),
    Ports: oneOf(['M10 x 1', 'M12 x 1']),
  }),
  'seal-kit': {
    price: [2500, 16000],
    notes: [OIL, 'Includes rod seal, piston seal and wiper.'],
    make: (rng) => {
      const rod = pick(rng, [25, 30, 35, 40, 45, 50, 60]);
      const bore = rod + pick(rng, [15, 20, 25, 30]);
      return {
        label: `${rod}/${bore} mm`,
        specs: { Rod: `${rod} mm`, Bore: `${bore} mm`, Material: pick(rng, ['PU', 'NBR', 'FKM']) },
      };
    },
  },
  'o-ring': kind(
    [80, 600],
    [OIL],
    {
      'Inner diameter': mmRange(5, 80, 1),
      Section: mm(1.5, 2, 2.5, 3, 3.5, 5.3),
      Material: oneOf(['NBR 70', 'NBR 90', 'FKM']),
    },
    (s) => size(s['Inner diameter'], s.Section),
  ),
  'shaft-seal': sleeve([800, 6000], [OIL], {
    inner: ['Inner diameter', mmRange(25, 90, 1)],
    wall: [12, 15, 20, 25],
    width: ['Width', mm(7, 8, 10, 12)],
    last: ['Material', oneOf(['NBR', 'FKM'])],
  }),
  filter: {
    price: [900, 9000],
    notes: [SERVICE],
    make: (rng) => {
      const rating = `${pick(rng, [5, 10, 25])} micron`;
      const spinOn = rng() < 0.6;
      const specs = {
        Rating: rating,
        Type: spinOn ? 'spin-on' : 'element',
        Height: `${int(rng, 16, 50) * 5} mm`,
        ...(spinOn && { Thread: pick(rng, ['M20 x 1.5', 'M22 x 1.5', '3/4-16 UNF']) }),
      };
      return { label: rating, specs };
    },
  },
  'air-filter': kind(
    [1800, 9000],
    [SERVICE],
    { 'Outer diameter': mmRange(100, 300, 5), Height: mmRange(150, 400, 5), Seal: 'radial' },
    (s) => size(s['Outer diameter'], s.Height),
  ),
  hose: kind(
    [2000, 14000],
    ['Check the routing before fitting.'],
    {
      Size: oneOf(['DN6', 'DN8', 'DN10', 'DN12', 'DN16', 'DN20']),
      Length: mmRange(300, 3000, 50),
      'Working pressure': oneOf([210, 250, 280, 350], ' bar'),
      Ends: oneOf(['JIC', 'ORFS', 'BSP']),
    },
    (s) => `${s.Size} x ${s.Length}`,
  ),
  fitting: kind(
    [400, 2500],
    [],
    { Thread: oneOf(['M18 x 1.5', 'M22 x 1.5', '3/4-16 UNF', '1/2 BSP']), Shape: oneOf(SHAPES) },
    (s) => `${s.Thread}, ${s.Shape}`,
  ),
  fuse: {
    price: [200, 2500],
    notes: ['Find the cause before replacing a blown fuse.'],
    make: (rng) => {
      const type = pick(rng, ['blade', 'blade', 'blade', 'maxi', 'bolt-down'] as const);
      const { amps, price } = FUSES[type];
      const rating = `${pick(rng, amps)} A`;
      return { label: `${rating} ${type}`, specs: { Rating: rating, Type: type }, price };
    },
  },
  relay: kind(
    [800, 3500],
    [],
    { Voltage: oneOf([12, 24, 48], ' V'), Rating: oneOf([30, 40, 70], ' A'), Pins: oneOf([4, 5]) },
    (s) => `${s.Voltage} ${s.Rating}`,
  ),
  sensor: kind(
    [3000, 22000],
    [CALIBRATE],
    {
      Supply: '10-30 V',
      Output: oneOf(['PNP', 'NPN', '4-20 mA']),
      Connector: oneOf(['M12 4-pin', 'M8 3-pin', '3-pin sealed']),
    },
    (s) => s.Output,
  ),
  harness: kind([8000, 60000], [], { Length: range(1, 8, 1, ' m'), Connectors: range(4, 24, 1) }),
  connector: kind(
    [300, 1800],
    [],
    { Pins: oneOf([2, 3, 4, 6, 8, 12]), Sealing: oneOf(['sealed', 'unsealed']) },
    (s) => `${s.Pins}-pin`,
  ),
  battery: kind(
    [15000, 30000],
    ['Charge fully before first use.'],
    { Voltage: '6 V', Capacity: oneOf([200, 225, 245], ' Ah'), Type: oneOf(['flooded', 'AGM']) },
    (s) => `${s.Voltage} ${s.Capacity}`,
  ),
  charger: kind([40000, 110000], [], {
    Output: oneOf(['24 V 20 A', '24 V 25 A', '24 V 30 A']),
    Input: '230 V',
  }),
  motor: kind(
    [25000, 70000],
    [],
    {
      Voltage: (_rng, family) => (family === 'scissor-lift' ? '24 V' : '12 V'),
      Power: (rng, family) =>
        `${pick(rng, family === 'scissor-lift' ? [1.2, 1.5, 2.2, 3, 4.5] : [2, 2.2, 2.8, 3])} kW`,
    },
    (s) => `${s.Voltage} ${s.Power}`,
  ),
  alternator: kind(
    [20000, 60000],
    [],
    { Voltage: '12 V', Output: oneOf([55, 65, 80, 95], ' A') },
    (s) => `${s.Voltage} ${s.Output}`,
  ),
  light: kind(
    [2500, 18000],
    [],
    { Type: 'LED', Output: range(800, 4000, 100, ' lm'), Voltage: oneOf(['12-24 V', '10-80 V']) },
    (s) => `${s.Type} ${s.Output}`,
  ),
  alarm: kind([2000, 8000], [], {
    Volume: oneOf([87, 97, 107], ' dB'),
    Voltage: oneOf(['12-48 V', '12-80 V']),
  }),
  bearing: sleeve([1500, 12000], ['Pack with grease before fitting.'], {
    inner: ['Bore', mm(30, 35, 40, 45, 50, 55, 60)],
    wall: [25, 30, 35, 40],
    width: ['Width', mm(17, 20, 23, 26)],
    last: ['Type', oneOf(['taper roller', 'ball'])],
  }),
  tyre: {
    price: [8000, 140000],
    notes: [PAIRS],
    make: (rng, family) => {
      const { sizes, types, price } = TYRES[family];
      const label = pick(rng, sizes);
      return { label, specs: { Size: label, Type: pick(rng, types) }, price };
    },
  },
  pin: kind(
    [3000, 30000],
    ['Grease after fitting.'],
    {
      Diameter: mm(25, 30, 35, 40, 45, 50, 60, 70),
      Length: mmRange(80, 300, 5),
      Finish: oneOf(['hardened, zinc plated', 'chrome plated']),
    },
    (s) => size(s.Diameter, s.Length),
  ),
  bushing: sleeve([600, 4000], [], {
    inner: ['Inner diameter', mm(25, 30, 35, 40, 45, 50, 60)],
    wall: [5, 8, 10],
    width: ['Length', mm(20, 25, 30, 40, 50)],
    last: ['Material', oneOf(['steel', 'bronze', 'composite'])],
  }),
  chain: kind(
    [15000, 60000],
    [PAIRS],
    {
      Pitch: oneOf(['3/4 in', '1 in', '1 1/4 in']),
      Lacing: oneOf(['4x4', '4x6', '6x6']),
      Links: range(60, 140, 1),
    },
    (s) => `${s.Pitch} ${s.Lacing}`,
  ),
  roller: kind(
    [2500, 9000],
    [],
    { 'Outer diameter': mmRange(70, 200, 5), Width: mmRange(20, 60, 1) },
    (s) => size(s['Outer diameter'], s.Width),
  ),
  sprocket: kind(
    [15000, 45000],
    ['Replace together with the track when worn.'],
    { Teeth: range(19, 25, 1), 'Bolt holes': oneOf([9, 10, 12]) },
    (s) => `${s.Teeth} teeth`,
  ),
  track: kind(
    [60000, 160000],
    [PAIRS],
    { Width: mm(180, 230, 250, 300, 350), Pitch: mm(72, 86, 90), Links: range(37, 56, 1) },
    (s) => `${Number.parseFloat(s.Width)} x ${Number.parseFloat(s.Pitch)} x ${s.Links}`,
  ),
  tooth: kind(
    [1500, 6000],
    ['Fit with a new pin and retainer.'],
    { Fitting: oneOf(['side pin', 'top pin']), Width: mmRange(40, 120, 10) },
    (s) => `${s.Fitting}, ${s.Width}`,
  ),
  'cutting-edge': kind(
    [12000, 40000],
    [],
    { Length: mmRange(1000, 1800, 10), Thickness: mm(16, 20, 25), Steel: 'hardened' },
    (s) => size(s.Length, s.Thickness),
  ),
  belt: kind(
    [1000, 4500],
    ['Check the tension after 50 hours.'],
    { Profile: oneOf(['AVX10', 'AVX13', '6PK']), Length: mmRange(800, 1600, 10) },
    (s) => `${s.Profile} ${s.Length}`,
  ),
  'glow-plug': kind(
    [1200, 4000],
    [],
    { Voltage: '12 V', Thread: oneOf(['M10 x 1', 'M12 x 1.25']) },
    (s) => `${s.Voltage} ${s.Thread}`,
  ),
  'spark-plug': kind(
    [600, 1500],
    [SERVICE],
    { Thread: 'M14 x 1.25', Gap: mm(0.8, 0.9, 1, 1.1) },
    (s) => `M14, gap ${s.Gap}`,
  ),
  coil: kind(
    [4000, 12000],
    [],
    { Voltage: '12 V', Type: oneOf(['single spark', 'double spark']) },
    (s) => s.Type,
  ),
  injector: kind(
    [18000, 45000],
    ['Fit with a new sealing washer.'],
    { 'Nozzle holes': oneOf([4, 5, 6]), 'Opening pressure': range(200, 280, 10, ' bar') },
    (s) => `${s['Nozzle holes']}-hole`,
  ),
  thermostat: kind([1500, 5000], [], { 'Opening temperature': oneOf([71, 76, 82, 88], ' °C') }),
  gasket: kind([500, 3500], ['Never reuse a gasket.'], {
    Material: oneOf(['multi-layer steel', 'graphite', 'fibre']),
  }),
  'water-pump': kind(
    [12000, 35000],
    [],
    { Impeller: oneOf(['cast iron', 'plastic']), 'Gasket included': 'yes' },
    () => '',
  ),
  valve: kind([15000, 120000], [], {
    'Maximum pressure': range(180, 350, 10, ' bar'),
    Ports: oneOf(['3/8 BSP', '1/2 BSP', 'SAE 8']),
    Operation: oneOf(['solenoid 12 V', 'solenoid 24 V', 'manual']),
  }),
  pump: kind([40000, 160000], ['Fill the pump with oil before start-up.'], {
    Displacement: oneOf([8, 11, 14, 16, 19, 23, 28], ' cc/rev'),
    'Maximum pressure': range(200, 280, 10, ' bar'),
  }),
  'hydraulic-motor': kind([120000, 350000], [], {
    Displacement: oneOf([160, 200, 250, 315], ' cc/rev'),
  }),
  joystick: kind([25000, 90000], [CALIBRATE], {
    Axes: oneOf(['two-axis', 'single-axis']),
    Voltage: '12-24 V',
  }),
  switch: kind([2000, 7000], [], {
    Contacts: oneOf(['1 NC', '2 NC', '1 NC 1 NO']),
    Mounting: '22 mm',
  }),
  seat: kind([18000, 60000], [], {
    Cover: oneOf(['vinyl', 'fabric']),
    Suspension: oneOf(['mechanical', 'none']),
  }),
  'seat-belt': kind([3000, 9000], [], {
    Type: oneOf(['2-point retractable', '2-point static']),
    Length: mmRange(1200, 1600, 50),
  }),
  mirror: kind([2500, 9000], [], {
    Size: sizeOf(mmRange(150, 300, 10), mmRange(100, 250, 10)),
    Glass: oneOf(['flat', 'convex']),
  }),
  wiper: kind([800, 3000], [], { Length: mmRange(350, 600, 25) }),
  'wear-pad': kind([1500, 8000], [], {
    Size: sizeOf(mmRange(40, 120, 5), mmRange(60, 200, 5), mm(10, 12, 15, 20)),
    Material: oneOf(['nylon', 'UHMW-PE']),
  }),
  spring: kind(
    [500, 2500],
    [],
    { Wire: mm(2, 2.5, 3, 4), 'Free length': mmRange(40, 200, 5) },
    (s) => size(s.Wire, s['Free length']),
  ),
  clutch: kind(
    [20000, 70000],
    [],
    { Plates: range(6, 12, 1), Friction: oneOf(['paper', 'sintered']) },
    (s) => `${s.Plates} plates`,
  ),
  shaft: kind([25000, 120000], [], { Length: mmRange(400, 1200, 10), Splines: range(18, 34, 1) }),
  'tie-rod': kind([3000, 12000], ['Check the alignment after fitting.'], {
    Thread: oneOf(['M16 x 1.5', 'M18 x 1.5', 'M20 x 1.5']),
    Length: mmRange(120, 300, 5),
  }),
  'steering-wheel': kind([4000, 15000], [], {
    Diameter: mm(300, 330, 360),
    'Spinner knob': oneOf(['yes', 'no']),
  }),
  fork: kind([30000, 90000], [PAIRS], {
    Size: sizeOf(mmRange(900, 1500, 50), mm(100, 120, 125), mm(40, 45, 50)),
    Class: oneOf(['ISO 2A', 'ISO 3A']),
  }),
  'slew-ring': kind([120000, 300000], [], {
    'Outer diameter': mmRange(600, 1000, 10),
    Teeth: range(70, 110, 1),
  }),
  'brake-unit': kind([15000, 70000], [], {
    'Holding torque': range(20, 400, 5, ' Nm'),
    Release: oneOf(['24 V', 'hydraulic']),
  }),
  'coolant-hose': kind([1500, 6000], [], {
    'Inner diameter': mm(25, 32, 38, 45),
    Length: mmRange(200, 700, 10),
  }),
  decal: kind([300, 2000], [], { Size: sizeOf(mmRange(50, 400, 10), mmRange(30, 200, 10)) }),
  'grease-nipple': kind(
    [80, 400],
    [],
    { Thread: oneOf(['M6', 'M8 x 1', 'M10 x 1', '1/8 BSP']), Shape: oneOf(SHAPES) },
    (s) => `${s.Thread}, ${s.Shape}`,
  ),
  clamp: kind([80, 600], [], {
    Range: (rng) => {
      const from = int(rng, 5, 40) * 2;
      return `${from}-${from + pick(rng, [6, 10, 16])} mm`;
    },
    'Band width': mm(9, 12),
  }),
  mount: kind([2500, 9000], [], {
    Hardness: oneOf(['Shore 45A', 'Shore 55A', 'Shore 65A']),
    Thread: oneOf(['M10', 'M12']),
  }),
} satisfies Record<string, Kind>;

export type SpecKind = keyof typeof KINDS;

/**
 * The kinds with a drawing in public/drawings, by file name. Kinds are only listed when the drawing
 * really looks like them; the others show none.
 */
export const DRAWINGS: Partial<Record<SpecKind, string>> = {
  friction: 'brake-pad',
  disc: 'brake-disc',
  filter: 'filter',
  hose: 'hose',
  fuse: 'fuse',
  relay: 'relay',
  motor: 'motor',
  light: 'work-light',
  bearing: 'bearing',
  tyre: 'tyre',
  seat: 'seat',
  'steering-wheel': 'steering-wheel',
  track: 'track',
  decal: 'decal',
};
