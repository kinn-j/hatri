/* North Indian regional recipes recovered from PRs #79, #80 and #81.
 * Each measured row has an explicitly authored pantry identity. Preserve original
 * review notes until culinary/photo review and full release checks are complete.
 */
const NORTH_INDIA_PANTRY = [
  [
    "wholeblackurad",
    "Whole black urad (sabut kali urad)",
    "साबुत काली उड़द",
    "Dals, pulses & more"
  ],
  [
    "spliturad",
    "Split skinned urad dal",
    "धुली उड़द दाल",
    "Dals, pulses & more"
  ],
  [
    "horsegram",
    "Horse gram (gahat / kulthi)",
    "गहत / कुल्थी",
    "Dals, pulses & more"
  ],
  [
    "blacksoybeans",
    "Dried black soybeans (bhatt)",
    "सूखे काले भट्ट",
    "Dals, pulses & more"
  ],
  [
    "turnip",
    "Turnip (shaljam)",
    "शलजम",
    "Daily vegetables"
  ],
  [
    "kohlrabi",
    "Kohlrabi (ganth gobhi)",
    "गाँठ गोभी",
    "Daily vegetables"
  ],
  [
    "chickpeagreens",
    "Chickpea greens (chane ka saag)",
    "चने का साग",
    "Daily vegetables"
  ],
  [
    "kachnarbuds",
    "Food-grade edible kachnar buds",
    "खाने योग्य कचनार की कलियाँ",
    "Daily vegetables"
  ],
  [
    "freshwaterchestnut",
    "Fresh Indian water chestnuts (singhara)",
    "ताज़े सिंघाड़े",
    "Daily vegetables"
  ],
  [
    "semalbuds",
    "Food-grade edible semal buds",
    "खाने योग्य सेमल की कलियाँ",
    "Daily vegetables"
  ],
  [
    "amaranthleaves",
    "Amaranth leaves (chaulai)",
    "चौलाई के पत्ते",
    "Daily vegetables"
  ],
  [
    "driedmorels",
    "Food-grade dried morels (gucchi mushrooms)",
    "खाने योग्य सूखी गुच्छी मशरूम",
    "Daily vegetables"
  ]
];
const NORTH_INDIA_RECIPES = [
  {
    "name": "Garhwali Chainsoo",
    "title": "गढ़वाली चैंसू",
    "region": "Pahadi",
    "origin": "Uttarakhand",
    "course": "Main",
    "extraCategories": [],
    "prep": 10,
    "cook": 35,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "wholeblackurad",
      "ghee",
      "cuminseeds",
      "garlic",
      "turmeric",
      "redchillipowder",
      "salt",
      "water"
    ],
    "amounts": {
      "en": [
        "½ cup whole black urad",
        "1 tbsp ghee",
        "½ tsp cumin seeds",
        "2 garlic cloves",
        "¼ tsp turmeric",
        "¼ tsp red chilli powder",
        "½ tsp salt",
        "2½ cups water"
      ],
      "hi": [
        "½ कप साबुत काली उड़द",
        "1 बड़ा चम्मच घी",
        "½ छोटा चम्मच जीरा",
        "2 कली लहसुन",
        "¼ छोटा चम्मच हल्दी",
        "¼ छोटा चम्मच लाल मिर्च",
        "½ छोटा चम्मच नमक",
        "2½ कप पानी"
      ]
    },
    "steps": {
      "en": [
        "Dry-roast urad on low heat for 6–8 minutes; cool and grind coarsely.",
        "Temper cumin and garlic in ghee; add dal and spices and gradually whisk in water.",
        "Simmer covered 25–30 minutes, stirring often until fully cooked and thick."
      ],
      "hi": [
        "उड़द धीमी आँच पर 6–8 मिनट भूनें, ठंडा करके दरदरा पीसें।",
        "घी में जीरा और लहसुन तड़काएँ, दाल और मसाले डालकर धीरे पानी मिलाएँ।",
        "ढककर 25–30 मिनट चलाते हुए पूरी तरह गलने तक पकाएँ।"
      ]
    },
    "photo": "garhwali-chainsoo.webp",
    "keywords": [
      "Chansoo",
      "Chainsoo",
      "Chainsu",
      "Chainso",
      "Chaisu",
      "Garhwali Chansoo",
      "Garhwal",
      "चैंसू",
      "चैन्सू",
      "Uttarakhand",
      "Pahadi",
      "North Indian"
    ],
    "source": [
      "Regional recipe candidate",
      "https://www.euttaranchal.com/culture/recipes-of-uttarakhand.php"
    ],
    "photoReview": "Recovered generated draft; confirm final authenticity",
    "appliances": []
  },
  {
    "name": "Kumaoni Bhatt ke Dubke",
    "title": "कुमाऊँनी भट्ट के डुबके",
    "region": "Pahadi",
    "origin": "Uttarakhand",
    "course": "Main",
    "extraCategories": [],
    "prep": 15,
    "cook": 35,
    "soak": 480,
    "serves": 2,
    "pantry": [
      "blacksoybeans",
      "onion",
      "garlic",
      "mustardoil",
      "riceflour",
      "turmeric",
      "corianderpowder",
      "salt",
      "water"
    ],
    "amounts": {
      "en": [
        "½ cup dried black soybeans",
        "1 small onion",
        "2 garlic cloves",
        "1 tbsp mustard oil",
        "1 tbsp rice flour",
        "¼ tsp turmeric",
        "½ tsp coriander powder",
        "½ tsp salt",
        "2½ cups water"
      ],
      "hi": [
        "½ कप सूखे काले भट्ट",
        "1 छोटा प्याज",
        "2 कली लहसुन",
        "1 बड़ा चम्मच सरसों का तेल",
        "1 बड़ा चम्मच चावल का आटा",
        "¼ छोटा चम्मच हल्दी",
        "½ छोटा चम्मच धनिया पाउडर",
        "½ छोटा चम्मच नमक",
        "2½ कप पानी"
      ]
    },
    "steps": {
      "en": [
        "Soak beans overnight, discard water and grind with fresh water.",
        "Brown onion and garlic in oil; add spices, bean paste, water and rice flour slurry.",
        "Bring to a vigorous boil and simmer at least 30 minutes, stirring until thoroughly cooked."
      ],
      "hi": [
        "भट्ट रातभर भिगोकर पानी फेंकें और ताजे पानी से पीसें।",
        "तेल में प्याज और लहसुन भूनें, मसाले, पेस्ट, पानी और चावल के आटे का घोल मिलाएँ।",
        "तेज उबालकर कम से कम 30 मिनट चलाते हुए पूरी तरह पकाएँ।"
      ]
    },
    "photo": "kumaoni-bhatt-ke-dubke.webp",
    "keywords": [
      "Dubuk",
      "Dubke",
      "Bhat ke dubke",
      "Bhatt ke dubke",
      "Kumaon",
      "Uttarakhand",
      "Pahadi",
      "North Indian"
    ],
    "source": [
      "Regional recipe candidate",
      "https://www.euttaranchal.com/culture/recipes-of-uttarakhand.php"
    ],
    "photoReview": "Recovered generated draft; confirm final authenticity",
    "appliances": []
  },
  {
    "name": "Garhwali Phaanu",
    "title": "गढ़वाली फाणु",
    "region": "Pahadi",
    "origin": "Uttarakhand",
    "course": "Main",
    "extraCategories": [],
    "prep": 20,
    "cook": 35,
    "soak": 480,
    "serves": 2,
    "pantry": [
      "horsegram",
      "ginger",
      "gchilli",
      "mustardoil",
      "cuminseeds",
      "turmeric",
      "salt",
      "water"
    ],
    "amounts": {
      "en": [
        "½ cup horse gram",
        "1 tsp ginger",
        "1 green chilli",
        "1 tbsp mustard oil",
        "½ tsp cumin",
        "¼ tsp turmeric",
        "½ tsp salt",
        "2½ cups water"
      ],
      "hi": [
        "½ कप गहत",
        "1 छोटा चम्मच अदरक",
        "1 हरी मिर्च",
        "1 बड़ा चम्मच सरसों का तेल",
        "½ छोटा चम्मच जीरा",
        "¼ छोटा चम्मच हल्दी",
        "½ छोटा चम्मच नमक",
        "2½ कप पानी"
      ]
    },
    "steps": {
      "en": [
        "Soak horse gram overnight; drain and grind with ginger and chilli.",
        "Reserve a quarter of the paste for patties and shallow-cook until done on both sides.",
        "Temper cumin; add remaining paste, spices and water. Boil and simmer 25–30 minutes; add patties for final five minutes."
      ],
      "hi": [
        "गहत रातभर भिगोकर अदरक-मिर्च के साथ पीसें।",
        "एक चौथाई पेस्ट की टिक्कियाँ बनाकर दोनों ओर पूरी तरह सेंकें।",
        "जीरा तड़काकर बाकी पेस्ट, मसाले और पानी मिलाएँ। उबालकर 25–30 मिनट पकाएँ; अंतिम पाँच मिनट में टिक्कियाँ डालें।"
      ]
    },
    "photo": "garhwali-phaanu.webp",
    "keywords": [
      "Phanu",
      "Faanu",
      "Phaanu",
      "Gahat phaanu",
      "Uttarakhand",
      "Pahadi",
      "North Indian"
    ],
    "source": [
      "Regional recipe candidate",
      "https://www.euttaranchal.com/culture/recipes-of-uttarakhand.php"
    ],
    "photoReview": "Recovered generated draft; confirm final authenticity",
    "appliances": []
  },
  {
    "name": "Himachali Sepu Vadi",
    "title": "हिमाचली सेपू वड़ी",
    "region": "Pahadi",
    "origin": "Himachal Pradesh",
    "course": "Main",
    "extraCategories": [
      "Curd"
    ],
    "prep": 25,
    "cook": 45,
    "soak": 240,
    "serves": 2,
    "pantry": [
      "spliturad",
      "chanadal",
      "spinach",
      "curd",
      "oil",
      "cuminseeds",
      "fennelpowder",
      "turmeric",
      "salt",
      "water"
    ],
    "amounts": {
      "en": [
        "⅓ cup split skinned urad dal",
        "2 tbsp chana dal",
        "200 g spinach",
        "½ cup curd",
        "2 tbsp oil",
        "½ tsp cumin",
        "½ tsp ground fennel",
        "¼ tsp turmeric",
        "½ tsp salt",
        "1 cup water"
      ],
      "hi": [
        "⅓ कप धुली उड़द दाल",
        "2 बड़े चम्मच चना दाल",
        "200 ग्राम पालक",
        "½ कप दही",
        "2 बड़े चम्मच तेल",
        "½ छोटा चम्मच जीरा",
        "½ छोटा चम्मच पिसी सौंफ",
        "¼ छोटा चम्मच हल्दी",
        "½ छोटा चम्मच नमक",
        "1 कप पानी"
      ]
    },
    "steps": {
      "en": [
        "Soak dals four hours, grind and steam thick paste in a greased dish for 15–20 minutes until cooked.",
        "Cut cooled paste and shallow-fry. Blanch and blend spinach.",
        "Temper cumin, add spinach and fennel; stir in whisked curd, turmeric, salt and water on low heat. Simmer gently and add vadi for five minutes."
      ],
      "hi": [
        "दालें चार घंटे भिगोकर पीसें और चिकनी थाली में 15–20 मिनट भाप में पकाएँ।",
        "ठंडा करके टुकड़े काटें और तलें। पालक उबालकर पीसें।",
        "जीरा, पालक और सौंफ भूनें; धीमी आँच पर दही, हल्दी, नमक और पानी मिलाएँ। वड़ी डालकर पाँच मिनट पकाएँ।"
      ]
    },
    "photo": "himachali-sepu-vadi.webp",
    "keywords": [
      "Sepu Badi",
      "Sepu Wadi",
      "Sepoo Vadi",
      "Himachali dham",
      "Himachal Pradesh",
      "Pahadi",
      "North Indian"
    ],
    "source": [
      "Regional recipe candidate",
      "https://www.euttaranchal.com/culture/recipes-of-uttarakhand.php"
    ],
    "photoReview": "Recovered generated draft; confirm final authenticity",
    "appliances": []
  },
  {
    "name": "Kangri Chana Khatta",
    "title": "कांगड़ी चना खट्टा",
    "region": "Pahadi",
    "origin": "Himachal Pradesh",
    "course": "Main",
    "extraCategories": [],
    "prep": 10,
    "cook": 45,
    "soak": 480,
    "serves": 2,
    "pantry": [
      "driedblackchickpeas",
      "tamarind",
      "jaggery",
      "mustardoil",
      "cuminseeds",
      "corianderpowder",
      "redchillipowder",
      "salt",
      "water"
    ],
    "amounts": {
      "en": [
        "½ cup kala chana",
        "1 tbsp tamarind pulp",
        "1 tsp jaggery",
        "1 tbsp mustard oil",
        "½ tsp cumin",
        "½ tsp coriander powder",
        "¼ tsp red chilli",
        "½ tsp salt",
        "2 cups water"
      ],
      "hi": [
        "½ कप काला चना",
        "1 बड़ा चम्मच इमली गूदा",
        "1 छोटा चम्मच गुड़",
        "1 बड़ा चम्मच सरसों का तेल",
        "½ छोटा चम्मच जीरा",
        "½ छोटा चम्मच धनिया पाउडर",
        "¼ छोटा चम्मच लाल मिर्च",
        "½ छोटा चम्मच नमक",
        "2 कप पानी"
      ]
    },
    "steps": {
      "en": [
        "Soak chana overnight and pressure-cook in fresh water until soft.",
        "Temper cumin, coriander and chilli in oil; add chana with cooking liquid.",
        "Add tamarind, jaggery and salt; simmer 10–12 minutes and mash a few chickpeas to thicken."
      ],
      "hi": [
        "चना रातभर भिगोकर ताजे पानी में नरम पकाएँ।",
        "तेल में जीरा, धनिया और मिर्च तड़काएँ; चना और पका पानी डालें।",
        "इमली, गुड़ और नमक डालकर 10–12 मिनट पकाएँ और कुछ चने मसलें।"
      ]
    },
    "photo": "kangri-chana-khatta.webp",
    "keywords": [
      "Kale chane ka khatta",
      "Chana Khatta",
      "Kangra",
      "Himachal Pradesh",
      "Pahadi",
      "North Indian"
    ],
    "source": [
      "Regional recipe candidate",
      "https://www.euttaranchal.com/culture/recipes-of-uttarakhand.php"
    ],
    "photoReview": "Recovered generated draft; confirm final authenticity",
    "appliances": []
  },
  {
    "name": "Himachali Bhey",
    "title": "हिमाचली भे",
    "region": "Pahadi",
    "origin": "Himachal Pradesh",
    "course": "Main",
    "extraCategories": [],
    "prep": 15,
    "cook": 20,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "lotusstem",
      "besan",
      "onion",
      "oil",
      "ginger",
      "cuminseeds",
      "turmeric",
      "salt",
      "water"
    ],
    "amounts": {
      "en": [
        "250 g lotus stem",
        "2 tbsp besan",
        "1 small onion",
        "1 tbsp oil",
        "1 tsp ginger",
        "½ tsp cumin",
        "¼ tsp turmeric",
        "½ tsp salt",
        "1 cup water"
      ],
      "hi": [
        "250 ग्राम कमल ककड़ी",
        "2 बड़े चम्मच बेसन",
        "1 छोटा प्याज",
        "1 बड़ा चम्मच तेल",
        "1 छोटा चम्मच अदरक",
        "½ छोटा चम्मच जीरा",
        "¼ छोटा चम्मच हल्दी",
        "½ छोटा चम्मच नमक",
        "1 कप पानी"
      ]
    },
    "steps": {
      "en": [
        "Peel lotus stem, rinse holes thoroughly, slice and boil until tender; drain.",
        "Fry cumin, onion and ginger; roast besan 2–3 minutes.",
        "Add lotus stem and spices, sprinkle water and cook 5–7 minutes until flour is cooked."
      ],
      "hi": [
        "कमल ककड़ी छीलें, छेद साफ करें, काटकर नरम उबालें।",
        "जीरा, प्याज और अदरक भूनें; बेसन 2–3 मिनट भूनें।",
        "कमल ककड़ी, मसाले और थोड़ा पानी डालकर 5–7 मिनट बेसन पकने तक पकाएँ।"
      ]
    },
    "photo": "himachali-bhey.webp",
    "keywords": [
      "Bhe",
      "Bhei",
      "Besan lotus stem",
      "Himachal Pradesh",
      "Pahadi",
      "North Indian"
    ],
    "source": [
      "Regional recipe candidate",
      "https://www.euttaranchal.com/culture/recipes-of-uttarakhand.php"
    ],
    "photoReview": "Recovered generated draft; confirm final authenticity",
    "appliances": []
  },
  {
    "name": "Kashmiri Rajma Gogji",
    "title": "कश्मीरी राजमा गोगजी",
    "region": "Kashmiri",
    "origin": "Jammu & Kashmir",
    "course": "Main",
    "extraCategories": [],
    "prep": 15,
    "cook": 50,
    "soak": 480,
    "serves": 2,
    "pantry": [
      "rajma",
      "turnip",
      "mustardoil",
      "fennelpowder",
      "drygingerpowder",
      "redchillipowder",
      "salt",
      "water"
    ],
    "amounts": {
      "en": [
        "½ cup dried kidney beans",
        "200 g turnips",
        "1 tbsp mustard oil",
        "1 tsp fennel powder",
        "½ tsp dry ginger",
        "½ tsp Kashmiri chilli",
        "½ tsp salt",
        "3 cups water"
      ],
      "hi": [
        "½ कप सूखा राजमा",
        "200 ग्राम शलगम",
        "1 बड़ा चम्मच सरसों का तेल",
        "1 छोटा चम्मच सौंफ पाउडर",
        "½ छोटा चम्मच सोंठ",
        "½ छोटा चम्मच कश्मीरी मिर्च",
        "½ छोटा चम्मच नमक",
        "3 कप पानी"
      ]
    },
    "steps": {
      "en": [
        "Soak rajma overnight and discard water. Boil vigorously in fresh water at least 30 minutes or pressure-cook according to appliance directions until soft.",
        "Sauté peeled turnips in oil, then add fennel, ginger and chilli with water.",
        "Add cooked beans and liquid, season and simmer until turnips are tender."
      ],
      "hi": [
        "राजमा रातभर भिगोकर पानी फेंकें। ताजे पानी में कम से कम 30 मिनट तेज उबालें या कुकर के निर्देशानुसार नरम पकाएँ।",
        "शलगम छीलकर तेल में भूनें; सौंफ, सोंठ, मिर्च और पानी डालें।",
        "राजमा, पका पानी और नमक मिलाकर शलगम नरम होने तक पकाएँ।"
      ]
    },
    "photo": "kashmiri-rajma-gogji.webp",
    "keywords": [
      "Gogji Razma",
      "Razma Gogji",
      "Rajma Shalgam",
      "Jammu & Kashmir",
      "Kashmiri",
      "North Indian"
    ],
    "source": [
      "Regional recipe candidate",
      "https://www.euttaranchal.com/culture/recipes-of-uttarakhand.php"
    ],
    "photoReview": "Recovered generated draft; confirm final authenticity",
    "appliances": []
  },
  {
    "name": "Kashmiri Chok Wangun",
    "title": "कश्मीरी चोक वांगुन",
    "region": "Kashmiri",
    "origin": "Jammu & Kashmir",
    "course": "Main",
    "extraCategories": [],
    "prep": 10,
    "cook": 25,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "brinjal",
      "mustardoil",
      "tamarind",
      "fennelpowder",
      "drygingerpowder",
      "redchillipowder",
      "salt",
      "water"
    ],
    "amounts": {
      "en": [
        "250 g small brinjals",
        "2 tbsp mustard oil",
        "1 tbsp tamarind pulp",
        "1 tsp fennel powder",
        "½ tsp dry ginger",
        "½ tsp Kashmiri chilli",
        "½ tsp salt",
        "¾ cup water"
      ],
      "hi": [
        "250 ग्राम छोटे बैंगन",
        "2 बड़े चम्मच सरसों का तेल",
        "1 बड़ा चम्मच इमली गूदा",
        "1 छोटा चम्मच सौंफ पाउडर",
        "½ छोटा चम्मच सोंठ",
        "½ छोटा चम्मच कश्मीरी मिर्च",
        "½ छोटा चम्मच नमक",
        "¾ कप पानी"
      ]
    },
    "steps": {
      "en": [
        "Cut brinjals lengthwise and shallow-fry until soft; remove.",
        "Lower heat and add spices with water, tamarind and salt.",
        "Return brinjals; simmer 8–10 minutes until sour gravy is absorbed."
      ],
      "hi": [
        "बैंगन लंबाई में काटकर नरम तलें और निकालें।",
        "धीमी आँच पर मसाले, पानी, इमली और नमक मिलाएँ।",
        "बैंगन वापस डालकर 8–10 मिनट पकाएँ।"
      ]
    },
    "photo": "kashmiri-chok-wangun.webp",
    "keywords": [
      "Choek Wangun",
      "Tsok Wangun",
      "Kashmiri Khatte Baingan",
      "Jammu & Kashmir",
      "Kashmiri",
      "North Indian"
    ],
    "source": [
      "Regional recipe candidate",
      "https://www.euttaranchal.com/culture/recipes-of-uttarakhand.php"
    ],
    "photoReview": "Recovered generated draft; confirm final authenticity",
    "appliances": []
  },
  {
    "name": "Kashmiri Lyodur Tschaman",
    "title": "कश्मीरी ल्योडुर चमन",
    "region": "Kashmiri",
    "origin": "Jammu & Kashmir",
    "course": "Main",
    "extraCategories": [],
    "prep": 10,
    "cook": 20,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "paneer",
      "milk",
      "mustardoil",
      "turmeric",
      "fennelpowder",
      "drygingerpowder",
      "cardamom",
      "salt",
      "water"
    ],
    "amounts": {
      "en": [
        "200 g paneer",
        "½ cup milk",
        "1 tbsp mustard oil",
        "½ tsp turmeric",
        "1 tsp fennel powder",
        "¼ tsp dry ginger",
        "2 green cardamom pods",
        "½ tsp salt",
        "¾ cup water"
      ],
      "hi": [
        "200 ग्राम पनीर",
        "½ कप दूध",
        "1 बड़ा चम्मच सरसों का तेल",
        "½ छोटा चम्मच हल्दी",
        "1 छोटा चम्मच सौंफ पाउडर",
        "¼ छोटा चम्मच सोंठ",
        "2 हरी इलायची",
        "½ छोटा चम्मच नमक",
        "¾ कप पानी"
      ]
    },
    "steps": {
      "en": [
        "Lightly fry thick paneer pieces and remove.",
        "Simmer cardamom, turmeric, fennel and ginger in water for five minutes.",
        "Add milk slowly, salt and paneer; simmer gently 6–8 minutes without a hard boil."
      ],
      "hi": [
        "पनीर के मोटे टुकड़े हल्के तलकर निकालें।",
        "इलायची, हल्दी, सौंफ और सोंठ पानी में पाँच मिनट उबालें।",
        "धीरे दूध, नमक और पनीर डालकर 6–8 मिनट हल्की आँच पर पकाएँ।"
      ]
    },
    "photo": "kashmiri-lyodur-tschaman.webp",
    "keywords": [
      "Lyodoor Chaman",
      "Chaman Qaliya",
      "Yellow paneer curry",
      "Jammu & Kashmir",
      "Kashmiri",
      "North Indian"
    ],
    "source": [
      "Regional recipe candidate",
      "https://www.euttaranchal.com/culture/recipes-of-uttarakhand.php"
    ],
    "photoReview": "Recovered generated draft; confirm final authenticity",
    "appliances": []
  },
  {
    "name": "Kashmiri Al Yakhni",
    "title": "कश्मीरी अल यखनी",
    "region": "Kashmiri",
    "origin": "Jammu & Kashmir",
    "course": "Main",
    "extraCategories": [
      "Curd"
    ],
    "prep": 10,
    "cook": 25,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "lauki",
      "curd",
      "mustardoil",
      "fennelpowder",
      "drygingerpowder",
      "cuminseeds",
      "salt",
      "water"
    ],
    "amounts": {
      "en": [
        "300 g bottle gourd",
        "1 cup curd",
        "1 tbsp mustard oil",
        "1 tsp fennel powder",
        "½ tsp dry ginger",
        "½ tsp cumin",
        "½ tsp salt",
        "½ cup water"
      ],
      "hi": [
        "300 ग्राम लौकी",
        "1 कप दही",
        "1 बड़ा चम्मच सरसों का तेल",
        "1 छोटा चम्मच सौंफ पाउडर",
        "½ छोटा चम्मच सोंठ",
        "½ छोटा चम्मच जीरा",
        "½ छोटा चम्मच नमक",
        "½ कप पानी"
      ]
    },
    "steps": {
      "en": [
        "Peel and cut gourd; discard if bitter. Shallow-fry chunks.",
        "Whisk yogurt with water. Temper cumin, add spices and stir yogurt in on low heat.",
        "Add gourd and salt; simmer gently until tender; avoid hard boiling."
      ],
      "hi": [
        "लौकी छीलकर काटें; कड़वी हो तो फेंकें। टुकड़े हल्के तलें।",
        "दही-पानी फेंटें। जीरा और मसाले डालकर धीमी आँच पर दही मिलाएँ।",
        "लौकी और नमक डालकर नरम होने तक पकाएँ, तेज उबाल न दें।"
      ]
    },
    "photo": "kashmiri-al-yakhni.webp",
    "keywords": [
      "Al Yakhni",
      "Lauki yakhni",
      "Bottle gourd yogurt curry",
      "Jammu & Kashmir",
      "Kashmiri",
      "North Indian"
    ],
    "source": [
      "Regional recipe candidate",
      "https://www.euttaranchal.com/culture/recipes-of-uttarakhand.php"
    ],
    "photoReview": "Recovered generated draft; confirm final authenticity",
    "appliances": []
  },
  {
    "name": "Kashmiri Nadru Palak",
    "title": "कश्मीरी नदरू पालक",
    "region": "Kashmiri",
    "origin": "Jammu & Kashmir",
    "course": "Main",
    "extraCategories": [],
    "prep": 15,
    "cook": 25,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "lotusstem",
      "spinach",
      "mustardoil",
      "fennelpowder",
      "drygingerpowder",
      "redchillipowder",
      "salt",
      "water"
    ],
    "amounts": {
      "en": [
        "200 g lotus stem",
        "200 g spinach",
        "1 tbsp mustard oil",
        "½ tsp fennel powder",
        "¼ tsp dry ginger",
        "¼ tsp chilli powder",
        "½ tsp salt",
        "¾ cup water"
      ],
      "hi": [
        "200 ग्राम कमल ककड़ी",
        "200 ग्राम पालक",
        "1 बड़ा चम्मच सरसों का तेल",
        "½ छोटा चम्मच सौंफ पाउडर",
        "¼ छोटा चम्मच सोंठ",
        "¼ छोटा चम्मच मिर्च",
        "½ छोटा चम्मच नमक",
        "¾ कप पानी"
      ]
    },
    "steps": {
      "en": [
        "Clean lotus stem holes, slice and boil until tender but firm.",
        "Wash and chop spinach; heat oil with spices and a little water.",
        "Add lotus stem, spinach, salt and remaining water; simmer 10–12 minutes until greens soften."
      ],
      "hi": [
        "कमल ककड़ी के छेद साफ करें, काटकर नरम उबालें।",
        "पालक धोकर काटें; तेल में मसाले और थोड़ा पानी डालें।",
        "कमल ककड़ी, पालक, नमक और पानी डालकर 10–12 मिनट पकाएँ।"
      ]
    },
    "photo": "kashmiri-nadru-palak.webp",
    "keywords": [
      "Nadru Palak",
      "Lotus stem spinach",
      "Jammu & Kashmir",
      "Kashmiri",
      "North Indian"
    ],
    "source": [
      "Regional recipe candidate",
      "https://www.euttaranchal.com/culture/recipes-of-uttarakhand.php"
    ],
    "photoReview": "Recovered generated draft; confirm final authenticity",
    "appliances": []
  },
  {
    "name": "Kashmiri Monji Rogan Josh",
    "title": "कश्मीरी मोंजी रोगन जोश",
    "region": "Kashmiri",
    "origin": "Jammu & Kashmir",
    "course": "Main",
    "extraCategories": [],
    "prep": 10,
    "cook": 25,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "kohlrabi",
      "mustardoil",
      "redchillipowder",
      "fennelpowder",
      "drygingerpowder",
      "asafoetida",
      "salt",
      "water"
    ],
    "amounts": {
      "en": [
        "300 g kohlrabi",
        "1 tbsp mustard oil",
        "1 tsp Kashmiri chilli",
        "1 tsp fennel powder",
        "½ tsp dry ginger",
        "1 pinch asafoetida",
        "½ tsp salt",
        "1 cup water"
      ],
      "hi": [
        "300 ग्राम गांठ गोभी",
        "1 बड़ा चम्मच सरसों का तेल",
        "1 छोटा चम्मच कश्मीरी मिर्च",
        "1 छोटा चम्मच सौंफ पाउडर",
        "½ छोटा चम्मच सोंठ",
        "1 चुटकी हींग",
        "½ छोटा चम्मच नमक",
        "1 कप पानी"
      ]
    },
    "steps": {
      "en": [
        "Peel fibrous skin off kohlrabi and cut wedges.",
        "Sauté wedges until golden; add asafoetida, chilli mixed with water, fennel and ginger.",
        "Add salt and water; cover and simmer 15–20 minutes until tender."
      ],
      "hi": [
        "गांठ गोभी का रेशेदार छिलका हटाकर फाँकें काटें।",
        "तेल में सुनहरी करें; हींग, पानी में घुली मिर्च, सौंफ और सोंठ डालें।",
        "नमक और पानी डालकर ढकें, 15–20 मिनट नरम होने तक पकाएँ।"
      ]
    },
    "photo": "kashmiri-monji-rogan-josh.webp",
    "keywords": [
      "Monji Rogan Josh",
      "Kohlrabi Rogan Josh",
      "Jammu & Kashmir",
      "Kashmiri",
      "North Indian"
    ],
    "source": [
      "Regional recipe candidate",
      "https://www.euttaranchal.com/culture/recipes-of-uttarakhand.php"
    ],
    "photoReview": "Recovered generated draft; confirm final authenticity",
    "appliances": []
  },
  {
    "name": "Rajasthani Pithod ki Sabzi",
    "title": "राजस्थानी पिठोड़ की सब्जी",
    "region": "Rajasthani",
    "origin": "Rajasthan",
    "course": "Main",
    "extraCategories": [
      "Curd"
    ],
    "prep": 15,
    "cook": 35,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "besan",
      "curd",
      "oil",
      "cuminseeds",
      "turmeric",
      "redchillipowder",
      "corianderpowder",
      "salt",
      "water"
    ],
    "amounts": {
      "en": [
        "½ cup besan",
        "¾ cup curd",
        "1 tbsp oil",
        "½ tsp cumin",
        "¼ tsp turmeric",
        "¼ tsp chilli",
        "½ tsp coriander powder",
        "½ tsp salt",
        "2 cups water"
      ],
      "hi": [
        "½ कप बेसन",
        "¾ कप दही",
        "1 बड़ा चम्मच तेल",
        "½ छोटा चम्मच जीरा",
        "¼ छोटा चम्मच हल्दी",
        "¼ छोटा चम्मच मिर्च",
        "½ छोटा चम्मच धनिया पाउडर",
        "½ छोटा चम्मच नमक",
        "2 कप पानी"
      ]
    },
    "steps": {
      "en": [
        "Whisk besan with one cup water and half the turmeric and salt; stir over medium-low heat until fully cooked and thick, about ten minutes.",
        "Spread in a greased plate, cool until firm and cut squares.",
        "Temper cumin, add remaining spices and whisked curd with remaining water. Simmer gently, add squares and cook 5–7 minutes."
      ],
      "hi": [
        "बेसन में एक कप पानी और आधी हल्दी-नमक फेंटें। धीमी-मध्यम आँच पर करीब दस मिनट पकाएँ।",
        "चिकनी थाली पर फैलाकर जमाएँ और चौकोर काटें।",
        "जीरा तड़काकर बाकी मसाले, दही और पानी मिलाएँ। हल्की आँच पर पिठोड़ डालकर 5–7 मिनट पकाएँ।"
      ]
    },
    "photo": "rajasthani-pithod-ki-sabzi.webp",
    "keywords": [
      "Pithor ki Sabzi",
      "Pithod Sabzi",
      "Rajasthan",
      "Rajasthani",
      "North Indian"
    ],
    "source": [
      "Regional recipe candidate",
      "https://www.euttaranchal.com/culture/recipes-of-uttarakhand.php"
    ],
    "photoReview": "Recovered generated draft; confirm final authenticity",
    "appliances": []
  },
  {
    "name": "Chane ka Saag",
    "title": "चने का साग",
    "region": "North Indian",
    "origin": "North Indian",
    "course": "Main",
    "extraCategories": [],
    "prep": 15,
    "cook": 25,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "chickpeagreens",
      "moong",
      "tomato",
      "ginger",
      "garlic",
      "ghee",
      "cuminseeds",
      "salt",
      "water"
    ],
    "amounts": {
      "en": [
        "200 g tender chickpea greens",
        "¼ cup yellow moong dal",
        "1 tomato",
        "1 tsp ginger",
        "2 garlic cloves",
        "1 tbsp ghee",
        "½ tsp cumin",
        "½ tsp salt",
        "1½ cups water"
      ],
      "hi": [
        "200 ग्राम चने का कोमल साग",
        "¼ कप धुली मूंग दाल",
        "1 टमाटर",
        "1 छोटा चम्मच अदरक",
        "2 कली लहसुन",
        "1 बड़ा चम्मच घी",
        "½ छोटा चम्मच जीरा",
        "½ छोटा चम्मच नमक",
        "1½ कप पानी"
      ]
    },
    "steps": {
      "en": [
        "Remove tough stems, wash and chop greens; rinse dal.",
        "Cook greens, dal, tomato, ginger and water until lentils soften.",
        "Mash lightly; add ghee tempering of cumin and garlic, season and simmer 3–5 minutes."
      ],
      "hi": [
        "सख्त डंठल हटाकर साग धोएँ और काटें, दाल धोएँ।",
        "साग, दाल, टमाटर, अदरक और पानी दाल नरम होने तक पकाएँ।",
        "हल्का मसलें, घी में जीरा-लहसुन तड़काकर नमक मिलाएँ और 3–5 मिनट पकाएँ।"
      ]
    },
    "photo": "chane-ka-saag.webp",
    "keywords": [
      "Chana Saag",
      "Chickpea greens",
      "North Indian",
      "North Indian",
      "North Indian"
    ],
    "source": [
      "Regional recipe candidate",
      "https://www.euttaranchal.com/culture/recipes-of-uttarakhand.php"
    ],
    "photoReview": "Recovered generated draft; confirm final authenticity",
    "appliances": []
  },
  {
    "name": "Haryanvi Methi Gajar",
    "title": "हरियाणवी मेथी गाजर",
    "region": "Haryanvi",
    "origin": "Haryana",
    "course": "Main",
    "extraCategories": [],
    "prep": 10,
    "cook": 15,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "carrot",
      "methi",
      "mustardoil",
      "cuminseeds",
      "turmeric",
      "gchilli",
      "salt"
    ],
    "amounts": {
      "en": [
        "250 g carrots",
        "100 g methi leaves",
        "1 tbsp mustard oil",
        "½ tsp cumin",
        "¼ tsp turmeric",
        "1 green chilli",
        "½ tsp salt"
      ],
      "hi": [
        "250 ग्राम गाजर",
        "100 ग्राम मेथी",
        "1 बड़ा चम्मच सरसों का तेल",
        "½ छोटा चम्मच जीरा",
        "¼ छोटा चम्मच हल्दी",
        "1 हरी मिर्च",
        "½ छोटा चम्मच नमक"
      ]
    },
    "steps": {
      "en": [
        "Dice carrots; pick, wash and chop methi.",
        "Temper cumin and chilli; add carrots, turmeric and salt; cover 8–10 minutes, adding water if needed.",
        "Add methi and cook uncovered 4–5 minutes until carrots are tender and moisture evaporates."
      ],
      "hi": [
        "गाजर काटें और मेथी धोकर काटें।",
        "जीरा-मिर्च तड़काकर गाजर, हल्दी, नमक डालें; ढककर 8–10 मिनट पकाएँ।",
        "मेथी डालकर बिना ढके 4–5 मिनट नमी सूखने तक पकाएँ।"
      ]
    },
    "photo": "haryanvi-methi-gajar.webp",
    "keywords": [
      "Gajar Methi",
      "Methi Gajar",
      "Haryana",
      "Haryanvi",
      "North Indian"
    ],
    "source": [
      "Regional recipe candidate",
      "https://www.euttaranchal.com/culture/recipes-of-uttarakhand.php"
    ],
    "photoReview": "Recovered generated draft; confirm final authenticity",
    "appliances": []
  },
  {
    "name": "Kachnar ki Sabzi",
    "title": "कचनार की कली की सब्जी",
    "region": "Uttar Pradesh",
    "origin": "Uttar Pradesh",
    "course": "Main",
    "extraCategories": [],
    "prep": 15,
    "cook": 25,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "kachnarbuds",
      "onion",
      "tomato",
      "oil",
      "cuminseeds",
      "turmeric",
      "corianderpowder",
      "salt",
      "water"
    ],
    "amounts": {
      "en": [
        "250 g commercially sold edible kachnar buds",
        "1 small onion",
        "1 tomato",
        "1 tbsp oil",
        "½ tsp cumin",
        "¼ tsp turmeric",
        "½ tsp coriander powder",
        "½ tsp salt",
        "1 litre blanching water plus ¼ cup"
      ],
      "hi": [
        "250 ग्राम बाजार की खाने योग्य कचनार कलियाँ",
        "1 छोटा प्याज",
        "1 टमाटर",
        "1 बड़ा चम्मच तेल",
        "½ छोटा चम्मच जीरा",
        "¼ छोटा चम्मच हल्दी",
        "½ छोटा चम्मच धनिया पाउडर",
        "½ छोटा चम्मच नमक",
        "1 लीटर उबालने का पानी और ¼ कप पानी"
      ]
    },
    "steps": {
      "en": [
        "Use only positively identified food-grade edible buds; never unidentified or ornamental flowers. Trim, rinse, boil ten minutes and discard water.",
        "Fry cumin and onion; cook tomato and spices until soft.",
        "Add buds, salt and fresh water; cover and cook 8–10 minutes."
      ],
      "hi": [
        "केवल पहचान सुनिश्चित खाने योग्य बाजार की कलियाँ लें; अनजान या सजावटी फूल न लें। साफ करके दस मिनट उबालें और पानी फेंकें।",
        "जीरा-प्याज भूनें; टमाटर और मसाले पकाएँ।",
        "कलियाँ, नमक और ताजा पानी मिलाकर 8–10 मिनट ढककर पकाएँ।"
      ]
    },
    "photo": "kachnar-ki-sabzi.webp",
    "keywords": [
      "Kachnar Sabzi",
      "Kachnar buds",
      "Uttar Pradesh",
      "Uttar Pradesh",
      "North Indian"
    ],
    "source": [
      "Regional recipe candidate",
      "https://www.euttaranchal.com/culture/recipes-of-uttarakhand.php"
    ],
    "photoReview": "Recovered generated draft; confirm final authenticity",
    "appliances": []
  },
  {
    "name": "Singhare ki Sabzi",
    "title": "सिंघाड़े की सब्जी",
    "region": "North Indian",
    "origin": "North Indian",
    "course": "Main",
    "extraCategories": [],
    "prep": 15,
    "cook": 20,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "freshwaterchestnut",
      "tomato",
      "oil",
      "cuminseeds",
      "turmeric",
      "corianderpowder",
      "salt",
      "water"
    ],
    "amounts": {
      "en": [
        "250 g fresh Indian water chestnuts",
        "1 tomato",
        "1 tbsp oil",
        "½ tsp cumin",
        "¼ tsp turmeric",
        "½ tsp coriander powder",
        "½ tsp salt",
        "1 cup water"
      ],
      "hi": [
        "250 ग्राम ताजे सिंघाड़े",
        "1 टमाटर",
        "1 बड़ा चम्मच तेल",
        "½ छोटा चम्मच जीरा",
        "¼ छोटा चम्मच हल्दी",
        "½ छोटा चम्मच धनिया पाउडर",
        "½ छोटा चम्मच नमक",
        "1 कप पानी"
      ]
    },
    "steps": {
      "en": [
        "Wash, peel and cut fresh water chestnuts.",
        "Temper cumin; cook tomato and spices until soft.",
        "Add chestnuts, salt and water; cover and simmer 12–15 minutes until fully cooked."
      ],
      "hi": [
        "ताजे सिंघाड़े धोकर छीलें और काटें।",
        "जीरा तड़काकर टमाटर और मसाले नरम पकाएँ।",
        "सिंघाड़े, नमक और पानी डालकर ढकें और 12–15 मिनट पूरी तरह पकाएँ।"
      ]
    },
    "photo": "singhare-ki-sabzi.webp",
    "keywords": [
      "Singhara Sabzi",
      "Fresh water chestnut curry",
      "North Indian",
      "North Indian",
      "North Indian"
    ],
    "source": [
      "Regional recipe candidate",
      "https://www.euttaranchal.com/culture/recipes-of-uttarakhand.php"
    ],
    "photoReview": "Recovered generated draft; confirm final authenticity",
    "appliances": []
  },
  {
    "name": "Semal ki Sabzi",
    "title": "सेमल की सब्जी",
    "region": "North Indian",
    "origin": "North Indian",
    "course": "Main",
    "extraCategories": [],
    "prep": 15,
    "cook": 25,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "semalbuds",
      "onion",
      "tomato",
      "oil",
      "cuminseeds",
      "turmeric",
      "redchillipowder",
      "salt",
      "water"
    ],
    "amounts": {
      "en": [
        "250 g commercially sold edible semal buds",
        "1 small onion",
        "1 tomato",
        "1 tbsp oil",
        "½ tsp cumin",
        "¼ tsp turmeric",
        "¼ tsp chilli",
        "½ tsp salt",
        "1 litre blanching water plus ¼ cup"
      ],
      "hi": [
        "250 ग्राम बाजार की खाने योग्य सेमल कलियाँ",
        "1 छोटा प्याज",
        "1 टमाटर",
        "1 बड़ा चम्मच तेल",
        "½ छोटा चम्मच जीरा",
        "¼ छोटा चम्मच हल्दी",
        "¼ छोटा चम्मच मिर्च",
        "½ छोटा चम्मच नमक",
        "1 लीटर उबालने का पानी और ¼ कप पानी"
      ]
    },
    "steps": {
      "en": [
        "Use only correctly identified food-grade edible semal buds sold for cooking, never ornamental or foraged flowers. Trim, rinse and blanch until tender; discard water.",
        "Fry cumin and onion, add tomato and spices and cook until soft.",
        "Add buds and fresh water; cover and simmer until fully tender."
      ],
      "hi": [
        "केवल पहचान सुनिश्चित खाने योग्य बाजार की कलियाँ लें; सजावटी या जंगली फूल न लें। साफ करके नरम उबालें और पानी फेंकें।",
        "जीरा-प्याज भूनें, टमाटर और मसाले पकाएँ।",
        "कलियाँ और ताजा पानी मिलाकर ढकें और पूरी तरह नरम पकाएँ।"
      ]
    },
    "photo": "semal-ki-sabzi.webp",
    "keywords": [
      "Semal Sabzi",
      "Semal buds",
      "North Indian",
      "North Indian",
      "North Indian"
    ],
    "source": [
      "Regional recipe candidate",
      "https://www.euttaranchal.com/culture/recipes-of-uttarakhand.php"
    ],
    "photoReview": "Recovered generated draft; confirm final authenticity",
    "appliances": []
  },
  {
    "name": "Chaulai ka Saag",
    "title": "चौलाई का साग",
    "region": "Uttar Pradesh",
    "origin": "Uttar Pradesh",
    "course": "Main",
    "extraCategories": [],
    "prep": 10,
    "cook": 20,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "amaranthleaves",
      "garlic",
      "gchilli",
      "mustardoil",
      "cuminseeds",
      "salt",
      "water"
    ],
    "amounts": {
      "en": [
        "300 g amaranth leaves",
        "3 garlic cloves",
        "1 green chilli",
        "1 tbsp mustard oil",
        "½ tsp cumin",
        "½ tsp salt",
        "¼ cup water"
      ],
      "hi": [
        "300 ग्राम चौलाई के पत्ते",
        "3 कली लहसुन",
        "1 हरी मिर्च",
        "1 बड़ा चम्मच सरसों का तेल",
        "½ छोटा चम्मच जीरा",
        "½ छोटा चम्मच नमक",
        "¼ कप पानी"
      ]
    },
    "steps": {
      "en": [
        "Pick tender leaves, remove tough stems, wash and chop.",
        "Temper cumin, garlic and chilli in oil.",
        "Add leaves, salt and water; cover 10–12 minutes, mash lightly and cook uncovered until thick."
      ],
      "hi": [
        "कोमल पत्ते चुनें, सख्त डंठल हटाकर धोएँ और काटें।",
        "तेल में जीरा, लहसुन और मिर्च भूनें।",
        "पत्ते, नमक और पानी डालकर 10–12 मिनट ढककर पकाएँ; मसलकर गाढ़ा करें।"
      ]
    },
    "photo": "chaulai-ka-saag.webp",
    "keywords": [
      "Chaulai Saag",
      "Amaranth leaf saag",
      "Uttar Pradesh",
      "Uttar Pradesh",
      "North Indian"
    ],
    "source": [
      "Regional recipe candidate",
      "https://www.euttaranchal.com/culture/recipes-of-uttarakhand.php"
    ],
    "photoReview": "Recovered generated draft; confirm final authenticity",
    "appliances": []
  },
  {
    "name": "Kashmiri Hedar Yakhni",
    "title": "कश्मीरी हेदार यखनी",
    "region": "Kashmiri",
    "origin": "Jammu & Kashmir",
    "course": "Main",
    "extraCategories": [
      "Curd"
    ],
    "prep": 10,
    "cook": 20,
    "soak": 0,
    "serves": 2,
    "pantry": [
      "mushroom",
      "curd",
      "mustardoil",
      "fennelpowder",
      "drygingerpowder",
      "cuminseeds",
      "salt",
      "water"
    ],
    "amounts": {
      "en": [
        "250 g cultivated button mushrooms",
        "¾ cup curd",
        "1 tbsp mustard oil",
        "1 tsp fennel powder",
        "¼ tsp dry ginger",
        "½ tsp cumin",
        "½ tsp salt",
        "½ cup water"
      ],
      "hi": [
        "250 ग्राम बाजार के बटन मशरूम",
        "¾ कप दही",
        "1 बड़ा चम्मच सरसों का तेल",
        "1 छोटा चम्मच सौंफ पाउडर",
        "¼ छोटा चम्मच सोंठ",
        "½ छोटा चम्मच जीरा",
        "½ छोटा चम्मच नमक",
        "½ कप पानी"
      ]
    },
    "steps": {
      "en": [
        "Clean and quarter cultivated mushrooms; sauté until released liquid reduces.",
        "Whisk yogurt and water; temper cumin, fennel and ginger, lower heat and stir in yogurt.",
        "Return mushrooms, add salt and simmer gently 8–10 minutes until fully cooked."
      ],
      "hi": [
        "बाजार के मशरूम साफ करके काटें और पानी सूखने तक भूनें।",
        "दही-पानी फेंटें; जीरा, सौंफ और सोंठ डालकर धीमी आँच पर दही मिलाएँ।",
        "मशरूम और नमक डालकर 8–10 मिनट पूरी तरह पकाएँ।"
      ]
    },
    "photo": "kashmiri-hedar-yakhni.webp",
    "keywords": [
      "Hedar Yakhni",
      "Mushroom Yakhni",
      "Jammu & Kashmir",
      "Kashmiri",
      "North Indian"
    ],
    "source": [
      "Regional recipe candidate",
      "https://www.euttaranchal.com/culture/recipes-of-uttarakhand.php"
    ],
    "photoReview": "Recovered generated draft; confirm final authenticity",
    "appliances": []
  },
  {
    "name": "Khambir",
    "title": "खम्बीर",
    "region": "Ladakhi",
    "origin": "Ladakh",
    "course": "Bread",
    "extraCategories": [],
    "prep": 15,
    "cook": 18,
    "soak": 90,
    "serves": 2,
    "pantry": [
      "atta",
      "yeast",
      "water",
      "salt"
    ],
    "amounts": {
      "en": [
        "1 cup whole wheat flour",
        "½ tsp active dry yeast",
        "⅓–½ cup lukewarm water",
        "¼ tsp salt"
      ],
      "hi": [
        "1 कप गेहूँ का आटा",
        "½ छोटा चम्मच सूखा खमीर",
        "⅓–½ कप गुनगुना पानी",
        "¼ छोटा चम्मच नमक"
      ]
    },
    "steps": {
      "en": [
        "Combine the flour and salt. Dissolve the yeast in a little lukewarm water and mix into the flour; add remaining water gradually to make a soft dough.",
        "Knead until smooth, cover and leave until nearly doubled, about 60–90 minutes depending on warmth.",
        "Shape 2 thick, slightly flattened rounds. Cook on a dry heavy tawa over medium-low heat, turning until both surfaces are browned.",
        "Finish in a preheated 200°C oven for 8–10 minutes or cover the pan on low heat until the center is cooked through. Serve warm."
      ],
      "hi": [
        "आटा और नमक मिलाएँ। थोड़ा गुनगुना पानी लेकर खमीर घोलें और आटे में मिलाएँ; बचा पानी धीरे-धीरे डालकर नरम आटा गूँथें।",
        "चिकना गूँथकर ढक दें और तापमान के अनुसार लगभग 60–90 मिनट तक लगभग दोगुना फूलने दें।",
        "2 मोटी, थोड़ी चपटी रोटियाँ बनाएँ। भारी सूखे तवे पर मध्यम-धीमी आँच पर पलटकर दोनों ओर भूरा सेंकें।",
        "200°C पर पहले से गरम ओवन में 8–10 मिनट या ढके तवे पर धीमी आँच में बीच तक पकाएँ। गरम परोसें।"
      ]
    },
    "photo": "khambir.webp",
    "keywords": [
      "Ladakhi Khambir",
      "Tagi Khambir",
      "Ladakh",
      "Ladakhi",
      "North Indian"
    ],
    "source": "https://www.sciencedirect.com/science/article/abs/pii/S0308814620326868",
    "photoReview": "Needs flatter traditional shape; photo draft only.",
    "appliances": []
  },
  {
    "name": "Tingmo",
    "title": "तिंगमो",
    "region": "Ladakhi",
    "origin": "Ladakh",
    "course": "Bread",
    "extraCategories": [],
    "prep": 20,
    "cook": 18,
    "soak": 60,
    "serves": 2,
    "pantry": [
      "maida",
      "yeast",
      "water",
      "salt",
      "oil"
    ],
    "amounts": {
      "en": [
        "1 cup maida",
        "½ tsp active dry yeast",
        "⅓–½ cup lukewarm water",
        "¼ tsp salt",
        "1 tsp oil"
      ],
      "hi": [
        "1 कप मैदा",
        "½ छोटा चम्मच सूखा खमीर",
        "⅓–½ कप गुनगुना पानी",
        "¼ छोटा चम्मच नमक",
        "1 छोटा चम्मच तेल"
      ]
    },
    "steps": {
      "en": [
        "Knead flour, yeast, water and salt into a smooth soft dough. Cover until doubled, about 60 minutes.",
        "Roll into a thin rectangle, brush lightly with oil, fold in layers and cut into 4 strips. Twist each strip loosely into a knot.",
        "Rest the knots for 10 minutes on an oiled steamer tray. Steam over boiling water for 15–18 minutes until springy and cooked through.",
        "Turn off heat, wait 2 minutes before lifting the lid and serve warm with a curry."
      ],
      "hi": [
        "मैदा, खमीर, पानी और नमक से चिकना नरम आटा गूँथें। ढककर लगभग 60 मिनट दोगुना फूलने दें।",
        "पतला आयत बेलें, थोड़ा तेल लगाएँ, परतें मोड़ें और 4 पट्टियाँ काटें। प्रत्येक को ढीली गाँठ में मोड़ें।",
        "तेल लगी स्टीमर ट्रे में 10 मिनट रखें। उबलते पानी की भाप में 15–18 मिनट लचीला और पूरी तरह पकने तक पकाएँ।",
        "आँच बंद कर ढक्कन उठाने से पहले 2 मिनट रुकें और करी के साथ गरम परोसें।"
      ]
    },
    "photo": "tingmo.webp",
    "keywords": [
      "Timok",
      "Ting momo",
      "Ladakhi steamed bread",
      "Ladakh",
      "Ladakhi",
      "North Indian"
    ],
    "source": "https://www.ncert.nic.in/pdf/publication/otherpublications/Unity_cultural.pdf#page=223",
    "photoReview": "Matching unfilled twisted steamed bread; final regional review pending.",
    "appliances": []
  },
  {
    "name": "Tsochwor",
    "title": "त्सोचवोर",
    "region": "Kashmiri",
    "origin": "Kashmir",
    "course": "Bread",
    "extraCategories": [],
    "prep": 20,
    "cook": 18,
    "soak": 60,
    "serves": 2,
    "pantry": [
      "maida",
      "yeast",
      "water",
      "salt",
      "sesame"
    ],
    "amounts": {
      "en": [
        "1 cup maida",
        "½ tsp active dry yeast",
        "⅓–½ cup lukewarm water",
        "¼ tsp salt",
        "1 tbsp sesame seeds"
      ],
      "hi": [
        "1 कप मैदा",
        "½ छोटा चम्मच सूखा खमीर",
        "⅓–½ कप गुनगुना पानी",
        "¼ छोटा चम्मच नमक",
        "1 बड़ा चम्मच तिल"
      ]
    },
    "steps": {
      "en": [
        "Knead flour, yeast, water and salt into a firm elastic dough and leave covered until nearly doubled.",
        "Divide into 4 ropes, join the ends securely to make rings and moisten the tops. Press sesame seeds onto each ring.",
        "Rest 10 minutes while heating the oven to 220°C. Bake 15–18 minutes until browned and firm outside.",
        "Cool briefly on a rack and serve with tea; this home-oven method approximates traditional bakery bread."
      ],
      "hi": [
        "मैदा, खमीर, पानी और नमक से सख्त लचीला आटा गूँथें और ढककर लगभग दोगुना फूलने दें।",
        "4 लंबी लोइयाँ बनाकर सिरों को जोड़कर छल्ले बनाएँ और ऊपर पानी लगाएँ। प्रत्येक पर तिल दबाएँ।",
        "10 मिनट रखें और ओवन 220°C पर गरम करें। 15–18 मिनट बाहर से भूरा और सख्त होने तक बेक करें।",
        "जाली पर थोड़ा ठंडा कर चाय के साथ परोसें; यह घरेलू ओवन में बनाया गया रूप है।"
      ]
    },
    "photo": "tsochwor.webp",
    "keywords": [
      "Tilvor",
      "Tsochvor",
      "Kashmiri sesame ring bread",
      "Kashmir",
      "Kashmiri",
      "North Indian"
    ],
    "source": "https://www.sahapedia.org/kandurs-srinagar-breadmaking-kashmir-valley",
    "photoReview": "Matching sesame ring; compare existing Tsot as separate bread identity.",
    "appliances": []
  },
  {
    "name": "Bakarkhani",
    "title": "बाकरखानी",
    "region": "Kashmiri",
    "origin": "Kashmir",
    "course": "Bread",
    "extraCategories": [],
    "prep": 30,
    "cook": 20,
    "soak": 20,
    "serves": 2,
    "pantry": [
      "maida",
      "ghee",
      "water",
      "salt"
    ],
    "amounts": {
      "en": [
        "1 cup maida",
        "2 tbsp ghee",
        "⅓ cup water (adjust as needed)",
        "¼ tsp salt"
      ],
      "hi": [
        "1 कप मैदा",
        "2 बड़े चम्मच घी",
        "⅓ कप पानी (ज़रूरत अनुसार)",
        "¼ छोटा चम्मच नमक"
      ]
    },
    "steps": {
      "en": [
        "Mix flour and salt with water, knead until smooth and rest covered for 20 minutes.",
        "Roll a thin sheet, brush with ghee, fold in thirds, turn and roll again. Repeat the layering twice.",
        "Cut into 4 rounds, flatten gently without crushing the layers and prick the surface lightly.",
        "Bake on a hot tray at 220°C for 15–20 minutes until the layers are crisp and golden. Cool slightly."
      ],
      "hi": [
        "मैदा और नमक में पानी मिलाकर चिकना गूँथें और 20 मिनट ढककर रखें।",
        "पतली चादर बेलें, घी लगाकर तीन परतों में मोड़ें, घुमाकर फिर बेलें। दो बार परतें बनाएँ।",
        "4 गोल टुकड़े काटें, परतें दबाए बिना हल्का चपटा करें और ऊपर हल्के छेद करें।",
        "220°C पर गरम ट्रे में 15–20 मिनट परतें कुरकुरी और सुनहरी होने तक बेक करें। थोड़ा ठंडा करें।"
      ]
    },
    "photo": "bakarkhani.webp",
    "keywords": [
      "Bakerkhani",
      "Baqarkhani",
      "Kashmiri Bakarkhani",
      "Kashmir",
      "Kashmiri",
      "North Indian"
    ],
    "source": "https://www.sahapedia.org/kandurs-srinagar-breadmaking-kashmir-valley",
    "photoReview": "Photo looks too similar to lachha paratha; replace before release.",
    "appliances": []
  },
  {
    "name": "Lesu",
    "title": "लेसू रोटी",
    "region": "Pahadi",
    "origin": "Uttarakhand",
    "course": "Bread",
    "extraCategories": [],
    "prep": 20,
    "cook": 15,
    "soak": 10,
    "serves": 2,
    "pantry": [
      "atta",
      "ragi",
      "water",
      "salt",
      "ghee"
    ],
    "amounts": {
      "en": [
        "¾ cup whole wheat flour",
        "½ cup finger millet flour",
        "½ cup warm water (adjust as needed)",
        "¼ tsp salt",
        "2 tsp ghee"
      ],
      "hi": [
        "¾ कप गेहूँ का आटा",
        "½ कप मंडुआ आटा",
        "½ कप गरम पानी (ज़रूरत अनुसार)",
        "¼ छोटा चम्मच नमक",
        "2 छोटे चम्मच घी"
      ]
    },
    "steps": {
      "en": [
        "Knead wheat flour with half the salt and enough water to make a soft dough. Rest covered 10 minutes.",
        "Separately mix finger millet flour, remaining salt and warm water into a firm, moist dough.",
        "Divide each dough into 4 portions. Flatten the wheat dough, enclose a millet portion inside and seal completely. Roll gently into rounds.",
        "Cook on a hot tawa, turning until both surfaces are spotted and the inner layer is cooked. Brush with ghee."
      ],
      "hi": [
        "गेहूँ के आटे में आधा नमक और पानी डालकर नरम गूँथें। 10 मिनट ढककर रखें।",
        "अलग से मंडुआ आटे में बचा नमक और गरम पानी मिलाकर थोड़ा सख्त नम आटा बनाएँ।",
        "दोनों आटों की 4 लोइयाँ बनाएँ। गेहूँ की लोई चपटी करके मंडुआ की लोई अंदर बंद करें और धीरे बेलें।",
        "गरम तवे पर पलटकर दोनों ओर दाग आने और अंदर तक पकने तक सेंकें। घी लगाएँ।"
      ]
    },
    "photo": "lesu.webp",
    "keywords": [
      "Garhwali Lesu",
      "Lesu roti",
      "Uttarakhand",
      "Pahadi",
      "North Indian"
    ],
    "source": "https://www.euttaranchal.com/culture/lesu.php",
    "photoReview": "Shows distinct millet-filled cross section; confirm authenticity.",
    "appliances": []
  },
  {
    "name": "Rumali Roti",
    "title": "रुमाली रोटी",
    "region": "North Indian",
    "origin": "North Indian",
    "course": "Bread",
    "extraCategories": [],
    "prep": 25,
    "cook": 8,
    "soak": 20,
    "serves": 2,
    "pantry": [
      "atta",
      "maida",
      "water",
      "salt",
      "oil"
    ],
    "amounts": {
      "en": [
        "½ cup whole wheat flour",
        "½ cup maida",
        "⅓–½ cup water",
        "¼ tsp salt",
        "1 tsp oil"
      ],
      "hi": [
        "½ कप गेहूँ का आटा",
        "½ कप मैदा",
        "⅓–½ कप पानी",
        "¼ छोटा चम्मच नमक",
        "1 छोटा चम्मच तेल"
      ]
    },
    "steps": {
      "en": [
        "Combine both flours and salt. Gradually add water and knead until very soft and elastic; rub with oil and rest covered for 20 minutes.",
        "Divide into 4 balls. Dust with flour, roll into very large, thin rounds and stretch gently without tearing.",
        "Heat a heavy flat tawa over medium-high heat. Lay each thin round carefully on the hot surface and cook briefly until small brown spots appear, then flip and cook the other side.",
        "Fold immediately into quarters and keep covered so the bread stays soft. Serve warm."
      ],
      "hi": [
        "दोनों आटे और नमक मिलाएँ। धीरे पानी डालकर बहुत नरम लचीला गूँथें, तेल लगाकर 20 मिनट ढकें।",
        "4 लोइयाँ बनाएँ। सूखा आटा लगाकर बड़ी पतली रोटियाँ बेलें और बिना फाड़े हल्का खींचें।",
        "भारी सपाट तवा मध्यम-तेज़ आँच पर गरम करें। पतली रोटी सावधानी से रखकर हल्के भूरे दाग आने पर पलटें और दूसरी तरफ पकाएँ।",
        "तुरंत चार तह में मोड़ें और नरम रखने के लिए ढकें। गरम परोसें।"
      ]
    },
    "photo": "rumali-roti.webp",
    "keywords": [
      "Roomali Roti",
      "Rumali",
      "Roomali",
      "North Indian",
      "North Indian",
      "North Indian"
    ],
    "source": "https://food.ndtv.com/food-drinks/ulte-tawe-ka-paratha-lucknow-s-nawabi-style-of-cooking-with-an-inverted-griddle-1750192",
    "photoReview": "Thin folded bread visible; tawa adaptation.",
    "appliances": []
  },
  {
    "name": "Taher",
    "title": "तहर",
    "region": "Kashmiri",
    "origin": "Kashmir",
    "course": "Rice",
    "extraCategories": [],
    "prep": 5,
    "cook": 18,
    "soak": 20,
    "serves": 2,
    "pantry": [
      "rice",
      "turmeric",
      "mustardoil",
      "salt",
      "water"
    ],
    "amounts": {
      "en": [
        "1 cup rice",
        "½ tsp turmeric",
        "1 tbsp mustard oil",
        "½ tsp salt",
        "1¾ cups water"
      ],
      "hi": [
        "1 कप चावल",
        "½ छोटा चम्मच हल्दी",
        "1 बड़ा चम्मच सरसों तेल",
        "½ छोटा चम्मच नमक",
        "1¾ कप पानी"
      ]
    },
    "steps": {
      "en": [
        "Rinse rice until water is nearly clear, soak 20 minutes and drain.",
        "Combine rice, measured water, turmeric and salt. Bring to a boil, cover and cook on low heat until the rice is tender and the water absorbed, about 15 minutes.",
        "Warm food-grade mustard oil until shimmering, then turn off heat. Drizzle over the cooked rice and mix gently with a fork.",
        "Rest covered for 5 minutes and serve warm."
      ],
      "hi": [
        "चावल धोकर पानी लगभग साफ होने दें, 20 मिनट भिगोकर छानें।",
        "चावल, नपा पानी, हल्दी और नमक मिलाएँ। उबाल आने पर ढककर धीमी आँच पर लगभग 15 मिनट नरम होने और पानी सूखने तक पकाएँ।",
        "खाने योग्य सरसों तेल गरम कर आँच बंद करें। पके चावल पर डालकर काँटे से धीरे मिलाएँ।",
        "5 मिनट ढककर रखें और गरम परोसें।"
      ]
    },
    "photo": "taher.webp",
    "keywords": [
      "Tahar",
      "Kashmiri Taher",
      "Kashmiri turmeric rice",
      "Kashmir",
      "Kashmiri",
      "North Indian"
    ],
    "source": "https://loksense.in/know-india/recipes?region=34",
    "photoReview": "Plain yellow rice; no extra toppings.",
    "appliances": []
  },
  {
    "name": "Bhatt ka Jaula",
    "title": "भट्ट का जौला",
    "region": "Pahadi",
    "origin": "Uttarakhand",
    "course": "Rice",
    "extraCategories": [],
    "prep": 10,
    "cook": 35,
    "soak": 480,
    "serves": 2,
    "pantry": [
      "blacksoybeans",
      "rice",
      "water",
      "salt"
    ],
    "amounts": {
      "en": [
        "½ cup dried black soybeans",
        "½ cup rice",
        "3 cups water (add more for a soft consistency)",
        "½ tsp salt"
      ],
      "hi": [
        "½ कप सूखे काले भट्ट",
        "½ कप चावल",
        "3 कप पानी (मुलायम बनाने के लिए और डालें)",
        "½ छोटा चम्मच नमक"
      ]
    },
    "steps": {
      "en": [
        "Soak food-grade black soybeans in plenty of water overnight, discard the soaking water and rinse. Rinse rice separately.",
        "Coarsely grind the soaked soybeans with a little fresh water. Bring the ground beans and fresh water to a full boil, then simmer until the beans are thoroughly cooked.",
        "Add rice and salt. Simmer, stirring frequently and adding hot water as needed, until the grains break down into a soft porridge and the beans are tender throughout.",
        "Serve hot. Do not taste or serve undercooked soybean mixture."
      ],
      "hi": [
        "खाने योग्य काले भट्ट रातभर भरपूर पानी में भिगोएँ, पानी फेंककर धो लें। चावल अलग धोएँ।",
        "भीगे भट्ट थोड़े ताज़े पानी के साथ दरदरे पीसें। ताज़े पानी में अच्छी तरह उबालें और फिर धीमी आँच पर भट्ट पूरी तरह पकने दें।",
        "चावल और नमक डालें। बार-बार चलाकर और आवश्यक गरम पानी डालकर चावल गलने तथा भट्ट पूरी तरह नरम होने तक पकाएँ।",
        "गरम परोसें। अधपके भट्ट का मिश्रण न चखें और न परोसें।"
      ]
    },
    "photo": "bhatt-ka-jaula.webp",
    "keywords": [
      "Bhatiya",
      "Bhatt Jaula",
      "Black soybean rice",
      "Uttarakhand",
      "Pahadi",
      "North Indian"
    ],
    "source": "https://www.uttarakhandfoods.com/bhatt-ka-jaula-bhatiya-recipe/",
    "photoReview": "Replace photo with soft ground-bean rice porridge; black soybean pantry ingredient and image required.",
    "appliances": []
  },
  {
    "name": "Gucchi Pulao",
    "title": "गुच्छी पुलाव",
    "region": "Kashmiri",
    "origin": "Kashmir",
    "course": "Rice",
    "extraCategories": [],
    "prep": 15,
    "cook": 25,
    "soak": 30,
    "serves": 2,
    "pantry": [
      "basmatirice",
      "driedmorels",
      "ghee",
      "cuminseeds",
      "salt",
      "water"
    ],
    "amounts": {
      "en": [
        "1 cup basmati rice",
        "15 g dried food-grade morel mushrooms",
        "1 tbsp ghee",
        "½ tsp cumin seeds",
        "½ tsp salt",
        "1¾ cups water"
      ],
      "hi": [
        "1 कप बासमती चावल",
        "15 ग्राम खाने योग्य सूखी गुच्छी",
        "1 बड़ा चम्मच घी",
        "½ छोटा चम्मच जीरा",
        "½ छोटा चम्मच नमक",
        "1¾ कप पानी"
      ]
    },
    "steps": {
      "en": [
        "Buy reliably identified edible dried morels from a reputable supplier. Rinse repeatedly to remove grit, then soak in hot water for 30 minutes. Drain and rinse again; discard soaking water if gritty.",
        "Rinse rice and drain. Heat ghee, sizzle cumin and add the drained morels. Cook thoroughly, stirring, before adding rice.",
        "Add measured water and salt. Bring to a boil, then cover and simmer until rice is tender and morels are fully cooked. Morels must never be eaten raw or undercooked.",
        "Rest covered 5 minutes, fluff gently and serve hot."
      ],
      "hi": [
        "विश्वसनीय विक्रेता से सही पहचान वाली खाने योग्य सूखी गुच्छी लें। मिट्टी हटाने के लिए कई बार धोएँ और 30 मिनट गरम पानी में भिगोएँ। छानकर फिर धोएँ; मिट्टी वाला पानी फेंकें।",
        "चावल धोकर छानें। घी गरम करके जीरा चटकाएँ और छनी गुच्छी डालें। चावल डालने से पहले चलाते हुए अच्छी तरह पकाएँ।",
        "नपा पानी और नमक डालकर उबालें। ढककर धीमी आँच पर चावल नरम और गुच्छी पूरी तरह पकने तक पकाएँ। कच्ची या अधपकी गुच्छी कभी न खाएँ।",
        "5 मिनट ढककर रखें, धीरे खोलें और गरम परोसें।"
      ]
    },
    "photo": "gucchi-pulao.webp",
    "keywords": [
      "Guchhi Pulao",
      "Kashmiri Gucchi Pulao",
      "Morel pulao",
      "Kashmir",
      "Kashmiri",
      "North Indian"
    ],
    "source": "https://www.goya.in/blog/recipe-for-gucchi-pulao",
    "photoReview": "Distinct morels shown; dedicated food-grade dried-morel pantry ID and photo required.",
    "appliances": []
  }
];
const NORTH_INDIA_INGREDIENT_ROWS = new Map();
for (const recipe of NORTH_INDIA_RECIPES) {
  const identity=recipe.pantry.join('|');
  recipe.amounts.en.forEach((line,i)=>{
    const key=identity+'\n'+line;
    if(NORTH_INDIA_INGREDIENT_ROWS.has(key)&&NORTH_INDIA_INGREDIENT_ROWS.get(key)!==recipe.pantry[i])
      throw Error('Ambiguous measured ingredient: '+recipe.name+' '+line);
    NORTH_INDIA_INGREDIENT_ROWS.set(key,recipe.pantry[i]);
  });
}
(function(){
  if(!globalThis.HATRI_HINDI_CATALOG)return;
  const pack=globalThis.HATRI_HINDI_CATALOG;
  NORTH_INDIA_RECIPES.forEach(recipe=>{
    pack.titles[recipe.name]=recipe.title;
    recipe.amounts.en.forEach((line,i)=>pack.amounts[line]=recipe.amounts.hi[i]);
    recipe.steps.en.forEach((line,i)=>pack.steps[line]=recipe.steps.hi[i]);
  });
  NORTH_INDIA_PANTRY.forEach(([,name,hi])=>pack.ingredients[name]=hi);
  Object.assign(pack.interfaceText,{"Uttarakhand":"उत्तराखंड","Himachal Pradesh":"हिमाचल प्रदेश"});
})();
