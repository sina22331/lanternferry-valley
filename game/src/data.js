// Lanternferry Valley — all authored content in one place.
// World is 2400 x 1600 units. A river winds north-south through the middle
// and opens into the harbour bay at the south. Six districts ring it.

export const WORLD = { w: 2400, h: 1600 };
export const TITLE = 'LANTERNFERRY VALLEY';
export const STRIP = '6 Districts  ·  18 Landmarks  ·  24 Quests  ·  12 Ferry Routes  ·  4 Seasons';

// The river centre-line: x as a function of y. Shared by terrain, ferry
// routes, collision and the map so they can never disagree.
export const riverX = (y) => 1180 + 175 * Math.sin(y / 430) + 55 * Math.sin(y / 165 + 1.2);
export const RIVER_HALF = 78;                 // half width of the water
export const BRIDGES = [600, 985];            // y of the two footbridges
export const BAY_Y = 1360;                    // harbour bay starts here

export const DISTRICTS = [
  { id: 'highlands', name: 'Pine Highlands',   x: 350,  y: 470,  colour: '#5d8a68' },
  { id: 'sunflower', name: 'Sunflower Plains', x: 1820, y: 135,  colour: '#e8b93c' },
  { id: 'terraces',  name: 'Rice Terraces',    x: 430,  y: 555,  colour: '#7fbf5a' },
  { id: 'village',   name: 'Lantern Village',  x: 855,  y: 1040, colour: '#e07840' },
  { id: 'bamboo',    name: 'Bamboo Grove',     x: 1930, y: 820,  colour: '#3e9e6a' },
  { id: 'harbour',   name: 'Harbour Docks',    x: 985,  y: 1218, colour: '#4a90b8' },
];

// 18 landmark lanterns. Lighting all 18 is the valley's great goal.
export const LANDMARKS = [
  { id: 'snowpeak',  name: 'Snowpeak Beacon',    x: 385,  y: 215,  kind: 'beacon',  district: 'highlands' },
  { id: 'pinegate',  name: 'Old Pine Gate',      x: 640,  y: 420,  kind: 'gate',    district: 'highlands' },
  { id: 'tramtop',   name: 'Tram Summit Hut',    x: 560,  y: 300,  kind: 'hut',     district: 'highlands' },
  { id: 'falls',     name: 'Whisper Falls',      x: 905,  y: 330,  kind: 'falls',   district: 'highlands' },
  { id: 'windmill',  name: 'Sunflower Windmill', x: 1985, y: 300,  kind: 'windmill',district: 'sunflower' },
  { id: 'beehives',  name: 'Golden Beehives',    x: 1660, y: 430,  kind: 'hives',   district: 'sunflower' },
  { id: 'scarecrow', name: 'Old Straw King',     x: 2220, y: 470,  kind: 'scarecrow',district: 'sunflower' },
  { id: 'mirrorpond',name: 'Mirror Terrace Pond',x: 330,  y: 700,  kind: 'pond',    district: 'terraces' },
  { id: 'waterwheel',name: 'Terrace Waterwheel', x: 575,  y: 905,  kind: 'wheel',   district: 'terraces' },
  { id: 'heron',     name: 'Heron Roost',        x: 210,  y: 1030, kind: 'roost',   district: 'terraces' },
  { id: 'bell',      name: 'Village Bell Tower', x: 855,  y: 665,  kind: 'bell',    district: 'village' },
  { id: 'market',    name: 'Lantern Market Arch',x: 790,  y: 845,  kind: 'arch',    district: 'village' },
  { id: 'teahouse',  name: 'Ferry Tea House',    x: 1015, y: 760,  kind: 'teahouse',district: 'village' },
  { id: 'panda',     name: 'Panda Hollow',       x: 1780, y: 690,  kind: 'hollow',  district: 'bamboo' },
  { id: 'shrine',    name: 'Bamboo Shrine',      x: 2055, y: 880,  kind: 'shrine',  district: 'bamboo' },
  { id: 'hotpot',    name: 'Steaming Hot Spring',x: 2260, y: 640,  kind: 'spring',  district: 'bamboo' },
  { id: 'lighthouse',name: 'Harbour Lighthouse', x: 1520, y: 1310, kind: 'lighthouse',district: 'harbour' },
  { id: 'cranes',    name: 'Twin Cargo Cranes',  x: 760,  y: 1300, kind: 'cranes',  district: 'harbour' },
];

