/* Fifty vegetarian café recipes recovered from the reviewed Excel catalog.
 * All authored English recipe identities, measures and steps are preserved.
 * Offline Hindi translations live in cafe-recipes-hindi.js.
 */
const CAFE_RECIPES = [
  {
    "name": "Tandoori Paneer Pesto Sandwich",
    "region": "Everyday",
    "course": "Snack",
    "prep": 15,
    "cook": 9,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "bread",
      "paneer",
      "curd",
      "redchillipowder",
      "tandoorimasala",
      "basil",
      "garlic",
      "oil",
      "cheese",
      "butter"
    ],
    "amounts": {
      "en": [
        "2 slices bread",
        "100 g paneer",
        "3 tbsp plain curd",
        "\u00bd tsp red chilli powder",
        "\u00bd tsp tandoori masala",
        "6 fresh basil leaves",
        "2 cloves garlic",
        "1 tbsp cooking oil",
        "40 g cheese",
        "1 tbsp butter"
      ]
    },
    "steps": {
      "en": [
        "Mix curd, chilli, tandoori masala and minced garlic; coat paneer cubes and rest 10 minutes.",
        "Sear paneer in a hot pan for 3 minutes until lightly charred; keep the centre tender.",
        "Crush basil with oil and salt to make a rough pesto, then spread it over both bread slices.",
        "Fill with paneer and cheese; butter the outside and toast 2\u20133 minutes per side until crisp and melted."
      ]
    },
    "photo": "tandoori-paneer-pesto-sandwich.webp",
    "appliances": [
      "T"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "snack",
      "Everyday"
    ]
  },
  {
    "name": "Bombay Beetroot Cheese Toastie",
    "region": "Everyday",
    "course": "Snack",
    "prep": 12,
    "cook": 7,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "bread",
      "beetroot",
      "potato",
      "cheese",
      "butter",
      "coriander",
      "mint"
    ],
    "amounts": {
      "en": [
        "2 slices bread",
        "\u00bd small beetroot",
        "2 medium potatoes",
        "40 g cheese",
        "1 tbsp butter",
        "1 tbsp coriander leaves",
        "1 tbsp fresh mint leaves"
      ]
    },
    "steps": {
      "en": [
        "Boil the potato until tender, cool, peel and slice thinly.",
        "Steam or roast beetroot until just tender, then slice and pat dry to protect the bread.",
        "Crush mint and coriander with a little water; spread this chutney on the bread and layer potato, beetroot and cheese.",
        "Butter the outer bread and grill over medium heat 3\u20134 minutes per side until the cheese melts."
      ]
    },
    "photo": "bombay-beetroot-cheese-toastie.webp",
    "appliances": [
      "T"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "snack",
      "Everyday"
    ]
  },
  {
    "name": "Chilli Garlic Mushroom Melt",
    "region": "Everyday",
    "course": "Snack",
    "prep": 12,
    "cook": 8,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "bread",
      "mushroom",
      "garlic",
      "gchilli",
      "cheese",
      "butter"
    ],
    "amounts": {
      "en": [
        "2 slices bread",
        "100 g fresh mushrooms",
        "2 cloves garlic",
        "1 green chilli",
        "40 g cheese",
        "1 tbsp butter"
      ]
    },
    "steps": {
      "en": [
        "Wipe mushrooms clean and slice them; mince garlic and green chilli.",
        "Melt half the butter in a hot pan and saut\u00e9 mushrooms until their moisture evaporates, about 5 minutes.",
        "Add garlic and chilli for the final minute, then season with salt and cool slightly.",
        "Pile filling and cheese on bread; grill with remaining butter 2\u20133 minutes per side until crisp."
      ]
    },
    "photo": "chilli-garlic-mushroom-melt.webp",
    "appliances": [
      "T"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "snack",
      "Everyday"
    ]
  },
  {
    "name": "Spinach Corn Creamy Sandwich",
    "region": "Everyday",
    "course": "Snack",
    "prep": 15,
    "cook": 8,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "bread",
      "spinach",
      "corn",
      "milk",
      "maida",
      "butter",
      "cheese"
    ],
    "amounts": {
      "en": [
        "2 slices bread",
        "\u00bd cup spinach leaves",
        "\u00bd cup sweet corn",
        "\u00bd cup milk",
        "1 cup refined wheat flour",
        "1 tbsp butter",
        "40 g cheese"
      ]
    },
    "steps": {
      "en": [
        "Blanch spinach for one minute, squeeze dry and chop finely; cook sweetcorn until tender.",
        "Melt half the butter, stir in flour and cook for 1 minute without browning.",
        "Whisk in milk gradually and simmer until thick; fold in spinach, corn and grated cheese.",
        "Cool filling to lukewarm, sandwich it between bread, and toast with the remaining butter until golden."
      ]
    },
    "photo": "spinach-corn-creamy-sandwich.webp",
    "appliances": [
      "T"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "snack",
      "Everyday"
    ]
  },
  {
    "name": "Achari Aloo Grilled Sandwich",
    "region": "Everyday",
    "course": "Snack",
    "prep": 15,
    "cook": 8,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "bread",
      "potato",
      "curd",
      "amchur",
      "cumin",
      "turmeric",
      "picklemasala",
      "gchilli",
      "butter"
    ],
    "amounts": {
      "en": [
        "2 slices bread",
        "2 medium potatoes",
        "3 tbsp plain curd",
        "\u00bc tsp dry mango powder",
        "\u00bc tsp cumin seeds",
        "\u00bc tsp turmeric",
        "\u00bd tsp pickle masala",
        "1 green chilli",
        "1 tbsp butter"
      ]
    },
    "steps": {
      "en": [
        "Boil potatoes until fully tender, peel and roughly mash with a fork.",
        "Toast cumin briefly and mix with curd, turmeric, dry mango, pickle masala and minced chilli for a tangy achari coating.",
        "Fold the spiced curd through the potato and spread a thick, even layer between bread slices.",
        "Butter the outsides and grill on medium heat 3\u20134 minutes per side until the middle is hot."
      ]
    },
    "photo": "achari-aloo-grilled-sandwich.webp",
    "appliances": [
      "T"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "snack",
      "Everyday"
    ]
  },
  {
    "name": "Herbed Cucumber Cream Cheese Sandwich",
    "region": "Everyday",
    "course": "Snack",
    "prep": 10,
    "cook": 0,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "bread",
      "cucumber",
      "creamcheese",
      "mint",
      "coriander",
      "lemon"
    ],
    "amounts": {
      "en": [
        "2 slices bread",
        "\u00bd cucumber",
        "3 tbsp cream cheese",
        "1 tbsp fresh mint leaves",
        "1 tbsp coriander leaves",
        "1 lemon"
      ]
    },
    "steps": {
      "en": [
        "Wash cucumber, slice very thinly and pat dry with a clean towel.",
        "Beat cream cheese with finely chopped mint, coriander and a little lemon juice until spreadable.",
        "Spread on both bread slices and arrange cucumber in overlapping layers; add a pinch of salt.",
        "Close and press lightly, trim if desired, and serve immediately or chill for up to 30 minutes."
      ]
    },
    "photo": "herbed-cucumber-cream-cheese-sandwich.webp",
    "appliances": [
      "T"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "snack",
      "Everyday"
    ]
  },
  {
    "name": "Roasted Capsicum Cheese Panini",
    "region": "Everyday",
    "course": "Snack",
    "prep": 12,
    "cook": 10,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "bread",
      "capsicum",
      "cheese",
      "garlic",
      "butter",
      "tomato"
    ],
    "amounts": {
      "en": [
        "2 slices bread",
        "\u00bd capsicum",
        "40 g cheese",
        "2 cloves garlic",
        "1 tbsp butter",
        "1 medium tomato"
      ]
    },
    "steps": {
      "en": [
        "Slice capsicum and roast in a dry hot pan for 5 minutes until charred at the edges.",
        "Rub toast bread lightly with cut garlic, then add thin tomato slices and roasted capsicum.",
        "Scatter grated cheese over the vegetables and close the sandwich.",
        "Press in a grill or weighted pan with butter for 3\u20134 minutes per side until ridged and melted."
      ]
    },
    "photo": "roasted-capsicum-cheese-panini.webp",
    "appliances": [
      "T"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "snack",
      "Everyday"
    ]
  },
  {
    "name": "Spicy Tomato Basil Sandwich",
    "region": "Everyday",
    "course": "Snack",
    "prep": 10,
    "cook": 6,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "bread",
      "tomato",
      "basil",
      "gchilli",
      "cheese",
      "butter"
    ],
    "amounts": {
      "en": [
        "2 slices bread",
        "1 medium tomato",
        "6 fresh basil leaves",
        "1 green chilli",
        "40 g cheese",
        "1 tbsp butter"
      ]
    },
    "steps": {
      "en": [
        "Cut tomatoes into thin slices, blot off excess juice, and chop the green chilli very finely.",
        "Layer basil leaves, tomato and chilli evenly over one bread slice; season lightly.",
        "Add grated cheese and close with the second slice, pressing down gently.",
        "Butter the outside and toast in a covered pan 3 minutes per side until the cheese softens."
      ]
    },
    "photo": "spicy-tomato-basil-sandwich.webp",
    "appliances": [
      "T"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "snack",
      "Everyday"
    ]
  },
  {
    "name": "Tomato Cheese Pesto Panini",
    "region": "Everyday",
    "course": "Snack",
    "prep": 10,
    "cook": 7,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "bread",
      "tomato",
      "cheese",
      "basil",
      "garlic",
      "oil"
    ],
    "amounts": {
      "en": [
        "2 slices bread",
        "1 medium tomato",
        "40 g cheese",
        "6 fresh basil leaves",
        "2 cloves garlic",
        "1 tbsp cooking oil"
      ]
    },
    "steps": {
      "en": [
        "Crush basil and garlic with a pinch of salt and a little oil into a coarse homemade pesto.",
        "Deseed tomato and slice it so the bread stays crisp.",
        "Spread pesto on bread, add tomato and cheese, then close and press lightly.",
        "Toast in a hot ridged pan for 3 minutes per side until crisp with visibly melted cheese."
      ]
    },
    "photo": "tomato-cheese-pesto-panini.webp",
    "appliances": [
      "T"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "snack",
      "Everyday"
    ]
  },
  {
    "name": "BBQ Jackfruit Mini Sliders",
    "region": "Everyday",
    "course": "Snack",
    "prep": 100,
    "cook": 35,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "maida",
      "yeast",
      "rawjackfruit",
      "tomato",
      "garlic",
      "vinegar",
      "sugar",
      "redchillipowder"
    ],
    "amounts": {
      "en": [
        "1 cup refined wheat flour",
        "1 tsp dry yeast",
        "150 g raw jackfruit",
        "1 medium tomato",
        "2 cloves garlic",
        "1 tsp vinegar",
        "2 tbsp sugar",
        "\u00bd tsp red chilli powder"
      ]
    },
    "steps": {
      "en": [
        "Knead flour, yeast, a pinch of sugar and warm water into a soft dough; let it double, then form four small buns and bake at 190\u00b0C for 15 minutes.",
        "Boil cleaned raw jackfruit in salted water for 12\u201315 minutes until tender; drain and shred, keeping all firm pieces intact.",
        "Simmer crushed tomato, garlic, vinegar, sugar and chilli for 5 minutes; stir in jackfruit and cook until thick and sticky.",
        "Split warm buns, spoon in the smoky filling and serve immediately; ensure jackfruit is fully cooked, never raw."
      ]
    },
    "photo": "bbq-jackfruit-mini-sliders.webp",
    "appliances": [
      "T"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "snack",
      "Everyday"
    ]
  },
  {
    "name": "Peri Peri Potato Wedges",
    "region": "Everyday",
    "course": "Side",
    "prep": 12,
    "cook": 30,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "potato",
      "redchillipowder",
      "garlic",
      "lemon",
      "oil"
    ],
    "amounts": {
      "en": [
        "2 medium potatoes",
        "\u00bd tsp red chilli powder",
        "2 cloves garlic",
        "1 lemon",
        "1 tbsp cooking oil"
      ]
    },
    "steps": {
      "en": [
        "Scrub potatoes well and cut into even skin-on wedges about 2 cm thick.",
        "Dry thoroughly, then toss with oil, red chilli powder, finely minced garlic and salt.",
        "Arrange cut-side down on a preheated tray and bake at 220\u00b0C for 25\u201330 minutes, turning halfway.",
        "Squeeze lemon over the crisp wedges and serve at once; avoid overcrowding the tray."
      ]
    },
    "photo": "peri-peri-potato-wedges.webp",
    "appliances": [
      "T"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "side",
      "Everyday"
    ]
  },
  {
    "name": "Herbed Cheese Potato Skins",
    "region": "Everyday",
    "course": "Side",
    "prep": 12,
    "cook": 45,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "potato",
      "cheese",
      "butter",
      "coriander",
      "garlic"
    ],
    "amounts": {
      "en": [
        "2 medium potatoes",
        "40 g cheese",
        "1 tbsp butter",
        "1 tbsp coriander leaves",
        "2 cloves garlic"
      ]
    },
    "steps": {
      "en": [
        "Scrub potatoes, prick with a fork and bake whole at 200\u00b0C for 30 minutes until nearly tender.",
        "Halve lengthwise and scoop out some flesh, leaving a 1 cm wall so the shells hold.",
        "Brush skins with melted butter and chopped garlic; bake cut-side up 8 minutes until firm.",
        "Fill with grated cheese and chopped coriander; bake 5\u20137 minutes until bubbling and lightly browned."
      ]
    },
    "photo": "herbed-cheese-potato-skins.webp",
    "appliances": [
      "T"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "side",
      "Everyday"
    ]
  },
  {
    "name": "Crispy Zucchini Fries",
    "region": "Everyday",
    "course": "Side",
    "prep": 15,
    "cook": 18,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "zucchini",
      "maida",
      "breadcrumbs",
      "curd",
      "redchillipowder",
      "oil"
    ],
    "amounts": {
      "en": [
        "1 small zucchini",
        "1 cup refined wheat flour",
        "\u00bd cup breadcrumbs",
        "3 tbsp plain curd",
        "\u00bd tsp red chilli powder",
        "1 tbsp cooking oil"
      ]
    },
    "steps": {
      "en": [
        "Cut zucchini into equal batons and pat completely dry so coating will adhere.",
        "Whisk flour, curd and a little water into a thick coating; season with chilli and salt.",
        "Dip batons one by one, roll firmly in breadcrumbs and arrange with space on an oiled tray.",
        "Bake at 220\u00b0C for 16\u201318 minutes, turning once, until crisp and browned; eat hot."
      ]
    },
    "photo": "crispy-zucchini-fries.webp",
    "appliances": [
      "T"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "side",
      "Everyday"
    ]
  },
  {
    "name": "Honey Chilli Baby Corn",
    "region": "Everyday",
    "course": "Side",
    "prep": 12,
    "cook": 12,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "babycorn",
      "honey",
      "garlic",
      "gchilli",
      "vinegar",
      "maida",
      "oil"
    ],
    "amounts": {
      "en": [
        "8 baby corn cobs",
        "1 tbsp honey",
        "2 cloves garlic",
        "1 green chilli",
        "1 tsp vinegar",
        "1 cup refined wheat flour",
        "1 tbsp cooking oil"
      ]
    },
    "steps": {
      "en": [
        "Halve baby corn lengthwise and simmer in boiling water for 3 minutes, then drain thoroughly.",
        "Toss with flour and a spoon of water; shallow-fry in hot oil until crisp on all sides.",
        "In another pan warm garlic and green chilli for 30 seconds, then add honey, vinegar and two spoons of water.",
        "Add baby corn and toss rapidly for 1 minute until glossy; serve while the coating stays crisp."
      ]
    },
    "photo": "honey-chilli-baby-corn.webp",
    "appliances": [
      "T"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "side",
      "Everyday"
    ]
  },
  {
    "name": "Lemon Garlic Butter Mushrooms",
    "region": "Everyday",
    "course": "Side",
    "prep": 8,
    "cook": 10,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "mushroom",
      "garlic",
      "butter",
      "lemon",
      "coriander"
    ],
    "amounts": {
      "en": [
        "100 g fresh mushrooms",
        "2 cloves garlic",
        "1 tbsp butter",
        "1 lemon",
        "1 tbsp coriander leaves"
      ]
    },
    "steps": {
      "en": [
        "Clean mushrooms with a damp towel and halve large ones so the pieces cook evenly.",
        "Heat a wide pan until hot, add mushrooms without crowding and sear 4 minutes until moisture evaporates.",
        "Add butter and minced garlic; toss 1\u20132 minutes until fragrant without burning.",
        "Turn off heat, add lemon juice, chopped coriander and salt; serve at once."
      ]
    },
    "photo": "lemon-garlic-butter-mushrooms.webp",
    "appliances": [
      "T"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "side",
      "Everyday"
    ]
  },
  {
    "name": "Cheesy Garlic Breadsticks",
    "region": "Bakery",
    "course": "Side",
    "prep": 80,
    "cook": 20,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "maida",
      "yeast",
      "sugar",
      "garlic",
      "butter",
      "cheese"
    ],
    "amounts": {
      "en": [
        "1 cup refined wheat flour",
        "1 tsp dry yeast",
        "1 tsp sugar",
        "2 cloves garlic",
        "1 tbsp butter",
        "40 g cheese"
      ]
    },
    "steps": {
      "en": [
        "Activate yeast in warm water with a pinch of sugar, then knead into flour with salt until smooth; rest until doubled.",
        "Roll dough into a 1 cm rectangle on a lined tray and let it relax for 10 minutes.",
        "Brush with melted butter and minced garlic, cover evenly with grated cheese and cut into strips.",
        "Bake at 210\u00b0C for 15\u201320 minutes until the base is cooked and cheese browned; separate sticks and serve hot."
      ]
    },
    "photo": "cheesy-garlic-breadsticks.webp",
    "appliances": [
      "T"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "side",
      "Bakery"
    ]
  },
  {
    "name": "Paprika Roasted Chickpeas",
    "region": "Everyday",
    "course": "Side",
    "prep": 10,
    "cook": 30,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "cookedchickpeas",
      "paprika",
      "oil",
      "cumin",
      "lemon"
    ],
    "amounts": {
      "en": [
        "1 cup cooked chickpeas",
        "\u00bd tsp paprika",
        "1 tbsp cooking oil",
        "\u00bc tsp cumin seeds",
        "1 lemon"
      ]
    },
    "steps": {
      "en": [
        "Use fully cooked or canned chickpeas; drain, rinse and towel-dry them very thoroughly.",
        "Toss with oil, paprika, cumin and a little salt; spread in one layer on a baking tray.",
        "Roast at 210\u00b0C for 25\u201330 minutes, shaking twice, until skins are crisp but centres remain tender.",
        "Add lemon zest or a few drops of juice just before eating; they soften if stored covered."
      ]
    },
    "photo": "paprika-roasted-chickpeas.webp",
    "appliances": [
      "T"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "side",
      "Everyday"
    ]
  },
  {
    "name": "Crunchy Cabbage Coleslaw Cups",
    "region": "Everyday",
    "course": "Side",
    "prep": 15,
    "cook": 10,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "cabbage",
      "carrot",
      "curd",
      "lemon",
      "honey",
      "bread",
      "oil"
    ],
    "amounts": {
      "en": [
        "1 cup shredded cabbage",
        "1 small carrot",
        "3 tbsp plain curd",
        "1 lemon",
        "1 tbsp honey",
        "2 slices bread",
        "1 tbsp cooking oil"
      ]
    },
    "steps": {
      "en": [
        "Trim bread crusts, press slices into lightly oiled muffin cups and bake at 180\u00b0C for 8\u201310 minutes until crisp; cool completely.",
        "Wash cabbage and carrot, shred finely and drain away excess water.",
        "Whisk thick chilled curd with lemon, honey and salt; toss with the vegetables just before serving.",
        "Spoon the slaw into cooled crisp bread cups and serve immediately so the shells do not soften."
      ]
    },
    "photo": "crunchy-cabbage-coleslaw-cups.webp",
    "appliances": [
      "T"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "side",
      "Everyday"
    ]
  },
  {
    "name": "Cheesy Stuffed Chilli Poppers",
    "region": "Everyday",
    "course": "Snack",
    "prep": 20,
    "cook": 16,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "bigchilli",
      "cheese",
      "curd",
      "maida",
      "breadcrumbs",
      "oil"
    ],
    "amounts": {
      "en": [
        "4 large mild green chillies",
        "40 g cheese",
        "3 tbsp plain curd",
        "1 cup refined wheat flour",
        "\u00bd cup breadcrumbs",
        "1 tbsp cooking oil"
      ]
    },
    "steps": {
      "en": [
        "Use large mild green chillies; slit lengthwise, remove seeds with gloves and keep the stems attached.",
        "Mix grated cheese and thick curd, then stuff the hollow chillies without overfilling.",
        "Dip each in a thick flour-and-water batter, coat evenly with breadcrumbs and lightly brush with oil.",
        "Bake at 210\u00b0C for 14\u201316 minutes until the filling is piping hot and the crumb coating is golden."
      ]
    },
    "photo": "cheesy-stuffed-chilli-poppers.webp",
    "appliances": [
      "T"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "snack",
      "Everyday"
    ]
  },
  {
    "name": "Masala Macaroni Cheese Bites",
    "region": "Everyday",
    "course": "Snack",
    "prep": 35,
    "cook": 20,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "pasta",
      "cheese",
      "milk",
      "maida",
      "butter",
      "breadcrumbs",
      "redchillipowder"
    ],
    "amounts": {
      "en": [
        "\u00bd cup dry pasta (macaroni shape)",
        "40 g cheese",
        "\u00bd cup milk",
        "1 cup refined wheat flour",
        "1 tbsp butter",
        "\u00bd cup breadcrumbs",
        "\u00bd tsp red chilli powder"
      ]
    },
    "steps": {
      "en": [
        "Boil macaroni in salted water until just tender, drain well and chop roughly.",
        "Make a thick white sauce by cooking flour in butter for a minute, whisking in milk and melting cheese with chilli.",
        "Fold in macaroni, cool, refrigerate 30 minutes until firm and shape into small bites.",
        "Press into breadcrumbs and bake at 210\u00b0C for 18\u201320 minutes, turning once, until crisp and hot through."
      ]
    },
    "photo": "masala-macaroni-cheese-bites.webp",
    "appliances": [
      "T"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "snack",
      "Everyday"
    ]
  },
  {
    "name": "Baked Paneer Popcorn",
    "region": "Everyday",
    "course": "Snack",
    "prep": 15,
    "cook": 18,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "paneer",
      "curd",
      "redchillipowder",
      "maida",
      "breadcrumbs",
      "oil"
    ],
    "amounts": {
      "en": [
        "100 g paneer",
        "3 tbsp plain curd",
        "\u00bd tsp red chilli powder",
        "1 cup refined wheat flour",
        "\u00bd cup breadcrumbs",
        "1 tbsp cooking oil"
      ]
    },
    "steps": {
      "en": [
        "Pat paneer dry and cut into equal 2 cm cubes so they bake evenly.",
        "Whisk curd, chilli, flour and salt into a thick coating that clings to each cube.",
        "Coat paneer, roll individually in breadcrumbs and arrange apart on a lightly oiled tray.",
        "Bake at 220\u00b0C for 15\u201318 minutes, turning gently once, until golden; do not overcook the paneer."
      ]
    },
    "photo": "baked-paneer-popcorn.webp",
    "appliances": [
      "T"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "snack",
      "Everyday"
    ]
  },
  {
    "name": "Crispy Corn Cheese Nuggets",
    "region": "Everyday",
    "course": "Snack",
    "prep": 20,
    "cook": 18,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "corn",
      "cheese",
      "potato",
      "breadcrumbs",
      "oil"
    ],
    "amounts": {
      "en": [
        "\u00bd cup sweet corn",
        "40 g cheese",
        "2 medium potatoes",
        "\u00bd cup breadcrumbs",
        "1 tbsp cooking oil"
      ]
    },
    "steps": {
      "en": [
        "Boil potato until fully tender; cook sweetcorn separately, drain and dry both.",
        "Mash potato with half the corn and grated cheese; fold in remaining kernels for a crisp bite.",
        "Shape into small rectangles, press each firmly into breadcrumbs and chill for 10 minutes.",
        "Brush lightly with oil and bake at 210\u00b0C for 16\u201318 minutes, turning once, until both sides are golden."
      ]
    },
    "photo": "crispy-corn-cheese-nuggets.webp",
    "appliances": [
      "T"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "snack",
      "Everyday"
    ]
  },
  {
    "name": "Masala Loaded Potato Fries",
    "region": "Everyday",
    "course": "Snack",
    "prep": 15,
    "cook": 30,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "potato",
      "oil",
      "redchillipowder",
      "cheese",
      "curd",
      "onion",
      "coriander"
    ],
    "amounts": {
      "en": [
        "2 medium potatoes",
        "1 tbsp cooking oil",
        "\u00bd tsp red chilli powder",
        "40 g cheese",
        "3 tbsp plain curd",
        "\u00bd onion",
        "1 tbsp coriander leaves"
      ]
    },
    "steps": {
      "en": [
        "Cut potatoes into thin even fries, rinse off surface starch and towel-dry thoroughly.",
        "Toss with oil and chilli, spread on a preheated tray and roast at 220\u00b0C for 25\u201330 minutes, turning twice.",
        "Whisk thick curd with salt and finely dice onion and coriander for fresh toppings.",
        "Scatter cheese over the hot crisp fries, return to the switched-off oven for 2 minutes, then drizzle curd and add onion and herbs."
      ]
    },
    "photo": "masala-loaded-potato-fries.webp",
    "appliances": [
      "T"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "snack",
      "Everyday"
    ]
  },
  {
    "name": "Tandoori Cauliflower Wings",
    "region": "Everyday",
    "course": "Snack",
    "prep": 15,
    "cook": 25,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "cauliflower",
      "curd",
      "redchillipowder",
      "turmeric",
      "maida",
      "oil"
    ],
    "amounts": {
      "en": [
        "1 cup cauliflower florets",
        "3 tbsp plain curd",
        "\u00bd tsp red chilli powder",
        "\u00bc tsp turmeric",
        "1 cup refined wheat flour",
        "1 tbsp cooking oil"
      ]
    },
    "steps": {
      "en": [
        "Cut cauliflower into medium florets, wash and dry completely; trim thick stems.",
        "Mix thick curd with chilli, turmeric, flour, oil and salt to make a coating batter.",
        "Toss florets individually in the marinade and spread on a lined tray without touching.",
        "Bake at 220\u00b0C for 22\u201325 minutes, turning halfway, until tender inside with browned tandoori edges."
      ]
    },
    "photo": "tandoori-cauliflower-wings.webp",
    "appliances": [
      "T"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "snack",
      "Everyday"
    ]
  },
  {
    "name": "Sweet Potato Masala Chips",
    "region": "Everyday",
    "course": "Snack",
    "prep": 12,
    "cook": 22,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "sweetpotato",
      "oil",
      "amchur",
      "redchillipowder"
    ],
    "amounts": {
      "en": [
        "1 medium sweet potato",
        "1 tbsp cooking oil",
        "\u00bc tsp dry mango powder",
        "\u00bd tsp red chilli powder"
      ]
    },
    "steps": {
      "en": [
        "Scrub sweet potato and slice into uniformly thin 2 mm rounds using a safe slicer.",
        "Pat the slices dry, then rub with a little oil and arrange in a single layer on two trays.",
        "Bake at 180\u00b0C for 18\u201322 minutes, checking frequently and removing smaller crisp slices early.",
        "Toss warm chips with amchur, chilli and a little salt; cool on a rack to crisp further."
      ]
    },
    "photo": "sweet-potato-masala-chips.webp",
    "appliances": [
      "T"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "snack",
      "Everyday"
    ]
  },
  {
    "name": "Spinach Paneer Puff Twists",
    "region": "Bakery",
    "course": "Snack",
    "prep": 40,
    "cook": 22,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "maida",
      "butter",
      "spinach",
      "paneer",
      "cheese"
    ],
    "amounts": {
      "en": [
        "1 cup refined wheat flour",
        "1 tbsp butter",
        "\u00bd cup spinach leaves",
        "100 g paneer",
        "40 g cheese"
      ]
    },
    "steps": {
      "en": [
        "Rub chilled butter into flour with cold water and salt; fold the dough three times, chilling 10 minutes between folds.",
        "Blanch spinach for one minute, squeeze dry and mix with crumbled paneer and grated cheese.",
        "Roll pastry thin, cover half with filling, fold over and cut narrow strips; twist each strip twice.",
        "Bake at 210\u00b0C for 20\u201322 minutes until the dough is fully puffed and golden throughout."
      ]
    },
    "photo": "spinach-paneer-puff-twists.webp",
    "appliances": [
      "T"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "snack",
      "Bakery"
    ]
  },
  {
    "name": "Jaggery Shaken Espresso",
    "region": "Indian Coolers",
    "course": "Drink",
    "prep": 5,
    "cook": 2,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "coffee",
      "jaggery",
      "ice"
    ],
    "amounts": {
      "en": [
        "2 tsp instant coffee",
        "1 tbsp jaggery",
        "\u00bd cup edible ice"
      ]
    },
    "steps": {
      "en": [
        "Dissolve finely grated jaggery in two tablespoons of warm drinking water and strain out any grit.",
        "Dissolve coffee in a small shot of hot water; let it cool briefly without adding milk.",
        "Fill a tightly closed cocktail shaker or leakproof jar with ice, coffee and jaggery syrup.",
        "Shake hard for 15\u201320 seconds until frothy, then strain into a chilled glass and serve immediately."
      ]
    },
    "photo": "jaggery-shaken-espresso.webp",
    "appliances": [
      "K"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "drink",
      "Indian Coolers"
    ]
  },
  {
    "name": "Cardamom Cold Brew Latte",
    "region": "Indian Coolers",
    "course": "Drink",
    "prep": 5,
    "cook": 0,
    "soak": 480,
    "serves": 2,
    "pantry": [
      "coffee",
      "cardamom",
      "milk",
      "ice"
    ],
    "amounts": {
      "en": [
        "2 tbsp coarsely ground coffee",
        "2 green cardamom pods",
        "\u00bd cup milk",
        "\u00bd cup edible ice"
      ]
    },
    "steps": {
      "en": [
        "Use coarsely ground coffee, not instant powder; steep in \u00bd cup cold drinking water in the fridge for 8\u201312 hours.",
        "Filter through a fine paper or cloth filter until the brew has no gritty grounds.",
        "Lightly crush cardamom pods, infuse them for 5 minutes in a spoon of warm milk and strain.",
        "Pour cold brew and chilled cardamom milk over ice; dilute with cold water if the coffee tastes too strong."
      ]
    },
    "photo": "cardamom-cold-brew-latte.webp",
    "appliances": [
      "K"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "drink",
      "Indian Coolers"
    ]
  },
  {
    "name": "Salted Caramel Iced Coffee",
    "region": "Indian Coolers",
    "course": "Drink",
    "prep": 12,
    "cook": 5,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "coffee",
      "sugar",
      "milk",
      "butter",
      "ice"
    ],
    "amounts": {
      "en": [
        "2 tsp instant coffee",
        "2 tbsp sugar",
        "\u00bd cup milk",
        "1 tbsp butter",
        "\u00bd cup edible ice"
      ]
    },
    "steps": {
      "en": [
        "Heat sugar with a tablespoon of water in a heavy saucepan until amber, without stirring once bubbling.",
        "Turn off heat and carefully whisk in butter and a little hot milk, then add a small pinch of salt; cool the caramel.",
        "Dissolve coffee in hot drinking water and chill until no longer warm.",
        "Swirl caramel inside the glass, add ice and milk, then pour in coffee and stir gently to keep streaks."
      ]
    },
    "photo": "salted-caramel-iced-coffee.webp",
    "appliances": [
      "K"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "drink",
      "Indian Coolers"
    ]
  },
  {
    "name": "Coconut Mocha Frappe",
    "region": "Indian Coolers",
    "course": "Drink",
    "prep": 12,
    "cook": 0,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "coffee",
      "coconut",
      "milk",
      "cocoa",
      "sugar",
      "ice"
    ],
    "amounts": {
      "en": [
        "2 tsp instant coffee",
        "\u00bc cup grated fresh coconut",
        "\u00bd cup milk",
        "1 tbsp cocoa powder",
        "2 tbsp sugar",
        "\u00bd cup edible ice"
      ]
    },
    "steps": {
      "en": [
        "Blend grated coconut with some warm drinking water, then strain to make fresh coconut milk.",
        "Dissolve coffee and cocoa in a spoon of hot water so no dry lumps remain.",
        "Cool the coffee mix, then blend with coconut milk, regular milk, sugar and edible ice for 30 seconds.",
        "Pour at once into a tall chilled glass and serve before the icy foam separates."
      ]
    },
    "photo": "coconut-mocha-frappe.webp",
    "appliances": [
      "K"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "drink",
      "Indian Coolers"
    ]
  },
  {
    "name": "Rose Pistachio Latte",
    "region": "Indian Coolers",
    "course": "Drink",
    "prep": 8,
    "cook": 4,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "coffee",
      "milk",
      "rosewater",
      "pistachios",
      "sugar"
    ],
    "amounts": {
      "en": [
        "2 tsp instant coffee",
        "\u00bd cup milk",
        "\u00bd tsp edible rose water",
        "2 tbsp pistachios",
        "2 tbsp sugar"
      ]
    },
    "steps": {
      "en": [
        "Finely crush shelled pistachios and warm them with milk for 3 minutes without boiling hard.",
        "Strain only if a smooth latte is preferred, then stir in sugar and edible rose water off the heat.",
        "Dissolve coffee in a small amount of very hot water to make a concentrated shot.",
        "Pour coffee into a cup, add warm pistachio milk and a little frothed milk on top; serve fragrant and fresh."
      ]
    },
    "photo": "rose-pistachio-latte.webp",
    "appliances": [
      "K"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "drink",
      "Indian Coolers"
    ]
  },
  {
    "name": "Orange Espresso Fizz",
    "region": "Indian Coolers",
    "course": "Drink",
    "prep": 7,
    "cook": 1,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "coffee",
      "orange",
      "soda",
      "ice"
    ],
    "amounts": {
      "en": [
        "2 tsp instant coffee",
        "1 orange",
        "\u00bd cup plain soda water",
        "\u00bd cup edible ice"
      ]
    },
    "steps": {
      "en": [
        "Brew a strong small coffee shot with hot water and cool it fully to avoid warm soda.",
        "Wash orange, squeeze and strain the juice so there is no pulp or seed.",
        "Fill a tall glass with edible ice and pour over fresh orange juice and chilled plain soda.",
        "Slowly pour the cooled coffee over a spoon to float it on top; serve without vigorous stirring."
      ]
    },
    "photo": "orange-espresso-fizz.webp",
    "appliances": [
      "K"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "drink",
      "Indian Coolers"
    ]
  },
  {
    "name": "Cinnamon Honey Cappuccino",
    "region": "Indian Coolers",
    "course": "Drink",
    "prep": 5,
    "cook": 4,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "coffee",
      "milk",
      "cinnamon",
      "honey"
    ],
    "amounts": {
      "en": [
        "2 tsp instant coffee",
        "\u00bd cup milk",
        "\u00bd tsp ground cinnamon",
        "1 tbsp honey"
      ]
    },
    "steps": {
      "en": [
        "Make a concentrated coffee shot with two tablespoons of hot drinking water.",
        "Warm milk until steaming but not boiling and whisk or froth until thick microfoam forms.",
        "Stir honey into the hot coffee so it dissolves evenly without leaving syrup at the bottom.",
        "Pour the milk into the coffee, spoon foam over it and dust lightly with cinnamon; serve hot."
      ]
    },
    "photo": "cinnamon-honey-cappuccino.webp",
    "appliances": [
      "K"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "drink",
      "Indian Coolers"
    ]
  },
  {
    "name": "Dark Chocolate Affogato Float",
    "region": "Indian Coolers",
    "course": "Drink",
    "prep": 5,
    "cook": 2,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "coffee",
      "icecream",
      "chocolate"
    ],
    "amounts": {
      "en": [
        "2 tsp instant coffee",
        "1 scoop plain vanilla ice cream",
        "30 g dark chocolate"
      ]
    },
    "steps": {
      "en": [
        "Chill a small serving glass and put one firm scoop of vanilla ice cream in it.",
        "Melt dark chocolate very gently over a bowl of hot water; drizzle half around the glass.",
        "Make a fresh strong coffee shot and let it cool 30 seconds so it stays hot but not boiling.",
        "Pour the shot over the ice cream just before serving and finish with the remaining chocolate drizzle."
      ]
    },
    "photo": "dark-chocolate-affogato-float.webp",
    "appliances": [
      "K"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "drink",
      "Indian Coolers"
    ]
  },
  {
    "name": "Kashmiri Pink Tea Latte",
    "region": "Indian Coolers",
    "course": "Drink",
    "prep": 5,
    "cook": 20,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "greentea",
      "milk",
      "cardamom",
      "bakingsoda",
      "sugar"
    ],
    "amounts": {
      "en": [
        "1 green tea bag",
        "\u00bd cup milk",
        "2 green cardamom pods",
        "1 tiny pinch baking soda (less than 1/16 tsp)",
        "2 tbsp sugar"
      ]
    },
    "steps": {
      "en": [
        "Simmer green tea leaves or a torn tea bag in 1 cup water for 10 minutes; add just a tiny pinch of baking soda.",
        "Aerate by repeatedly pouring the hot tea between two heatproof pans for 3 minutes, then reduce it by half.",
        "Add a little chilled drinking water to set the colour, strain, and simmer with milk and crushed cardamom for 4 minutes.",
        "Sweeten lightly, froth and pour into a warm cup; aim for gentle rosy milk, never extra baking soda."
      ]
    },
    "photo": "kashmiri-pink-tea-latte.webp",
    "appliances": [
      "K"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "drink",
      "Indian Coolers"
    ]
  },
  {
    "name": "Masala Chai Cold Foam",
    "region": "Indian Coolers",
    "course": "Drink",
    "prep": 10,
    "cook": 8,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "tealeaves",
      "milk",
      "cardamom",
      "ginger",
      "cream",
      "sugar",
      "ice"
    ],
    "amounts": {
      "en": [
        "1 tsp black tea leaves",
        "\u00bd cup milk",
        "2 green cardamom pods",
        "1 inch ginger",
        "\u00bc cup fresh cream",
        "2 tbsp sugar",
        "\u00bd cup edible ice"
      ]
    },
    "steps": {
      "en": [
        "Simmer black tea leaves with crushed ginger and cardamom in \u00bd cup water for 5 minutes.",
        "Stir in some milk and sugar, boil gently for 2 more minutes, strain and refrigerate until fully cold.",
        "Whisk chilled fresh cream with a spoon of cold milk just until airy and pourable, not stiff.",
        "Add edible ice to a glass, pour in cold spiced tea and spoon the soft milk foam over the top."
      ]
    },
    "photo": "masala-chai-cold-foam.webp",
    "appliances": [
      "K"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "drink",
      "Indian Coolers"
    ]
  },
  {
    "name": "Peach Iced Black Tea",
    "region": "Indian Coolers",
    "course": "Drink",
    "prep": 10,
    "cook": 7,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "tealeaves",
      "peach",
      "lemon",
      "sugar",
      "ice"
    ],
    "amounts": {
      "en": [
        "1 tsp black tea leaves",
        "1 ripe peach",
        "1 lemon",
        "2 tbsp sugar",
        "\u00bd cup edible ice"
      ]
    },
    "steps": {
      "en": [
        "Dice ripe peach and simmer with sugar and \u00bc cup drinking water for 5 minutes until juicy.",
        "Lightly mash peach, strain the syrup and chill it; save a few clean slices for garnish.",
        "Steep black tea leaves in hot water for 3 minutes only, strain immediately and chill to avoid bitterness.",
        "Fill a glass with ice, peach syrup, tea and a squeeze of lemon; taste and adjust dilution."
      ]
    },
    "photo": "peach-iced-black-tea.webp",
    "appliances": [
      "K"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "drink",
      "Indian Coolers"
    ]
  },
  {
    "name": "Lemon Ginger Honey Tea",
    "region": "Indian Coolers",
    "course": "Drink",
    "prep": 5,
    "cook": 8,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "tealeaves",
      "ginger",
      "lemon",
      "honey"
    ],
    "amounts": {
      "en": [
        "1 tsp black tea leaves",
        "1 inch ginger",
        "1 lemon",
        "1 tbsp honey"
      ]
    },
    "steps": {
      "en": [
        "Wash and lightly crush the ginger; simmer it in 1\u00bd cups drinking water for 5 minutes.",
        "Switch off the heat, add black tea leaves and steep covered for only 2\u20133 minutes.",
        "Strain out the tea and ginger; cool for a minute so the drink is warm rather than boiling.",
        "Stir in lemon juice and honey just before drinking; adjust sweetness without boiling the honey."
      ]
    },
    "photo": "lemon-ginger-honey-tea.webp",
    "appliances": [
      "K"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "drink",
      "Indian Coolers"
    ]
  },
  {
    "name": "Apple Cinnamon Tea",
    "region": "Indian Coolers",
    "course": "Drink",
    "prep": 10,
    "cook": 12,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "tealeaves",
      "apple",
      "cinnamon",
      "honey"
    ],
    "amounts": {
      "en": [
        "1 tsp black tea leaves",
        "1 small apple",
        "\u00bd tsp ground cinnamon",
        "1 tbsp honey"
      ]
    },
    "steps": {
      "en": [
        "Wash the apple, remove seeds and cut into thin slices with the peel on.",
        "Simmer apple and cinnamon in 1\u00bd cups water for 8 minutes until lightly fragrant.",
        "Turn off heat, add tea leaves and steep 2 minutes, then strain without pressing the tea bitter.",
        "Stir in honey while warm and serve with one freshly cut apple slice in each cup."
      ]
    },
    "photo": "apple-cinnamon-tea.webp",
    "appliances": [
      "K"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "drink",
      "Indian Coolers"
    ]
  },
  {
    "name": "Tulsi Mint Green Tea",
    "region": "Indian Coolers",
    "course": "Drink",
    "prep": 5,
    "cook": 4,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "greentea",
      "tulsi",
      "mint",
      "lemon"
    ],
    "amounts": {
      "en": [
        "1 green tea bag",
        "6 tulsi leaves",
        "1 tbsp fresh mint leaves",
        "1 lemon"
      ]
    },
    "steps": {
      "en": [
        "Rinse fresh tulsi and mint gently and tear the larger leaves just before brewing.",
        "Heat 1\u00bd cups drinking water to about 80\u00b0C, below a rolling boil.",
        "Steep green tea with tulsi and mint for 2\u20133 minutes, then remove the leaves to prevent bitterness.",
        "Add a few drops of lemon and serve warm; avoid boiling the green tea directly."
      ]
    },
    "photo": "tulsi-mint-green-tea.webp",
    "appliances": [
      "K"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "drink",
      "Indian Coolers"
    ]
  },
  {
    "name": "Lemongrass Ginger Iced Tea",
    "region": "Indian Coolers",
    "course": "Drink",
    "prep": 8,
    "cook": 8,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "tealeaves",
      "lemongrass",
      "ginger",
      "lemon",
      "sugar",
      "ice"
    ],
    "amounts": {
      "en": [
        "1 tsp black tea leaves",
        "1 lemongrass stalk",
        "1 inch ginger",
        "1 lemon",
        "2 tbsp sugar",
        "\u00bd cup edible ice"
      ]
    },
    "steps": {
      "en": [
        "Bruise the clean lemongrass stalk with the back of a knife and slice the ginger thinly.",
        "Simmer lemongrass and ginger in drinking water for 5 minutes; turn off heat.",
        "Add black tea and steep for 2 minutes only, then strain and dissolve sugar while warm.",
        "Refrigerate until completely cool, pour over edible ice and finish with a squeeze of lemon."
      ]
    },
    "photo": "lemongrass-ginger-iced-tea.webp",
    "appliances": [
      "K"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "drink",
      "Indian Coolers"
    ]
  },
  {
    "name": "Saffron Almond Milk Tea",
    "region": "Indian Coolers",
    "course": "Drink",
    "prep": 10,
    "cook": 9,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "tealeaves",
      "milk",
      "saffron",
      "almonds",
      "cardamom",
      "sugar"
    ],
    "amounts": {
      "en": [
        "1 tsp black tea leaves",
        "\u00bd cup milk",
        "5 saffron strands",
        "\u00bc cup almonds",
        "2 green cardamom pods",
        "2 tbsp sugar"
      ]
    },
    "steps": {
      "en": [
        "Soak almonds briefly in hot water, peel and grind finely with a little milk until smooth.",
        "Warm the remaining milk with saffron and crushed cardamom for 5 minutes, stirring so it does not catch.",
        "Brew tea leaves separately in a small amount of hot water for 3 minutes, then strain.",
        "Whisk tea into almond-saffron milk, sweeten and pour through a sieve if desired; serve steaming."
      ]
    },
    "photo": "saffron-almond-milk-tea.webp",
    "appliances": [
      "K"
    ],
    "keywords": [
      "cafe",
      "coffeehouse",
      "drink",
      "Indian Coolers"
    ]
  },
  {
    "name": "Pistachio Cardamom Tea Cake",
    "region": "Bakery",
    "course": "Baked",
    "prep": 20,
    "cook": 35,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "maida",
      "curd",
      "sugar",
      "butter",
      "cardamom",
      "pistachios",
      "bakingpowder"
    ],
    "amounts": {
      "en": [
        "1 cup refined wheat flour",
        "3 tbsp plain curd",
        "2 tbsp sugar",
        "1 tbsp butter",
        "2 green cardamom pods",
        "2 tbsp pistachios",
        "1 tsp baking powder"
      ]
    },
    "steps": {
      "en": [
        "Preheat oven to 175\u00b0C; grease and line a small loaf tin, then finely chop the pistachios.",
        "Cream softened butter and sugar, whisk in curd until smooth, then add crushed cardamom.",
        "Fold in flour and baking powder gently; scatter most pistachios into the batter without overmixing.",
        "Fill the tin, sprinkle remaining nuts and bake 30\u201335 minutes until a skewer comes out clean; cool before slicing."
      ]
    },
    "photo": "pistachio-cardamom-tea-cake.webp",
    "keywords": [
      "cafe",
      "coffeehouse",
      "baked",
      "Bakery"
    ]
  },
  {
    "name": "Lemon Coconut Muffins",
    "region": "Bakery",
    "course": "Baked",
    "prep": 15,
    "cook": 23,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "maida",
      "curd",
      "lemon",
      "coconut",
      "sugar",
      "oil",
      "bakingpowder"
    ],
    "amounts": {
      "en": [
        "1 cup refined wheat flour",
        "3 tbsp plain curd",
        "1 lemon",
        "\u00bc cup grated fresh coconut",
        "2 tbsp sugar",
        "1 tbsp cooking oil",
        "1 tsp baking powder"
      ]
    },
    "steps": {
      "en": [
        "Heat oven to 180\u00b0C and line a six-cup muffin tin; zest the washed lemon before squeezing it.",
        "Whisk curd, sugar, oil, lemon zest and a little juice until combined.",
        "Fold in flour, baking powder and grated coconut only until no dry flour remains; do not beat the batter.",
        "Fill cups two-thirds full and bake 20\u201323 minutes until risen and a skewer is clean; cool on a rack."
      ]
    },
    "photo": "lemon-coconut-muffins.webp",
    "keywords": [
      "cafe",
      "coffeehouse",
      "baked",
      "Bakery"
    ]
  },
  {
    "name": "Chocolate Almond Babka",
    "region": "Bakery",
    "course": "Baked",
    "prep": 95,
    "cook": 35,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "maida",
      "yeast",
      "milk",
      "chocolate",
      "butter",
      "sugar",
      "almonds"
    ],
    "amounts": {
      "en": [
        "1 cup refined wheat flour",
        "1 tsp dry yeast",
        "\u00bd cup milk",
        "30 g dark chocolate",
        "1 tbsp butter",
        "2 tbsp sugar",
        "\u00bc cup almonds"
      ]
    },
    "steps": {
      "en": [
        "Knead flour, activated yeast, lukewarm milk, sugar and a little butter into elastic dough; rise covered for 60 minutes.",
        "Melt chocolate with remaining butter, cool to spreadable consistency, and chop almonds.",
        "Roll dough into a rectangle, spread chocolate, scatter almonds, roll tightly, split lengthwise and twist into a loaf tin.",
        "Proof 20 minutes, then bake at 180\u00b0C for 30\u201335 minutes until the centre of the bread is baked through; cool before cutting."
      ]
    },
    "photo": "chocolate-almond-babka.webp",
    "keywords": [
      "cafe",
      "coffeehouse",
      "baked",
      "Bakery"
    ]
  },
  {
    "name": "Savoury Spinach Paneer Muffins",
    "region": "Bakery",
    "course": "Baked",
    "prep": 20,
    "cook": 25,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "maida",
      "spinach",
      "paneer",
      "milk",
      "oil",
      "bakingpowder"
    ],
    "amounts": {
      "en": [
        "1 cup refined wheat flour",
        "\u00bd cup spinach leaves",
        "100 g paneer",
        "\u00bd cup milk",
        "1 tbsp cooking oil",
        "1 tsp baking powder"
      ]
    },
    "steps": {
      "en": [
        "Preheat oven to 180\u00b0C and line six muffin cups; blanch spinach briefly, squeeze dry and finely chop.",
        "Whisk milk, oil and salt, then fold in flour and baking powder to make a thick batter.",
        "Gently stir in spinach and crumbled paneer so they are evenly distributed but the batter stays light.",
        "Spoon into cups and bake 22\u201325 minutes until the centres spring back and a skewer comes out clean."
      ]
    },
    "photo": "savoury-spinach-paneer-muffins.webp",
    "keywords": [
      "cafe",
      "coffeehouse",
      "baked",
      "Bakery"
    ]
  },
  {
    "name": "Strawberry Cream Cheese Danish",
    "region": "Bakery",
    "course": "Baked",
    "prep": 80,
    "cook": 22,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "maida",
      "yeast",
      "butter",
      "creamcheese",
      "strawberries",
      "sugar"
    ],
    "amounts": {
      "en": [
        "1 cup refined wheat flour",
        "1 tsp dry yeast",
        "1 tbsp butter",
        "3 tbsp cream cheese",
        "\u00bd cup fresh strawberries",
        "2 tbsp sugar"
      ]
    },
    "steps": {
      "en": [
        "Mix flour with activated yeast, a little sugar and chilled water; knead gently and let rise for 45 minutes.",
        "Roll in cold butter and fold the dough three times, chilling briefly after each fold for flaky layers.",
        "Cut squares, fold up edges and fill centres with sweetened cream cheese and well-dried strawberry slices.",
        "Bake at 200\u00b0C for 18\u201322 minutes until layers are cooked and golden; let cheese filling cool before eating."
      ]
    },
    "photo": "strawberry-cream-cheese-danish.webp",
    "keywords": [
      "cafe",
      "coffeehouse",
      "baked",
      "Bakery"
    ]
  },
  {
    "name": "Brown Butter Banana Blondies",
    "region": "Bakery",
    "course": "Baked",
    "prep": 18,
    "cook": 26,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "maida",
      "banana",
      "butter",
      "sugar",
      "vanillaextract",
      "bakingpowder"
    ],
    "amounts": {
      "en": [
        "1 cup refined wheat flour",
        "1 ripe banana",
        "1 tbsp butter",
        "2 tbsp sugar",
        "\u00bd tsp vanilla extract",
        "1 tsp baking powder"
      ]
    },
    "steps": {
      "en": [
        "Melt butter in a light-coloured pan and cook until the milk solids turn nut-brown and smell toasted; cool slightly.",
        "Mash ripe banana and mix with sugar, browned butter and vanilla until smooth.",
        "Fold in flour and baking powder just until combined, then spread in a lined small square tin.",
        "Bake at 175\u00b0C for 23\u201326 minutes until edges set but the middle stays soft; cool fully before slicing."
      ]
    },
    "photo": "brown-butter-banana-blondies.webp",
    "keywords": [
      "cafe",
      "coffeehouse",
      "baked",
      "Bakery"
    ]
  },
  {
    "name": "Orange Almond Biscotti",
    "region": "Bakery",
    "course": "Baked",
    "prep": 20,
    "cook": 40,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "maida",
      "sugar",
      "almonds",
      "orange",
      "bakingpowder",
      "milk"
    ],
    "amounts": {
      "en": [
        "1 cup refined wheat flour",
        "2 tbsp sugar",
        "\u00bc cup almonds",
        "1 orange",
        "1 tsp baking powder",
        "\u00bd cup milk"
      ]
    },
    "steps": {
      "en": [
        "Preheat oven to 175\u00b0C; grate zest from a washed orange and roughly chop almonds.",
        "Mix flour, baking powder, sugar, orange zest and almonds; add milk gradually to bind a firm dough.",
        "Shape into a flat log and bake 25 minutes until set, then cool 10 minutes before cutting diagonal slices.",
        "Lay slices flat and bake at 150\u00b0C for another 12\u201315 minutes, turning once, until dry and crisp."
      ]
    },
    "photo": "orange-almond-biscotti.webp",
    "keywords": [
      "cafe",
      "coffeehouse",
      "baked",
      "Bakery"
    ]
  },
  {
    "name": "Garlic Herb Focaccia Squares",
    "region": "Bakery",
    "course": "Baked",
    "prep": 75,
    "cook": 25,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "maida",
      "yeast",
      "sugar",
      "oil",
      "garlic",
      "coriander"
    ],
    "amounts": {
      "en": [
        "1 cup refined wheat flour",
        "1 tsp dry yeast",
        "1 tsp sugar",
        "1 tbsp cooking oil",
        "2 cloves garlic",
        "1 tbsp coriander leaves"
      ]
    },
    "steps": {
      "en": [
        "Mix yeast into lukewarm water with a pinch of sugar; knead with flour, salt and half the oil into a sticky elastic dough.",
        "Cover and proof in a warm place for 60 minutes until doubled; transfer to a generously oiled shallow tray.",
        "Press dimples into the dough with oiled fingers, then scatter chopped garlic, coriander and a little salt; rest 15 minutes.",
        "Bake at 220\u00b0C for 22\u201325 minutes until deep golden with a cooked base; cool briefly and cut squares."
      ]
    },
    "photo": "garlic-herb-focaccia-squares.webp",
    "keywords": [
      "cafe",
      "coffeehouse",
      "baked",
      "Bakery"
    ]
  }
];
const CAFE_PANTRY = [
  ['rawjackfruit', 'Raw jackfruit (kathal)', 'images/ingredients/hatri-rawjackfruit.webp'],
  ['babycorn', 'Baby corn', 'images/ingredients/hatri-babycorn.webp'],
  ["guava", "Guava (amrood)", "images/ingredients/hatri-guava.webp"],
  ["naan", "Naan bread", "images/ingredients/hatri-naan.webp"]
];

