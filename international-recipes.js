// Home-kitchen adaptations. Cuisine keywords let users find dishes by country or region.
const INTERNATIONAL_RECIPES = [
  {
    name: "Mujaddara", keywords: "Lebanese Levantine Middle Eastern lentils rice",
    course: "Complete", prep: 10, cook: 40, serves: 4, pantry: ["masoorwhole", "rice", "onion", "oliveoil", "cumin"],
    amounts: {
      en: ["¾ cup whole brown lentils, ¾ cup rice and 2 large onions", "3 tbsp olive oil, 1 tsp ground cumin, ¾ tsp salt and water"]
    },
    steps: {
      en: ["Rinse the lentils and simmer in 2½ cups water for 15 min. Rinse the rice separately.", "Add rice, cumin and salt to the lentils. Cover and simmer on low until both are tender, about 20 min. Add a splash of hot water if needed.", "Meanwhile, fry thinly sliced onions in oil until deep golden. Fold half into the rice and scatter the rest on top."]
    }
  },
  {
    name: "Egyptian Ful Medames", keywords: "Egyptian North African Middle Eastern mashed fava beans",
    course: "Main", prep: 7, cook: 12, serves: 3, pantry: ["cookedfavabeans", "lemon", "garlic", "cumin", "oliveoil"],
    amounts: {
      en: ["2 cups drained cooked fava beans and ½ cup water", "1 garlic clove, 1 lemon, ¾ tsp ground cumin, 2 tbsp olive oil and salt"]
    },
    steps: {
      en: ["Simmer the cooked beans with water for 8–10 min until piping hot.", "Crush garlic with cumin, salt and lemon juice. Stir into the beans and roughly mash.", "Drizzle with olive oil and serve warm with flatbread."]
    }
  },
  {
    name: "Turkish Red Lentil Soup", keywords: "Turkish mercimek corbasi Turkey",
    course: "Main", prep: 10, cook: 25, serves: 4, pantry: ["masoor", "onion", "carrot", "cumin", "lemon", "oliveoil"],
    amounts: {
      en: ["1 cup split red lentils, 1 onion, 1 carrot and 4 cups water", "1 tbsp olive oil, ½ tsp ground cumin, ½ tsp salt and 1 lemon"]
    },
    steps: {
      en: ["Chop onion and carrot. Soften them in oil and stir in cumin.", "Add rinsed lentils, salt and water. Simmer for 20 min or until the lentils and carrot are tender.", "Blend until smooth using an immersion blender, then season with lemon juice."]
    }
  },
  {
    name: "Spanish Pisto", keywords: "Spanish Spain pisto manchego vegetable stew",
    course: "Main", prep: 15, cook: 35, serves: 4, pantry: ["onion", "capsicum", "zucchini", "tomato", "garlic", "oliveoil"],
    amounts: {
      en: ["1 onion, 2 peppers, 2 small zucchini and 5 ripe tomatoes", "2 garlic cloves, 3 tbsp olive oil and ½ tsp salt"]
    },
    steps: {
      en: ["Dice the vegetables. Cook onion and peppers in oil for 10 min until softened.", "Add garlic and zucchini and cook 7 min, stirring occasionally.", "Add chopped tomatoes and salt. Simmer uncovered for 15–18 min until thick and spoonable."]
    }
  },
  {
    name: "French Ratatouille", keywords: "French France Provencal Provençal tomato vegetable stew",
    course: "Main", prep: 15, cook: 35, serves: 4, pantry: ["brinjal", "zucchini", "capsicum", "tomato", "onion", "garlic", "oliveoil", "thyme"],
    amounts: {
      en: ["1 small eggplant, 1 zucchini, 1 bell pepper, 1 onion and 4 tomatoes", "3 garlic cloves, 3 tbsp olive oil, ½ tsp dried thyme and ½ tsp salt"]
    },
    steps: {
      en: ["Dice the eggplant and zucchini and brown them separately in a little oil. Set aside.", "In the same pan, soften onion and pepper in the remaining oil. Stir in garlic, tomatoes, thyme and salt.", "Return the browned vegetables. Simmer gently for 20 min until tender and the tomato juices thicken."]
    }
  },
  {
    name: "Mexican Esquites", keywords: "Mexican Mexico street corn lime",
    course: "Snack", prep: 10, cook: 10, serves: 3, pantry: ["corn", "butter", "egglessmayonnaise", "lemon", "redchillipowder", "feta"],
    amounts: {
      en: ["2 cups corn kernels, 1 tbsp butter and ¼ tsp salt", "2 tbsp eggless mayonnaise, 1 tbsp lime or lemon juice, ¼ tsp red chilli powder and ¼ cup crumbled vegetarian feta"]
    },
    steps: {
      en: ["Sauté corn in butter over medium-high heat until tender and browned in spots.", "Take off the heat and toss with eggless mayonnaise, citrus juice and salt.", "Spoon into cups and top with chilli and crumbled vegetarian feta."]
    }
  },
  {
    name: "Japanese Miso Onigiri", keywords: "Japanese Japan yaki onigiri grilled rice ball",
    course: "Snack", prep: 10, cook: 25, serves: 3, pantry: ["shortgrainrice", "misopaste", "sesameoil"],
    amounts: {
      en: ["1 cup Japanese short-grain rice and water for cooking", "1 tbsp plain miso paste, 1 tbsp water for the glaze and 1 tsp sesame oil"]
    },
    steps: {
      en: ["Rinse and cook the rice according to the packet. Let it cool just enough to handle.", "Use lightly wet hands to shape the warm rice into six compact triangles. Stir miso and glaze water together.", "Pan-toast the triangles in sesame oil until crisp. Brush thinly with miso and toast briefly on both sides."]
    }
  },
  {
    name: "Korean Vegetable Japchae", keywords: "Korean Korea glass noodles japchae",
    course: "Complete", prep: 20, cook: 15, serves: 3, pantry: ["glassnoodles", "carrot", "spinach", "mushroom", "onion", "soysauce", "sesameoil", "garlic", "sugar"],
    amounts: {
      en: ["150 g sweet potato glass noodles, 1 carrot, 100 g spinach, 150 g mushrooms and 1 onion", "2 garlic cloves, 2 tbsp soy sauce, 1 tbsp sesame oil and 1 tsp sugar"]
    },
    steps: {
      en: ["Cook the noodles according to the packet and drain. Blanch spinach briefly and squeeze dry.", "Slice mushrooms and onion, cut carrot into matchsticks and stir-fry with garlic in half the oil until tender-crisp.", "Toss noodles and spinach with the vegetables, soy sauce, sugar and remaining sesame oil over low heat until evenly coated."]
    }
  },
  {
    name: "Indonesian Gado Gado", keywords: "Indonesian Indonesia peanut sauce vegetable salad",
    course: "Complete", prep: 15, cook: 20, serves: 3, pantry: ["tofu", "potato", "beans", "cabbage", "cucumber", "peanutbutter", "soysauce", "jaggery", "lemon"],
    amounts: {
      en: ["200 g firm tofu, 2 potatoes, 100 g green beans, 150 g cabbage and 1 cucumber", "¼ cup unsweetened peanut butter, 1 tbsp soy sauce, 2 tsp jaggery, juice of ½ lemon and ¼ cup warm water"]
    },
    steps: {
      en: ["Boil potato chunks until tender. Blanch sliced cabbage and green beans until tender-crisp. Drain and slice the cucumber.", "Pat the tofu dry, cube it and pan-sear on a nonstick pan until golden.", "Whisk the sauce ingredients until pourable and spoon over the vegetables and tofu."]
    }
  },
  {
    name: "Vietnamese Tofu Summer Rolls", keywords: "Vietnamese Vietnam goi cuon gỏi cuốn rice paper",
    course: "Snack", prep: 25, cook: 8, serves: 3, pantry: ["ricepaper", "tofu", "carrot", "cucumber", "mint", "soysauce", "lemon"],
    amounts: {
      en: ["6 rice paper wrappers, 180 g firm tofu, 1 carrot, 1 cucumber and one handful mint leaves", "2 tbsp soy sauce, 1 tbsp lemon juice and 1 tbsp water for dipping"]
    },
    steps: {
      en: ["Cut tofu into strips and pan-sear until golden. Thinly slice the carrot and cucumber.", "Dip one wrapper in room-temperature water for a few seconds. Lay flat and add tofu, vegetables and mint. Fold in both sides and roll snugly.", "Repeat with the remaining wrappers. Stir soy sauce, lemon juice and water together for dipping."]
    }
  },
  {
    name: "West African Peanut Stew", keywords: "West African Senegalese mafe mafé groundnut sweet potato",
    course: "Main", prep: 12, cook: 30, serves: 4, pantry: ["sweetpotato", "tomato", "onion", "garlic", "ginger", "peanutbutter", "spinach"],
    amounts: {
      en: ["450 g sweet potato, 3 tomatoes, 1 onion and 100 g spinach", "3 garlic cloves, 1 tbsp grated ginger, ⅓ cup unsweetened peanut butter, 1 tbsp oil, 2 cups water and salt"]
    },
    steps: {
      en: ["Soften chopped onion in oil. Add garlic, ginger and diced tomatoes and simmer until the tomatoes break down.", "Add peeled, diced sweet potato and water. Whisk peanut butter with a ladle of warm broth and stir it back into the pot.", "Simmer until the sweet potato is tender, then stir in chopped spinach and cook until wilted. Season with salt."]
    }
  },
  {
    name: "Moroccan Chickpea Couscous", keywords: "Moroccan Morocco North African",
    course: "Complete", prep: 12, cook: 23, serves: 4, pantry: ["couscous", "cookedchickpeas", "carrot", "zucchini", "onion", "tomato", "cumin", "cinnamon", "oliveoil"],
    amounts: {
      en: ["1 cup instant couscous, 1½ cups cooked chickpeas, 1 onion, 2 carrots, 1 zucchini and 2 tomatoes", "2 tbsp olive oil, 1 tsp ground cumin, ¼ tsp cinnamon, water and salt"]
    },
    steps: {
      en: ["Soften chopped onion in oil, then add cumin, cinnamon, chopped tomatoes and carrots with ½ cup water.", "Cover and simmer for 10 min. Add chickpeas and chopped zucchini and cook until the vegetables are tender.", "Meanwhile hydrate the couscous according to the packet and fluff with a fork. Spoon the chickpeas and vegetables over it."]
    }
  }
];