// 12 ferry docks along the river (alternating banks) = 11 river legs plus
// the harbour loop back to the first dock: 12 signed routes in all.
export const DOCKS = Array.from({ length: 12 }, (_, i) => {
  const y = 175 + i * 102;
  const side = i % 2 === 0 ? -1 : 1;
  const names = ['Pinefall Dock', 'Falls Landing', 'Millrace Dock', 'Bellbridge West',
    'Tea House Pier', 'Market Landing', 'Heron Dock', 'Bamboo Steps',
    'Shrine Landing', 'Southbridge East', 'Crane Wharf', 'Harbour Mouth'];
  return { id: `dock${i}`, name: names[i], y, side, x: riverX(y) + side * (RIVER_HALF + 26) };
});

// Hillside tram: two stations, one cable, a second way to cross the valley.
export const TRAM = { a: { x: 700, y: 520, name: 'Village Tram Stop' },
                      b: { x: 560, y: 318, name: 'Summit Tram Stop' } };

export const NPCS = [
  { id: 'mei',    name: 'Mei the Baker',      x: 820,  y: 800,  colour: '#d94f6a', hat: '#f2c14e', home: 'village' },
  { id: 'oldwu',  name: 'Old Wu, Ferryman',   x: 1010, y: 720,  colour: '#3a6ea8', hat: '#e8dcc0', home: 'village' },
  { id: 'sana',   name: 'Sana the Beekeeper', x: 1700, y: 470,  colour: '#e8a33c', hat: '#fff3d6', home: 'sunflower' },
  { id: 'tomas',  name: 'Tomas the Miller',   x: 1930, y: 370,  colour: '#8a6a48', hat: '#c94f38', home: 'sunflower' },
  { id: 'rin',    name: 'Rin the Herbalist',  x: 2010, y: 920,  colour: '#3e9e6a', hat: '#2c5f4a', home: 'bamboo' },
  { id: 'kaito',  name: 'Kaito the Fisher',   x: 1120, y: 1290, colour: '#4a90b8', hat: '#f2c14e', home: 'harbour' },
  { id: 'ana',    name: 'Ana the Cartographer',x: 900, y: 700,  colour: '#7a5aa8', hat: '#e07840', home: 'village' },
  { id: 'bo',     name: 'Bo the Rice Farmer', x: 430,  y: 820,  colour: '#7fbf5a', hat: '#e8dcc0', home: 'terraces' },
  { id: 'yuki',   name: 'Yuki the Tram Driver',x: 675, y: 500,  colour: '#c94f38', hat: '#3a3a4a', home: 'highlands' },
  { id: 'pip',    name: 'Pip the Collector',  x: 760,  y: 920,  colour: '#e07840', hat: '#3e9e6a', home: 'village' },
  { id: 'mara',   name: 'Mara the Lighthouse Keeper', x: 1470, y: 1260, colour: '#e8e4da', hat: '#c94f38', home: 'harbour' },
  { id: 'jin',    name: 'Jin the Lantern Maker', x: 865, y: 760, colour: '#b83a5a', hat: '#f2c14e', home: 'village' },
];