const CAFE_SANDWICHES = [
  {
    "name": "Mumbai Veg Club",
    "region": "Maharashtrian",
    "course": "Snack",
    "prep": 18,
    "cook": 12,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "bread",
      "besan",
      "water",
      "turmeric",
      "salt",
      "oil",
      "butter",
      "greenchutney",
      "cucumber",
      "tomato",
      "carrot",
      "cabbage",
      "egglessmayonnaise",
      "cheese"
    ],
    "amounts": {
      "en": [
        "6 slices sandwich bread",
        "¼ cup besan",
        "¼ cup water",
        "⅛ tsp turmeric",
        "¼ tsp salt",
        "1 tsp cooking oil",
        "2 tsp butter",
        "1½ tbsp coriander chutney",
        "¼ cucumber, sliced",
        "1 small tomato, sliced",
        "¼ cup grated carrot",
        "¼ cup finely shredded cabbage",
        "1½ tbsp eggless mayonnaise",
        "2 tbsp grated vegetarian cheese"
      ]
    },
    "steps": {
      "en": [
        "Whisk besan, water, turmeric and salt to a smooth batter. Heat a lightly oiled tawa, make two thin bread-sized chillas and cook each on both sides until set and spotted golden.",
        "Toast the bread on the tawa. Stir carrot, cabbage, mayo and cheese together. Pat the cucumber and tomato dry so they do not soak the toast.",
        "Butter and chutney the first two slices for each stack. Lay vegetables on the bottom, then the middle toast, slaw and chilla. Cap with toast, press lightly, cut and serve immediately."
      ]
    },
    "photo": "mumbai-veg-club.webp",
    "keywords": [
      "Indian Veg Club",
      "Vegetable Club Sandwich"
    ],
    "source": "https://www.vegrecipesofindia.com/veg-club-sandwich-recipe/"
  },
  {
    "name": "Chilli Cheese Toast",
    "region": "Maharashtrian",
    "course": "Snack",
    "prep": 6,
    "cook": 8,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "bread",
      "cheese",
      "capsicum",
      "gchilli",
      "butter",
      "blackpepper?"
    ],
    "amounts": {
      "en": [
        "4 slices sandwich bread",
        "¾ cup grated vegetarian cheese",
        "¼ cup finely diced green capsicum",
        "1 small green chilli, minced",
        "2 tsp butter",
        "1 pinch black pepper (optional)"
      ]
    },
    "steps": {
      "en": [
        "Lightly toast one side of each slice in a dry tawa over medium heat. Mix the cheese with capsicum, green chilli and optional pepper.",
        "Butter the untoasted side. Place buttered-side down and spread the cheese mixture on the toasted top, keeping it inside the edges.",
        "Cover and cook on low heat for 3–5 minutes until the topping melts and the base is crisp. Lift out before the bread darkens and cut into halves."
      ]
    },
    "photo": "chilli-cheese-toast.webp",
    "keywords": [
      "Chili Cheese Toast",
      "Capsicum Chilli Cheese Toast"
    ],
    "source": "https://www.prokerala.com/recipes/capsicum-cheese-toast-sandwich-35.html"
  },
  {
    "name": "Paneer Tikka Naan Fold",
    "region": "North Indian",
    "course": "Snack",
    "prep": 13,
    "cook": 12,
    "soak": 15,
    "serves": 2,
    "pantry": [
      "naan",
      "paneer",
      "curd",
      "capsicum",
      "onion",
      "gingergarlicpaste",
      "redchillipowder",
      "garammasala",
      "salt",
      "oil",
      "greenchutney"
    ],
    "amounts": {
      "en": [
        "2 ready-made naan",
        "180 g paneer, cubed",
        "¼ cup thick plain curd",
        "½ green capsicum, cut into chunks",
        "1 small onion, half chunked and half sliced",
        "1 tsp ginger-garlic paste",
        "½ tsp Kashmiri chilli powder",
        "¼ tsp garam masala",
        "¼ tsp salt",
        "2 tsp cooking oil",
        "2 tbsp mint-coriander chutney"
      ]
    },
    "steps": {
      "en": [
        "Reserve 1 tbsp curd and mix the rest with the ginger-garlic paste, spices, salt and 1 tsp oil. Coat paneer, capsicum and onion chunks and rest 15 minutes.",
        "Heat the remaining oil on a tawa. In one layer, sear the paneer and vegetables 2–3 minutes per side until lightly charred. Lift gently so the cubes hold their shape.",
        "Warm the naan on the same tawa until pliable. Mix reserved curd with chutney, spread on the naan, add paneer and onion slices, then fold and serve warm."
      ]
    },
    "photo": "paneer-tikka-naan-fold.webp",
    "keywords": [
      "Paneer Tikka Naan Sandwich",
      "Paneer Tikka Flatbread"
    ],
    "source": "https://foodnetwork.co.uk/recipes/paneer-tikka-with-cilantro-mint-chutney"
  },
  {
    "name": "Chicken Junglee Sandwich",
    "region": "Pan-Indian",
    "course": "Snack",
    "prep": 12,
    "cook": 8,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "bread",
      "chicken",
      "carrot",
      "onion",
      "greenchutney",
      "egglessmayonnaise",
      "coriander",
      "butter"
    ],
    "amounts": {
      "en": [
        "4 slices sandwich bread",
        "150 g cooked boneless chicken, shredded",
        "¼ cup grated carrot",
        "2 tbsp finely diced onion",
        "1 tbsp coriander-mint chutney",
        "2 tbsp mayonnaise",
        "1 tbsp chopped coriander",
        "2 tsp butter"
      ]
    },
    "steps": {
      "en": [
        "Check the cooked chicken for bones and shred it into short, fine strands. Combine with carrot, onion, chutney, mayo and coriander until the filling holds together.",
        "Divide the filling between two bread slices, keep it just inside the edges and close with the other slices. Butter the outer faces thinly.",
        "Toast in a sandwich press or on a medium tawa, pressing lightly and turning if needed, until both sides are golden and the filling is hot. Cut into triangles."
      ]
    },
    "photo": "chicken-junglee-sandwich.webp",
    "keywords": [
      "Junglee Chicken",
      "Chicken Chutney Mayo Sandwich"
    ],
    "source": "https://www.youtube.com/watch?v=0hfQYpAuTiw",
    "nonveg": true
  },
  {
    "name": "Mumbai Keema Pav",
    "region": "Maharashtrian",
    "course": "Snack",
    "prep": 12,
    "cook": 27,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "mutton",
      "pav",
      "onion",
      "tomato",
      "gingergarlicpaste",
      "oil",
      "cuminseeds",
      "turmeric",
      "redchillipowder",
      "garammasala",
      "salt",
      "water",
      "coriander",
      "butter"
    ],
    "amounts": {
      "en": [
        "250 g minced mutton",
        "4 pav rolls",
        "1 medium onion, finely chopped",
        "1 medium tomato, finely chopped",
        "2 tsp ginger-garlic paste",
        "1 tbsp cooking oil",
        "½ tsp cumin seeds",
        "¼ tsp turmeric",
        "½ tsp red chilli powder",
        "½ tsp garam masala",
        "½ tsp salt",
        "⅓ cup water",
        "2 tbsp chopped coriander",
        "2 tsp butter"
      ]
    },
    "steps": {
      "en": [
        "Crackle cumin in oil and soften the onion over medium heat until it starts to turn golden. Fry ginger-garlic paste briefly, then cook tomato, turmeric and chilli until thick and soft.",
        "Add the mince and break it into fine crumbs. Stir until browned, add salt and water, then cover and simmer until cooked through to 71°C. Uncover and reduce until moist but spoonable.",
        "Stir in garam masala and coriander. Split pav without separating the halves, toast the cut faces in butter, and spoon in the hot keema."
      ]
    },
    "photo": "mumbai-keema-pav.webp",
    "keywords": [
      "Keema Pav",
      "Mumbai Irani Cafe Kheema Pav"
    ],
    "source": "https://www.sanjeevkapoor.com/Recipe/keema-pav-11901574",
    "nonveg": true
  },
  {
    "name": "Tricolour Chutney Pinwheels",
    "region": "Pan-Indian",
    "course": "Snack",
    "prep": 14,
    "cook": 0,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "bread",
      "carrot",
      "greenchutney",
      "egglessmayonnaise"
    ],
    "amounts": {
      "en": [
        "6 slices soft white bread",
        "½ cup finely grated carrot",
        "2 tbsp thick green chutney",
        "2 tbsp eggless mayonnaise"
      ]
    },
    "steps": {
      "en": [
        "Trim the crusts and roll the bread thin with a rolling pin. Squeeze excess moisture from the grated carrot and mix it with half the mayo.",
        "For each roll stack a chutney-spread slice, a slice with plain mayo and a slice topped with carrot. Press gently so the layers grip.",
        "Roll up firmly from one edge. Wrap and chill briefly if needed for a clean cut, then slice into pinwheels with a sharp knife."
      ]
    },
    "photo": "tricolour-chutney-pinwheels.webp",
    "keywords": [
      "Tricolour Sandwich",
      "Veg Chutney Pinwheel"
    ],
    "source": "https://www.zaykakatadka.com/recipe/pinwheel-sandwich-tricolour-sandwich/"
  },
  {
    "name": "Dahi ke Sholay",
    "region": "North Indian",
    "course": "Snack",
    "prep": 18,
    "cook": 12,
    "soak": 120,
    "serves": 2,
    "pantry": [
      "bread",
      "curd",
      "capsicum",
      "coriander",
      "gchilli?",
      "blackpepper",
      "salt",
      "maida",
      "water",
      "fryingoil"
    ],
    "amounts": {
      "en": [
        "6 slices fresh soft white bread",
        "1 cup plain thick curd, to be hung",
        "¼ cup finely diced red and green capsicum",
        "1 tbsp chopped coriander",
        "1 small green chilli, minced (optional)",
        "¼ tsp black pepper",
        "¼ tsp salt",
        "1½ tbsp plain flour",
        "1½ tbsp water, for sealing",
        "Neutral oil for shallow-frying, about ¼ cup"
      ]
    },
    "steps": {
      "en": [
        "Drain the curd in a cloth-lined strainer in the fridge for about 2 hours until it holds a spoon shape. Mix the thick curd with capsicum, coriander, pepper, salt and optional chilli just before filling.",
        "Trim and roll the bread slices flat. Make a paste with maida and water. Place one heaped tablespoon of filling toward an edge of each slice, roll firmly and seal the seam and ends with the paste.",
        "Shallow-fry the rolls seam-side down first over medium heat. Turn until golden and crisp all over, drain on a rack and serve hot."
      ]
    },
    "photo": "dahi-ke-sholay.webp",
    "keywords": [
      "Dahi Bread Rolls",
      "Hung Curd Bread Rolls"
    ],
    "source": "https://www.vegrecipesofindia.com/dahi-ke-sholay/"
  },
  {
    "name": "Samosa Chutney Sandwich",
    "region": "Maharashtrian",
    "course": "Snack",
    "prep": 8,
    "cook": 8,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "bread",
      "samosa",
      "greenchutney",
      "tamarindchutney",
      "onion",
      "butter",
      "chaatmasala?"
    ],
    "amounts": {
      "en": [
        "4 slices sandwich bread",
        "2 cooked medium potato samosas",
        "2 tbsp thick coriander chutney",
        "2 tsp sweet tamarind chutney",
        "¼ small onion, thinly sliced",
        "2 tsp butter",
        "¼ tsp chaat masala (optional)"
      ]
    },
    "steps": {
      "en": [
        "Bring chilled cooked samosas up to piping hot in a covered pan, then uncover briefly to crisp the shells. Press each lightly so it can lie flat.",
        "Spread green chutney on two bread slices. Lay on the samosas and onion, drizzle with tamarind chutney and sprinkle optional chaat masala. Close with the other slices.",
        "Butter the outer faces and toast on a medium tawa, using light pressure, until both faces are crisp and golden. Cut so the potato and pastry are visible."
      ]
    },
    "photo": "samosa-chutney-sandwich.webp",
    "keywords": [
      "Mumbai Samosa Sandwich",
      "Samosa Toast"
    ],
    "source": "https://www.vegrecipesofindia.com/samosa-sandwich-recipe/"
  },
  {
    "name": "Egg Masala Sandwich",
    "region": "Pan-Indian",
    "course": "Snack",
    "prep": 9,
    "cook": 18,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "bread",
      "eggs",
      "onion",
      "tomato",
      "oil",
      "redchillipowder",
      "turmeric",
      "salt",
      "coriander",
      "greenchutney",
      "butter"
    ],
    "amounts": {
      "en": [
        "4 slices sandwich bread",
        "3 eggs",
        "½ small onion, finely diced",
        "1 small tomato, finely diced",
        "1 tsp cooking oil",
        "¼ tsp red chilli powder",
        "⅛ tsp turmeric",
        "¼ tsp salt",
        "1 tbsp chopped coriander",
        "1 tbsp coriander chutney",
        "2 tsp butter"
      ]
    },
    "steps": {
      "en": [
        "Bring the eggs to a boil in a saucepan of water, then reduce to a steady simmer for 10 minutes until the whites and yolks are firm. Cool in cold water, peel and chop coarsely.",
        "Fry onion in oil until soft, add tomato, chilli, turmeric and salt, then cook until the mixture is thick. Fold in the egg pieces and coriander without mashing them.",
        "Spread chutney on two slices, divide the egg filling and close. Butter the outside and toast both sides on a tawa until golden and hot."
      ]
    },
    "photo": "egg-masala-sandwich.webp",
    "keywords": [
      "Boiled Egg Masala Sandwich",
      "Desi Egg Chutney Sandwich"
    ],
    "source": "https://food.ndtv.com/webstories/food/street-style-egg-masala-sandwich-for-breakfast-38702",
    "nonveg": true
  },
  {
    "name": "Mumbai Chocolate Toastie",
    "region": "Maharashtrian",
    "course": "Snack",
    "prep": 5,
    "cook": 8,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "bread",
      "darkchocolate",
      "butter"
    ],
    "amounts": {
      "en": [
        "4 slices white sandwich bread",
        "60 g dark chocolate, finely chopped or grated",
        "1 tbsp soft butter"
      ]
    },
    "steps": {
      "en": [
        "Set aside 1 tbsp grated chocolate for the top. Divide the rest between two bread slices, leaving a narrow border, and cap with the other slices.",
        "Butter the outer faces, then toast on a medium-low tawa for 2–3 minutes on each side. Use gentle pressure so the chocolate melts without spilling into the pan.",
        "Rest 1 minute so the filling settles, cut each toastie in half and finish with the reserved chocolate while warm."
      ]
    },
    "photo": "mumbai-chocolate-toastie.webp",
    "keywords": [
      "Bombay Chocolate Sandwich",
      "Grilled Chocolate Sandwich"
    ],
    "source": "https://vismaifood.com/en/mumbai-street-style-chocolate-sandwich-chocolate-sandwich"
  },
  {
    "name": "Bombay Chutney Sandwich",
    "region": "Maharashtrian",
    "course": "Snack",
    "prep": 13,
    "cook": 18,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "bread",
      "potato",
      "beetroot",
      "cucumber",
      "tomato",
      "onion?",
      "butter",
      "greenchutney",
      "chaatmasala"
    ],
    "amounts": {
      "en": [
        "4 slices soft white bread",
        "1 small potato",
        "1 small beetroot",
        "¼ cucumber, thinly sliced",
        "1 small firm tomato, sliced",
        "¼ small onion, thinly sliced (optional)",
        "1 tbsp soft butter",
        "2 tbsp thick coriander chutney",
        "½ tsp sandwich or chaat masala"
      ]
    },
    "steps": {
      "en": [
        "Boil the potato and beetroot until tender, removing each as it is done. Cool, peel and thinly slice. Pat all the vegetables dry to keep the bread soft without making it soggy.",
        "Trim the crusts if you like. Spread a thin layer of butter and then green chutney on the bread. Layer potato, beetroot, cucumber, tomato and optional onion, scattering the masala between layers.",
        "Close with the remaining slices and press gently. Cut each into small squares and serve untoasted, while the vegetables are still crisp."
      ]
    },
    "photo": "bombay-chutney-sandwich.webp",
    "keywords": [
      "Bombay Sandwich",
      "Mumbai Cold Vegetable Sandwich"
    ],
    "source": "https://www.vegrecipesofindia.com/bombay-veg-sandwich/"
  },
  {
    "name": "Ahmedabad Ghughra Sandwich",
    "region": "Gujarati",
    "course": "Snack",
    "prep": 9,
    "cook": 9,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "bread",
      "capsicum",
      "onion",
      "gchilli",
      "ginger",
      "cumin",
      "coriander",
      "cheese",
      "butter",
      "greenchutney?"
    ],
    "amounts": {
      "en": [
        "4 slices white sandwich bread",
        "½ cup finely diced green capsicum",
        "¼ cup finely diced onion",
        "1 small green chilli, minced",
        "½ tsp grated ginger",
        "¼ tsp ground cumin",
        "1 tbsp chopped coriander",
        "¾ cup grated vegetarian cheese",
        "2 tsp butter",
        "2 tsp coriander chutney (optional)"
      ]
    },
    "steps": {
      "en": [
        "Mix capsicum, onion, chilli, ginger, ground cumin and coriander. Reserve 2 tbsp cheese for finishing and mix the rest into the vegetables.",
        "Spread optional chutney on two slices. Divide the filling between them, leaving a border, close and butter the outer faces.",
        "Press in a sandwich toaster or toast on a medium-low tawa until both sides are crisp and the filling is melted. Cut into squares and grate the reserved cheese over the hot toast."
      ]
    },
    "photo": "ahmedabad-ghughra-sandwich.webp",
    "keywords": [
      "Ghughra Sandwich",
      "Gujarati Capsicum Cheese Sandwich"
    ],
    "source": "https://hebbarskitchen.com/ghughra-sandwich-recipe-double-cheese/"
  },
  {
    "name": "Open Paneer Bhurji Sandwich",
    "region": "North Indian",
    "course": "Snack",
    "prep": 9,
    "cook": 12,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "bread",
      "paneer",
      "onion",
      "tomato",
      "oil",
      "cuminseeds",
      "turmeric",
      "redchillipowder",
      "salt",
      "coriander",
      "butter"
    ],
    "amounts": {
      "en": [
        "4 slices multigrain or sandwich bread",
        "160 g paneer, crumbled",
        "½ medium onion, finely chopped",
        "1 small tomato, finely chopped",
        "2 tsp cooking oil",
        "½ tsp cumin seeds",
        "⅛ tsp turmeric",
        "¼ tsp red chilli powder",
        "¼ tsp salt",
        "1 tbsp chopped coriander",
        "2 tsp butter"
      ]
    },
    "steps": {
      "en": [
        "Crackle cumin in the oil and sauté the onion until soft. Add tomato, spices and salt and cook until the tomato softens and excess moisture evaporates.",
        "Stir in crumbled paneer for 2 minutes until hot and still tender. Take off the heat and fold in the coriander.",
        "Butter and toast the bread until crisp. Spoon the hot bhurji thickly onto each slice and serve open while the toast is crisp."
      ]
    },
    "photo": "open-paneer-bhurji-sandwich.webp",
    "keywords": [
      "Paneer Bhurji Toast",
      "Open Paneer Sandwich"
    ],
    "source": "https://www.youtube.com/watch?v=TNtvS7dnCKo"
  },
  {
    "name": "Railway Veg Cutlet Sandwich",
    "region": "Pan-Indian",
    "course": "Snack",
    "prep": 18,
    "cook": 22,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "bread",
      "potato",
      "peas",
      "carrot",
      "beans",
      "ginger",
      "redchillipowder",
      "salt",
      "maida",
      "water",
      "suji",
      "oil",
      "butter",
      "tomatosauce"
    ],
    "amounts": {
      "en": [
        "4 slices soft white bread",
        "220 g potatoes",
        "¼ cup green peas",
        "¼ cup finely diced carrot",
        "¼ cup finely chopped French beans",
        "½ tsp grated ginger",
        "¼ tsp red chilli powder",
        "½ tsp salt",
        "1 tbsp plain flour",
        "2 tbsp water, for the coating",
        "¼ cup fine suji",
        "2 tbsp cooking oil",
        "2 tsp butter",
        "2 tsp tomato ketchup"
      ]
    },
    "steps": {
      "en": [
        "Boil the potatoes until tender, drain, peel and mash. Steam peas, carrot and beans until just tender, then drain well and mix with the potato, ginger, chilli and salt.",
        "Shape two flattened oval cutlets. Whisk the flour and water until smooth, coat the cutlets lightly, and press in suji to cover evenly.",
        "Shallow-fry in a medium-hot pan for 3–4 minutes per side until golden and crisp. Butter the bread, spread a thin layer of ketchup, enclose one cutlet per sandwich and serve."
      ]
    },
    "photo": "railway-veg-cutlet-sandwich.webp",
    "keywords": [
      "Indian Railways Veg Cutlet Sandwich",
      "Railway Cutlet Sandwich"
    ],
    "source": "https://chefstoppe.com/recipe/indian-railways-veg-cutlet-sandwich"
  },
  {
    "name": "Veg Coleslaw Sandwich",
    "region": "Pan-Indian",
    "course": "Snack",
    "prep": 12,
    "cook": 0,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "bread",
      "cabbage",
      "carrot",
      "capsicum",
      "egglessmayonnaise",
      "lemon",
      "blackpepper",
      "salt"
    ],
    "amounts": {
      "en": [
        "4 slices soft brown sandwich bread",
        "¾ cup finely shredded cabbage",
        "¼ cup grated carrot",
        "2 tbsp very finely diced capsicum",
        "3 tbsp eggless mayonnaise",
        "1 tsp lemon juice",
        "⅛ tsp black pepper",
        "1 pinch salt"
      ]
    },
    "steps": {
      "en": [
        "Wash and dry the vegetables before shredding. Finely shred the cabbage, grate the carrot and dice the capsicum very small so the filling will stay inside the bread.",
        "Toss the vegetables with mayo, lemon juice, pepper and salt right before assembling. The vegetables should be evenly coated without liquid pooling in the bowl.",
        "Spoon the slaw onto two slices, close with the remaining bread and halve. Serve cold while the cabbage is crunchy."
      ]
    },
    "photo": "veg-coleslaw-sandwich.webp",
    "keywords": [
      "Cold Coleslaw Sandwich",
      "Eggless Mayo Slaw Sandwich"
    ],
    "source": "https://www.vegrecipesofindia.com/veg-coleslaw-sandwich-recipe/"
  },
  {
    "name": "Ahmedabad Pineapple Cheese Toastie",
    "region": "Gujarati",
    "course": "Snack",
    "prep": 8,
    "cook": 8,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "bread",
      "pineapple",
      "cheese",
      "butter",
      "chaatmasala"
    ],
    "amounts": {
      "en": [
        "4 slices sandwich bread",
        "100 g ripe pineapple, thinly sliced",
        "4 slices vegetarian cheese",
        "1 tbsp soft butter",
        "¼ tsp chaat masala"
      ]
    },
    "steps": {
      "en": [
        "Pat the pineapple slices dry and trim hard core if present. Place cheese and pineapple on two bread slices and sprinkle chaat masala.",
        "Cover with the remaining bread and press lightly so the pineapple stays in place. Butter the two outer faces of each sandwich.",
        "Toast on a medium-low tawa until golden and melted, about 2–3 minutes per side. Rest briefly, halve and serve warm."
      ]
    },
    "photo": "ahmedabad-pineapple-cheese-toastie.webp",
    "keywords": [
      "Pineapple Cheese Sandwich",
      "Manek Chowk Pineapple Toast"
    ],
    "source": "https://cookpad.com/eng/recipes/17212268"
  },
  {
    "name": "Masala Moong Sprouts Sandwich",
    "region": "Pan-Indian",
    "course": "Snack",
    "prep": 10,
    "cook": 14,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "bread",
      "sprouts",
      "carrot",
      "onion",
      "oil",
      "cumin",
      "redchillipowder",
      "salt",
      "water",
      "greenchutney",
      "butter"
    ],
    "amounts": {
      "en": [
        "4 slices whole-wheat bread",
        "1 cup moong sprouts",
        "¼ cup grated carrot",
        "¼ cup finely chopped onion",
        "2 tsp cooking oil",
        "½ tsp ground cumin",
        "¼ tsp red chilli powder",
        "¼ tsp salt",
        "¼ cup water",
        "1 tbsp thick green chutney",
        "2 tsp butter"
      ]
    },
    "steps": {
      "en": [
        "Soften onion in oil over medium heat. Stir in carrot, sprouts, cumin, chilli, salt and water. Cover and simmer until the sprouts are cooked through and tender.",
        "Uncover and stir until the water evaporates. Lightly crush a spoonful of the sprouts against the pan to bind the filling, then cool for a few minutes.",
        "Spread chutney on two bread slices, fill with the sprouts and close. Butter the outsides and toast both sides on a tawa until evenly crisp."
      ]
    },
    "photo": "masala-moong-sprouts-sandwich.webp",
    "keywords": [
      "Sprouted Moong Toast",
      "Sprouts Masala Sandwich"
    ],
    "source": "https://www.jeyashriskitchen.com/sprouted-green-moong-dal-sandwich/"
  },
  {
    "name": "Aloo Tikki Burger",
    "region": "Pan-Indian",
    "course": "Snack",
    "prep": 14,
    "cook": 24,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "pav",
      "potato",
      "peas",
      "cornflour",
      "breadcrumbs",
      "chaatmasala",
      "redchillipowder",
      "salt",
      "oil",
      "onion",
      "tomato",
      "egglessmayonnaise",
      "tomatosauce"
    ],
    "amounts": {
      "en": [
        "2 small burger buns or round pav",
        "250 g potatoes",
        "¼ cup green peas",
        "1 tbsp cornflour",
        "¼ cup breadcrumbs",
        "½ tsp chaat masala",
        "¼ tsp red chilli powder",
        "¼ tsp salt",
        "2 tbsp cooking oil",
        "¼ small onion, sliced",
        "1 small tomato, sliced",
        "1½ tbsp eggless mayonnaise",
        "1½ tsp tomato ketchup"
      ]
    },
    "steps": {
      "en": [
        "Boil the potatoes and peas until tender, drain well, peel the potatoes and mash them together roughly. Mix in chaat masala, chilli, salt and cornflour.",
        "Shape the mixture into two thick discs and press each into breadcrumbs. Shallow-fry in medium-hot oil for 3–4 minutes per side until crisp and evenly golden.",
        "Split and toast the buns. Mix mayo and ketchup, spread on the cut faces and add a hot tikki, onion and tomato to each. Close and serve."
      ]
    },
    "photo": "aloo-tikki-burger.webp",
    "keywords": [
      "Indian Potato Patty Burger",
      "Aloo Tikki Bun"
    ],
    "source": "https://hebbarskitchen.com/ALOO-TIKKI-BURGER-RECIPE-MCALOO-TIKKI/"
  },
  {
    "name": "Gujarati Sandwich Dhokla",
    "region": "Gujarati",
    "course": "Snack",
    "prep": 19,
    "cook": 25,
    "soak": 15,
    "serves": 4,
    "pantry": [
      "suji",
      "besan",
      "curd",
      "water",
      "lemon",
      "salt",
      "turmeric",
      "enofruitsaltorbakingsoda",
      "greenchutney",
      "oil",
      "mustardseeds",
      "currylv"
    ],
    "amounts": {
      "en": [
        "½ cup fine suji",
        "½ cup besan",
        "¼ cup plain curd",
        "¾ cup water, divided, for batters",
        "1 tbsp lemon juice, divided",
        "½ tsp salt, divided",
        "⅛ tsp turmeric",
        "1 tsp plain fruit salt, divided",
        "3 tbsp thick coriander chutney",
        "2 tsp cooking oil, divided",
        "½ tsp mustard seeds",
        "6 curry leaves"
      ]
    },
    "steps": {
      "en": [
        "Whisk suji with curd, ¼ cup water and half the salt. Rest 15 minutes. In another bowl whisk besan with the remaining water, salt, turmeric and half the lemon juice.",
        "Bring a steamer to a steady boil and grease two small equal-size trays with 1 tsp oil. Stir the remaining lemon juice and ½ tsp fruit salt into the suji just before pouring into one tray. Steam 8–10 minutes until set.",
        "Stir the remaining fruit salt into the besan batter just before pouring into the second tray. Steam 10–12 minutes until a skewer comes out clean. Cool both layers slightly, spread chutney on the white layer and place the yellow layer over it.",
        "Crackle mustard in the remaining oil and briefly fry the curry leaves. Spoon the tempering over the layered dhokla, cut into squares and serve."
      ]
    },
    "photo": "gujarati-sandwich-dhokla.webp",
    "keywords": [
      "Sandwich Dhokla",
      "Chutney Layered Dhokla"
    ],
    "source": "https://binjalsvegkitchen.com/instant-sandwich-dhokla/"
  }
];
const CAFE_MEASURED_INGREDIENT_ROWS = new Map();
function registerCafeMeasuredIngredients(recipe) {
  const identity = recipe.pantry.join('|');
  recipe.amounts.en.forEach((line, index) => {
    const key = identity + '\n' + line;
    const ingredientId = recipe.pantry[index].replace(/\?$/, '');
    const previous = CAFE_MEASURED_INGREDIENT_ROWS.get(key);
    if (previous && previous !== ingredientId) throw Error('Ambiguous café ingredient: ' + line);
    CAFE_MEASURED_INGREDIENT_ROWS.set(key, ingredientId);
  });
}
CAFE_SANDWICHES.forEach(registerCafeMeasuredIngredients);
