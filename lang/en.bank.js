/* English content bank: the same sets as engine/bank.js (same set ids and vocab keys), in English.
   Vocabulary is translated. Arabic-only topics (dots, joining letters, taa, sun/moon lam, dual, Arabic plurals)
   are replaced by English topics of the same kind, so every world of the campaign has real English content.
   Used only when the English language is on. Words: comma-separated. */
AFAL.bank.useLang('en', {
  ui: {
    startsWith: 'Starts with {l}', startsWithWhy: '“{w}” starts with {l}', otherLetter: 'another letter',
    letters: '{n} letters', lettersWhy: '“{w}” has {n} letters', otherCount: 'another number'
  },
  vocab: {
    animals: ['Animals', 'lion, tiger, elephant, giraffe, horse, camel, cat, dog, rabbit, bear, wolf, fox, deer, monkey, cow, sheep, goat, donkey, zebra, kangaroo, squirrel, hippo, rhino, panda, leopard, mouse, pig, cheetah, gorilla, koala'],
    birds: ['Birds', 'sparrow, pigeon, eagle, falcon, parrot, owl, duck, chicken, ostrich, peacock, crow, penguin, hoopoe, swan, flamingo, pelican, goose, turkey, robin, seagull, woodpecker, canary, hawk, stork, heron'],
    sea: ['Sea creatures', 'fish, whale, dolphin, octopus, shark, crab, starfish, jellyfish, seal, turtle, lobster, shrimp, squid, seahorse, coral, oyster, sardine, tuna, eel, walrus, clam, stingray'],
    insects: ['Insects', 'ant, bee, butterfly, fly, mosquito, locust, beetle, cricket, ladybug, dragonfly, grasshopper, moth, wasp, termite, flea, cockroach, firefly, hornet, mantis, louse'],
    fruits: ['Fruits', 'apple, banana, orange, grapes, strawberry, mango, watermelon, pomegranate, peach, pear, cherry, apricot, fig, kiwi, pineapple, lemon, plum, melon, guava, dates, coconut, papaya, raspberry, blueberry'],
    veg: ['Vegetables', 'carrot, potato, cucumber, onion, garlic, lettuce, zucchini, eggplant, pepper, spinach, peas, cabbage, tomato, broccoli, cauliflower, celery, radish, beans, corn, okra, beetroot, turnip, leek, pumpkin'],
    colors: ['Colors', 'red, blue, green, yellow, black, white, purple, pink, gray, brown, gold, silver, navy, beige, turquoise, maroon, violet, cream, olive, teal, crimson, ivory'],
    jobs: ['Jobs', 'doctor, teacher, engineer, pilot, baker, carpenter, police officer, nurse, farmer, cook, painter, driver, firefighter, tailor, dentist, pharmacist, lawyer, journalist, barber, mechanic, plumber, astronaut, vet, judge, scientist, librarian'],
    transport: ['Transport', 'car, bus, train, plane, ship, bicycle, boat, truck, metro, motorcycle, helicopter, rocket, taxi, tram, ambulance, submarine, scooter, van, ferry, jet, tractor, yacht'],
    body: ['Body parts', 'head, hand, foot, eye, ear, nose, mouth, heart, lung, shoulder, knee, finger, tongue, tooth, neck, back, elbow, leg, arm, chin, cheek, forehead, lip, wrist, ankle, stomach'],
    clothes: ['Clothes', 'shirt, trousers, dress, coat, shoes, sock, hat, scarf, glove, cloak, jacket, skirt, pajamas, belt, tie, sweater, boots, sandals, cap, shorts, vest, raincoat, uniform'],
    furniture: ['Furniture', 'bed, chair, table, wardrobe, sofa, desk, shelf, mirror, carpet, curtain, lamp, armchair, bookcase, drawer, cushion, stool, bench, cupboard, mattress, rug'],
    sports: ['Sports', 'football, swimming, tennis, running, basketball, boxing, horse riding, volleyball, cycling, karate, skiing, rowing, gymnastics, handball, wrestling, fencing, golf, archery, surfing, judo, chess, badminton'],
    school: ['School supplies', 'pen, pencil, eraser, ruler, notebook, schoolbag, sharpener, book, board, chalk, scissors, glue, compass, pencil case, crayon, marker, stapler, folder, calculator, dictionary, paper, map'],
    kitchen: ['Kitchen tools', 'spoon, fork, knife, plate, cup, pot, frying pan, kettle, ladle, oven, fridge, blender, sieve, tray, bowl, teapot, grater, whisk, rolling pin, toaster, jug'],
    drinks: ['Drinks', 'water, milk, juice, tea, coffee, hibiscus, cocoa, lemonade, smoothie, soda, hot chocolate, yogurt drink, mint tea, iced tea, milkshake, broth, sahlab, tamarind'],
    shapes: ['Shapes', 'square, triangle, circle, rectangle, rhombus, pentagon, hexagon, trapezoid, oval, star, cube, sphere, cylinder, cone, pyramid, octagon, heart shape, crescent, arrow, diamond'],
    music: ['Musical instruments', 'oud, flute, drum, violin, piano, qanun, guitar, tambourine, rebab, trumpet, cello, harp, saxophone, accordion, xylophone, clarinet, trombone, organ, ukulele, harmonica'],
    places: ['Places', 'school, hospital, market, mosque, park, airport, library, stadium, restaurant, pharmacy, bank, museum, zoo, bakery, post office, cinema, beach, hotel, factory, station, farm, police station, supermarket'],
    weather: ['Weather', 'rain, snow, wind, clouds, lightning, thunder, fog, storm, rainbow, dew, frost, hail, heatwave, drizzle, sunshine, tornado, sandstorm, breeze, humidity, flood']
  },
  sets: {
    'vocab': { title: 'Sort the words' },
    'first-letter': { title: 'First letter' },
    'letter-count': { title: 'How many letters?' },
    'dots': { title: 'Vowel or consonant', groups: [
      { key: 'v', label: 'Vowels', items: 'A, E, I, O, U, a, e, i, o, u' },
      { key: 'c', label: 'Consonants', items: 'B, C, D, F, G, H, J, K, L, M, N, P, R, S, T, V, W, Z, b, d, f, g, k, m, p, t' }
    ]},
    'connect': { title: 'Capital or small letter', groups: [
      { key: 'up', label: 'Capital letters', items: 'A, B, D, E, F, G, H, M, N, Q, R, T, Y' },
      { key: 'low', label: 'Small letters', items: 'a, b, d, e, f, g, h, m, n, q, r, t, y' }
    ]},
    'taa': { title: 'Long or short vowel', groups: [
      { key: 'long', label: 'Long vowel (silent e)', hint: 'the e at the end is silent', items: 'cake, bike, home, cute, lake, kite, rope, tube, game, ride, note, plane, time, bone, mule, gate' },
      { key: 'short', label: 'Short vowel', items: 'cat, bit, hop, cut, map, pin, dog, sun, bag, sit, pot, bus, hat, fin, top, cup' }
    ]},
    'pos': { title: 'Noun, verb or preposition', groups: [
      { key: 'noun', label: 'Noun', items: 'book, boy, tree, city, moon, door, sky, student, house, river, mountain, teacher, flower, road' },
      { key: 'verb', label: 'Verb', items: 'write, play, go, drink, read, sleep, listen, run, draw, learn, swim, open, help, jump' },
      { key: 'particle', label: 'Preposition', items: 'in, on, at, from, to, under, over, with, about, between, behind, near' }
    ]},
    'tense': { title: 'Past, present or command', groups: [
      { key: 'past', label: 'Past', items: 'wrote, went, ate, played, understood, sat, drew, drank, travelled, slept, heard, opened' },
      { key: 'present', label: 'Present', items: 'writes, goes, eats, plays, understands, sits, draws, drinks, travels, sleeps, hears, opens' },
      { key: 'imperative', label: 'Command', items: 'Write!, Go!, Eat!, Play!, Sit down!, Draw!, Drink!, Listen!, Open the door!, Read!, Come here!, Stand up!' }
    ]},
    'gender': { title: 'Male or female', groups: [
      { key: 'm', label: 'Male', items: 'boy, man, king, father, brother, uncle, prince, son, grandfather, husband, rooster, bull, nephew, gentleman' },
      { key: 'f', label: 'Female', items: 'girl, woman, queen, mother, sister, aunt, princess, daughter, grandmother, wife, hen, cow, niece, lady' }
    ]},
    'number': { title: 'One or many', groups: [
      { key: 'sg', label: 'Singular', items: 'book, pen, student, tree, house, star, child, car, teacher, rose, mouse, foot' },
      { key: 'pl', label: 'Plural', items: 'books, pens, students, trees, houses, stars, children, cars, teachers, roses, mice, feet' }
    ]},
    'plural-type': { title: 'Kinds of plural', groups: [
      { key: 'ms', label: 'Plural with -s', items: 'cats, dogs, books, trees, cars, birds, pens, apples, girls, chairs, flowers, doors' },
      { key: 'fs', label: 'Plural with -es', items: 'boxes, buses, dishes, watches, foxes, glasses, wishes, benches, brushes, classes, beaches, peaches' },
      { key: 'br', label: 'Irregular plural', items: 'children, men, women, mice, feet, teeth, geese, people, oxen, wolves, knives, leaves' }
    ]},
    'sun-moon': { title: 'Day or night', groups: [
      { key: 'sun', label: 'Day', hint: 'we see it in the daytime', items: 'sun, sunrise, noon, breakfast, lunch, rooster, sunglasses, sunshine, morning, school bell, rainbow, sunflower' },
      { key: 'moon', label: 'Night', hint: 'we see it at night', items: 'moon, stars, owl, bat, dinner, pajamas, midnight, lantern, dream, firefly, bedtime story, nightingale' }
    ]},
    'pronouns': { title: 'Pronouns', groups: [
      { key: 'speaker', label: 'First person', items: 'I, we, me, us, my, our' },
      { key: 'addressee', label: 'Second person', items: 'you, your, yours, yourself, yourselves' },
      { key: 'absent', label: 'Third person', items: 'he, she, it, they, him, her, them, his, their' }
    ]},
    'tools': { title: 'Prepositions, question words and negatives', groups: [
      { key: 'jar', label: 'Preposition', items: 'in, on, at, from, to, under, into, onto' },
      { key: 'q', label: 'Question word', items: 'who, what, where, when, why, how, which, whose' },
      { key: 'neg', label: 'Negative', items: 'not, no, never, nobody, nothing, none, nowhere, neither' }
    ]}
  }
});