// 24 quests: two per neighbour. Types: visit a landmark, deliver an item
// to a neighbour, gather N of an item, light a named landmark lantern.
export const QUESTS = [
  { id: 'q01', giver: 'mei',    title: 'Warm Buns for the Ferryman', type: 'deliver', item: 'Steamed Buns', to: 'oldwu', reward: 18,
    text: 'Old Wu never eats before the first crossing. Take him these buns, still warm.' },
  { id: 'q02', giver: 'mei',    title: 'Honey for the Glaze', type: 'deliver', item: 'Honey Jar', to: 'sana', reward: 22,
    text: 'Sana owes me a jar of sunflower honey. Fetch it back and I will glaze you a bun.' },
  { id: 'q03', giver: 'oldwu',  title: 'Check the Bellbridge', type: 'visit', landmark: 'bell', reward: 14,
    text: 'Walk up to the Bell Tower and ring once, so I know the bridge road is clear.' },
  { id: 'q04', giver: 'oldwu',  title: 'Light the Tea House Lamp', type: 'light', landmark: 'teahouse', reward: 26,
    text: 'The Tea House lamp went dark. Light it and my passengers can find the pier at dusk.' },
  { id: 'q05', giver: 'sana',   title: 'Three Sunflower Heads', type: 'gather', item: 'Sunflower', count: 3, reward: 20,
    text: 'Gather three sunflower heads from the plains. The bees will not mind. Probably.' },
  { id: 'q06', giver: 'sana',   title: 'A Jar for the Baker', type: 'deliver', item: 'Honey Jar', to: 'mei', reward: 18,
    text: 'Mei has been patient about the honey. Carry this jar to her bakery, mind the lid.' },
  { id: 'q07', giver: 'tomas',  title: 'Windmill Inspection', type: 'visit', landmark: 'windmill', reward: 16,
    text: 'Climb to my windmill and check the sails turn true. Shout if one sticks.' },
  { id: 'q08', giver: 'tomas',  title: 'Flour for the Harbour', type: 'deliver', item: 'Flour Sack', to: 'kaito', reward: 30,
    text: 'Kaito trades flour for fish. Take this sack down to the docks — ferry is fastest.' },
  { id: 'q09', giver: 'rin',    title: 'Bamboo Shoots, Five', type: 'gather', item: 'Bamboo Shoot', count: 5, reward: 24,
    text: 'Five tender bamboo shoots from the grove floor. Glowing patches mark the good ones.' },
  { id: 'q10', giver: 'rin',    title: 'Light the Bamboo Shrine', type: 'light', landmark: 'shrine', reward: 28,
    text: 'The shrine lantern guides travellers through the grove. It has gone out again.' },
  { id: 'q11', giver: 'kaito',  title: 'Catch of the Day', type: 'gather', item: 'River Fish', count: 3, reward: 26,
    text: 'Fish any pier with E. Three river fish and dinner is on me.' },
  { id: 'q12', giver: 'kaito',  title: 'Fish for the Lighthouse', type: 'deliver', item: 'Smoked Fish', to: 'mara', reward: 20,
    text: 'Mara keeps the light; I keep her fed. Smoked fish, wrapped tight, to the lighthouse.' },
  { id: 'q13', giver: 'ana',    title: 'Survey the Snowpeak', type: 'visit', landmark: 'snowpeak', reward: 34,
    text: 'My map has a blank at the Snowpeak Beacon. Stand there and tell me what you see.' },
  { id: 'q14', giver: 'ana',    title: 'Chart the Hot Spring', type: 'visit', landmark: 'hotpot', reward: 30,
    text: 'The Steaming Hot Spring moves on every map I draw. Go and pin it down for me.' },
  { id: 'q15', giver: 'bo',     title: 'Rice for the Market', type: 'deliver', item: 'Rice Basket', to: 'jin', reward: 22,
    text: 'Jin trades lantern paper for rice. One basket, up the terrace path to the village.' },
  { id: 'q16', giver: 'bo',     title: 'Light the Waterwheel', type: 'light', landmark: 'waterwheel', reward: 24,
    text: 'When the waterwheel lantern burns, the night irrigation can start. Light it, keeper.' },
  { id: 'q17', giver: 'yuki',   title: 'Summit Hut Check', type: 'visit', landmark: 'tramtop', reward: 20,
    text: 'Ride my tram to the Summit Hut and check the stove wood is dry. E at the stop.' },
  { id: 'q18', giver: 'yuki',   title: 'Light the Snowpeak Beacon', type: 'light', landmark: 'snowpeak', reward: 40,
    text: 'The beacon is the valley’s crown. Light it and every district will see your work.' },
  { id: 'q19', giver: 'pip',    title: 'Fireflies in a Jar', type: 'gather', item: 'Firefly', count: 6, reward: 26,
    text: 'Six fireflies, gently. Walk through the glowing motes at dusk — or any time, they like you.' },
  { id: 'q20', giver: 'pip',    title: 'The Straw King’s Crown', type: 'visit', landmark: 'scarecrow', reward: 18,
    text: 'Old Straw King guards the plains. Pay your respects; he notices these things.' },
  { id: 'q21', giver: 'mara',   title: 'Light the Lighthouse', type: 'light', landmark: 'lighthouse', reward: 36,
    text: 'My knees, keeper. Climb and light the great lamp before the evening boats come in.' },
  { id: 'q22', giver: 'mara',   title: 'Oil for the Cranes', type: 'deliver', item: 'Lamp Oil', to: 'kaito', reward: 20,
    text: 'Lamp oil for Kaito’s dock lanterns. Careful — it sloshes, and it stains.' },
  { id: 'q23', giver: 'jin',    title: 'Paper for Twelve Lanterns', type: 'gather', item: 'Lantern Paper', count: 4, reward: 28,
    text: 'Four sheets of lantern paper from the market stalls. Festival week is coming.' },
  { id: 'q24', giver: 'jin',    title: 'Light the Market Arch', type: 'light', landmark: 'market', reward: 32,
    text: 'The Market Arch is the first light visitors see. Make it burn bright, keeper.' },
];

