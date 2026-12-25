/* Flexi OSSD Challenge - question bank

   Each player gets 4 random questions per grade, at least one from each subject,
   and the options are shuffled. So choice() takes the correct answer first, then the wrong ones. */
(function () {
	"use strict";

	function choice(id, subject, prompt, correct, wrong, explanation) {
		return { id, type: "choice", subject, prompt, options: [correct, ...wrong], answer: 0, explanation };
	}

	function fill(id, subject, prompt, answers, inputMode, explanation) {
		return { id, type: "fill", subject, prompt, answers, inputMode, explanation };
	}

	function match(id, subject, prompt, pairs, explanation) {
		return {
			id,
			type: "match",
			subject,
			prompt,
			pairs: pairs.map(([label, answer]) => ({ label, answer })),
			choices: pairs.map(([, answer]) => answer),
			explanation
		};
	}

	window.FLEXI_GRADE_CATALOG = [
		{
			id: 1,
			title: "First Steps",
			focus: "Counting, shapes, animals, and letters",
			color: "#2cc4ee",
			questions: [
				choice("g1-m1", "Math", "What is 2 + 3?", "5", ["4", "6"], "Two and three more makes five."),
				fill("g1-m2", "Math", "What number comes after 7?", ["8", "eight"], "numeric", "We count six, seven, eight."),
				choice("g1-m3", "Math", "Which shape has 3 sides?", "Triangle", ["Circle", "Square"], "A triangle has three sides."),
				choice("g1-s1", "Science", "Which one is a living thing?", "Tree", ["Rock", "Chair"], "A tree grows and needs water."),
				choice("g1-s2", "Science", "What do you use to smell a flower?", "Nose", ["Ears", "Hands"], "We smell with our nose."),
				match("g1-s3", "Science", "Match each animal to its home.", [["Bird", "nest"], ["Fish", "water"], ["Bee", "hive"]], "Each animal has a home that suits it."),
				choice("g1-e1", "English", "Which word rhymes with cat?", "hat", ["dog", "sun"], "Cat and hat both end with the same sound."),
				choice("g1-e2", "English", "Which letter does the word ball start with?", "b", ["l", "a"], "Ball starts with the letter b.")
			]
		},
		{
			id: 2,
			title: "Pattern Builder",
			focus: "Patterns, seasons, senses, and spelling",
			color: "#f55a2c",
			questions: [
				choice("g2-m1", "Math", "What is 9 - 4?", "5", ["4", "6"], "Taking four away from nine leaves five."),
				fill("g2-m2", "Math", "What number comes next? 2, 4, 6, 8, ...", ["10", "ten"], "numeric", "The pattern goes up by two."),
				choice("g2-m3", "Math", "Which number is the biggest?", "54", ["45", "39"], "Fifty-four has the most tens."),
				choice("g2-s1", "Science", "Which season is the coldest?", "Winter", ["Summer", "Spring"], "Winter is the coldest season."),
				choice("g2-s2", "Science", "What do plants need to grow?", "Water and sunlight", ["Toys and books", "Shoes and socks"], "Plants use water and sunlight to grow."),
				match("g2-s3", "Science", "Match each body part to what it does.", [["Eyes", "see"], ["Ears", "hear"], ["Nose", "smell"]], "Our senses tell us about the world."),
				choice("g2-e1", "English", "What is the opposite of hot?", "cold", ["big", "fast"], "Hot and cold are opposites."),
				choice("g2-e2", "English", "Which word is spelled correctly?", "friend", ["frend", "freind"], "Friend is spelled f-r-i-e-n-d.")
			]
		},
		{
			id: 3,
			title: "Explorer Basics",
			focus: "Times tables, nature, plurals, and verbs",
			color: "#2bb673",
			questions: [
				choice("g3-m1", "Math", "What is 8 + 5?", "13", ["12", "14"], "Eight plus five equals thirteen."),
				fill("g3-m2", "Math", "What is 5 x 2?", ["10", "ten"], "numeric", "Five groups of two make ten."),
				choice("g3-m3", "Math", "Which fraction means one half?", "1/2", ["1/3", "1/4"], "One half is one of two equal parts."),
				choice("g3-s1", "Science", "What does a caterpillar turn into?", "Butterfly", ["Spider", "Bird"], "A caterpillar changes into a butterfly."),
				choice("g3-s2", "Science", "What is the Sun?", "A star", ["A planet", "A moon"], "The Sun is the closest star to Earth."),
				match("g3-s3", "Science", "Match each one to solid, liquid, or gas.", [["Ice", "solid"], ["Juice", "liquid"], ["Air", "gas"]], "Solids keep their shape, liquids flow, and gases spread out."),
				choice("g3-e1", "English", "One baby, two ____.", "babies", ["babys", "babyes"], "The y changes to ies."),
				choice("g3-e2", "English", "Which word is an action word?", "jump", ["table", "green"], "Jump is something you can do.")
			]
		},
		{
			id: 4,
			title: "Skill Climber",
			focus: "Multiplying, dividing, weather, and grammar",
			color: "#8a5cf0",
			questions: [
				choice("g4-m1", "Math", "What is 6 x 4?", "24", ["20", "28"], "Six groups of four make twenty-four."),
				fill("g4-m2", "Math", "What is 20 divided by 5?", ["4", "four"], "numeric", "Twenty shared into five groups gives four each."),
				choice("g4-m3", "Math", "Each side of a square is 3 cm. How far is it all the way around?", "12 cm", ["6 cm", "9 cm"], "Four sides of 3 cm make 12 cm."),
				choice("g4-s1", "Science", "Which animal is a mammal?", "Cat", ["Goldfish", "Eagle"], "Cats have fur and feed their babies milk."),
				choice("g4-s2", "Science", "Which one will a magnet pull?", "Iron nail", ["Wooden spoon", "Plastic cup"], "Magnets attract iron."),
				match("g4-s3", "Science", "Match each word to what it means.", [["Rain", "water falling from clouds"], ["Wind", "moving air"], ["Snow", "falling ice crystals"]], "These are all kinds of weather."),
				choice("g4-e1", "English", "Every day, she ____ to school.", "walks", ["walk", "walking"], "We say she walks."),
				choice("g4-e2", "English", "Which word is spelled correctly?", "because", ["becuase", "becaus"], "Because is spelled b-e-c-a-u-s-e.")
			]
		},
		{
			id: 5,
			title: "Energy Lab",
			focus: "Halves, energy, planets, and sentences",
			color: "#ffb020",
			questions: [
				choice("g5-m1", "Math", "What is 125 - 25?", "100", ["90", "105", "150"], "Taking 25 from 125 leaves 100."),
				fill("g5-m2", "Math", "What is half of 90?", ["45", "forty-five", "forty five"], "numeric", "Half means divide by two."),
				choice("g5-m3", "Math", "Which decimal is the same as 1/2?", "0.5", ["0.2", "0.1", "0.05"], "One half is five tenths."),
				choice("g5-s1", "Science", "Which one is renewable energy?", "Wind", ["Coal", "Oil", "Gasoline"], "Wind never runs out."),
				choice("g5-s2", "Science", "Which organ pumps blood around your body?", "Heart", ["Lungs", "Stomach", "Brain"], "Your heart pumps blood all day long."),
				match("g5-s3", "Science", "Match each planet to its nickname or feature.", [["Earth", "our home planet"], ["Mars", "the red planet"], ["Saturn", "famous for its rings"]], "Each planet has something special."),
				choice("g5-e1", "English", "Which word means almost the same as happy?", "joyful", ["angry", "tired", "hungry"], "Joyful means full of happiness."),
				choice("g5-e2", "English", "Which sentence is written correctly?", "We went to the park.", ["we went to the park", "We goed to the park.", "We gone to the park."], "It starts with a capital letter and ends with a period.")
			]
		},
		{
			id: 6,
			title: "Systems Thinker",
			focus: "Percents, averages, nature, and word choice",
			color: "#00b8a0",
			questions: [
				choice("g6-m1", "Math", "What is 10% of 50?", "5", ["10", "15", "40"], "Ten percent means one tenth."),
				fill("g6-m2", "Math", "What is 0.5 + 0.25?", ["0.75"], "decimal", "Fifty cents plus twenty-five cents is seventy-five cents."),
				choice("g6-m3", "Math", "What is the average of 4 and 6?", "5", ["2", "10", "24"], "Four plus six is ten, and half of ten is five."),
				choice("g6-s1", "Science", "What pulls a dropped ball to the ground?", "Gravity", ["Magnetism", "Electricity", "Sound"], "Gravity pulls objects toward Earth."),
				choice("g6-s2", "Science", "Which gas does your body need from the air?", "Oxygen", ["Helium", "Carbon dioxide", "Neon"], "Your lungs take oxygen from the air."),
				match("g6-s3", "Science", "Match each role in nature to an example.", [["Producer", "grass"], ["Consumer", "lion"], ["Decomposer", "mushroom"]], "Producers make food, consumers eat it, and decomposers break things down."),
				choice("g6-e1", "English", "____ going to rain today.", "It's", ["Its", "Is", "Its'"], "It's is short for it is."),
				choice("g6-e2", "English", "Which word describes the dog? The fluffy dog ran home.", "fluffy", ["ran", "home", "the"], "Fluffy is an adjective. It tells us about the dog.")
			]
		},
		{
			id: 7,
			title: "Force Field",
			focus: "Integers, area, cells, and past tense",
			color: "#3d7bf2",
			questions: [
				choice("g7-m1", "Math", "What is -3 + 5?", "2", ["-2", "8", "-8"], "Start at negative three and move up five."),
				fill("g7-m2", "Math", "If x + 4 = 10, what is x?", ["6", "six", "x = 6", "x=6"], "numeric", "Six plus four makes ten."),
				choice("g7-m3", "Math", "A rectangle is 5 cm by 3 cm. What is its area?", "15 square cm", ["8 square cm", "16 square cm", "53 square cm"], "Area is length times width."),
				choice("g7-s1", "Science", "Which body system breaks down food?", "Digestive", ["Skeletal", "Nervous", "Respiratory"], "The digestive system turns food into energy your body can use."),
				choice("g7-s2", "Science", "What are all living things made of?", "Cells", ["Metals", "Crystals", "Plastic"], "Cells are the building blocks of life."),
				match("g7-s3", "Science", "Match each measurement to its unit.", [["Length", "meter"], ["Mass", "kilogram"], ["Time", "second"]], "Scientists around the world use these units."),
				choice("g7-e1", "English", "The dog wagged ____ tail.", "its", ["it's", "its'", "it"], "Its shows that the tail belongs to the dog."),
				choice("g7-e2", "English", "What is the past tense of write?", "wrote", ["writed", "writing", "writes"], "Today I write. Yesterday I wrote.")
			]
		},
		{
			id: 8,
			title: "Precision Studio",
			focus: "Squares, ratios, atoms, and spelling",
			color: "#f0468a",
			questions: [
				choice("g8-m1", "Math", "What is 25% of 100?", "25", ["4", "50", "75"], "Percent means out of one hundred."),
				fill("g8-m2", "Math", "What is 7 squared (7 x 7)?", ["49", "forty-nine", "forty nine"], "numeric", "Seven times seven is forty-nine."),
				choice("g8-m3", "Math", "Juice is mixed 2 parts syrup to 3 parts water. How many parts in total?", "5", ["1", "6", "23"], "Two parts plus three parts makes five parts."),
				choice("g8-s1", "Science", "Which particle has a negative charge?", "Electron", ["Proton", "Neutron", "Nucleus"], "Electrons are negative and protons are positive."),
				choice("g8-s2", "Science", "What is H2O better known as?", "Water", ["Salt", "Sugar", "Oxygen"], "H2O is two hydrogen atoms and one oxygen atom."),
				match("g8-s3", "Science", "Match each change to what happens.", [["Melting", "solid to liquid"], ["Freezing", "liquid to solid"], ["Evaporation", "liquid to gas"]], "Heating and cooling change the state of matter."),
				choice("g8-e1", "English", "Which word is spelled correctly?", "necessary", ["neccesary", "necesary", "nessesary"], "Necessary has one c and two s letters in the middle."),
				choice("g8-e2", "English", "Which word fits best? I wanted to play, ____ it was raining.", "but", ["or", "so", "unless"], "But joins two ideas that contrast.")
			]
		},
		{
			id: 9,
			title: "Analysis Lab",
			focus: "Equations, angles, elements, and vocabulary",
			color: "#9bc53d",
			questions: [
				fill("g9-m1", "Math", "If 2x = 14, what is x?", ["7", "seven", "x = 7", "x=7"], "numeric", "Divide both sides by two."),
				choice("g9-m2", "Math", "What is 2 + 3 x 4?", "14", ["20", "24", "9"], "Multiply first, then add."),
				choice("g9-m3", "Math", "What do the angles in a triangle add up to?", "180 degrees", ["90 degrees", "270 degrees", "360 degrees"], "Every triangle has angles that total 180 degrees."),
				choice("g9-s1", "Science", "Which one is a compound?", "Water", ["Gold", "Oxygen", "Helium"], "Water is made of hydrogen and oxygen joined together."),
				choice("g9-s2", "Science", "What is at the center of our solar system?", "The Sun", ["Earth", "The Moon", "Jupiter"], "All the planets travel around the Sun."),
				match("g9-s3", "Science", "Match each element to its symbol.", [["Oxygen", "O"], ["Hydrogen", "H"], ["Carbon", "C"]], "Many element symbols use the first letter of the name."),
				choice("g9-e1", "English", "Which word means the same as analyze?", "examine", ["ignore", "erase", "forget"], "To analyze is to examine something closely."),
				choice("g9-e2", "English", "Which sentence is correct?", "They're going home.", ["Their going home.", "There going home.", "Theyre going home."], "They're is short for they are.")
			]
		},
		{
			id: 10,
			title: "Equation Workshop",
			focus: "Algebra, roots, everyday chemistry, and stories",
			color: "#b5651d",
			questions: [
				choice("g10-m1", "Math", "If x + 8 = 20, what is x?", "12", ["10", "18", "28"], "Subtract eight from both sides."),
				fill("g10-m2", "Math", "What positive number times itself makes 81?", ["9", "nine"], "numeric", "Nine times nine is 81, so 9 is the square root of 81."),
				choice("g10-m3", "Math", "What is the slope of the line y = 3x + 2?", "3", ["2", "5", "6"], "In y = mx + b, the slope is the number with x."),
				choice("g10-s1", "Science", "Which one is an acid?", "Lemon juice", ["Soap", "Baking soda", "Pure water"], "Acids such as lemon juice taste sour."),
				choice("g10-s2", "Science", "What do we call NaCl at the dinner table?", "Salt", ["Sugar", "Pepper", "Vinegar"], "NaCl is sodium chloride, or table salt."),
				match("g10-s3", "Science", "Match each organ to its job.", [["Heart", "pumps blood"], ["Lungs", "take in oxygen"], ["Stomach", "helps digest food"]], "Each organ has its own job."),
				choice("g10-e1", "English", "What do we call the main character in a story?", "Protagonist", ["Publisher", "Paragraph", "Prologue"], "The protagonist is the character the story follows."),
				choice("g10-e2", "English", "Yesterday, she ____ her homework before dinner.", "finished", ["finish", "finishing", "finishes"], "Yesterday tells us to use the past tense.")
			]
		},
		{
			id: 11,
			title: "Readiness Check",
			focus: "Functions, chance, speed, and vocabulary",
			color: "#b84fd8",
			questions: [
				fill("g11-m1", "Math", "What is 10% of 250?", ["25", "twenty-five", "twenty five"], "numeric", "Ten percent means one tenth."),
				choice("g11-m2", "Math", "If f(x) = x + 5, what is f(2)?", "7", ["3", "10", "25"], "Put 2 in place of x, then add 5."),
				choice("g11-m3", "Math", "You flip a fair coin. What is the chance of heads?", "1/2", ["1/4", "1/3", "2/3"], "There are two equal outcomes, and one is heads."),
				choice("g11-s1", "Science", "Speed is distance divided by ____.", "time", ["mass", "force", "energy"], "That is why we measure speed in km per hour."),
				choice("g11-s2", "Science", "Which part of a cell is its control center?", "Nucleus", ["Cell wall", "Membrane", "Vacuole"], "The nucleus holds the instructions for the cell."),
				match("g11-s3", "Science", "Match each body system to its job.", [["Circulatory", "moves blood"], ["Respiratory", "helps you breathe"], ["Skeletal", "supports your body"]], "The systems work together to keep you healthy."),
				choice("g11-e1", "English", "What does beneficial mean?", "helpful", ["harmful", "noisy", "rare"], "Something beneficial does you good."),
				choice("g11-e2", "English", "What is the goal of a persuasive essay?", "To convince the reader", ["To list ingredients", "To tell a joke", "To draw a map"], "Persuasive writing tries to change someone's mind.")
			]
		},
		{
			id: 12,
			title: "OSSD Launch",
			focus: "Powers, sequences, DNA, and figures of speech",
			color: "#e23d3d",
			questions: [
				choice("g12-m1", "Math", "What is 2 to the power of 3?", "8", ["5", "6", "9"], "2 x 2 x 2 equals 8."),
				fill("g12-m2", "Math", "If 3x - 3 = 9, what is x?", ["4", "four", "x = 4", "x=4"], "numeric", "Add three to get 3x = 12, then divide by three."),
				choice("g12-m3", "Math", "What comes next? 3, 6, 12, 24, ...", "48", ["27", "30", "36"], "Each number is double the one before."),
				choice("g12-s1", "Science", "Which gas do plants give off during photosynthesis?", "Oxygen", ["Helium", "Nitrogen", "Carbon dioxide"], "Plants take in carbon dioxide and give off oxygen."),
				choice("g12-s2", "Science", "Which molecule carries your genetic information?", "DNA", ["Water", "Salt", "Glucose"], "DNA holds the instructions for your body."),
				match("g12-s3", "Science", "Match each scientist to their famous work.", [["Isaac Newton", "laws of motion"], ["Albert Einstein", "theory of relativity"], ["Marie Curie", "radioactivity"]], "Their discoveries shaped modern science."),
				choice("g12-e1", "English", "What does evaluate mean?", "assess", ["ignore", "confuse", "announce"], "To evaluate is to judge how good something is."),
				choice("g12-e2", "English", "\"As brave as a lion\" is an example of a ____.", "simile", ["rhyme", "question", "fact"], "A simile compares things using like or as.")
			]
		}
	];
})();
