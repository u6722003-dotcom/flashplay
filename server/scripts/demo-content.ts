// Content of the demo account (scripts/seed-demo.ts). Written by hand, so the demo works
// without the AI and always looks the same. Every answer and excerpt comes from the text.

type DemoCard = {
  question: string;
  answer: string;
  distractors: [string, string, string];
  explanation: string;
  sourceExcerpt: string;
  sourceLocation: string;
  difficulty: "easy" | "medium" | "hard";
};

export type DemoDeck = {
  fileName: string;
  fileType: "pdf" | "pptx";
  units: number;
  text: string;
  title: string;
  difficulty: "easy" | "mixed" | "hard";
  cards: DemoCard[];
};

const CELLS_TEXT = `[page 1]
The cell membrane controls which substances enter and leave the cell. The nucleus stores genetic information in long molecules of deoxyribonucleic acid. Mitochondria release energy from glucose through a process called respiration. Ribosomes build proteins by joining amino acids in the order set by messenger RNA. The cytoplasm is a jelly-like substance where most chemical reactions take place.

[page 2]
Diffusion moves particles from an area of higher concentration to lower concentration. Osmosis is the diffusion of water molecules through a partially permeable membrane. Active transport moves substances against a concentration gradient using energy. Mitosis produces two genetically identical daughter cells for growth and repair. Meiosis produces four genetically different gametes with half the chromosome number.`;

const PHOTO_TEXT = `[slide 1]
Photosynthesis
Photosynthesis is the process by which green plants use light energy to turn carbon dioxide and water into glucose and oxygen. It takes place mainly in the chloroplasts of leaf cells, which contain the green pigment chlorophyll.

[slide 2]
Light-dependent reactions
The light-dependent reactions happen in the thylakoid membranes. They capture light energy, split water molecules and release oxygen as a by-product, while producing ATP and NADPH for the next stage.

[slide 3]
Calvin cycle
The Calvin cycle takes place in the stroma. It uses ATP and NADPH to fix carbon dioxide into three-carbon sugars, which the plant uses to build glucose and starch.`;