INTERNATIONAL_RECIPES.push(...[
  {
    name: "Spinach and Corn Au Gratin", keywords: "French continental vegetarian baked spinach corn cafe",
    course: "Main", prep: 15, cook: 30, serves: 4, pantry: ["spinach", "corn", "milk", "butter", "cheese", "maida"],
    amounts: { en: ["2 cups chopped spinach, 1 cup corn and 1 cup milk", "2 tbsp butter, 2 tbsp maida, ¾ cup grated cheese and salt"] },
    steps: { en: ["Wilt the spinach and corn in a little butter until tender.", "Make a smooth white sauce with the remaining butter, maida and milk. Season and stir in half the cheese.", "Fold in the vegetables, transfer to a baking dish, top with the remaining cheese and bake until bubbling and lightly golden."] }
  },
  {
    name: "Vegetable Moussaka", keywords: "Greek Mediterranean vegetarian eggplant aubergine baked casserole",
    course: "Main", prep: 20, cook: 45, serves: 4, pantry: ["brinjal", "potato", "tomato", "onion", "garlic", "milk", "maida", "cheese", "oliveoil"],
    amounts: { en: ["2 brinjals, 2 potatoes, 4 tomatoes and 1 onion", "2 garlic cloves, 2 tbsp olive oil, 1 tbsp maida, 1 cup milk, ½ cup cheese and salt"] },
    steps: { en: ["Slice and roast the brinjal and potato until tender.", "Cook onion, garlic and tomatoes with salt until thick. Make a white sauce with maida and milk.", "Layer vegetables, tomato sauce and white sauce in a dish, top with cheese and bake until set and golden."] }
  },
  {
    name: "Eggplant Parmigiana", keywords: "Italian Italian-American vegetarian aubergine parmesan baked",
    course: "Main", prep: 20, cook: 35, serves: 4, pantry: ["brinjal", "tomato", "onion", "garlic", "cheese", "breadcrumbs", "oliveoil"],
    amounts: { en: ["2 brinjals, 4 tomatoes and 1 onion", "2 garlic cloves, ½ cup breadcrumbs, 1 cup grated cheese, 2 tbsp olive oil and salt"] },
    steps: { en: ["Slice the brinjal, salt lightly and roast or pan-cook until tender.", "Simmer onion, garlic and tomatoes with salt until saucy.", "Layer brinjal, sauce, breadcrumbs and cheese. Bake until bubbling and browned."] }
  },
  {
    name: "Gnocchi in Tomato Sauce", keywords: "Italian vegetarian potato pasta tomato",
    course: "Main", prep: 20, cook: 25, serves: 3, pantry: ["gnocchi", "tomato", "onion", "garlic", "oliveoil", "cheese"],
    amounts: { en: ["400 g potato gnocchi, 4 tomatoes and 1 onion", "2 garlic cloves, 1 tbsp olive oil, ½ cup cheese and salt"] },
    steps: { en: ["Cook the gnocchi until it floats, then drain.", "Soften onion and garlic in oil, add chopped tomatoes and simmer until thick.", "Toss the gnocchi through the sauce and finish with cheese."] }
  },
  {
    name: "Gnocchi in Cheese Sauce", keywords: "Italian vegetarian potato pasta creamy cheese",
    course: "Main", prep: 15, cook: 20, serves: 3, pantry: ["gnocchi", "milk", "butter", "maida", "cheese", "blackpepper"],
    amounts: { en: ["400 g potato gnocchi and 1 cup milk", "1 tbsp butter, 1 tbsp maida, ¾ cup cheese, black pepper and salt"] },
    steps: { en: ["Cook the gnocchi until tender and drain.", "Melt butter, whisk in maida and gradually add milk to make a smooth sauce.", "Stir in cheese and pepper, then fold through the gnocchi and serve hot."] }
  },
  {
    name: "Gnocchi in Pesto Sauce", keywords: "Italian vegetarian potato pasta basil pesto",
    course: "Main", prep: 15, cook: 15, serves: 3, pantry: ["gnocchi", "basil", "garlic", "oliveoil", "cheese"],
    amounts: { en: ["400 g potato gnocchi and 1 cup basil leaves", "1 garlic clove, 3 tbsp olive oil, ½ cup cheese and salt"] },
    steps: { en: ["Cook the gnocchi until it floats and reserve a little cooking water.", "Blend or pound basil, garlic, oil, cheese and salt into a coarse pesto.", "Toss the gnocchi with pesto, loosening with cooking water as needed."] }
  },
  {
    name: "Patatas Bravas", keywords: "Spanish Spain vegetarian tapas potatoes tomato chilli",
    course: "Snack", prep: 10, cook: 30, serves: 3, pantry: ["potato", "tomato", "onion", "garlic", "oliveoil", "redchillipowder"],
    amounts: { en: ["4 potatoes, 3 tomatoes and 1 onion", "2 garlic cloves, 2 tbsp olive oil, ½ tsp red chilli powder and salt"] },
    steps: { en: ["Roast or pan-cook potato cubes until crisp outside and tender inside.", "Cook onion, garlic and tomatoes with chilli and salt until thick, then blend smooth.", "Spoon the warm bravas sauce over the potatoes and serve immediately."] }
  },
  {
    name: "Spanish Garlic Mushrooms", keywords: "Spanish Spain tapas vegetarian mushrooms garlic",
    course: "Snack", prep: 8, cook: 12, serves: 3, pantry: ["mushroom", "garlic", "butter", "lemon", "coriander"],
    amounts: { en: ["300 g mushrooms and 5 garlic cloves", "1 tbsp butter, 1 lemon, chopped coriander and salt"] },
    steps: { en: ["Wipe and slice the mushrooms.", "Sauté garlic in butter, add mushrooms and cook over high heat until browned and juicy.", "Finish with lemon juice, coriander and salt."] }
  },
  {
    name: "Spanakopita", keywords: "Greek Greece vegetarian spinach cheese pastry",
    course: "Snack", prep: 25, cook: 35, serves: 4, pantry: ["spinach", "paneer", "onion", "maida", "butter", "lemon"],
    amounts: { en: ["4 cups chopped spinach, 200 g crumbled paneer and 1 onion", "8 thin maida sheets, 3 tbsp melted butter, 1 lemon and salt"] },
    steps: { en: ["Wilt spinach, squeeze it dry and mix with paneer, onion, lemon and salt.", "Layer the filling between buttered thin pastry sheets and fold into a compact pie.", "Brush the top with butter and bake until crisp and golden."] }
  },
  {
    name: "Greek Lemon Potatoes", keywords: "Greek Greece vegetarian lemon roasted potatoes",
    course: "Side", prep: 10, cook: 40, serves: 4, pantry: ["potato", "lemon", "garlic", "oliveoil", "oregano"],
    amounts: { en: ["5 potatoes, 2 lemons and 4 garlic cloves", "3 tbsp olive oil, ½ tsp dried oregano, water and salt"] },
    steps: { en: ["Cut potatoes into wedges and toss with lemon juice, garlic, oil, oregano and salt.", "Arrange in a baking dish with a splash of water.", "Bake, turning once, until golden, tender and coated in the lemony pan juices."] }
  },
  {
    name: "Stuffed Bell Peppers", keywords: "European Mediterranean vegetarian capsicum rice baked",
    course: "Main", prep: 20, cook: 35, serves: 4, pantry: ["capsicum", "rice", "tomato", "onion", "garlic", "cheese"],
    amounts: { en: ["4 bell peppers, 1 cup cooked rice, 3 tomatoes and 1 onion", "2 garlic cloves, ½ cup cheese and salt"] },
    steps: { en: ["Halve and deseed the peppers.", "Mix cooked rice with sautéed onion, garlic and chopped tomato. Season well.", "Fill the peppers, top with cheese and bake covered until tender, then uncover briefly to brown."] }
  },
  {
    name: "Swiss Cheese Fondue", keywords: "Swiss Switzerland vegetarian cheese fondue bread",
    course: "Snack", prep: 10, cook: 15, serves: 3, pantry: ["cheese", "milk", "maida", "bread", "garlic", "lemon"],
    amounts: { en: ["2 cups grated cheese, ½ cup milk and 1 tbsp maida", "1 garlic clove, 1 lemon, bread cubes and salt"] },
    steps: { en: ["Rub the serving pot with garlic.", "Warm milk, whisk in maida and gradually add cheese until smooth and thick.", "Season with lemon and salt and serve warm with toasted bread cubes."] }
  },
  {
    name: "Welsh Rarebit", keywords: "Welsh British vegetarian cheese toast cafe",
    course: "Snack", prep: 8, cook: 12, serves: 3, pantry: ["bread", "cheese", "milk", "butter", "maida", "mustard"],
    amounts: { en: ["4 bread slices and 1 cup grated cheese", "1 tbsp butter, 1 tbsp maida, ½ cup milk, 1 tsp mustard and salt"] },
    steps: { en: ["Toast the bread lightly.", "Make a thick sauce with butter, maida and milk. Stir in cheese, mustard and salt.", "Spread over the toast and grill until bubbling and browned."] }
  },
  {
    name: "Colcannon", keywords: "Irish Ireland vegetarian mashed potato cabbage",
    course: "Side", prep: 10, cook: 25, serves: 4, pantry: ["potato", "cabbage", "milk", "butter", "onion"],
    amounts: { en: ["5 potatoes, 3 cups shredded cabbage and 1 onion", "½ cup milk, 2 tbsp butter and salt"] },
    steps: { en: ["Boil potatoes until tender and mash them.", "Cook cabbage and onion in butter until soft, then stir in milk.", "Fold the cabbage mixture through the mashed potato and season."] }
  },
  {
    name: "Bubble and Squeak", keywords: "British English vegetarian potato cabbage skillet",
    course: "Snack", prep: 10, cook: 20, serves: 3, pantry: ["potato", "cabbage", "onion", "butter"],
    amounts: { en: ["3 cups mashed potato, 2 cups cooked cabbage and 1 onion", "2 tbsp butter and salt"] },
    steps: { en: ["Mix mashed potato with chopped cooked cabbage and onion.", "Shape into rough patties.", "Pan-fry in butter until crisp and browned on both sides."] }
  },
  {
    name: "Vegetarian Cornish Pasty", keywords: "British Cornwall vegetarian pastry potato carrot onion",
    course: "Snack", prep: 25, cook: 35, serves: 4, pantry: ["maida", "potato", "carrot", "onion", "butter", "blackpepper"],
    amounts: { en: ["2 cups maida, 2 potatoes, 1 carrot and 1 onion", "3 tbsp butter, black pepper, water and salt"] },
    steps: { en: ["Make a firm dough with maida, butter, salt and water.", "Dice the vegetables and season with pepper and salt.", "Fill rolled dough circles, crimp the edges and bake until golden and tender."] }
  },
  {
    name: "Eton Mess", keywords: "British English vegetarian dessert meringue cream fruit",
    course: "Sweet", prep: 15, cook: 0, serves: 4, pantry: ["cream", "sugar", "strawberry", "biscuit"],
    amounts: { en: ["2 cups cream, 2 cups strawberries and 4 eggless biscuits", "2 tbsp sugar and a pinch of salt"] },
    steps: { en: ["Whip the cream with sugar until softly thickened.", "Slice the strawberries and crush the biscuits into rough pieces.", "Layer cream, fruit and biscuit in glasses, keeping the texture deliberately rustic."] }
  },
  {
    name: "Eggless Chocolate Mousse", keywords: "French vegetarian eggless chocolate dessert cafe",
    course: "Sweet", prep: 15, cook: 5, serves: 4, pantry: ["cream", "darkchocolate", "sugar"],
    amounts: { en: ["1 cup cream and 150 g dark chocolate", "2 tbsp sugar and a pinch of salt"] },
    steps: { en: ["Melt the chocolate gently with two tablespoons of cream.", "Whip the remaining cream with sugar until softly thickened.", "Fold the cooled chocolate through the cream, spoon into glasses and chill until set."] }
  },
  {
    name: "European Rice Pudding", keywords: "European vegetarian dessert rice milk cinnamon",
    course: "Sweet", prep: 5, cook: 35, serves: 4, pantry: ["rice", "milk", "sugar", "cinnamon"],
    amounts: { en: ["½ cup rice, 4 cups milk and ½ cup sugar", "½ tsp cinnamon and a pinch of salt"] },
    steps: { en: ["Rinse the rice and combine it with milk, sugar and salt.", "Simmer gently, stirring often, until creamy and the rice is tender.", "Cool slightly, dust with cinnamon and serve warm or chilled."] }
  },
  {
    name: "Banoffee Pie", keywords: "British English vegetarian banana toffee biscuit dessert",
    course: "Sweet", prep: 25, cook: 10, serves: 6, pantry: ["biscuit", "butter", "banana", "cream", "condensedmilk"],
    amounts: { en: ["200 g crushed biscuits, 80 g butter, 3 bananas and 1 cup cream", "½ cup condensed milk and a pinch of salt"] },
    steps: { en: ["Mix biscuit crumbs with melted butter and press into a pie dish. Chill until firm.", "Warm condensed milk with salt until thick and caramel-like, then cool slightly.", "Layer caramel and banana over the base, top with softly whipped cream and chill before slicing."] }
  }
]);

