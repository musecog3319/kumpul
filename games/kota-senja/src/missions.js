// The story chain. Raka, a dockside courier who owes money all over Kota Senja, runs jobs
// for Sari — a noodle-stall keeper at the night market who knows everyone's business.
// Each mission is a list of steps; a step completes when its condition is met, and the
// world pays the reward and moves on. `spot` names a place in city.spots; x/y is a raw
// world point. All names, people and places are original to this game.

export const MISSIONS = [
  {
    id: 'first-run',
    title: 'First Run',
    intro: 'Sari: A parcel came in on the night boat. Fetch it from the docks and bring it to my stall. Quick hands, quiet feet.',
    reward: 150,
    steps: [
      { kind: 'goto', spot: 'docks', r: 60, text: 'Pick up the parcel at the docks' },
      { kind: 'goto', spot: 'sariStall', r: 56, text: 'Bring the parcel to Sari at the night market' },
    ],
  },
  {
    id: 'hot-wheels',
    title: 'Hot Wheels',
    intro: 'Sari: A collector wants the red Kencana sports car parked by the market. Take it — gently — and leave it at one of my drop garages. Follow the marker.',
    reward: 250,
    steps: [
      { kind: 'steal', spot: 'missionCar', r: 70, text: 'Find the red sports car by the market and take it' },
      { kind: 'goto', spot: 'garage', alts: ['garage', 'garageB', 'garageC'], r: 74, needCar: true, text: 'Deliver the car to the drop garage' },
    ],
  },
  {
    id: 'night-courier',
    title: 'Night Courier',
    intro: 'Sari: Three drops, one bag, no questions. The buyers will not wait — the clock is already running.',
    reward: 300,
    timeLimit: 115,
    steps: [
      { kind: 'goto', spot: 'sariStall', r: 56, text: 'Collect the bag from Sari' },
      { kind: 'goto', x: 3290, y: 300, r: 62, jitter: 380, text: 'Drop 1 of 2: the glass towers, north-east' },
      { kind: 'goto', x: 300, y: 1700, r: 62, jitter: 380, text: 'Drop 2 of 2: the old park gate, west side' },
      { kind: 'goto', spot: 'sariStall', r: 56, text: 'Return to Sari before the time runs out' },
    ],
  },
  {
    id: 'harbor-heat',
    title: 'Harbor Heat',
    intro: 'Sari: The harbour ledger is in the dock warehouse office. The law has been tipped off — grab it and lose them, then reach the hideout.',
    reward: 350,
    steps: [
      { kind: 'goto', spot: 'warehouseDoor', r: 60, setWanted: 3, text: 'Take the ledger from the dock warehouse' },
      { kind: 'goto', spot: 'hideout', alts: ['hideout', 'hideoutB'], r: 64, text: 'Escape to the hideout' },
    ],
  },
  {
    id: 'big-score',
    title: 'The Big Score',
    intro: 'Sari: The Karat gang keeps its cash in the dock warehouse, guarded. Take it back. If you need iron, there is a cache in the alley behind the market.',
    reward: 600,
    steps: [
      { kind: 'goto', spot: 'warehouseDoor', r: 64, text: 'Go to the dock warehouse' },
      { kind: 'kill', spot: 'warehouseDoor', guards: 3, text: 'Clear out the Karat guards' },
      { kind: 'goto', spot: 'warehouseDoor', r: 54, text: 'Grab the cash bag' },
      { kind: 'goto', spot: 'sariStall', r: 56, text: 'Bring the cash to Sari' },
    ],
  },
  {
    id: 'neon-dawn',
    title: 'Neon Dawn',
    intro: 'Sari: One last run, Raka. Hit every beacon and reach the ferry before the timer dies — the whole harbour will be watching. Then your debt is ash.',
    reward: 1000,
    timeLimit: 160,
    steps: [
      { kind: 'goto', spot: 'raceStart', r: 70, setWanted: 2, text: 'Reach the start beacon by the south market' },
      { kind: 'goto', x: 300, y: 300, r: 76, jitter: 420, text: 'Beacon 2: the north-west towers' },
      { kind: 'goto', x: 3300, y: 1250, r: 76, jitter: 420, text: 'Beacon 3: the east crossing' },
      { kind: 'goto', x: 700, y: 2050, r: 76, jitter: 420, text: 'Beacon 4: the west docks road' },
      { kind: 'goto', spot: 'ferryPier', r: 70, text: 'Finish at the ferry pier!' },
    ],
  },
];

export const STORY_INTRO = [
  'Kota Senja — the dusk city. Ferries, neon, and debts.',
  'You are Raka, a courier who owes the wrong people.',
  'Sari at the night-market noodle stall has work that pays.',
  'Run her jobs. Clear the debt. Own the night.',
];
