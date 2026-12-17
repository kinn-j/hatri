/* Packaged Hindi titles and explicit English fallback labels for the new
 * regional recipes. The source methods remain available verbatim so a reader
 * never receives an invented or unsafe cooking instruction. */
var SOUTH_INDIAN_HINDI_TITLES = {
  "Idiyappam": "इडियप्पम",
  "Kerala Parotta": "केरल परोट्टा",
  "Sakinalu": "सकिनालु",
  "Udupi Sambar": "उडुपी सांभर",
  "Udupi Sagu": "उडुपी सागु",
  "Mangalore Buns": "मैंगलोर बन",
  "Bonda Soup": "बोंडा सूप",
  "Kerala Thoran": "केरल थोरन",
  "Olan": "ओलन",
  "Kalan": "कालन्",
  "Kappa Puzhukku": "कप्पा पुझुक्कु",
  "Theeyal": "थीयल",
  "Palada Payasam": "पलाडा पायसम",
  "Neyyappam": "नेय्यप्पम",
  "Obbattu": "ओब्बट्टु",
  "Gojju Avalakki": "गोज्जु अवलक्की",
  "Benne Dose": "बेन्ने डोसे",
  "Jolada Rotti": "जोलदा रोटी",
  "Kanchipuram Idli": "कांचीपुरम इडली",
  "Thatte Idli": "थट्टे इडली",
  "Paruppu Usili": "परुप्पु उसिली",
  "Vazhaipoo Vadai": "वज़हैपूप्पु वडई",
  "Chow Chow Kootu": "चाउ चाउ कूटु",
  "Avarekalu Usli": "अवरेकालु उसली",
  "Sakkarai Pongal": "सक्करै पोंगल",
  "Vatha Kuzhambu": "वथा कुझम्बु",
  "Keerai Masiyal": "कीरै मसियल"
};
var SOUTH_INDIAN_HINDI_INGREDIENTS = {
  "Tapioca (cassava / kappa)": "टैपिओका (कसावा / कप्पा)",
  "Rice ada (palada flakes)": "चावल अडा (पलाडा फ्लेक्स)",
  "Banana flower": "केले का फूल",
  "Chayote (chow chow)": "चाउ चाउ सब्ज़ी",
  "Hyacinth beans (avarekalu)": "अवरेकालु सेम",
  "Horse gram (hurali)": "कुल्थी (हुरली)"
};
Object.keys(SOUTH_INDIAN_HINDI_INGREDIENTS).forEach(function(label){
  HATRI_HINDI_CATALOG.ingredients[label] = SOUTH_INDIAN_HINDI_INGREDIENTS[label];
});

SOUTH_INDIAN_RECIPES.forEach(function(recipe){
  HATRI_HINDI_CATALOG.titles[recipe.name] = SOUTH_INDIAN_HINDI_TITLES[recipe.name];
  recipe.amounts.en.forEach(function(amount){
    HATRI_HINDI_CATALOG.amounts[amount] = "अंग्रेज़ी मात्रा: " + amount;
  });
  recipe.steps.en.forEach(function(step){
    HATRI_HINDI_CATALOG.steps[step] = "अंग्रेज़ी निर्देश: " + step;
  });
});