INTERNATIONAL_RECIPES.push(...[
  {name:"Cream of Tomato Soup",keywords:"continental vegetarian soup tomato cream",course:"Main",prep:10,cook:25,serves:4,pantry:["tomato","onion","garlic","butter","milk"],amounts:{en:["6 tomatoes, 1 onion and 2 garlic cloves","1 tbsp butter, 1 cup milk, water and salt"]},steps:{en:["Soften onion and garlic in butter, add tomatoes and water, then simmer until tender.","Blend until smooth and return to the pot.","Stir in milk, season and heat gently without boiling."]}},
  {name:"Cream of Mushroom Soup",keywords:"continental vegetarian soup mushroom cream",course:"Main",prep:10,cook:20,serves:4,pantry:["mushroom","onion","garlic","butter","milk","maida"],amounts:{en:["300 g mushrooms, 1 onion and 2 garlic cloves","1 tbsp butter, 1 tbsp maida, 2 cups milk, water and salt"]},steps:{en:["Sauté onion, garlic and sliced mushrooms in butter until softened.","Stir in maida, then gradually add milk and water.","Simmer until creamy; blend partly or fully and season."]}},
  {name:"Vegetarian French Onion Soup",keywords:"French vegetarian soup onion continental",course:"Main",prep:10,cook:45,serves:4,pantry:["onion","garlic","butter","bread","cheese"],amounts:{en:["5 onions, 2 garlic cloves and 2 tbsp butter","4 bread slices, ½ cup cheese, water and salt"]},steps:{en:["Slice onions and cook slowly in butter until deeply golden.","Add garlic and water, then simmer until the broth is rich.","Top toasted bread with cheese, melt it and serve over the soup."]}},
  {name:"Vegetable Clear Soup",keywords:"continental vegetarian clear soup mixed vegetables",course:"Main",prep:10,cook:15,serves:4,pantry:["carrot","cabbage","beans","capsicum","onion","garlic"],amounts:{en:["1 carrot, 1 cup cabbage, ½ cup beans, 1 capsicum and 1 onion","2 garlic cloves, 4 cups water and salt"]},steps:{en:["Slice the vegetables finely.","Sauté onion and garlic briefly, add water and bring to a simmer.","Add vegetables and cook just until tender-crisp. Season and serve clear."]}},
  {name:"Crostini",keywords:"Italian vegetarian toasted bread cafe appetizer",course:"Snack",prep:10,cook:10,serves:4,pantry:["bread","tomato","garlic","oliveoil","cheese"],amounts:{en:["8 bread slices, 2 tomatoes and 1 garlic clove","2 tbsp olive oil, ½ cup cheese and salt"]},steps:{en:["Toast bread slices until crisp.","Rub with garlic and top with chopped tomato, olive oil and salt.","Finish with a little cheese and serve immediately."]}},
  {name:"Greek Salad",keywords:"Greek vegetarian salad cucumber tomato feta",course:"Side",prep:15,cook:0,serves:4,pantry:["cucumber","tomato","onion","capsicum","feta","lemon","oliveoil"],amounts:{en:["2 cucumbers, 3 tomatoes, 1 onion and 1 capsicum","½ cup vegetarian feta, 2 tbsp olive oil, 1 lemon and salt"]},steps:{en:["Cut the vegetables into large rustic pieces.","Whisk lemon, olive oil and salt.","Toss vegetables with dressing and feta just before serving."]}},
  {name:"Vegetarian Caesar Salad",keywords:"continental vegetarian salad caesar lettuce croutons",course:"Side",prep:15,cook:8,serves:4,pantry:["cabbage","bread","egglessmayonnaise","lemon","garlic","cheese"],amounts:{en:["4 cups shredded cabbage, 2 bread slices and ½ cup cheese","3 tbsp eggless mayonnaise, 1 lemon, 1 garlic clove and salt"]},steps:{en:["Toast cubed bread into croutons.","Whisk eggless mayonnaise with lemon, garlic and salt.","Toss cabbage with dressing, croutons and cheese."]}},
  {name:"Russian Salad",keywords:"Russian vegetarian salad potato carrot peas mayonnaise",course:"Side",prep:15,cook:20,serves:4,pantry:["potato","carrot","peas","beans","egglessmayonnaise"],amounts:{en:["2 potatoes, 2 carrots, 1 cup peas and ½ cup beans","½ cup eggless mayonnaise and salt"]},steps:{en:["Boil vegetables until just tender, cool and dice.","Fold them gently with eggless mayonnaise.","Chill before serving."]}},
  {name:"Waldorf Salad",keywords:"American vegetarian salad apple walnut cream",course:"Side",prep:15,cook:0,serves:4,pantry:["apple","walnut","cucumber","cream","lemon"],amounts:{en:["3 apples, 1 cucumber and ½ cup walnuts","½ cup cream, 1 lemon and salt"]},steps:{en:["Dice apples and cucumber and roughly chop walnuts.","Whisk cream with lemon and salt.","Fold together and chill briefly before serving."]}},
  {name:"Caprese Salad",keywords:"Italian vegetarian salad tomato cheese basil",course:"Side",prep:10,cook:0,serves:3,pantry:["tomato","cheese","basil","oliveoil","lemon"],amounts:{en:["3 tomatoes, 200 g fresh cheese and basil leaves","1 tbsp olive oil, lemon and salt"]},steps:{en:["Slice tomatoes and cheese.","Arrange them loosely with basil leaves.","Drizzle with oil and lemon and season just before serving."]}},
  {name:"Potato Salad",keywords:"European vegetarian salad potato mustard",course:"Side",prep:10,cook:20,serves:4,pantry:["potato","onion","egglessmayonnaise","lemon","mustard"],amounts:{en:["5 potatoes and 1 onion","½ cup eggless mayonnaise, 1 lemon, 1 tsp mustard and salt"]},steps:{en:["Boil potatoes until tender, cool and cut into chunks.","Whisk mayonnaise, lemon, mustard and salt.","Fold through the potatoes and onion and chill."]}},
  {name:"Grilled Vegetable Salad",keywords:"continental vegetarian grilled vegetable salad",course:"Side",prep:15,cook:15,serves:4,pantry:["zucchini","capsicum","mushroom","onion","oliveoil","lemon"],amounts:{en:["1 zucchini, 1 capsicum, 200 g mushrooms and 1 onion","2 tbsp olive oil, 1 lemon and salt"]},steps:{en:["Slice vegetables into large pieces and toss with oil and salt.","Grill or pan-sear until lightly charred and tender.","Finish with lemon and serve warm or at room temperature."]}},
  {name:"Potato Gratin",keywords:"French vegetarian potato gratin baked cheese",course:"Side",prep:15,cook:45,serves:4,pantry:["potato","milk","cream","garlic","cheese","butter"],amounts:{en:["5 potatoes, 1 cup milk and ½ cup cream","1 garlic clove, 1 cup cheese, 1 tbsp butter and salt"]},steps:{en:["Slice potatoes thinly and rub the baking dish with garlic and butter.","Layer potatoes with milk, cream, cheese and salt.","Bake covered until tender, then uncover until golden."]}},
  {name:"Vegetable Au Gratin",keywords:"continental vegetarian baked vegetables white sauce cheese",course:"Main",prep:15,cook:30,serves:4,pantry:["carrot","beans","peas","capsicum","milk","maida","butter","cheese"],amounts:{en:["1 cup each mixed vegetables, 1 cup milk and 2 tbsp maida","2 tbsp butter, ¾ cup cheese and salt"]},steps:{en:["Blanch the vegetables until barely tender.","Make a smooth white sauce with butter, maida and milk.","Fold in vegetables, top with cheese and bake until bubbling."]}},
  {name:"Baked Macaroni and Cheese",keywords:"American continental vegetarian pasta baked cheese",course:"Main",prep:10,cook:30,serves:4,pantry:["macaroni","milk","butter","maida","cheese"],amounts:{en:["250 g macaroni and 2 cups milk","2 tbsp butter, 2 tbsp maida, 1½ cups cheese and salt"]},steps:{en:["Cook macaroni until just tender and drain.","Make a white sauce with butter, maida and milk, then stir in cheese.","Mix with pasta and bake until golden on top."]}},
  {name:"Aglio e Olio Pasta",keywords:"Italian vegetarian pasta garlic olive oil",course:"Main",prep:5,cook:15,serves:3,pantry:["pasta","garlic","oliveoil","redchillipowder","lemon"],amounts:{en:["250 g pasta and 5 garlic cloves","4 tbsp olive oil, red chilli powder, 1 lemon and salt"]},steps:{en:["Cook pasta and reserve a little cooking water.","Warm garlic gently in olive oil until fragrant, without burning.","Toss pasta with the oil, chilli, lemon and enough cooking water to coat."]}},
  {name:"Spaghetti with Tomato Sauce",keywords:"Italian vegetarian spaghetti tomato pasta",course:"Main",prep:10,cook:25,serves:3,pantry:["spaghetti","tomato","onion","garlic","oliveoil","basil"],amounts:{en:["250 g spaghetti, 5 tomatoes and 1 onion","2 garlic cloves, 2 tbsp olive oil, basil and salt"]},steps:{en:["Cook spaghetti until al dente.","Cook onion, garlic and tomatoes in oil until saucy.","Toss with spaghetti and finish with basil."]}},
  {name:"Vegetable Lasagna",keywords:"Italian vegetarian lasagna vegetables cheese",course:"Main",prep:25,cook:45,serves:4,pantry:["lasagnasheets","zucchini","mushroom","tomato","onion","cheese","milk","maida"],amounts:{en:["8 lasagna sheets, 1 zucchini, 200 g mushrooms and 4 tomatoes","1 onion, 1 cup cheese, 1 cup milk, 1 tbsp maida and salt"]},steps:{en:["Cook vegetables with onion and tomatoes until thick.","Make a white sauce with milk and maida.","Layer sheets, vegetables, white sauce and cheese, then bake until set."]}},
  {name:"Baked Penne Pasta",keywords:"Italian vegetarian baked pasta penne cheese tomato",course:"Main",prep:10,cook:30,serves:4,pantry:["penne","tomato","onion","garlic","cheese","oliveoil"],amounts:{en:["250 g penne, 5 tomatoes and 1 onion","2 garlic cloves, 1 tbsp olive oil, 1 cup cheese and salt"]},steps:{en:["Cook penne until just tender.","Simmer onion, garlic and tomatoes into a thick sauce.","Mix with pasta, top with cheese and bake until bubbling."]}},
  {name:"Vegetable Stroganoff",keywords:"European vegetarian mushroom stroganoff cream",course:"Main",prep:15,cook:25,serves:4,pantry:["mushroom","onion","capsicum","cream","butter","rice"],amounts:{en:["300 g mushrooms, 1 onion and 1 capsicum","1 cup cream, 1 tbsp butter, cooked rice and salt"]},steps:{en:["Sauté onion, capsicum and mushrooms in butter until browned.","Add cream and simmer until glossy and thick.","Season and serve over cooked rice."]}},
  {name:"Grilled Cottage Cheese Steak",keywords:"continental vegetarian paneer steak grilled",course:"Main",prep:15,cook:15,serves:3,pantry:["paneer","capsicum","onion","butter","lemon","blackpepper"],amounts:{en:["3 thick paneer slices, 1 capsicum and 1 onion","1 tbsp butter, 1 lemon, black pepper and salt"]},steps:{en:["Cut paneer and vegetables into thick pieces and season.","Grill in butter until marked and lightly browned.","Finish with lemon and pepper and serve hot."]}},
  {name:"Eggless Crêpes with Chocolate or Fruit",keywords:"French vegetarian eggless crepes dessert",course:"Sweet",prep:10,cook:20,serves:4,pantry:["maida","milk","butter","sugar","darkchocolate","banana"],amounts:{en:["1 cup maida, 1½ cups milk and 2 tbsp melted butter","2 tbsp sugar, dark chocolate or banana and salt"]},steps:{en:["Whisk maida, milk, butter, sugar and salt into a thin batter.","Cook thin crêpes in a lightly buttered pan.","Fill with melted chocolate or sliced fruit, fold and serve."]}},
  {name:"Potato Rösti",keywords:"Swiss vegetarian potato rosti cafe",course:"Snack",prep:15,cook:20,serves:3,pantry:["potato","butter","cheese","blackpepper"],amounts:{en:["4 potatoes and 2 tbsp butter","½ cup cheese, black pepper and salt"]},steps:{en:["Parboil potatoes, cool and grate them.","Season and press into a hot buttered pan.","Cook until crisp underneath, turn carefully and brown the other side."]}},
  {name:"Potato Dauphinoise",keywords:"French vegetarian potato cream baked",course:"Side",prep:15,cook:50,serves:4,pantry:["potato","cream","milk","garlic","cheese","butter"],amounts:{en:["5 potatoes, 1 cup cream and 1 cup milk","1 garlic clove, ½ cup cheese, 1 tbsp butter and salt"]},steps:{en:["Slice potatoes very thinly and rub a baking dish with garlic and butter.","Layer with cream, milk, cheese and salt.","Bake slowly until tender and deeply golden on top."]}},
  {name:"Vegetarian Tarte Flambée",keywords:"French Alsatian vegetarian flatbread onion mushroom",course:"Snack",prep:20,cook:20,serves:4,pantry:["maida","onion","mushroom","cream","cheese","butter"],amounts:{en:["2 cups maida, 2 onions and 200 g mushrooms","½ cup cream, ½ cup cheese, 1 tbsp butter and salt"]},steps:{en:["Make a thin maida dough and roll it very thin.","Spread with cream and top with sliced onion, mushrooms and cheese.","Bake hot until the edges are crisp and the topping is lightly browned."]}},
  {name:"Savoury Vegetable Galette",keywords:"French vegetarian rustic vegetable tart",course:"Snack",prep:25,cook:35,serves:4,pantry:["maida","tomato","zucchini","onion","cheese","butter"],amounts:{en:["2 cups maida, 2 tomatoes, 1 zucchini and 1 onion","3 tbsp butter, ½ cup cheese and salt"]},steps:{en:["Make a crumbly pastry with maida, butter, salt and cold water.","Roll into a rough circle and arrange sliced vegetables in the centre.","Fold the edges over, add cheese and bake until golden."]}},
  {name:"Vegetable Paella",keywords:"Spanish vegetarian paella rice vegetables",course:"Complete",prep:15,cook:35,serves:4,pantry:["rice","peas","capsicum","beans","tomato","onion","garlic","oliveoil"],amounts:{en:["1½ cups rice, 1 cup peas, 1 capsicum and 1 cup beans","3 tomatoes, 1 onion, 2 garlic cloves, 2 tbsp olive oil and salt"]},steps:{en:["Sauté onion, garlic and capsicum in oil, then add tomatoes.","Stir in rice and vegetables with water and season.","Simmer without stirring until rice is tender and a light crust forms."]}},
  {name:"Mushroom Risotto",keywords:"Italian vegetarian mushroom risotto rice",course:"Main",prep:10,cook:35,serves:4,pantry:["rice","mushroom","onion","butter","cheese","garlic"],amounts:{en:["1 cup rice, 250 g mushrooms and 1 onion","2 garlic cloves, 2 tbsp butter, ½ cup cheese, water and salt"]},steps:{en:["Sauté onion, garlic and mushrooms in butter.","Add rice and stir until lightly toasted.","Add hot water gradually, stirring until creamy and the rice is tender. Finish with cheese."]}},
  {name:"Vegetarian Churros",keywords:"Spanish vegetarian eggless churros dessert",course:"Sweet",prep:15,cook:20,serves:4,pantry:["maida","sugar","butter","cinnamon"],amounts:{en:["1 cup maida, 1 cup water and 2 tbsp butter","½ cup sugar, ½ tsp cinnamon and oil for shallow frying"]},steps:{en:["Boil water with butter and stir in maida to form a stiff dough.","Pipe short ridged strips and fry until crisp and golden.","Roll warm churros in cinnamon sugar and serve."]}},
  {name:"Eggless Apple Strudel",keywords:"Austrian vegetarian eggless apple pastry dessert",course:"Sweet",prep:25,cook:40,serves:6,pantry:["maida","apple","sugar","butter","cinnamon","walnut"],amounts:{en:["2 cups maida, 4 apples and ½ cup walnuts","4 tbsp butter, ½ cup sugar and ½ tsp cinnamon"]},steps:{en:["Make a soft dough with maida, water, butter and salt; rest it.","Roll very thin and fill with sliced apples, walnuts, sugar and cinnamon.","Roll, brush with butter and bake until crisp and golden."]}},
  {name:"Apple Crumble",keywords:"British vegetarian apple dessert crumble",course:"Sweet",prep:15,cook:35,serves:6,pantry:["apple","maida","butter","sugar","cinnamon","walnut"],amounts:{en:["5 apples, 1 cup maida and ½ cup sugar","4 tbsp butter, ½ tsp cinnamon and ½ cup walnuts"]},steps:{en:["Slice apples and toss with half the sugar and cinnamon.","Rub butter into maida with the remaining sugar to make crumbs.","Top apples with crumbs and walnuts and bake until bubbling and golden."]}},
  {name:"Eggless Lemon Cheesecake",keywords:"European vegetarian eggless lemon cheesecake dessert",course:"Sweet",prep:25,cook:35,serves:6,pantry:["biscuit","butter","cheese","cream","lemon","sugar"],amounts:{en:["200 g biscuits, 80 g butter and 300 g cream cheese","1 cup cream, 1 lemon and ½ cup sugar"]},steps:{en:["Mix crushed biscuits with melted butter and press into a lined tin.","Beat cream cheese, cream, lemon and sugar until smooth.","Pour over the base and bake gently until just set; chill before slicing."]}}
]);

const INTERNATIONAL_PANTRY = [
  ["masoorwhole", "Whole masoor (brown lentils)"],
  ["zucchini", "Zucchini (courgette)"],
  ["cookedfavabeans", "Cooked fava beans"],
  ["egglessmayonnaise", "Eggless mayonnaise"],
  ["feta", "Vegetarian feta"],
  ["shortgrainrice", "Japanese short-grain rice"],
  ["misopaste", "Plain miso paste"],
  ["glassnoodles", "Sweet potato glass noodles"],
  ["ricepaper", "Rice paper wrappers"],
  ["couscous", "Instant couscous"],
  ["gnocchi", "Potato gnocchi"], ["basil", "Fresh basil"], ["oregano", "Dried oregano"], ["mustard", "Mustard"],
  ["cream", "Fresh cream"], ["strawberry", "Strawberries"], ["biscuit", "Plain biscuits"], ["darkchocolate", "Dark chocolate"], ["condensedmilk", "Condensed milk"]
];