export const SHOP = [
  { item: 'Steamed Buns', price: 6,  blurb: 'Warm, pillowy, gone in two bites.' },
  { item: 'Honey Jar',    price: 14, blurb: 'Sunflower honey, Sana approved.' },
  { item: 'Lantern Paper',price: 9,  blurb: 'For Jin’s festival lanterns.' },
  { item: 'Lamp Oil',     price: 11, blurb: 'Burns clean, smells of pine.' },
  { item: 'Sky Lantern',  price: 25, blurb: 'Release it at night. Make a wish.' },
  { item: 'Ferry Token',  price: 4,  blurb: 'Express crossing: halves your next ferry ride.' },
];

export const SEASONS = [
  { id: 'spring', name: 'Spring', leaf: '#f2a7c3', ground: 0.00, particle: 'petal' },
  { id: 'summer', name: 'Summer', leaf: '#3e9e6a', ground: 0.00, particle: 'firefly' },
  { id: 'autumn', name: 'Autumn', leaf: '#e07840', ground: 0.12, particle: 'leaf' },
  { id: 'winter', name: 'Winter', leaf: '#dfe9ee', ground: 0.55, particle: 'snow' },
];

export const WEATHERS = ['Clear', 'Breezy', 'Rain', 'Petal Drift'];

export const HELP_LINES = [
  ['Walk', 'WASD or arrow keys'],
  ['Sprint', 'Hold Shift (stamina bar)'],
  ['Interact', 'E — talk · gather · fish · board · light'],
  ['Ferry', 'At a dock: E next dock, Q previous'],
  ['Map', 'M — landmarks, docks, your route'],
  ['Journal', 'J — quests, satchel, lanterns'],
  ['Sky lantern', 'F — release one from your satchel'],
  ['Season', 'C — spring · summer · autumn · winter'],
  ['Wait', 'T — let time flow to the next hour'],
  ['Sound', 'N — mute / unmute valley music'],
  ['Help', 'H or Esc — close panels'],
];