export const DEMO_DECKS: DemoDeck[] = [
  {
    fileName: "Cell biology - lecture 3.pdf",
    fileType: "pdf",
    units: 2,
    text: CELLS_TEXT,
    title: "Cell biology - lecture 3",
    difficulty: "mixed",
    cards: [
      {
        question: "Which part of the cell controls what enters and leaves it?",
        answer: "The cell membrane",
        distractors: ["The nucleus", "The cytoplasm", "The ribosome"],
        explanation: "The membrane is the cell's border and decides which substances pass through.",
        sourceExcerpt: "The cell membrane controls which substances enter and leave the cell.",
        sourceLocation: "page 1",
        difficulty: "easy",
      },
      {
        question: "Where is the cell's genetic information stored?",
        answer: "In the nucleus",
        distractors: ["In the mitochondria", "In the cell membrane", "In the cytoplasm"],
        explanation: "The nucleus holds the DNA, the long molecules that carry genetic information.",
        sourceExcerpt: "The nucleus stores genetic information in long molecules of deoxyribonucleic acid.",
        sourceLocation: "page 1",
        difficulty: "easy",
      },
      {
        question: "What process do mitochondria use to release energy from glucose?",
        answer: "Respiration",
        distractors: ["Photosynthesis", "Osmosis", "Mitosis"],
        explanation: "Respiration in the mitochondria breaks down glucose and releases its energy.",
        sourceExcerpt: "Mitochondria release energy from glucose through a process called respiration.",
        sourceLocation: "page 1",
        difficulty: "easy",
      },
      {
        question: "What decides the order in which ribosomes join amino acids?",
        answer: "Messenger RNA",
        distractors: ["The cell membrane", "Glucose", "The cytoplasm"],
        explanation: "Ribosomes read messenger RNA, which sets the order of the amino acids in the protein.",
        sourceExcerpt: "Ribosomes build proteins by joining amino acids in the order set by messenger RNA.",
        sourceLocation: "page 1",
        difficulty: "medium",
      },
      {
        question: "Where do most chemical reactions in the cell take place?",
        answer: "In the cytoplasm",
        distractors: ["In the nucleus", "In the cell membrane", "In the ribosomes"],
        explanation: "The jelly-like cytoplasm is where most of the cell's chemical reactions happen.",
        sourceExcerpt: "The cytoplasm is a jelly-like substance where most chemical reactions take place.",
        sourceLocation: "page 1",
        difficulty: "easy",
      },
      {
        question: "In which direction does diffusion move particles?",
        answer: "From higher to lower concentration",
        distractors: ["From lower to higher concentration", "Only into the nucleus", "Against the concentration gradient"],
        explanation: "Diffusion is passive: particles spread out from where there are many to where there are few.",
        sourceExcerpt: "Diffusion moves particles from an area of higher concentration to lower concentration.",
        sourceLocation: "page 2",
        difficulty: "medium",
      },
      {
        question: "What is osmosis?",
        answer: "Diffusion of water through a partially permeable membrane",
        distractors: ["Active transport of glucose", "Division of the nucleus", "Release of energy from glucose"],
        explanation: "Osmosis is a special case of diffusion: only water molecules, through a membrane.",
        sourceExcerpt: "Osmosis is the diffusion of water molecules through a partially permeable membrane.",
        sourceLocation: "page 2",
        difficulty: "medium",
      },
      {
        question: "How does active transport differ from diffusion?",
        answer: "It moves substances against the gradient and uses energy",
        distractors: [
          "It only moves water molecules",
          "It moves substances from high to low concentration for free",
          "It only happens during mitosis",
        ],
        explanation: "Diffusion follows the concentration gradient without energy; active transport goes against it and needs energy.",
        sourceExcerpt: "Active transport moves substances against a concentration gradient using energy.",
        sourceLocation: "page 2",
        difficulty: "hard",
      },
      {
        question: "What does mitosis produce?",
        answer: "Two genetically identical daughter cells",
        distractors: ["Four genetically different gametes", "One cell with half the chromosomes", "Two gametes for reproduction"],
        explanation: "Mitosis copies a cell exactly, which is what growth and repair need.",
        sourceExcerpt: "Mitosis produces two genetically identical daughter cells for growth and repair.",
        sourceLocation: "page 2",
        difficulty: "medium",
      },
      {
        question: "Why do gametes made by meiosis have half the chromosome number?",
        answer: "Meiosis halves the chromosome number when it makes gametes",
        distractors: ["Mitosis removes half of the chromosomes", "Ribosomes destroy half of them", "Osmosis dilutes the chromosomes"],
        explanation: "Meiosis makes four genetically different gametes, each with half the chromosome number.",
        sourceExcerpt: "Meiosis produces four genetically different gametes with half the chromosome number.",
        sourceLocation: "page 2",
        difficulty: "hard",
      },
    ],
  },
  {
    fileName: "Photosynthesis slides.pptx",
    fileType: "pptx",
    units: 3,
    text: PHOTO_TEXT,
    title: "Photosynthesis",
    difficulty: "mixed",
    cards: [
      {
        question: "What do plants turn carbon dioxide and water into during photosynthesis?",
        answer: "Glucose and oxygen",
        distractors: ["ATP and NADPH", "Starch and nitrogen", "Chlorophyll and water"],
        explanation: "Light energy drives the conversion of carbon dioxide and water into glucose and oxygen.",
        sourceExcerpt: "turn carbon dioxide and water into glucose and oxygen",
        sourceLocation: "slide 1",
        difficulty: "easy",
      },
      {
        question: "Which pigment in the chloroplasts makes leaves green?",
        answer: "Chlorophyll",
        distractors: ["Carotene", "Glucose", "Starch"],
        explanation: "Chloroplasts contain the green pigment chlorophyll.",
        sourceExcerpt: "which contain the green pigment chlorophyll",
        sourceLocation: "slide 1",
        difficulty: "easy",
      },
      {
        question: "Where do the light-dependent reactions happen?",
        answer: "In the thylakoid membranes",
        distractors: ["In the stroma", "In the nucleus", "In the cell wall"],
        explanation: "The light-dependent stage takes place on the thylakoid membranes inside the chloroplast.",
        sourceExcerpt: "The light-dependent reactions happen in the thylakoid membranes.",
        sourceLocation: "slide 2",
        difficulty: "medium",
      },
      {
        question: "Which gas is released as a by-product when water is split?",
        answer: "Oxygen",
        distractors: ["Carbon dioxide", "Nitrogen", "Hydrogen sulfide"],
        explanation: "Splitting water in the light-dependent reactions releases oxygen.",
        sourceExcerpt: "split water molecules and release oxygen as a by-product",
        sourceLocation: "slide 2",
        difficulty: "easy",
      },
      {
        question: "Which two molecules link the light-dependent reactions to the Calvin cycle?",
        answer: "ATP and NADPH",
        distractors: ["Glucose and starch", "Oxygen and water", "DNA and RNA"],
        explanation: "The light-dependent reactions produce ATP and NADPH; the Calvin cycle uses them to fix carbon dioxide.",
        sourceExcerpt: "It uses ATP and NADPH to fix carbon dioxide into three-carbon sugars",
        sourceLocation: "slide 3",
        difficulty: "hard",
      },
      {
        question: "Where does the Calvin cycle take place?",
        answer: "In the stroma",
        distractors: ["In the thylakoid membranes", "In the mitochondria", "In the cell membrane"],
        explanation: "The Calvin cycle runs in the stroma, the fluid around the thylakoids.",
        sourceExcerpt: "The Calvin cycle takes place in the stroma.",
        sourceLocation: "slide 3",
        difficulty: "medium",
      },
    ],
  },
];
