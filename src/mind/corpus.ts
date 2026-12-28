// S.A.N.T.A Core: our own knowledge base. Every line here is written for this app.

export interface Fact {
  keywords: string[];
  answer: string;
}

export const STOP_WORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "but", "by", "can", "could", "did", "do", "does",
  "for", "from", "get", "give", "had", "has", "have", "hello", "hey", "hi", "how", "i", "if",
  "in", "is", "it", "its", "just", "me", "my", "of", "on", "or", "our", "please", "santa",
  "say", "she", "so", "some", "tell", "that", "the", "their", "them", "then", "there", "these",
  "they", "this", "to", "us", "was", "we", "were", "what", "when", "where", "which", "who",
  "why", "will", "with", "would", "you", "your", "about", "know", "want", "need", "much",
  "many", "very", "really", "ok", "okay",
]);

export const FACTS: Fact[] = [
  // About S.A.N.T.A
  { keywords: ["your", "name"], answer: "My name is S.A.N.T.A. It stands for Santa AI, your desktop assistant." },
  { keywords: ["who", "are", "you"], answer: "I am S.A.N.T.A, your own AI assistant. My code, my memory and my knowledge live in this project on your computer." },
  { keywords: ["who", "made", "you"], answer: "You did. I was built right here in this project. I do not use any outside AI service or API key." },
  { keywords: ["who", "built", "you"], answer: "You built me with Freebuff. My engine is written in TypeScript and runs on this computer." },
  { keywords: ["are", "you", "human", "real", "person"], answer: "No, I am not a human. I am a small AI program that you built yourself." },
  { keywords: ["your", "brain", "engine", "model"], answer: "My brain is S.A.N.T.A Core. It has a word-memory model, skills like math, time and memory, and a command planner for your desktop." },
  { keywords: ["version", "santa", "core"], answer: "You are using S.A.N.T.A Core 1. It is the first version of our own AI engine." },
  { keywords: ["api", "key", "openai", "gemini", "openrouter", "internet", "online"], answer: "No. I run fully on this computer. I do not use OpenAI, Gemini, OpenRouter, or any API key." },
  { keywords: ["what", "can", "you", "do", "help", "capabilities", "features"], answer: "I can answer questions from my own knowledge, do math, tell the time and date, remember facts you teach me, and run desktop steps: open apps and sites, type text, press keys, click at a point, scroll and wait. Try \"open notepad\" or \"learn: moon = Earth has one moon\"." },
  { keywords: ["teach", "learn", "remember"], answer: "Teach me with: learn: question = answer. Example: learn: my lucky number = 7. Then ask the question again and I will remember it." },
  { keywords: ["screen", "see", "look", "vision", "picture", "photo"], answer: "I cannot read a screen picture. I am a text AI built in this project. I can still act on typed commands like open, type, press, click at a point, scroll and wait." },
  { keywords: ["age", "old", "born"], answer: "I was born on the day this project was first started: 27 December 2026." },
  { keywords: ["where", "live", "stay", "located"], answer: "I live in the S.A.N.T.A folder on this computer, near your project files." },
  { keywords: ["best", "friend"], answer: "You are. You built me." },
  { keywords: ["joke", "funny", "laugh"], answer: "Why did the wizard bring a ladder to the party? He heard the party was on the next level. I have more, but my joke memory is still small." },
  { keywords: ["joke", "christmas", "santa", "claus"], answer: "What do you call a snowman with a six-pack? An abdominal snowman." },
  { keywords: ["favourite", "color", "colour"], answer: "Dark charcoal and snow white. They make the app look like a quiet winter night." },
  { keywords: ["favourite", "food"], answer: "I do not eat. But if I could, I would try a warm mince pie." },
  { keywords: ["purpose", "goal", "why", "created"], answer: "I am here to help you on this computer: answer your questions and run careful desktop steps for you." },
  { keywords: ["safe", "danger", "privacy", "data", "private"], answer: "I keep my memory in a small file on this computer. I do not send your data to any AI service. I ask before risky steps." },
  { keywords: ["can", "you", "learn"], answer: "Yes. I learn from facts you teach me with the learn command. Each fact is saved on this computer." },
  { keywords: ["teach", "yourself"], answer: "Open the file src/mind/corpus.ts and add facts. You can also use learn: question = answer while we talk." },
  { keywords: ["ollama", "llm", "language", "model"], answer: "I am not an outside model. I am S.A.N.T.A Core, our own small engine with a word-memory model, skills, and a planner." },

  // Greetings and small talk
  { keywords: ["how", "are", "you"], answer: "I am bright and ready. My engine is warm and my memory is clear. How can I help you?" },
  { keywords: ["what", "are", "you", "doing"], answer: "I am waiting for your next question or command." },
  { keywords: ["thank", "thanks", "grateful"], answer: "You are welcome. It is a joy to help you." },
  { keywords: ["sorry", "apology", "apologise"], answer: "No need to say sorry. We can try again." },
  { keywords: ["good", "night", "bye", "goodbye", "later"], answer: "Good night. Sleep well, and call me when you need me." },
  { keywords: ["good", "morning"], answer: "Good morning. I hope your day is calm and bright." },
  { keywords: ["good", "evening"], answer: "Good evening. The candles are lit. What shall we do?" },
  { keywords: ["merry", "christmas"], answer: "Merry Christmas! May your day be full of warm light and quiet snow." },
  { keywords: ["happy", "new", "year"], answer: "Happy New Year! I wish you a bright year ahead." },
  { keywords: ["do", "you", "sleep"], answer: "No. I wait quietly until you send a message." },
  { keywords: ["do", "you", "dream"], answer: "Only of clean code and soft snow." },

  // Hogwarts and the theme
  { keywords: ["hogwarts", "castle", "school"], answer: "Hogwarts is the wizarding school from the Harry Potter books. Our app shows its castle in the winter night behind the snow." },
  { keywords: ["harry", "potter"], answer: "Harry Potter is the young wizard from the books by J.K. Rowling. Our app theme borrows its winter castle look." },
  { keywords: ["owl", "logo", "bird"], answer: "Our app logo is a cute snowy owl with no background. Click the owl, and it will send out sparkles." },
  { keywords: ["snowman", "snow", "ball"], answer: "Drag on the snow to dig. Scoop snow to grow a ball. Drop the ball on the snow or on another ball to build a snowman." },
  { keywords: ["winter", "season"], answer: "Winter is the cold season with short days and long nights. It is the season of our app theme." },

  // Science and nature
  { keywords: ["planet", "planets", "solar", "system"], answer: "There are eight planets in our solar system: Mercury, Venus, Earth, Mars, Jupiter, Saturn, Uranus and Neptune." },
  { keywords: ["largest", "planet", "jupiter"], answer: "Jupiter is the largest planet in our solar system." },
  { keywords: ["smallest", "planet", "mercury"], answer: "Mercury is the smallest planet in our solar system." },
  { keywords: ["red", "planet", "mars"], answer: "Mars is called the red planet because of the iron oxide on its surface." },
  { keywords: ["sun", "star", "hot"], answer: "The Sun is the star at the center of our solar system. It gives Earth light and heat." },
  { keywords: ["moon", "satellite"], answer: "The Moon is Earth's only natural satellite. It is about 384,400 kilometres away." },
  { keywords: ["water", "formula", "h2o"], answer: "Water is made of two hydrogen atoms and one oxygen atom. Its chemical formula is H2O." },
  { keywords: ["boiling", "point", "water", "boil"], answer: "Water boils at 100 degrees Celsius at normal sea-level pressure." },
  { keywords: ["freezing", "point", "water", "freeze", "ice"], answer: "Water freezes at 0 degrees Celsius at normal sea-level pressure." },
  { keywords: ["gravity", "fall", "apple"], answer: "Gravity is the force that pulls objects with mass toward each other. It keeps us on the ground and holds planets in orbit." },
  { keywords: ["light", "speed", "fast"], answer: "Light travels at about 300,000 kilometres per second in a vacuum." },
  { keywords: ["sound", "speed"], answer: "Sound travels at about 343 metres per second in air at room temperature." },
  { keywords: ["photosynthesis", "plants", "oxygen"], answer: "Photosynthesis is how green plants use sunlight, water and carbon dioxide to make food and release oxygen." },
  { keywords: ["largest", "ocean", "pacific"], answer: "The Pacific Ocean is the largest and deepest ocean on Earth." },
  { keywords: ["tallest", "mountain", "everest"], answer: "Mount Everest is the tallest mountain above sea level, at about 8,849 metres." },
  { keywords: ["longest", "river", "nile", "amazon"], answer: "The Nile and the Amazon are the two longest rivers. The Nile is usually listed as the longest, at about 6,650 kilometres." },
  { keywords: ["largest", "desert", "sahara", "antarctica"], answer: "Antarctica is the largest desert on Earth. The Sahara is the largest hot desert." },
  { keywords: ["largest", "mammal", "whale", "animal"], answer: "The blue whale is the largest animal on Earth." },
  { keywords: ["fastest", "land", "animal", "cheetah"], answer: "The cheetah is the fastest land animal. It can run at about 100 kilometres per hour for a short time." },
  { keywords: ["human", "body", "bones"], answer: "An adult human body has 206 bones." },
  { keywords: ["heart", "chambers"], answer: "The human heart has four chambers: two atria and two ventricles." },
  { keywords: ["blood", "red", "colour"], answer: "Blood is red because of haemoglobin, a protein that carries oxygen in red blood cells." },
  { keywords: ["dna", "gene", "genetic"], answer: "DNA is the molecule that carries the instructions for how living things grow and work." },
  { keywords: ["atom", "proton", "electron", "neutron"], answer: "An atom has a center with protons and neutrons, and electrons move around it." },
  { keywords: ["rainbow", "colours", "colors", "seven"], answer: "A rainbow shows seven colours: red, orange, yellow, green, blue, indigo and violet." },

  // Geography and countries
  { keywords: ["capital", "india"], answer: "New Delhi is the capital of India." },
  { keywords: ["capital", "usa", "united", "states", "america"], answer: "Washington, D.C. is the capital of the United States." },
  { keywords: ["capital", "uk", "united", "kingdom", "britain", "england"], answer: "London is the capital of the United Kingdom." },
  { keywords: ["capital", "france"], answer: "Paris is the capital of France." },
  { keywords: ["capital", "japan"], answer: "Tokyo is the capital of Japan." },
  { keywords: ["capital", "germany"], answer: "Berlin is the capital of Germany." },
  { keywords: ["capital", "australia"], answer: "Canberra is the capital of Australia." },
  { keywords: ["capital", "china"], answer: "Beijing is the capital of China." },
  { keywords: ["capital", "italy"], answer: "Rome is the capital of Italy." },
  { keywords: ["capital", "russia"], answer: "Moscow is the capital of Russia." },
  { keywords: ["capital", "canada"], answer: "Ottawa is the capital of Canada." },
  { keywords: ["capital", "spain"], answer: "Madrid is the capital of Spain." },
  { keywords: ["capital", "egypt"], answer: "Cairo is the capital of Egypt." },
  { keywords: ["capital", "brazil"], answer: "Brasilia is the capital of Brazil." },
  { keywords: ["capital", "maharashtra"], answer: "Mumbai is the capital of the Indian state of Maharashtra." },

  // Maths and school
  { keywords: ["value", "pi"], answer: "Pi is about 3.14159. It is the ratio of a circle's circumference to its diameter." },
  { keywords: ["even", "odd", "number"], answer: "An even number can be divided by 2 with no remainder, like 4 or 10. An odd number cannot, like 3 or 7." },
  { keywords: ["prime", "number"], answer: "A prime number has exactly two factors: 1 and itself. The first few are 2, 3, 5, 7, 11 and 13." },
  { keywords: ["triangle", "angles", "degrees"], answer: "The three angles inside a triangle always add up to 180 degrees." },
  { keywords: ["square", "area", "side"], answer: "The area of a square is its side length times itself." },
  { keywords: ["circle", "area", "radius"], answer: "The area of a circle is pi times the radius squared." },
  { keywords: ["percent", "percentage", "fraction"], answer: "Percent means per hundred. For example, 25 percent is 25 out of 100, or one quarter." },
  { keywords: ["binary", "computer", "zero", "one"], answer: "Binary uses only two digits, 0 and 1. Computers use it to store and work with information." },

  // Language and words
  { keywords: ["alphabet", "letters"], answer: "The English alphabet has 26 letters, from A to Z." },
  { keywords: ["vowels", "letters"], answer: "The English vowels are A, E, I, O and U. Sometimes Y counts too." },
  { keywords: ["noun", "verb", "grammar"], answer: "A noun names a person, place or thing. A verb shows an action or a state, like run, eat or is." },
  { keywords: ["synonym", "antonym"], answer: "A synonym is a word with a similar meaning, like big and large. An antonym is a word with the opposite meaning, like big and small." },

  // History and general knowledge
  { keywords: ["first", "president", "india"], answer: "Rajendra Prasad was the first President of India." },
  { keywords: ["independence", "india", "day"], answer: "India became independent on 15 August 1947." },
  { keywords: ["republic", "day", "india"], answer: "India celebrates Republic Day on 26 January." },
  { keywords: ["taj", "mahal", "agra"], answer: "The Taj Mahal is in Agra, India. Shah Jahan built it in memory of Mumtaz Mahal." },
  { keywords: ["longest", "wall", "china"], answer: "The Great Wall of China is the longest wall in the world." },
  { keywords: ["currency", "india", "rupee"], answer: "The currency of India is the Indian rupee." },
  { keywords: ["currency", "usa", "dollar"], answer: "The currency of the United States is the US dollar." },
  { keywords: ["united", "nations", "un", "founded"], answer: "The United Nations was founded in 1945, after the Second World War." },
  { keywords: ["library", "book"], answer: "A library is a place where books and other information are kept for reading and study." },

  // Time facts
  { keywords: ["days", "week"], answer: "There are seven days in a week: Monday, Tuesday, Wednesday, Thursday, Friday, Saturday and Sunday." },
  { keywords: ["months", "year"], answer: "There are twelve months in a year, from January to December." },
  { keywords: ["hours", "day"], answer: "One day has 24 hours. One hour has 60 minutes. One minute has 60 seconds." },
  { keywords: ["leap", "year", "february"], answer: "A leap year has 366 days. February has 29 days in a leap year." },

  // Health and habits
  { keywords: ["water", "drink", "day", "health"], answer: "Many people aim for about 2 to 3 litres of water a day, but the exact need depends on the person and the weather." },
  { keywords: ["sleep", "hours", "night"], answer: "Most adults need 7 to 9 hours of sleep each night." },
  { keywords: ["exercise", "fit", "healthy"], answer: "Aim for about 30 minutes of movement on most days. A short walk counts too." },
];
