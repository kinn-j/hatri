/* New vegetarian South Indian recipes. Aliases are search terms only; each
 * object below is one stable recipe identity with its own measured method and
 * catalogue photo. */
const SOUTH_INDIAN_PANTRY = [
  ["tapioca", "Tapioca (cassava / kappa)", "Daily vegetables"],
  ["ada", "Rice ada (palada flakes)", "Grains & flours"],
  ["bananaflower", "Banana flower", "Daily vegetables"],
  ["chowchow", "Chayote (chow chow)", "Daily vegetables"],
  ["avarekalu", "Hyacinth beans (avarekalu)", "Dals, pulses & more"],
  ["horsegram", "Horse gram (hurali)", "Dals, pulses & more"]
];

const SOUTH_INDIAN_RECIPES = [
  {
    name: "Idiyappam", region: "Kerala", course: "Bread", prep: 20, cook: 12, soak: 0, serves: 2,
    pantry: ["riceflour", "coconut", "salt", "water"], photo: "idiyappam.webp",
    keywords: ["nool puttu", "string hoppers", "Kerala breakfast"],
    amounts: {en: ["1 cup rice flour", "½ cup grated coconut", "½ tsp salt", "1 cup hot water"]},
    steps: {en: ["Mix rice flour and salt; add hot water gradually to make a soft, smooth dough.", "Press the warm dough through an idiyappam mould into loose nests over a greased steamer plate.", "Steam for 8–10 minutes until the strands are set but still tender.", "Serve warm with coconut milk, vegetable stew, or a light curry."]}
  },
  {
    name: "Kerala Parotta", region: "Kerala", course: "Bread", prep: 25, cook: 20, soak: 0, serves: 2,
    pantry: ["maida", "oil", "salt", "water"], photo: "kerala-parotta.webp",
    keywords: ["Malabar parotta", "paratha", "layered flatbread"],
    amounts: {en: ["2 cups maida", "2 tbsp cooking oil", "¾ tsp salt", "¾ cup water"]},
    steps: {en: ["Knead maida, salt, water, and 1 teaspoon oil into a soft dough; rest for 20 minutes.", "Stretch each portion very thin, brush with oil, pleat into a rope, and coil it loosely.", "Rest the coils for 10 minutes, flatten gently, and cook on a hot tawa with oil.", "Press the cooked bread lightly between your palms to separate the flaky layers."]}
  },
  {
    name: "Sakinalu", region: "Telangana", course: "Snack", prep: 25, cook: 20, soak: 0, serves: 4,
    pantry: ["riceflour", "sesame", "cumin", "oil", "salt", "water"], photo: "sakinalu.webp",
    keywords: ["sakinalu", "Telangana rice snack", "Chakinalu"],
    amounts: {en: ["2 cups rice flour", "2 tbsp sesame seeds", "1 tsp cumin", "½ tsp salt", "1½ cups water", "Oil for frying"]},
    steps: {en: ["Mix rice flour, sesame, cumin, and salt; add water to make a soft piping dough.", "Pipe thin connected coils onto a damp cloth, keeping the rings neat but naturally irregular.", "Lift each coil carefully and slide it into medium-hot oil.", "Fry until crisp and pale golden; drain fully before serving."]}
  },
  {
    name: "Udupi Sambar", region: "Karnataka", course: "Main", prep: 15, cook: 30, soak: 30, serves: 4,
    pantry: ["toor", "pumpkin", "carrot", "beans", "coconut", "tamarind", "sambarpowder", "currylv", "mustardseeds", "salt", "water"], photo: "udupi-sambar.webp",
    keywords: ["Udupi huli", "coconut sambar", "Karnataka sambar"],
    amounts: {en: ["¾ cup toor dal", "1 cup pumpkin cubes", "1 carrot", "1 cup beans", "¼ cup grated coconut", "1 tbsp tamarind", "1½ tbsp sambar powder", "8 curry leaves", "1 tsp mustard seeds", "Salt", "Water"]},
    steps: {en: ["Rinse and pressure-cook toor dal until soft; whisk it smooth.", "Cook pumpkin, carrot, and beans with water until tender but not mushy.", "Grind coconut with sambar powder and a little water; stir it into the vegetables with tamarind.", "Add dal and simmer 8 minutes; finish with a mustard-seed and curry-leaf tempering."]}
  },
  {
    name: "Udupi Sagu", region: "Karnataka", course: "Main", prep: 15, cook: 25, soak: 0, serves: 4,
    pantry: ["potato", "carrot", "peas", "beans", "coconut", "gchilli", "coriander", "cumin", "oil", "salt", "water"], photo: "udupi-sagu.webp",
    keywords: ["vegetable sagu", "poori sagu", "Karnataka saagu"],
    amounts: {en: ["2 potatoes", "1 carrot", "½ cup peas", "½ cup beans", "½ cup grated coconut", "2 green chillies", "2 tbsp coriander leaves", "1 tsp cumin", "1 tbsp oil", "Salt", "Water"]},
    steps: {en: ["Boil potatoes until just tender, cool, peel, and cube them.", "Grind coconut, green chilli, coriander, cumin, and water into a smooth paste.", "Warm oil, add the paste, and cook for 3 minutes until fragrant.", "Add vegetables and enough water; simmer until the sagu is creamy and spoon-coating."]}
  },
  {
    name: "Mangalore Buns", region: "Karnataka", course: "Snack", prep: 20, cook: 20, soak: 240, serves: 4,
    pantry: ["maida", "banana", "curd", "sugar", "cumin", "oil", "salt"], photo: "mangalore-buns.webp",
    keywords: ["banana buns", "sweet puri", "Mangalore sweet buns"],
    amounts: {en: ["2 cups maida", "1 ripe banana", "½ cup curd", "2 tbsp sugar", "½ tsp cumin", "Oil for frying", "Pinch of salt"]},
    steps: {en: ["Mash banana with curd, sugar, cumin, and salt; mix in maida to form a soft dough.", "Cover and rest the dough for at least 4 hours so the buns become light.", "Divide, roll thick rounds, and fry one at a time in medium-hot oil.", "Turn once and cook until puffed and evenly golden."]}
  },
  {
    name: "Bonda Soup", region: "Karnataka", course: "Snack", prep: 20, cook: 30, soak: 240, serves: 4,
    pantry: ["urad", "toor", "onion", "ginger", "gchilli", "cumin", "lemon", "coriander", "oil", "salt", "water"], photo: "bonda-soup.webp",
    keywords: ["Mysore bonda soup", "Udupi bonda soup"],
    amounts: {en: ["1 cup urad dal", "½ cup toor dal", "1 small onion", "1 tsp grated ginger", "2 green chillies", "1 tsp cumin", "1 tbsp lemon juice", "2 tbsp coriander", "Oil for frying", "Salt", "Water"]},
    steps: {en: ["Soak urad dal for 4 hours, grind with little water, and fold in half the onion, ginger, chilli, and cumin.", "Shape small bondas and fry until crisp outside and cooked through.", "Cook toor dal with water, whisk smooth, and simmer with the remaining onion, ginger, and chilli.", "Season with salt and lemon; place hot bondas in the soup just before serving."]}
  },
  {
    name: "Kerala Thoran", region: "Kerala", course: "Side", prep: 12, cook: 15, soak: 0, serves: 4,
    pantry: ["cabbage", "beans", "coconut", "currylv", "mustardseeds", "gchilli", "oil", "salt"], photo: "kerala-thoran.webp",
    keywords: ["vegetable thoran", "cabbage thoran", "Kerala stir fry"],
    amounts: {en: ["2 cups shredded cabbage", "1 cup chopped beans", "½ cup grated coconut", "10 curry leaves", "1 tsp mustard seeds", "2 green chillies", "1 tbsp coconut oil", "Salt"]},
    steps: {en: ["Heat coconut oil and crackle mustard seeds with curry leaves and green chilli.", "Add cabbage, beans, and salt; toss over medium heat for 5 minutes.", "Cover briefly so the vegetables soften while keeping a little bite.", "Fold in coconut and cook uncovered for 2 minutes; keep the thoran dry and fluffy."]}
  },
  {
    name: "Olan", region: "Kerala", course: "Side", prep: 15, cook: 25, soak: 240, serves: 4,
    pantry: ["ashgourd", "lobia", "coconutmilk", "gchilli", "currylv", "coconutoil", "salt", "water"], photo: "olan.webp",
    keywords: ["Kerala sadya olan", "ash gourd olan"],
    amounts: {en: ["3 cups ash gourd cubes", "½ cup black-eyed peas", "1 cup coconut milk", "2 green chillies", "8 curry leaves", "1 tsp coconut oil", "Salt", "Water"]},
    steps: {en: ["Soak black-eyed peas for 4 hours, then cook until tender.", "Simmer ash gourd with green chilli, salt, and a splash of water until translucent.", "Add cooked peas and coconut milk; warm gently without allowing the milk to boil hard.", "Finish with curry leaves and coconut oil; serve mild and silky."]}
  },
  {
    name: "Kalan", region: "Kerala", course: "Side", prep: 15, cook: 25, soak: 0, serves: 4,
    pantry: ["rawbanana", "suran", "curd", "coconut", "cumin", "gchilli", "blackpepper", "mustardseeds", "currylv", "salt"], photo: "kalan.webp",
    keywords: ["Kerala kalan", "puli kalan", "sadya kalan"],
    amounts: {en: ["1 raw banana", "1 cup yam cubes", "1 cup sour curd", "½ cup grated coconut", "1 tsp cumin", "2 green chillies", "½ tsp black pepper", "1 tsp mustard seeds", "8 curry leaves", "Salt"]},
    steps: {en: ["Cook raw banana and yam with salt and a splash of water until tender.", "Grind coconut, cumin, and green chilli into a smooth paste.", "Stir the paste and pepper into the vegetables; simmer briefly.", "Lower the heat, add whisked curd, and warm gently without boiling; temper mustard and curry leaves over it."]}
  },
  {
    name: "Kappa Puzhukku", region: "Kerala", course: "Main", prep: 15, cook: 25, soak: 0, serves: 3,
    pantry: ["tapioca", "coconut", "gchilli", "garlic", "currylv", "coconutoil", "salt", "water"], photo: "kappa-puzhukku.webp",
    keywords: ["kappa vevichathu", "tapioca with coconut", "Kerala kappa"],
    amounts: {en: ["500 g tapioca", "½ cup grated coconut", "2 green chillies", "3 garlic cloves", "8 curry leaves", "1 tbsp coconut oil", "Salt", "Water"]},
    steps: {en: ["Peel tapioca, cut into chunks, and boil in salted water until completely tender.", "Drain well and gently mash the pieces without making them gluey.", "Pound coconut, green chilli, garlic, and curry leaves into a coarse mixture.", "Warm coconut oil, toss in the coconut mixture, and fold it through the tapioca."]}
  },
  {
    name: "Theeyal", region: "Kerala", course: "Main", prep: 15, cook: 30, soak: 0, serves: 4,
    pantry: ["brinjal", "coconut", "tamarind", "dryredchilli", "corianderseeds", "currylv", "mustardseeds", "oil", "salt", "water"], photo: "theeyal.webp",
    keywords: ["vegetable theeyal", "Kerala roasted coconut curry"],
    amounts: {en: ["3 small brinjals", "1 cup grated coconut", "4 dry red chillies", "1 tbsp coriander seeds", "1 tbsp tamarind", "8 curry leaves", "1 tsp mustard seeds", "1 tbsp oil", "Salt", "Water"]},
    steps: {en: ["Roast coconut, dry chillies, and coriander seeds until deep golden; cool and grind smooth with water.", "Sauté brinjal pieces in oil until lightly browned.", "Add the ground masala, tamarind water, salt, and enough water to cover; simmer until thick.", "Temper mustard and curry leaves and pour over the glossy, dark curry."]}
  },
  {
    name: "Palada Payasam", region: "Kerala", course: "Sweet", prep: 10, cook: 35, soak: 0, serves: 4,
    pantry: ["ada", "milk", "sugar", "cardamom", "ghee", "dryfruit"], photo: "palada-payasam.webp",
    keywords: ["palada pradhaman", "Kerala rice ada pudding"],
    amounts: {en: ["½ cup rice ada", "1 litre milk", "½ cup sugar", "3 cardamom pods", "1 tsp ghee", "2 tbsp chopped dry fruits"]},
    steps: {en: ["Rinse rice ada and cook it in boiling water until tender; drain.", "Simmer milk in a heavy pot until slightly reduced, stirring often.", "Add ada and sugar and cook until the pudding turns creamy and pale pink.", "Finish with cardamom and dry fruits warmed briefly in ghee."]}
  },
  {
    name: "Neyyappam", region: "Kerala", course: "Sweet", prep: 15, cook: 20, soak: 0, serves: 4,
    pantry: ["riceflour", "jaggery", "banana", "cardamom", "ghee", "oil", "salt"], photo: "neyyappam.webp",
    keywords: ["nei appam", "ghee appam", "Kerala sweet appam"],
    amounts: {en: ["1 cup rice flour", "¾ cup grated jaggery", "1 ripe banana", "3 cardamom pods", "1 tbsp ghee", "Oil for frying", "Pinch of salt"]},
    steps: {en: ["Dissolve jaggery with a splash of water and strain; mix with rice flour and mashed banana.", "Add cardamom, salt, and ghee to make a thick, spoonable batter; rest 15 minutes.", "Drop small rounds into medium-hot oil and fry slowly so the centre cooks.", "Turn until deep golden and drain; serve warm."]}
  },
  {
    name: "Obbattu", region: "Karnataka", course: "Sweet", prep: 30, cook: 25, soak: 60, serves: 6,
    pantry: ["atta", "chanadal", "jaggery", "ghee", "cardamom", "coconut", "salt"], photo: "obbattu.webp",
    keywords: ["holige", "bobbatlu", "puran poli Karnataka"],
    amounts: {en: ["1 cup atta", "1 cup chana dal", "1 cup jaggery", "3 tbsp ghee", "3 cardamom pods", "¼ cup coconut", "Pinch of salt"]},
    steps: {en: ["Soak chana dal for 1 hour, cook until tender, and drain thoroughly.", "Cook dal with jaggery and coconut until thick; cool and grind with cardamom.", "Knead atta with salt, water, and 1 tablespoon ghee into a soft dough; rest 30 minutes.", "Stuff dough with the filling, roll gently, and cook each obbattu on a tawa with ghee."]}
  },
  {
    name: "Gojju Avalakki", region: "Karnataka", course: "Snack", prep: 15, cook: 12, soak: 0, serves: 3,
    pantry: ["poha", "tamarind", "jaggery", "peanut", "coconut", "currylv", "mustardseeds", "redchillipowder", "oil", "salt"], photo: "gojju-avalakki.webp",
    keywords: ["huli avalakki", "tamarind poha", "Karnataka avalakki"],
    amounts: {en: ["2 cups thick poha", "1 tbsp tamarind", "1 tbsp jaggery", "¼ cup peanuts", "¼ cup grated coconut", "8 curry leaves", "1 tsp mustard seeds", "½ tsp red chilli powder", "1 tbsp oil", "Salt"]},
    steps: {en: ["Rinse poha briefly, drain, and rest until soft but separate.", "Mix tamarind, jaggery, chilli powder, salt, and 2 tablespoons water into a tangy gojju.", "Temper mustard, peanuts, and curry leaves in oil until the peanuts are crisp.", "Toss in poha, gojju, and coconut; warm for 3 minutes and serve."]}
  },
  {
    name: "Benne Dose", region: "Karnataka", course: "Snack", prep: 10, cook: 20, soak: 0, serves: 3,
    pantry: ["batter", "butter", "potato", "onion", "currylv", "gchilli", "salt"], photo: "benne-dose.webp",
    keywords: ["Davangere benne dose", "butter dosa", "benne dose"],
    amounts: {en: ["2 cups fermented dosa batter", "3 tbsp butter", "2 potatoes", "1 small onion", "8 curry leaves", "1 green chilli", "Salt"]},
    steps: {en: ["Boil potatoes, peel, and crumble them with onion, chilli, curry leaves, and salt.", "Heat a tawa, pour a ladle of batter, and spread it into a thin dosa.", "Cook with a generous dab of butter until the edges crisp and the centre stays soft.", "Fold with potato palya and serve immediately."]}
  },
  {
    name: "Jolada Rotti", region: "Karnataka", course: "Bread", prep: 20, cook: 20, soak: 0, serves: 4,
    pantry: ["jowar", "salt", "water"], photo: "jolada-rotti.webp",
    keywords: ["jowar roti", "North Karnataka rotti"],
    amounts: {en: ["2 cups jowar flour", "½ tsp salt", "1½ cups boiling water"]},
    steps: {en: ["Mix jowar flour and salt; pour in boiling water and stir with a spoon.", "When cool enough to handle, knead into a smooth, soft dough.", "Pat a portion into a thin round on a damp cloth or parchment.", "Transfer to a hot tawa, sprinkle water, and cook both sides until lightly spotted and cooked through."]}
  },
  {
    name: "Kanchipuram Idli", region: "Tamil Nadu", course: "Snack", prep: 15, cook: 18, soak: 0, serves: 3,
    pantry: ["batter", "curd", "ginger", "blackpepper", "cumin", "ghee", "salt"], photo: "kanchipuram-idli.webp",
    keywords: ["Kovil idli", "temple idli", "Kanchipuram koil idli"],
    amounts: {en: ["3 cups idli batter", "½ cup curd", "1 tsp grated ginger", "1 tsp crushed black pepper", "1 tsp cumin", "1 tbsp ghee", "Salt"]},
    steps: {en: ["Whisk batter with curd, ginger, pepper, cumin, ghee, and salt.", "Pour into greased cups or a shallow steamer tray, leaving room for the idli to rise.", "Steam for 15–18 minutes until firm and springy.", "Cool for 5 minutes, slice into rustic pieces, and serve with chutney."]}
  },
  {
    name: "Thatte Idli", region: "Karnataka", course: "Snack", prep: 10, cook: 15, soak: 0, serves: 3,
    pantry: ["batter", "curd", "salt", "water"], photo: "thatte-idli.webp",
    keywords: ["plate idli", "Bidadi thatte idli"],
    amounts: {en: ["3 cups idli batter", "¼ cup curd", "½ tsp salt", "Water as needed"]},
    steps: {en: ["Lightly whisk batter with curd, salt, and enough water for a thick pouring consistency.", "Grease broad, shallow idli plates or small steel plates.", "Pour the batter to a generous thickness and steam for 12–15 minutes.", "Rest briefly, loosen the edges, and serve the broad soft idli warm."]}
  },
  {
    name: "Paruppu Usili", region: "Tamil Nadu", course: "Side", prep: 20, cook: 25, soak: 120, serves: 4,
    pantry: ["chanadal", "beans", "currylv", "mustardseeds", "dryredchilli", "oil", "salt"], photo: "paruppu-usili.webp",
    keywords: ["dal usili", "beans usili", "Tamil vegetable crumble"],
    amounts: {en: ["1 cup chana dal", "2 cups chopped beans", "8 curry leaves", "1 tsp mustard seeds", "2 dry red chillies", "1½ tbsp oil", "Salt"]},
    steps: {en: ["Soak chana dal for 2 hours, drain, and grind coarsely with dry chilli and salt.", "Steam the dal mixture until firm, cool, and crumble it by hand.", "Cook beans with salt until tender and dry.", "Temper mustard and curry leaves in oil, fry the crumble until fragrant, then fold in the beans."]}
  },
  {
    name: "Vazhaipoo Vadai", region: "Tamil Nadu", course: "Snack", prep: 25, cook: 20, soak: 120, serves: 4,
    pantry: ["bananaflower", "chanadal", "onion", "gchilli", "fennel", "currylv", "oil", "salt"], photo: "vazhaipoo-vadai.webp",
    keywords: ["banana flower vada", "vazhaipoo paruppu vadai"],
    amounts: {en: ["1 cup cleaned banana flower", "1 cup chana dal", "1 small onion", "2 green chillies", "1 tsp fennel", "8 curry leaves", "Oil for frying", "Salt"]},
    steps: {en: ["Soak chana dal for 2 hours; drain and grind coarsely with chilli and fennel.", "Finely chop cleaned banana flower and mix it with onion, curry leaves, dal, and salt.", "Shape small flat vadas with wet hands.", "Fry on medium heat until crisp and deep golden; drain before serving."]}
  },
  {
    name: "Chow Chow Kootu", region: "Tamil Nadu", course: "Main", prep: 15, cook: 25, soak: 0, serves: 4,
    pantry: ["chowchow", "moong", "coconut", "cumin", "gchilli", "mustardseeds", "currylv", "salt", "water"], photo: "chow-chow-kootu.webp",
    keywords: ["chayote kootu", "chow chow dal", "Tamil kootu"],
    amounts: {en: ["3 cups chayote cubes", "½ cup moong dal", "½ cup grated coconut", "1 tsp cumin", "2 green chillies", "1 tsp mustard seeds", "8 curry leaves", "Salt", "Water"]},
    steps: {en: ["Cook moong dal and chayote with salt and water until both are tender.", "Grind coconut, cumin, and green chilli with a little water.", "Stir the coconut paste into the cooked dal and simmer for 5 minutes.", "Temper mustard and curry leaves and fold them into the kootu."]}
  },
  {
    name: "Avarekalu Usli", region: "Karnataka", course: "Snack", prep: 15, cook: 20, soak: 0, serves: 4,
    pantry: ["avarekalu", "coconut", "mustardseeds", "currylv", "gchilli", "lemon", "oil", "salt"], photo: "avarekalu-usli.webp",
    keywords: ["hyacinth bean usli", "avarekalu usal", "field bean stir fry"],
    amounts: {en: ["2 cups fresh hyacinth beans", "½ cup grated coconut", "1 tsp mustard seeds", "8 curry leaves", "2 green chillies", "1 tbsp lemon juice", "1 tbsp oil", "Salt"]},
    steps: {en: ["Boil hyacinth beans with salt until tender and drain well.", "Heat oil and crackle mustard with curry leaves and green chilli.", "Add beans and toss for 5 minutes until lightly roasted.", "Fold in coconut and lemon juice just before serving."]}
  },
  {
    name: "Sakkarai Pongal", region: "Tamil Nadu", course: "Sweet", prep: 10, cook: 35, soak: 0, serves: 4,
    pantry: ["rice", "moong", "jaggery", "ghee", "cardamom", "dryfruit", "salt", "water"], photo: "sakkarai-pongal.webp",
    keywords: ["sweet pongal", "sakkarai pongal", "chakkara pongal"],
    amounts: {en: ["1 cup rice", "½ cup moong dal", "1 cup jaggery", "4 tbsp ghee", "4 cardamom pods", "¼ cup chopped dry fruits", "Pinch of salt", "Water"]},
    steps: {en: ["Dry-roast moong lightly, add rice and water, and cook until very soft.", "Melt jaggery with a little water and strain into the cooked rice mixture.", "Simmer until thick and glossy, stirring so it does not catch.", "Add cardamom and dry fruits warmed in ghee; serve hot."]}
  },
  {
    name: "Vatha Kuzhambu", region: "Tamil Nadu", course: "Main", prep: 15, cook: 25, soak: 0, serves: 4,
    pantry: ["brinjal", "tamarind", "sambarpowder", "mustardseeds", "currylv", "jaggery", "oil", "salt", "water"], photo: "vatha-kuzhambu.webp",
    keywords: ["vathal kuzhambu", "Tamil tamarind gravy"],
    amounts: {en: ["4 small brinjals", "1½ tbsp tamarind", "1½ tbsp sambar powder", "1 tsp mustard seeds", "8 curry leaves", "1 tsp jaggery", "2 tbsp oil", "Salt", "Water"]},
    steps: {en: ["Soak tamarind in warm water and extract a strong pulp.", "Sauté brinjal in oil until lightly browned; add mustard, curry leaves, and sambar powder.", "Pour in tamarind water, salt, and jaggery; simmer until the gravy reduces and turns glossy.", "Rest for 5 minutes and serve with steamed rice."]}
  },
  {
    name: "Keerai Masiyal", region: "Tamil Nadu", course: "Side", prep: 10, cook: 15, soak: 0, serves: 3,
    pantry: ["spinach", "garlic", "cumin", "gchilli", "oil", "salt", "water"], photo: "keerai-masiyal.webp",
    keywords: ["keerai kadaiyal", "mashed greens", "Tamil greens mash"],
    amounts: {en: ["4 cups spinach", "3 garlic cloves", "½ tsp cumin", "1 green chilli", "1 tsp oil", "Salt", "Water"]},
    steps: {en: ["Wash spinach and cook it with garlic, green chilli, salt, and a splash of water until wilted.", "Mash the greens coarsely with a ladle or pulse briefly; keep some texture.", "Heat oil with cumin until fragrant, taking care not to scorch the delicate spice.", "Pour the tempering over the warm masiyal and serve with rice."]}
  }
];
