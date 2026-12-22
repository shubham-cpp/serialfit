import { int, pick, type Rng } from '../random.ts';
import type { Family } from '../types.ts';

/**
 * Spec kinds: what a part's name label, spec table, price band and notes look like. Every
 * component template names one kind, so a bearing gets bearing sizes and a fuse costs a few euros.
 */
export type SpecKind = keyof typeof KINDS;

type Spec = {
  /** Appended to the component name, e.g. "40 x 80 x 23 mm" ('' for none). */
  label: string;
  specs: Record<string, string>;
  /** Overrides the kind's price band (cents), when the band depends on the spec (fuses, tyres). */
  price?: [number, number];
};
type Kind = {
  make: (rng: Rng, family: Family) => Spec;
  /** Euro cents. A component template can override it. */
  price: [number, number];
  notes: string[];
};

const mm = (n: number) => `${n} mm`;
const step = (rng: Rng, min: number, max: number, by: number) => int(rng, min / by, max / by) * by;

const PAIRS = 'Replace in pairs for even wear.';
const SERVICE = 'Change at every service.';
const OIL = 'Lightly oil before fitting.';

export const GENERIC_NOTES = [
  'Supplied with fitting instructions.',
  'Check the position before ordering.',
  'Sold as a single unit.',
];

const TYRES: Record<Family, { sizes: string[]; types: string[]; price: [number, number] }> = {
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

export const KINDS = {
  friction: {
    make: (rng) => {
      const width = step(rng, 50, 150, 5);
      const thickness = int(rng, 10, 20);
      return {
        label: `${width} x ${thickness} mm`,
        specs: {
          Width: mm(width),
          Thickness: mm(thickness),
          Material: pick(rng, ['sintered', 'organic', 'semi-metallic']),
        },
      };
    },
    price: [3500, 14000],
    notes: [PAIRS, 'Check the disc for wear when fitting.'],
  },
  disc: {
    make: (rng) => {
      const diameter = step(rng, 180, 360, 10);
      const thickness = int(rng, 10, 22);
      return {
        label: mm(diameter),
        specs: {
          Diameter: mm(diameter),
          Thickness: mm(thickness),
          'Minimum thickness': mm(thickness - 2),
        },
      };
    },
    price: [6000, 26000],
    notes: [PAIRS],
  },
  cable: {
    make: (rng) => {
      const length = step(rng, 800, 3000, 50);
      return {
        label: mm(length),
        specs: { Length: mm(length), Ends: pick(rng, ['eye and thread', 'clevis and thread']) },
      };
    },
    price: [2500, 9000],
    notes: [],
  },
  cylinder: {
    make: (rng) => {
      const bore = pick(rng, [20, 25, 32, 40, 50, 63]);
      const stroke = step(rng, 50, 400, 10);
      return {
        label: `${bore} x ${stroke} mm`,
        specs: {
          Bore: mm(bore),
          Stroke: mm(stroke),
          'Working pressure': `${pick(rng, [160, 210, 250])} bar`,
        },
      };
    },
    price: [15000, 90000],
    notes: ['Bleed the circuit after fitting.'],
  },
  'master-cylinder': {
    make: (rng) => {
      const bore = pick(rng, [19, 20.6, 22.2, 23.8, 25.4]);
      return {
        label: mm(bore),
        specs: { Bore: mm(bore), Ports: pick(rng, ['M10 x 1', 'M12 x 1']) },
      };
    },
    price: [9000, 30000],
    notes: ['Bleed the brakes after fitting.'],
  },
  'seal-kit': {
    make: (rng) => {
      const rod = pick(rng, [25, 30, 35, 40, 45, 50, 60]);
      const bore = rod + pick(rng, [15, 20, 25, 30]);
      return {
        label: `${rod}/${bore} mm`,
        specs: { Rod: mm(rod), Bore: mm(bore), Material: pick(rng, ['PU', 'NBR', 'FKM']) },
      };
    },
    price: [2500, 16000],
    notes: [OIL, 'Includes rod seal, piston seal and wiper.'],
  },
  'o-ring': {
    make: (rng) => {
      const inner = int(rng, 5, 80);
      const section = pick(rng, [1.5, 2, 2.5, 3, 3.5, 5.3]);
      return {
        label: `${inner} x ${section} mm`,
        specs: {
          'Inner diameter': mm(inner),
          Section: mm(section),
          Material: pick(rng, ['NBR 70', 'NBR 90', 'FKM']),
        },
      };
    },
    price: [80, 600],
    notes: [OIL],
  },
  'shaft-seal': {
    make: (rng) => {
      const inner = int(rng, 25, 90);
      const outer = inner + pick(rng, [12, 15, 20, 25]);
      const width = pick(rng, [7, 8, 10, 12]);
      return {
        label: `${inner} x ${outer} x ${width} mm`,
        specs: {
          'Inner diameter': mm(inner),
          'Outer diameter': mm(outer),
          Width: mm(width),
          Material: pick(rng, ['NBR', 'FKM']),
        },
      };
    },
    price: [800, 6000],
    notes: [OIL],
  },
  filter: {
    make: (rng) => {
      const micron = pick(rng, [5, 10, 25]);
      const spinOn = rng() < 0.6;
      const height = step(rng, 80, 250, 5);
      return {
        label: `${micron} micron`,
        specs: {
          Rating: `${micron} micron`,
          Type: spinOn ? 'spin-on' : 'element',
          Height: mm(height),
          ...(spinOn ? { Thread: pick(rng, ['M20 x 1.5', 'M22 x 1.5', '3/4-16 UNF']) } : {}),
        },
      };
    },
    price: [900, 9000],
    notes: [SERVICE],
  },
  'air-filter': {
    make: (rng) => {
      const outer = step(rng, 100, 300, 5);
      const height = step(rng, 150, 400, 5);
      return {
        label: `${outer} x ${height} mm`,
        specs: { 'Outer diameter': mm(outer), Height: mm(height), Seal: 'radial' },
      };
    },
    price: [1800, 9000],
    notes: [SERVICE],
  },
  hose: {
    make: (rng) => {
      const size = pick(rng, [6, 8, 10, 12, 16, 20]);
      const length = step(rng, 300, 3000, 50);
      return {
        label: `DN${size} x ${length} mm`,
        specs: {
          Size: `DN${size}`,
          Length: mm(length),
          'Working pressure': `${pick(rng, [210, 250, 280, 350])} bar`,
          Ends: pick(rng, ['JIC', 'ORFS', 'BSP']),
        },
      };
    },
    price: [2000, 14000],
    notes: ['Check the routing before fitting.'],
  },
  fitting: {
    make: (rng) => {
      const thread = pick(rng, ['M18 x 1.5', 'M22 x 1.5', '3/4-16 UNF', '1/2 BSP']);
      const shape = pick(rng, ['straight', '45 degree', '90 degree']);
      return { label: `${thread}, ${shape}`, specs: { Thread: thread, Shape: shape } };
    },
    price: [400, 2500],
    notes: [],
  },
  fuse: {
    make: (rng) => {
      const type = pick(rng, ['blade', 'blade', 'blade', 'maxi', 'bolt-down']);
      const amps =
        type === 'blade'
          ? pick(rng, [5, 7.5, 10, 15, 20, 25, 30])
          : type === 'maxi'
            ? pick(rng, [40, 50, 60])
            : pick(rng, [100, 150, 200, 250]);
      return {
        label: `${amps} A ${type}`,
        specs: { Rating: `${amps} A`, Type: type },
        price: type === 'blade' ? [200, 600] : type === 'maxi' ? [500, 1200] : [900, 2500],
      };
    },
    price: [200, 2500],
    notes: ['Find the cause before replacing a blown fuse.'],
  },
  relay: {
    make: (rng) => {
      const volts = pick(rng, [12, 24, 48]);
      const amps = pick(rng, [30, 40, 70]);
      return {
        label: `${volts} V ${amps} A`,
        specs: { Voltage: `${volts} V`, Rating: `${amps} A`, Pins: pick(rng, ['4', '5']) },
      };
    },
    price: [800, 3500],
    notes: [],
  },
  sensor: {
    make: (rng) => {
      const output = pick(rng, ['PNP', 'NPN', '4-20 mA']);
      return {
        label: output,
        specs: {
          Supply: '10-30 V',
          Output: output,
          Connector: pick(rng, ['M12 4-pin', 'M8 3-pin', '3-pin sealed']),
        },
      };
    },
    price: [3000, 22000],
    notes: ['Calibrate after fitting.'],
  },
  harness: {
    make: (rng) => {
      const length = int(rng, 1, 8);
      return {
        label: `${length} m`,
        specs: { Length: `${length} m`, Connectors: String(int(rng, 4, 24)) },
      };
    },
    price: [8000, 60000],
    notes: [],
  },
  connector: {
    make: (rng) => {
      const pins = pick(rng, [2, 3, 4, 6, 8, 12]);
      return {
        label: `${pins}-pin`,
        specs: { Pins: String(pins), Sealing: pick(rng, ['sealed', 'unsealed']) },
      };
    },
    price: [300, 1800],
    notes: [],
  },
  battery: {
    make: (rng) => {
      const ah = pick(rng, [200, 225, 245]);
      return {
        label: `6 V ${ah} Ah`,
        specs: { Voltage: '6 V', Capacity: `${ah} Ah`, Type: pick(rng, ['flooded', 'AGM']) },
      };
    },
    price: [15000, 30000],
    notes: ['Charge fully before first use.'],
  },
  charger: {
    make: (rng) => {
      const amps = pick(rng, [20, 25, 30]);
      return {
        label: `24 V ${amps} A`,
        specs: { Output: `24 V ${amps} A`, Input: '230 V' },
      };
    },
    price: [40000, 110000],
    notes: [],
  },
  motor: {
    make: (rng, family) => {
      const volts = family === 'scissor-lift' ? 24 : 12;
      const kw = pick(rng, family === 'scissor-lift' ? [1.2, 1.5, 2.2, 3, 4.5] : [2, 2.2, 2.8, 3]);
      return {
        label: `${volts} V ${kw} kW`,
        specs: { Voltage: `${volts} V`, Power: `${kw} kW` },
      };
    },
    price: [25000, 70000],
    notes: [],
  },
  alternator: {
    make: (rng) => {
      const amps = pick(rng, [55, 65, 80, 95]);
      return { label: `12 V ${amps} A`, specs: { Voltage: '12 V', Output: `${amps} A` } };
    },
    price: [20000, 60000],
    notes: [],
  },
  light: {
    make: (rng) => {
      const lumens = step(rng, 800, 4000, 100);
      return {
        label: `LED ${lumens} lm`,
        specs: { Type: 'LED', Output: `${lumens} lm`, Voltage: pick(rng, ['12-24 V', '10-80 V']) },
      };
    },
    price: [2500, 18000],
    notes: [],
  },
  alarm: {
    make: (rng) => {
      const db = pick(rng, [87, 97, 107]);
      return {
        label: `${db} dB`,
        specs: { Volume: `${db} dB`, Voltage: pick(rng, ['12-48 V', '12-80 V']) },
      };
    },
    price: [2000, 8000],
    notes: [],
  },
  bearing: {
    make: (rng) => {
      const bore = pick(rng, [30, 35, 40, 45, 50, 55, 60]);
      const outer = bore + pick(rng, [25, 30, 35, 40]);
      const width = pick(rng, [17, 20, 23, 26]);
      return {
        label: `${bore} x ${outer} x ${width} mm`,
        specs: {
          Bore: mm(bore),
          'Outer diameter': mm(outer),
          Width: mm(width),
          Type: pick(rng, ['taper roller', 'ball']),
        },
      };
    },
    price: [1500, 12000],
    notes: ['Pack with grease before fitting.'],
  },
  tyre: {
    make: (rng, family) => {
      const { sizes, types, price } = TYRES[family];
      const size = pick(rng, sizes);
      return { label: size, specs: { Size: size, Type: pick(rng, types) }, price };
    },
    price: [8000, 140000],
    notes: [PAIRS],
  },
  pin: {
    make: (rng) => {
      const diameter = pick(rng, [25, 30, 35, 40, 45, 50, 60, 70]);
      const length = step(rng, 80, 300, 5);
      return {
        label: `${diameter} x ${length} mm`,
        specs: {
          Diameter: mm(diameter),
          Length: mm(length),
          Finish: pick(rng, ['hardened, zinc plated', 'chrome plated']),
        },
      };
    },
    price: [3000, 30000],
    notes: ['Grease after fitting.'],
  },
  bushing: {
    make: (rng) => {
      const inner = pick(rng, [25, 30, 35, 40, 45, 50, 60]);
      const outer = inner + pick(rng, [5, 8, 10]);
      const length = pick(rng, [20, 25, 30, 40, 50]);
      return {
        label: `${inner} x ${outer} x ${length} mm`,
        specs: {
          'Inner diameter': mm(inner),
          'Outer diameter': mm(outer),
          Length: mm(length),
          Material: pick(rng, ['steel', 'bronze', 'composite']),
        },
      };
    },
    price: [600, 4000],
    notes: [],
  },
  chain: {
    make: (rng) => {
      const pitch = pick(rng, ['3/4 in', '1 in', '1 1/4 in']);
      const lacing = pick(rng, ['4x4', '4x6', '6x6']);
      return {
        label: `${pitch} ${lacing}`,
        specs: { Pitch: pitch, Lacing: lacing, Links: String(int(rng, 60, 140)) },
      };
    },
    price: [15000, 60000],
    notes: [PAIRS],
  },
  roller: {
    make: (rng) => {
      const outer = step(rng, 70, 200, 5);
      const width = int(rng, 20, 60);
      return {
        label: `${outer} x ${width} mm`,
        specs: { 'Outer diameter': mm(outer), Width: mm(width) },
      };
    },
    price: [2500, 9000],
    notes: [],
  },
  sprocket: {
    make: (rng) => {
      const teeth = int(rng, 19, 25);
      return {
        label: `${teeth} teeth`,
        specs: { Teeth: String(teeth), 'Bolt holes': String(pick(rng, [9, 10, 12])) },
      };
    },
    price: [15000, 45000],
    notes: ['Replace together with the track when worn.'],
  },
  track: {
    make: (rng) => {
      const width = pick(rng, [180, 230, 250, 300, 350]);
      const pitch = pick(rng, [72, 86, 90]);
      const links = int(rng, 37, 56);
      return {
        label: `${width} x ${pitch} x ${links}`,
        specs: { Width: mm(width), Pitch: mm(pitch), Links: String(links) },
      };
    },
    price: [60000, 160000],
    notes: [PAIRS],
  },
  tooth: {
    make: (rng) => {
      const system = pick(rng, ['side pin', 'top pin']);
      const width = step(rng, 40, 120, 10);
      return { label: `${system}, ${width} mm`, specs: { Fitting: system, Width: mm(width) } };
    },
    price: [1500, 6000],
    notes: ['Fit with a new pin and retainer.'],
  },
  'cutting-edge': {
    make: (rng) => {
      const length = step(rng, 1000, 1800, 10);
      const thickness = pick(rng, [16, 20, 25]);
      return {
        label: `${length} x ${thickness} mm`,
        specs: { Length: mm(length), Thickness: mm(thickness), Steel: 'hardened' },
      };
    },
    price: [12000, 40000],
    notes: [],
  },
  belt: {
    make: (rng) => {
      const profile = pick(rng, ['AVX10', 'AVX13', '6PK']);
      const length = step(rng, 800, 1600, 10);
      return { label: `${profile} ${length} mm`, specs: { Profile: profile, Length: mm(length) } };
    },
    price: [1000, 4500],
    notes: ['Check the tension after 50 hours.'],
  },
  'glow-plug': {
    make: (rng) => {
      const thread = pick(rng, ['M10 x 1', 'M12 x 1.25']);
      return { label: `12 V ${thread}`, specs: { Voltage: '12 V', Thread: thread } };
    },
    price: [1200, 4000],
    notes: [],
  },
  'spark-plug': {
    make: (rng) => {
      const gap = pick(rng, [0.8, 0.9, 1, 1.1]);
      return { label: `M14, gap ${gap} mm`, specs: { Thread: 'M14 x 1.25', Gap: mm(gap) } };
    },
    price: [600, 1500],
    notes: [SERVICE],
  },
  coil: {
    make: (rng) => {
      const type = pick(rng, ['single spark', 'double spark']);
      return { label: type, specs: { Voltage: '12 V', Type: type } };
    },
    price: [4000, 12000],
    notes: [],
  },
  injector: {
    make: (rng) => {
      const holes = pick(rng, [4, 5, 6]);
      return {
        label: `${holes}-hole`,
        specs: {
          'Nozzle holes': String(holes),
          'Opening pressure': `${step(rng, 200, 280, 10)} bar`,
        },
      };
    },
    price: [18000, 45000],
    notes: ['Fit with a new sealing washer.'],
  },
  thermostat: {
    make: (rng) => {
      const temperature = pick(rng, [71, 76, 82, 88]);
      return { label: `${temperature} °C`, specs: { 'Opening temperature': `${temperature} °C` } };
    },
    price: [1500, 5000],
    notes: [],
  },
  gasket: {
    make: (rng) => {
      const material = pick(rng, ['multi-layer steel', 'graphite', 'fibre']);
      return { label: material, specs: { Material: material } };
    },
    price: [500, 3500],
    notes: ['Never reuse a gasket.'],
  },
  'water-pump': {
    make: (rng) => ({
      label: '',
      specs: { Impeller: pick(rng, ['cast iron', 'plastic']), 'Gasket included': 'yes' },
    }),
    price: [12000, 35000],
    notes: [],
  },
  valve: {
    make: (rng) => {
      const pressure = step(rng, 180, 350, 10);
      return {
        label: `${pressure} bar`,
        specs: {
          'Maximum pressure': `${pressure} bar`,
          Ports: pick(rng, ['3/8 BSP', '1/2 BSP', 'SAE 8']),
          Operation: pick(rng, ['solenoid 12 V', 'solenoid 24 V', 'manual']),
        },
      };
    },
    price: [15000, 120000],
    notes: [],
  },
  pump: {
    make: (rng) => {
      const cc = pick(rng, [8, 11, 14, 16, 19, 23, 28]);
      return {
        label: `${cc} cc/rev`,
        specs: {
          Displacement: `${cc} cc/rev`,
          'Maximum pressure': `${step(rng, 200, 280, 10)} bar`,
        },
      };
    },
    price: [40000, 160000],
    notes: ['Fill the pump with oil before start-up.'],
  },
  'hydraulic-motor': {
    make: (rng) => {
      const cc = pick(rng, [160, 200, 250, 315]);
      return { label: `${cc} cc/rev`, specs: { Displacement: `${cc} cc/rev` } };
    },
    price: [120000, 350000],
    notes: [],
  },
  joystick: {
    make: (rng) => {
      const axes = pick(rng, ['two-axis', 'single-axis']);
      return { label: axes, specs: { Axes: axes, Voltage: '12-24 V' } };
    },
    price: [25000, 90000],
    notes: ['Calibrate after fitting.'],
  },
  switch: {
    make: (rng) => {
      const contacts = pick(rng, ['1 NC', '2 NC', '1 NC 1 NO']);
      return { label: contacts, specs: { Contacts: contacts, Mounting: '22 mm' } };
    },
    price: [2000, 7000],
    notes: [],
  },
  seat: {
    make: (rng) => {
      const material = pick(rng, ['vinyl', 'fabric']);
      return {
        label: material,
        specs: { Cover: material, Suspension: pick(rng, ['mechanical', 'none']) },
      };
    },
    price: [18000, 60000],
    notes: [],
  },
  'seat-belt': {
    make: (rng) => {
      const type = pick(rng, ['2-point retractable', '2-point static']);
      return { label: type, specs: { Type: type, Length: mm(step(rng, 1200, 1600, 50)) } };
    },
    price: [3000, 9000],
    notes: [],
  },
  mirror: {
    make: (rng) => {
      const width = step(rng, 150, 300, 10);
      const height = step(rng, 100, 250, 10);
      return {
        label: `${width} x ${height} mm`,
        specs: { Size: `${width} x ${height} mm`, Glass: pick(rng, ['flat', 'convex']) },
      };
    },
    price: [2500, 9000],
    notes: [],
  },
  wiper: {
    make: (rng) => {
      const length = step(rng, 350, 600, 25);
      return { label: mm(length), specs: { Length: mm(length) } };
    },
    price: [800, 3000],
    notes: [],
  },
  'wear-pad': {
    make: (rng) => {
      const width = step(rng, 40, 120, 5);
      const length = step(rng, 60, 200, 5);
      const thickness = pick(rng, [10, 12, 15, 20]);
      return {
        label: `${width} x ${length} x ${thickness} mm`,
        specs: {
          Size: `${width} x ${length} x ${thickness} mm`,
          Material: pick(rng, ['nylon', 'UHMW-PE']),
        },
      };
    },
    price: [1500, 8000],
    notes: [],
  },
  spring: {
    make: (rng) => {
      const wire = pick(rng, [2, 2.5, 3, 4]);
      const length = step(rng, 40, 200, 5);
      return {
        label: `${wire} x ${length} mm`,
        specs: { Wire: mm(wire), 'Free length': mm(length) },
      };
    },
    price: [500, 2500],
    notes: [],
  },
  clutch: {
    make: (rng) => {
      const plates = int(rng, 6, 12);
      return {
        label: `${plates} plates`,
        specs: { Plates: String(plates), Friction: pick(rng, ['paper', 'sintered']) },
      };
    },
    price: [20000, 70000],
    notes: [],
  },
  shaft: {
    make: (rng) => {
      const length = step(rng, 400, 1200, 10);
      return {
        label: mm(length),
        specs: { Length: mm(length), Splines: String(int(rng, 18, 34)) },
      };
    },
    price: [25000, 120000],
    notes: [],
  },
  'tie-rod': {
    make: (rng) => {
      const thread = pick(rng, ['M16 x 1.5', 'M18 x 1.5', 'M20 x 1.5']);
      return {
        label: thread,
        specs: { Thread: thread, Length: mm(step(rng, 120, 300, 5)) },
      };
    },
    price: [3000, 12000],
    notes: ['Check the alignment after fitting.'],
  },
  'steering-wheel': {
    make: (rng) => {
      const diameter = pick(rng, [300, 330, 360]);
      return {
        label: mm(diameter),
        specs: { Diameter: mm(diameter), 'Spinner knob': pick(rng, ['yes', 'no']) },
      };
    },
    price: [4000, 15000],
    notes: [],
  },
  fork: {
    make: (rng) => {
      const length = step(rng, 900, 1500, 50);
      const width = pick(rng, [100, 120, 125]);
      const thickness = pick(rng, [40, 45, 50]);
      return {
        label: `${length} x ${width} x ${thickness} mm`,
        specs: {
          Size: `${length} x ${width} x ${thickness} mm`,
          Class: pick(rng, ['ISO 2A', 'ISO 3A']),
        },
      };
    },
    price: [30000, 90000],
    notes: [PAIRS],
  },
  'slew-ring': {
    make: (rng) => {
      const outer = step(rng, 600, 1000, 10);
      return {
        label: mm(outer),
        specs: { 'Outer diameter': mm(outer), Teeth: String(int(rng, 70, 110)) },
      };
    },
    price: [120000, 300000],
    notes: [],
  },
  'brake-unit': {
    make: (rng) => {
      const torque = step(rng, 20, 400, 5);
      return {
        label: `${torque} Nm`,
        specs: {
          'Holding torque': `${torque} Nm`,
          Release: pick(rng, ['24 V', 'hydraulic']),
        },
      };
    },
    price: [15000, 70000],
    notes: [],
  },
  'coolant-hose': {
    make: (rng) => {
      const inner = pick(rng, [25, 32, 38, 45]);
      return {
        label: mm(inner),
        specs: { 'Inner diameter': mm(inner), Length: mm(step(rng, 200, 700, 10)) },
      };
    },
    price: [1500, 6000],
    notes: [],
  },
  decal: {
    make: (rng) => {
      const width = step(rng, 50, 400, 10);
      const height = step(rng, 30, 200, 10);
      return { label: `${width} x ${height} mm`, specs: { Size: `${width} x ${height} mm` } };
    },
    price: [300, 2000],
    notes: [],
  },
  'grease-nipple': {
    make: (rng) => {
      const thread = pick(rng, ['M6', 'M8 x 1', 'M10 x 1', '1/8 BSP']);
      const shape = pick(rng, ['straight', '45 degree', '90 degree']);
      return { label: `${thread}, ${shape}`, specs: { Thread: thread, Shape: shape } };
    },
    price: [80, 400],
    notes: [],
  },
  clamp: {
    make: (rng) => {
      const from = step(rng, 10, 80, 2);
      const to = from + pick(rng, [6, 10, 16]);
      return {
        label: `${from}-${to} mm`,
        specs: { Range: `${from}-${to} mm`, 'Band width': mm(pick(rng, [9, 12])) },
      };
    },
    price: [80, 600],
    notes: [],
  },
  mount: {
    make: (rng) => {
      const shore = pick(rng, [45, 55, 65]);
      return {
        label: `Shore ${shore}A`,
        specs: { Hardness: `Shore ${shore}A`, Thread: pick(rng, ['M10', 'M12']) },
      };
    },
    price: [2500, 9000],
    notes: [],
  },
} satisfies Record<string, Kind>;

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
