// Hatri is authored in English. Keep the original text and translate the rendered UI.
globalThis.HatriTranslation = (() => {
  const cacheKey = "hatri-google-hi-v1";
  const endpoint = "https://translate.googleapis.com/translate_a/single";
  // Generated, versioned local translations for the full authored catalog.
  // This is a lookup table, not a runtime network translation service.
  const packaged = new Map();
  for (const group of Object.values(globalThis.HATRI_HINDI_CATALOG || {})) {
    for (const [source, hindi] of Object.entries(group)) {
      if (typeof hindi === 'string' && hindi.trim()) packaged.set(source, hindi);
    }
  }
  for (const pairs of Object.values(typeof HATRI_REVIEWED_METHODS === 'undefined' ? {} : HATRI_REVIEWED_METHODS)) {
    for (const [english, hindi] of pairs) packaged.set(english, hindi);
  }
  // The unauthenticated Google endpoint sometimes serves a CAPTCHA/429 instead of
  // JSON. Keep essential navigation, filters and pantry labels usable without it.
  // English remains the canonical source; these are authored Hindi translations.
  const offline = new Map(Object.entries({
    "Allow optional Google Analytics to help improve Hatri? You can change this choice in Privacy.":"हटरी में सुधार के लिए वैकल्पिक Google Analytics की अनुमति दें? गोपनीयता पेज पर विकल्प बदल सकते हैं।",
    "Analytics preferences":"एनालिटिक्स की प्राथमिकताएँ", "Allow analytics":"एनालिटिक्स की अनुमति दें", "Decline analytics":"एनालिटिक्स अस्वीकार करें",

    "Share recipe":"रेसिपी साझा करें", "iOS sign-in is not configured yet. Continue as a guest.":"iOS साइन-इन अभी सेट नहीं है। अतिथि के रूप में जारी रखें।", "iOS account sync is not available yet. Continue as a guest.":"iOS खाते का सिंक अभी उपलब्ध नहीं है। अतिथि के रूप में जारी रखें।", "Sharing is unavailable. Please try again.":"साझा नहीं कर सके। फिर कोशिश करें।",
    "Android sign-in is not configured yet. Continue as a guest.":"Android साइन-इन अभी सेट नहीं है। अतिथि के रूप में जारी रखें।",
    "Android account sync is not available yet. Continue as a guest.":"Android खाते का सिंक अभी उपलब्ध नहीं है। अतिथि के रूप में जारी रखें।",
    "Sign-in was cancelled. Please try again.":"साइन-इन रद्द हुआ। फिर कोशिश करें।",
    "Google sign-in is unavailable. Please try again.":"Google साइन-इन उपलब्ध नहीं है। फिर कोशिश करें।",
    "Test backend connection":"बैकएंड कनेक्शन जाँचें", "Testing connection…":"कनेक्शन जाँच रहे हैं…", "Backend authentication passed.":"बैकएंड प्रमाणीकरण सफल।", "Backend authentication failed.":"बैकएंड प्रमाणीकरण विफल।",
    "⌕ Search ingredients":"⌕ सामग्री खोजें", "Search ingredients":"सामग्री खोजें", "Search type":"खोज का प्रकार", "Ingredient results":"सामग्री के नतीजे", "No ingredients match.":"कोई सामग्री नहीं मिली।", "Recipes":"व्यंजन",

    'While cooking:':'पकाते समय:',
    'Keep raw meat, fish and eggs away from ready-to-eat ingredients; wash hands, utensils and boards after handling.':'कच्चे मांस, मछली और अंडों को तैयार खाने से अलग रखें। छूने के बाद हाथ, बर्तन और कटिंग बोर्ड धोएँ।',
    'Fry in small batches, turning each piece until evenly golden and cooked through; drain before serving.':'थोड़ी-थोड़ी मात्रा में तलें। टुकड़े पलटकर समान सुनहरे और अंदर तक पकने पर तेल निकालें।',
    'Tip: Fry one small test piece first. If its outside browns before the centre cooks, lower the heat.':'सुझाव: पहले छोटा टुकड़ा तलकर देखें। अंदर पकने से पहले बाहर भूरा हो तो आँच घटाएँ।',
    'Keep dough covered between portions. Cook on a properly heated surface and check for raw patches before serving.':'आटे को ढककर रखें। पर्याप्त गरम तवे पर पकाएँ और परोसने से पहले कच्चे हिस्से जाँचें।',
    'Tip: Use only enough dry flour to stop sticking; excess flour burns on the pan.':'सुझाव: चिपकने से बचाने भर सूखा आटा लगाएँ; ज़्यादा आटा तवे पर जलता है।',
    'Preheat as directed and check the middle of the dish for doneness before removing it.':'निर्देशानुसार ओवन गरम करें और निकालने से पहले बीच का हिस्सा पका है या नहीं जाँचें।',
    'Tip: Oven temperatures vary, so check near the end of the stated baking time.':'सुझाव: ओवन का तापमान अलग हो सकता है; बताए बेकिंग समय के अंत में जाँचें।',
    'After adding liquid, simmer gently and stir the bottom occasionally. Add water gradually if the sauce gets too thick.':'तरल डालने के बाद धीमी आँच पर पकाएँ और तली तक चलाएँ। चटनी गाढ़ी हो तो थोड़ा-थोड़ा पानी मिलाएँ।',
    'Tip: Taste the finished gravy and adjust seasoning only a little at a time.':'सुझाव: तैयार ग्रेवी चखें और मसाला थोड़ा-थोड़ा ठीक करें।',
    'Keep prepared ingredients chilled when appropriate and assemble just before serving if they should stay fresh or crisp.':'ज़रूरत पर तैयार सामग्री ठंडी रखें और ताज़गी या करारापन बनाए रखने के लिए परोसने से पहले मिलाएँ।',
    'Tip: Taste dressing separately before mixing it through the whole dish.':'सुझाव: पूरी डिश में मिलाने से पहले ड्रेसिंग अलग चखें।',
    'Use the stated cooking times as a guide, but check the texture and appearance described in each step.':'दिया गया समय ध्यान में रखें, पर हर चरण में बताई बनावट और रंग भी जाँचें।',
    'Tip: Taste before serving and adjust seasoning gradually.':'सुझाव: परोसने से पहले चखें और मसाला धीरे-धीरे ठीक करें।',
    "Available ingredients":"उपलब्ध सामग्री", "Your Ingredients":"आपकी सामग्री", "What ingredients do you have?":"आपके पास कौन-सी सामग्री है?", "Your ingredients. Your meals.":"आपकी सामग्री, आपका खाना।", "Hatri":"हटरी", "Hindi":"हिंदी", "English":"अंग्रेज़ी", "Language":"भाषा",
    "What shall we cook today?":"आज क्या बनाएँ?", "Delicious ideas from your pantry.":"आपकी रसोई की सामग्री से स्वादिष्ट सुझाव।",
    "Your pantry":"आपकी रसोई", "ingredients selected":"सामग्री चुनी गई", "Add items":"सामग्री जोड़ें",
    "Choose ingredients on this page":"यहीं सामग्री चुनें", "What you can cook":"आप क्या बना सकते हैं",
    "Cook homepage":"पकाने का मुख्य पृष्ठ", "Your pantry summary":"आपकी रसोई की सामग्री का सारांश",
    "Search recipes or ingredients":"व्यंजन या सामग्री खोजें", "See all":"सभी देखें", "Show less":"कम दिखाएँ", "Find matching dish categories":"मेल खाने वाली व्यंजन श्रेणियाँ खोजें", "Ready to cook":"बनाने के लिए तैयार", "Ready":"तैयार", "to buy":"खरीदना है",
    "Planner":"योजना", "My Kitchen":"मेरी रसोई", "Features":"सुविधाएँ", "Account":"खाता",
    "Profile":"प्रोफ़ाइल", "Settings":"सेटिंग्स", "Appearance":"दिखावट", "Day":"दिन", "Night":"रात",
    "Saved recipes":"सेव की गई रेसिपियाँ", "♡ Saved recipes":"♡ सेव की गई रेसिपियाँ", "saved recipes":"सेव की गई रेसिपियाँ", "saved recipe":"सेव की गई रेसिपी",
    "Save recipe":"रेसिपी सेव करें", "Remove from saved recipes":"सेव की गई रेसिपी से हटाएँ",
    "Sign in to save recipe":"रेसिपी सेव करने के लिए साइन इन करें", "Sign in to save recipes":"रेसिपियाँ सेव करने के लिए साइन इन करें",
    "Recipe saved":"रेसिपी सेव हो गई", "Removed from saved recipes":"सेव की गई रेसिपी हटा दी गई",
    "Your personal recipe collection, synced to your account.":"आपकी निजी रेसिपियाँ, आपके खाते में सुरक्षित।",
    "Browse dishes":"रेसिपियाँ देखें", "Nothing saved yet":"अभी कोई रेसिपी सेव नहीं है",
    "Tap the bookmark on any recipe photo to keep it here.":"किसी भी रेसिपी की फ़ोटो पर बुकमार्क दबाकर उसे यहाँ सेव करें।",
    "Sign in to see your saved recipes":"सेव की गई रेसिपियाँ देखने के लिए साइन इन करें",
    "Bookmarks are private to your Hatri account.":"बुकमार्क आपके Google खाते में निजी रहते हैं।",
    "What's cooking today?":"आज क्या पकाएँ?", "Discover what you can cook with what you already have.":"घर में मौजूद सामग्री से क्या बना सकते हैं, जानें।",
    "Continue as guest":"बिना खाते के जारी रखें", "Sign-in is getting ready. You can continue as a guest.":"साइन इन तैयार हो रहा है। आप बिना खाते के जारी रख सकते हैं।",
    "Sign-in is unavailable right now. Continue as a guest or try again later.":"अभी साइन इन उपलब्ध नहीं है। बिना खाते के जारी रखें या बाद में प्रयास करें।", "Opening sign-in…":"साइन इन खुल रहा है…",
    "Sign in with Google":"गूगल से साइन इन करें", "Sign in with Apple":"ऐपल से साइन इन करें", "Privacy policy":"गोपनीयता नीति", "Privacy contact":"गोपनीयता संपर्क", "Request account deletion":"खाता हटाने का अनुरोध करें", "Delete my account":"मेरा खाता हटाएँ", "Delete guest account and reactions":"अतिथि खाता और प्रतिक्रियाएँ हटाएँ", "Some app files could not load. Retry when connected.":"ऐप की कुछ फ़ाइलें लोड नहीं हो सकीं। इंटरनेट से जुड़ने पर दोबारा कोशिश करें।", "Log out":"लॉग आउट", "Profile and settings":"प्रोफ़ाइल और सेटिंग्स",
    "Cook":"पकाएँ", "Kitchen":"रसोई", "Reels":"रील्स", "Shop":"खरीदारी", "Shopping list":"खरीदारी की सूची",
    "Table":"खाने की योजना", "My Table":"मेरी खाने की योजना", "🍽️ My Table":"🍽️ मेरी खाने की योजना",
    "Ingredients to get":"खरीदने के लिए सामग्री",
    "Ingredient availability":"सामग्री की उपलब्धता",
    "Servings":"कितने लोगों के लिए",
    "Fewer servings":"कम परोसें",
    "More servings":"अधिक परोसें",
    "Amounts adjusted. The method is for the original yield.":"मात्राएँ बदली गई हैं। विधि मूल मात्रा के लिए है।",
    "Rotis already prepared":"रोटियाँ पहले से बनी हैं",
    "Rice already cooked":"चावल पहले से पके हैं",
    "Pizza dough already prepared":"पिज़्ज़ा का आटा पहले से तैयार है",
    "Samosas already prepared":"समोसे पहले से बने हैं",
    "At home":"घर पर है",
    "Previous":"पिछला",
    "Next":"अगला",
    "Report recipe issue":"रेसिपी की समस्या बताएँ",
    "Some instructions are in English while Hindi translation is unavailable.":"हिंदी अनुवाद उपलब्ध न होने तक कुछ निर्देश अंग्रेज़ी में हैं।",
    "Back to Cook":"पकाने पर लौटें", "← Suggestions":"← सुझाव", "Retry":"फिर कोशिश करें",
    "the hardest part of cooking is deciding what to cook!!":"खाना बनाने में सबसे मुश्किल काम है यह तय करना कि क्या बनाएँ!!",
    "Let us handle that":"यह फैसला हम पर छोड़ दीजिए",
    "Loading Hatri":"हटरी लोड हो रहा है",
    "Taking longer than expected? Check your connection.":"लोड होने में सामान्य से अधिक समय लग रहा है। अपना इंटरनेट कनेक्शन जाँचें।",
    "Try again":"दोबारा कोशिश करें",
    "Explore is temporarily unavailable. Please retry.":"समुदाय अभी उपलब्ध नहीं है। दोबारा प्रयास करें।",
    "On-device voice search is unavailable. Please type your recipe.":"ऑफ़लाइन वॉइस सर्च उपलब्ध नहीं है। कृपया टाइप करें।",
    "On-device voice search is unavailable here. Please type your recipe.":"इस डिवाइस पर ऑफ़लाइन वॉइस सर्च उपलब्ध नहीं है। कृपया टाइप करें।",
    "Share recipe":"रेसिपी साझा करें",
    "Recipe link copied":"रेसिपी का लिंक कॉपी हो गया",
    "Linked Hatri recipe":"संबंधित हटरी व्यंजन", "Video title":"वीडियो का शीर्षक",
    "All reels":"सभी रील्स",
    "Select an existing recipe from the suggestions.":"सुझावों से पहले से मौजूद व्यंजन चुनें।",
    "View ingredients & full recipe ↗":"सामग्री और पूरी विधि देखें ↗",
    "Swipe up for the next recipe video ↑":"अगला व्यंजन वीडियो देखने के लिए ऊपर स्वाइप करें ↑",
    "Recipe not linked yet. The cook can add a Hatri recipe in Edit.":"अभी व्यंजन नहीं जोड़ा गया है। निर्माता एडिट में हटरी व्यंजन जोड़ सकते हैं।",
    "Each video is linked to a Hatri recipe. Your video title, caption, selected recipe, and display name will be public.":"हर वीडियो एक हटरी व्यंजन से जुड़ा है। वीडियो का शीर्षक, विवरण, चुना गया व्यंजन और दिखाने वाला नाम सार्वजनिक होंगे।",
    "Select a listed Hatri recipe before continuing.":"आगे बढ़ने से पहले सूची में से हटरी व्यंजन चुनें।",
    "Add to Table":"खाने की योजना में जोड़ें", "+ Add to Table":"+ खाने की योजना में जोड़ें", "✓ On Table":"✓ योजना में है",
    "Added to Table":"खाने की योजना में जोड़ा", "Removed from Table":"योजना से हटाया",
    "Everything you've chosen to cook, in one place.":"जो व्यंजन बनाना चाहते हैं, वे सब एक जगह।",
    // Daily Table and cooking history.
    "Current":"अभी के व्यंजन",
    "Earlier":"पहले के व्यंजन",
    "Breakfast":"नाश्ता",
    "Lunch":"दोपहर का खाना",
    "Evening snacks":"शाम का नाश्ता",
    "Dinner":"रात का खाना",
    "Late-night meals":"देर रात का खाना",
    "Today":"आज",
    "Yesterday":"बीता कल",
    "Tomorrow":"आने वाला कल",
    "History":"इतिहास",
    "My Cooking Journey":"मेरी पाक यात्रा",
    "Cooked":"बनाया",
    "To cook":"बनाना है",
    "Not cooked":"नहीं बनाया",
    "Unconfirmed":"पुष्टि नहीं हुई",
    "Added":"जोड़ा",
    "Time unknown":"समय अज्ञात",
    "Did you cook this?":"क्या आपने यह बनाया?",
    "Yes, I cooked it":"हाँ, मैंने बनाया",
    "Didn't cook it":"नहीं बनाया",
    "Cook later / move":"बाद में बनाएँ / बदलें",
    "Mark entire meal as cooked":"पूरा भोजन बनाया",
    "Undo":"पूर्ववत करें",
    "Cook again":"फिर बनाएँ",
    "Repeat meal":"भोजन दोहराएँ",
    "Move":"बदलें",
    "Optional reason":"वैकल्पिक कारण",
    "Missing ingredients":"सामग्री कम थी",
    "Didn't have enough time":"समय नहीं था",
    "Cooked something else":"कुछ और बनाया",
    "Recipe was too complicated":"विधि कठिन थी",
    "Changed my mind":"मन बदल गया",
    "Start cooking":"बनाना शुरू करें",
    "Dishes cooked":"बनाए गए व्यंजन",
    "Unique recipes":"अलग व्यंजन",
    "Cooking days":"खाना बनाने के दिन",
    "Most cooked recipes":"सबसे अधिक बनाए व्यंजन",
    "Cooking reminders":"खाना बनाने की याद",
    "Avoid recently cooked dishes":"हाल में बनाए व्यंजन न दिखाएँ",
    "Planned date":"योजना की तारीख",
    "Meal session":"भोजन का समय",
    "No cooking history yet":"अभी कोई इतिहास नहीं है",
    "Review previous meals":"पिछले भोजन की पुष्टि करें",
    "Confirmed at":"पुष्टि का समय",
    "cooked":"बनाए",
    "Confirm cooking":"खाना बनाने की पुष्टि",
    "Completed":"पूरा हुआ",
    "Saved":"सहेजा",
    "Plan meals and keep track of what you cook.":"भोजन की योजना बनाएँ और जो पकाएँ उसका हिसाब रखें।",
    "Browse dishes":"व्यंजन देखें", "Your table is empty":"आपकी खाने की योजना खाली है",
    "Select Add to Table on a dish or a complete meal to plan what you'll cook.":"जो बनाना चाहते हैं, उस व्यंजन या पूरे भोजन पर खाने की योजना में जोड़ें दबाएँ।",
    "Explore recipes":"व्यंजन खोजें", "Individual dish":"एक व्यंजन", "Complete meal":"पूरा भोजन",
    "All required ingredients at home":"सभी ज़रूरी सामग्री घर में है", "Remove":"हटाएँ",
    "Pantry":"रसोई की सामग्री", "Filters":"फ़िल्टर", "Suggestions":"सुझाव", "Shuffle":"नए सुझाव", "Shuffle suggestions":"सुझावों का क्रम बदलें",
    "Shuffled recipes":"बदले हुए व्यंजन सुझाव", "Shuffled meals":"बदले हुए पूरे भोजन के सुझाव",
    "Search recipes":"व्यंजन खोजें", "Search recipes by voice":"बोलकर व्यंजन खोजें", "Voice search":"बोलकर खोजें",
    'Search "chole bhature"':'"छोले भटूरे" खोजें', "Search ingredients…":"सामग्री खोजें…",
    "Recipe modes":"व्यंजन के विकल्प", "Veg mode":"शाकाहारी मोड", "Hostel mode":"हॉस्टल मोड",
    "VEG":"शाकाहारी", "MODE":"मोड", "HOSTEL":"हॉस्टल", "Cook with what you have":"घर में उपलब्ध सामग्री से बनाएँ",
    "Pick ingredients from your pantry to find recipes.":"घर में मौजूद सामग्री चुनें और उससे बनने वाले व्यंजन पाएँ।",
    "What should I cook today?":"आज क्या बनाऊँ?", "Christmas recipes":"क्रिसमस के व्यंजन",
    "See more Christmas dish suggestions":"क्रिसमस के और व्यंजन देखें", "Winter recipes & soups":"सर्दियों के व्यंजन और सूप",
    "Winter recipes":"सर्दियों के व्यंजन", "← Back to home":"← होम पर वापस जाएँ",
    "Plan tonight’s meal":"आज रात का खाना तय करें", "Start with the pantry on the left, then set your occasion and time.":"पहले घर में उपलब्ध सामग्री चुनें, फिर अवसर और समय तय करें।",
    "Pick ingredients":"सामग्री चुनें", "1 Pick what’s at home":"१ घर में मौजूद सामग्री चुनें",
    "2 See what you can cook":"२ देखें क्या बना सकते हैं", "3 Refine with Filters":"३ फ़िल्टर से सुझाव चुनें",
    "Quick start: common veg + dal":"आसान शुरुआत: आम सब्ज़ियाँ और दाल", "Clear all":"सब हटाएँ",
    "Basics at home (oil, salt, haldi, masalas)":"घर में तेल, नमक, हल्दी और मसाले हैं",
    "Show recipes":"व्यंजन दिखाएँ", "Close":"बंद करें", "Close filters":"फ़िल्टर बंद करें", "Close meal details":"भोजन विवरण बंद करें",
    "More filters":"और फ़िल्टर", "New Hatri update available. Refresh to update.":"हटरी का नया अपडेट उपलब्ध है। अपडेट करने के लिए पेज रीफ़्रेश करें।", "Sort by":"क्रम चुनें", "Choose how suggested dishes are ordered":"सुझाए गए व्यंजनों का क्रम चुनें", "Recommended":"सुझाए गए", "Time: Quickest first":"समय: सबसे जल्दी बनने वाले पहले", "Time: Longest first":"समय: सबसे अधिक समय वाले पहले", "Most ingredients available":"सबसे अधिक सामग्री उपलब्ध", "Fine-tune your recipe suggestions":"व्यंजनों के सुझाव अपनी पसंद के अनुसार चुनें",
    "Reset filters":"फ़िल्टर रीसेट करें", "Apply filters":"फ़िल्टर लागू करें",
    "Region":"क्षेत्र", "Occasion":"अवसर", "Time":"समय", "Ready in":"तैयार होने में",
    "Daily":"रोज़मर्रा", "Festive":"त्योहार", "Vrat":"व्रत", "Vrat / Upvas":"व्रत / उपवास",
    "Sweets":"मिठाइयाँ", "All":"सभी", "All regions":"सभी क्षेत्र", "All occasions":"सभी अवसर",
    "Select all":"सभी चुनें", "Clear":"हटाएँ", "Reset":"रीसेट करें", "Done":"हो गया",
    "Include meat and egg recipes":"मांस और अंडे वाले व्यंजन भी दिखाएँ",
    "Search results":"खोज के नतीजे", "found":"मिले", "Your active filters apply":"चुने हुए फ़िल्टर लागू हैं",
    "No recipes match your search and filters. Try another name or reset filters.":"आपकी खोज और फ़िल्टर से कोई व्यंजन नहीं मिला। दूसरा नाम खोजें या फ़िल्टर हटाएँ।",
    "Ready to cook":"बनाने के लिए तैयार", "Add to cart":"सूची में जोड़ें", "Remove":"हटाएँ",
    "Dishes in your cart":"आपकी खरीदारी के व्यंजन", "Other shopping items":"अन्य खरीदारी सामग्री",
    "More dishes to shop for":"और व्यंजन बनाने के लिए सामग्री", "Choose a dish to build your shopping list.":"खरीदारी की सूची बनाने के लिए व्यंजन चुनें।",
    "Just 1–2 more ingredients per dish, using what you already have or plan to buy":"घर की सामग्री से बनने वाले व्यंजन, जिनके लिए केवल १–२ चीज़ें और चाहिए",
    "Order from Blinkit":"ब्लिंकिट से मँगाएँ", "item":"सामग्री", "items":"सामग्रियाँ",
    "Decide for me":"मेरे लिए चुनें", "🎲 Decide for me":"🎲 मेरे लिए चुनें", "Show pantry slide":"सामग्री वाला स्लाइड दिखाएँ",
    "Show dinner ideas slide":"रात के खाने का स्लाइड दिखाएँ", "Show Christmas slide":"क्रिसमस वाला स्लाइड दिखाएँ",
    "Show winter recipes slide":"सर्दियों के व्यंजनों का स्लाइड दिखाएँ", "Slide controls":"स्लाइड नियंत्रण",
    "Pause slides":"स्लाइड रोकें", "Play slides":"स्लाइड चलाएँ", "Hatri highlights":"हटरी की खास बातें",
    "Hatri Reels":"हटरी रील्स", "Cook, share, discover":"पकाएँ, साझा करें, नए व्यंजन जानें",
    "Upload a recipe video":"व्यंजन का वीडियो अपलोड करें", "Share your recipe":"अपना व्यंजन साझा करें",
    "Recipe name":"व्यंजन का नाम", "Caption":"विवरण", "Video":"वीडियो", "Choose video":"वीडियो चुनें",
    "New reel":"नई रील", "Next":"आगे", "‹ Back":"‹ वापस", "Gallery":"गैलरी",
    "Your reel preview":"आपकी रील की झलक", "Select a video from your gallery":"गैलरी से वीडियो चुनें",
    "Choose from gallery":"गैलरी से चुनें", "No video selected":"कोई वीडियो नहीं चुना",
    "Create a reel":"रील बनाएँ", "Reels feed":"रील्स फ़ीड", "All reels":"सभी रील्स",
    "My videos":"मेरे वीडियो", "Community feed":"सामुदायिक फ़ीड", "Reel options":"रील के विकल्प",
    "Record video":"वीडियो रिकॉर्ड करें", "Stop recording":"रिकॉर्डिंग रोकें", "Opening camera…":"कैमरा खुल रहा है…",
    "Recording":"रिकॉर्डिंग हो रही है", "Recording ready":"रिकॉर्डिंग तैयार है",
    "Up to 15 seconds · MP4, WebM or MOV · 100 MB max":"अधिकतम 15 सेकंड · MP4, WebM या MOV · अधिकतम 100 MB",
    "Checking video length…":"वीडियो की अवधि जाँची जा रही है…",
    "Choose a video that is 15 seconds or shorter.":"15 सेकंड या उससे छोटा वीडियो चुनें।",
    "Choose an MP4, WebM, or MOV video up to 100 MB.":"100 MB तक का MP4, WebM या MOV वीडियो चुनें।",
    "Could not read this video.":"यह वीडियो पढ़ा नहीं जा सका।",
    "Preview unavailable on this device":"इस डिवाइस पर वीडियो की झलक उपलब्ध नहीं है",
    "Camera recording is unavailable in this browser. Choose a video instead.":"इस ब्राउज़र में कैमरा रिकॉर्डिंग उपलब्ध नहीं है। कोई वीडियो चुनें।",
    "Could not access the camera. Choose a video instead.":"कैमरा नहीं खुल सका। कोई वीडियो चुनें।",
    "Could not record a video. Choose a video instead.":"वीडियो रिकॉर्ड नहीं हो सका। कोई वीडियो चुनें।",
    "Write a caption for your reel…":"रील के लिए विवरण लिखें…", "Add / map a recipe":"व्यंजन जोड़ें / लिंक करें",
    "Search Hatri recipes":"हटरी व्यंजन खोजें", "Choose an exact recipe from Hatri.":"हटरी से सही व्यंजन चुनें।",
    "More options":"अधिक विकल्प", "Share reel":"रील साझा करें", "Back to suggestions":"सुझावों पर वापस जाएँ",
    "Clear recipe search":"व्यंजन खोज साफ़ करें", "Clear ingredient search":"सामग्री खोज साफ़ करें",
    "Clear region search":"क्षेत्र खोज साफ़ करें", "Clear recipe mapping search":"जुड़े व्यंजन की खोज साफ़ करें",
    "Clear linked recipe search":"जुड़े व्यंजन की खोज साफ़ करें", "Cancel video upload":"वीडियो अपलोड रद्द करें",
    "Jharkhand":"झारखंड", "Madhya Pradesh":"मध्य प्रदेश",
    "MP4, WebM or MOV · up to 100 MB":"MP4, WebM या MOV · अधिकतम 100 MB",
    "Selected video preview":"चुने गए वीडियो की झलक",
    "No video selected":"कोई वीडियो नहीं चुना", "Cancel":"रद्द करें", "Publish video":"वीडियो प्रकाशित करें",
    "Made for everyday cooking":"रोज़ के खाने के लिए बनाया गया", "Pantry matching":"उपलब्ध सामग्री से सुझाव",
    "Soak and timing":"भिगोने और बनाने का समय", "Festive, vrat, sweets":"त्योहार, व्रत और मिठाइयाँ",
    "Regional and local":"स्थानीय और क्षेत्रीय व्यंजन", "Seasonal vegetables":"मौसमी सब्ज़ियाँ",
    "Share activity to help improve Hatri":"हटरी को बेहतर बनाने के लिए गतिविधि साझा करें",
    "Pahadi":"पहाड़ी", "North Indian":"उत्तर भारतीय", "South Indian":"दक्षिण भारतीय", "Rajasthani":"राजस्थानी",
    "Uttar Pradesh":"उत्तर प्रदेश", "Delhi":"दिल्ली", "Chandigarh":"चंडीगढ़", "Haryanvi":"हरियाणवी", "Ladakhi":"लद्दाखी",
    "Andhra Pradesh":"आंध्र प्रदेश", "Telangana":"तेलंगाना", "Karnataka":"कर्नाटक",
    "Tamil Nadu":"तमिलनाडु", "Kerala":"केरल", "Puducherry":"पुदुच्चेरी",
    "West Indian":"पश्चिम भारतीय", "East Indian":"पूर्वी भारतीय", "Central Indian":"मध्य भारतीय",
    "Northeast Indian":"पूर्वोत्तर भारतीय", "Pan-Indian":"पूरे भारत में प्रचलित", "Jharkhandi":"झारखंडी",
    "Madhya Pradeshi":"मध्य प्रदेश", "Chhattisgarhi":"छत्तीसगढ़ी", "Curd recipes":"दही के व्यंजन",
    "Punjabi":"पंजाबी", "Gujarati":"गुजराती", "Maharashtrian":"महाराष्ट्रीय", "Bengali":"बंगाली",
    "Sindhi":"सिंधी", "Kashmiri":"कश्मीरी", "Bihari":"बिहारी", "Everyday":"रोज़मर्रा",
    "International / National":"अंतरराष्ट्रीय / राष्ट्रीय", "Italian":"इतालवी", "Chinese":"चीनी", "Thai":"थाई",
    "Daily vegetables":"रोज़ की सब्ज़ियाँ", "Seasonal — winter":"सर्दियों की सब्ज़ियाँ",
    "Vegetables & Fruits":"सब्ज़ियाँ और फल", "Atta, Rice & Dal":"आटा, चावल और दाल",
    "Oil, Ghee & Masala":"तेल, घी और मसाले", "Dairy & Bread":"दुग्ध उत्पाद और ब्रेड",
    "Dairy, Bread & Eggs":"दुग्ध उत्पाद, ब्रेड और अंडे", "Dry Fruits & Cereals":"मेवे और अनाज",
    "Sauces & Spreads":"सॉस और स्प्रेड", "Bakery & Snacks":"बेकरी और नाश्ता",
    "Drinks & Specialty":"पेय और विशेष सामग्री", "Meat & Fish":"मांस और मछली",
    "Fresh Vegetables":"ताज़ी सब्ज़ियाँ", "Fresh Fruits":"ताज़े फल", "Exotics":"विदेशी फल-सब्ज़ियाँ",
    "Coriander & Others":"धनिया और अन्य", "Seasonal":"मौसमी",
    "Rice & Poha":"चावल और पोहा", "Dal & Pulses":"दालें और फलियाँ",
    "Atta & Flours":"आटा और अन्य पिसे अनाज", "Grains & Staples":"अनाज और रोज़मर्रा की सामग्री",
    "Noodles & Batters":"नूडल्स और घोल", "Salt/Sugar/Oil/Ghee":"नमक/चीनी/तेल/घी",
    "Ground Masala":"पिसे मसाले", "Khada Masala":"खड़े मसाले",
    "Milk and Bread":"दूध और ब्रेड", "Paneer & Cheese":"पनीर और चीज़", "Eggs":"अंडे",
    "Ready-to-eat chickpeas (canned)":"खाने के लिए तैयार उबले चने (डिब्बाबंद)",
    "Ready-to-eat moth beans":"खाने के लिए तैयार उबली मटकी",
    "Ready-to-eat black chickpeas":"खाने के लिए तैयार उबले काले चने",
    "Roasted peanuts (ready-to-eat)":"खाने के लिए तैयार भुनी मूँगफली",
    "Boil the raw potatoes in water until fork-tender (about 20 minutes), drain and cool before using them in this chaat.":"कच्चे आलू पानी में लगभग २० मिनट तक नरम होने तक उबालें। पानी छानकर ठंडा करें, फिर इस चाट में डालें।",
    "150 g bajra flour and about 120 ml warm water to make 2 rotis":"२ रोटियों के लिए १५० ग्राम बाजरे का आटा और लगभग १२० मिली गुनगुना पानी",
    "¼ cup grated jaggery and 2 tbsp melted ghee":"¼ कप कसा हुआ गुड़ और २ बड़े चम्मच पिघला घी",
    "Knead bajra flour with warm water and a pinch of salt until it holds together. Pat into two rotis between your palms or sheets of parchment.":"बाजरे के आटे को गुनगुने पानी और चुटकी भर नमक के साथ गूँथें। हथेलियों या बेकिंग पेपर के बीच थपथपाकर दो रोटियाँ बनाएँ।",
    "Cook each roti on a hot dry tawa, turning until both sides are cooked through. Rest uncovered for 5 minutes so the rotis dry slightly, then tear and crumble while still warm.":"हर रोटी को गरम सूखे तवे पर पलटते हुए दोनों ओर से पूरी तरह सेकें। पाँच मिनट बिना ढके रखकर थोड़ा सूखने दें, फिर गुनगुनी रहते टुकड़े करके चूरा करें।",
    "Mix the crumbs with grated jaggery, melted ghee and optional cardamom. Rub evenly and serve loose, or press into balls while pliable.":"रोटी के चूरे में कसा गुड़, पिघला घी और चाहें तो इलायची मिलाएँ। अच्छी तरह मसलकर चूरमा परोसें या मिश्रण नरम रहते लड्डू बनाएँ।",
    "½ cup ready-to-eat cooked chickpeas and 1 small raw potato":"½ कप खाने के लिए तैयार उबले चने और १ छोटा कच्चा आलू",
    "Boil the raw potato in water for 20–25 minutes until fork-tender. Drain, cool completely and dice. Use fully cooked, ready-to-eat chickpeas; never use dry, uncooked chickpeas here. Mix with the potato and half the chaat masala.":"कच्चे आलू को पानी में 20–25 मिनट तक नरम होने तक उबालें। पानी छानकर पूरी तरह ठंडा करें और टुकड़े करें। केवल पूरी तरह पके, खाने के लिए तैयार चने इस्तेमाल करें; सूखे कच्चे चने न डालें। आलू और आधा चाट मसाला मिलाएँ।",
    "Set the crisp shells upright in shallow bowls. Tap a small hole in each and gently widen it. Divide the potato and chickpea filling between the shells.":"करारे कचौरी खोल उथले कटोरों में सीधे रखें। हर खोल में छोटा छेद करके सावधानी से चौड़ा करें और आलू-चने का भरावन बाँटें।",
    "Spoon over curd and both chutneys. Finish with sev, remaining chaat masala and optional pomegranate. Serve immediately while the shells are crisp.":"ऊपर दही और दोनों चटनियाँ डालें। सेव, बाकी चाट मसाला और चाहें तो अनार डालकर तुरंत परोसें ताकि कचौरी करारी रहे।",
    "1 raw potato":"१ कच्चा आलू",
    "Boil the raw potato until tender (about 15 minutes for a small potato), drain and cool. Mash with pickle masala. Cut thawed pastry into four rectangles and divide the cooled filling between them.":"कच्चे छोटे आलू को लगभग १५ मिनट में नरम होने तक उबालें, पानी छानकर ठंडा करें। अचार मसाले के साथ मसलें। पिघली पफ पेस्ट्री को चार आयतों में काटें और ठंडा भरावन उनमें बाँटें।",
    "All vegetables":"सभी सब्ज़ियाँ", "Roots & tubers":"जड़ और कंद वाली सब्ज़ियाँ",
    "Gourds & squash":"लौकी और कद्दू वर्ग", "Leafy greens":"पत्तेदार सब्ज़ियाँ",
    "Pods & peas":"फलियाँ और मटर", "Fruit vegetables":"फल वाली सब्ज़ियाँ",
    "Cruciferous":"गोभी वर्ग", "Corn & fungi":"मक्का और मशरूम", "Other vegetables":"अन्य सब्ज़ियाँ",
    "Onion":"प्याज़", "Tomato":"टमाटर", "Potato":"आलू", "Capsicum":"शिमला मिर्च", "Brinjal":"बैंगन",
    "Bhindi":"भिंडी", "Cabbage":"पत्तागोभी", "Carrot":"गाजर", "Cucumber":"खीरा",
    "Lauki (bottle gourd)":"लौकी", "French beans":"फ्रेंच बीन्स", "Mushroom":"मशरूम",
    "Sweet corn":"मीठा मक्का", "Arbi (colocasia)":"अरबी", "Cauliflower":"फूलगोभी",
    "Green peas":"हरी मटर", "Spinach (palak)":"पालक", "Sarson (mustard greens)":"सरसों का साग",
    "Methi leaves":"मेथी के पत्ते", "Mooli (radish)":"मूली", "Beetroot":"चुकंदर",
    "Sweet potato (shakarkandi)":"शकरकंद", "Suran (elephant yam)":"सूरन",
    "Pumpkin":"कद्दू", "Drumstick":"सहजन", "Raw banana":"कच्चा केला", "Karela":"करेला",
    "Tinda":"टिंडा", "Turai":"तुरई", "Coriander":"हरा धनिया", "Mint":"पुदीना",
    "Curry leaves":"करी पत्ता", "Green chilli":"हरी मिर्च", "Ginger":"अदरक", "Garlic":"लहसुन",
    "Lemon":"नींबू", "Coconut":"नारियल", "Raw mango":"कच्चा आम", "Mango":"आम",
    "Banana":"केला", "Apple":"सेब", "Amla":"आँवला", "Paneer":"पनीर", "Curd":"दही",
    "Butter":"मक्खन", "Ghee":"घी", "Milk":"दूध", "Eggs":"अंडे", "Chicken":"चिकन",
    "Fish":"मछली", "Mutton":"मटन", "Prawn":"झींगा", "Rice":"चावल", "Atta":"आटा",
    "Besan":"बेसन", "Suji":"सूजी", "Poha":"पोहा", "Bread":"ब्रेड", "Bajra":"बाजरा",
    "Makki":"मक्का", "Sev":"सेव", "Makhana":"मखाना", "Dry fruits":"मेवे", "Toor dal":"अरहर दाल",
    "Moong dal":"मूँग दाल", "Rajma":"राजमा", "Peanuts":"मूँगफली", "Urad dal":"उड़द दाल",
    "Jaggery":"गुड़", "Sesame":"तिल", "Mustard oil":"सरसों का तेल", "Tamarind":"इमली",
    "Oats":"ओट्स", "Maida":"मैदा", "Soya":"सोया", "Pasta":"पास्ता", "Sprouts":"अंकुरित दाने",
    "Cheese":"चीज़", "Masoor dal":"मसूर दाल", "Sattu":"सत्तू", "Ragi":"रागी",
    "Noodles":"नूडल्स", "Cream":"क्रीम", "Cocoa":"कोको", "Chocolate":"चॉकलेट",
    "Broccoli":"ब्रोकली", "Orange":"संतरा", "Pineapple":"अनानास", "Watermelon":"तरबूज़",
    "Pomegranate":"अनार", "Coffee":"कॉफ़ी", "Honey":"शहद", "Sugar":"चीनी",
    "Almonds":"बादाम", "Cashews":"काजू", "Turmeric":"हल्दी", "Cumin":"जीरा", "Ground cumin":"जीरा पाउडर",
    "Salt":"नमक", "Black pepper":"काली मिर्च", "Cinnamon":"दालचीनी", "Cardamom":"इलायची",
    "Gajar Halwa":"गाजर का हलवा", "Shahi Paneer":"शाही पनीर", "Aloo Gobi":"आलू गोभी",
    "Aloo Matar":"आलू मटर", "Aloo Tamatar":"आलू टमाटर", "Aloo Jeera":"जीरा आलू",
    "Dal Tadka":"दाल तड़का", "Palak Paneer":"पालक पनीर", "Chole Bhature":"छोले भटूरे",
    "Rajma Chawal":"राजमा चावल", "Bhindi Masala":"भिंडी मसाला", "Matar Paneer":"मटर पनीर",
    "Masala Dosa":"मसाला डोसा", "Idli":"इडली", "Sambar":"सांभर", "Gulab Jamun":"गुलाब जामुन",
    "Rasgulla":"रसगुल्ला", "Rasmalai":"रसमलाई", "Baingan Bharta":"बैंगन भर्ता",
    "Aloo Paratha":"आलू पराठा", "Methi Matar Malai":"मेथी मटर मलाई",
    "Uttarakhand Mandua Cheela":"उत्तराखंड मडुआ चीला", "Pahadi Mandua Cheela":"पहाड़ी मडुआ चीला"
  }));
  // Recipe-detail and filter labels are assembled at runtime, so a static HTML
  // extraction cannot inventory them. Keep these high-traffic phrases local too.
  for (const [source, hindi] of Object.entries({
    "Ingredients":"सामग्री", "Method":"बनाने की विधि", "Recipe":"व्यंजन",
    "Serves":"परोसने की मात्रा", "Cook time":"पकाने का समय", "Prep time":"तैयारी का समय",
    "Sign in to rate this recipe and save photos of your creation.":"इस व्यंजन को रेटिंग देने और अपनी तस्वीरें सहेजने के लिए साइन इन करें।",
    "Your rating:":"आपकी रेटिंग:", "Add your photo":"अपनी तस्वीर जोड़ें",
    "Watch on Instagram":"इंस्टाग्राम पर देखें",
    "Use sendha namak and ingredients permitted by your household’s fasting practice.":"व्रत में सेंधा नमक और अपने घर की परंपरा के अनुसार मान्य सामग्री इस्तेमाल करें।",
    "The method is currently unavailable.":"बनाने की विधि अभी उपलब्ध नहीं है।",
    "Sign in to keep your ratings and photos.":"अपनी रेटिंग और तस्वीरें सहेजने के लिए साइन इन करें।",
    "Nothing saved yet — rate a recipe or add a photo of something you cooked.":"अभी कुछ सहेजा नहीं है। किसी व्यंजन को रेटिंग दें या अपनी बनाई चीज़ की तस्वीर जोड़ें।",
    "What do you want to make?":"आप क्या बनाना चाहते हैं?",
    "Tap more than one to combine, e.g. Snack + Drink":"एक से अधिक विकल्प चुन सकते हैं, जैसे नाश्ता और पेय।",
    "Suggest a salad":"सलाद सुझाएँ", "Add protein":"प्रोटीन जोड़ें",
    "Time I have (prep + cook)":"तैयारी और पकाने के लिए उपलब्ध समय",
    "More options":"और विकल्प", "None":"कोई नहीं", "Any":"कोई भी",
    "Vegetarian":"शाकाहारी", "Non-vegetarian":"मांसाहारी", "Everything is at home":"सारी सामग्री घर में है",
    "Your active filters apply":"आपके चुने हुए फ़िल्टर लागू हैं", "Cook right now":"अभी पकाएँ",
    "Almost there":"बस थोड़ी सामग्री और चाहिए", "Plan ahead":"पहले से तैयारी करें",
    "Needs a bigger shop":"और सामग्री खरीदनी होगी", "See the dishes":"व्यंजन देखें",
    "Whole meal":"पूरा भोजन", "Whole meals":"पूरे भोजन", "More meal dishes":"भोजन के और व्यंजन", "Meal dishes":"भोजन के व्यंजन",
    "6-dish meals":"छह व्यंजनों वाले भोजन", "5-dish meals":"पाँच व्यंजनों वाले भोजन", "4-dish meals":"चार व्यंजनों वाले भोजन",
    "6-dish meal":"छह व्यंजनों वाला भोजन", "5-dish meal":"पाँच व्यंजनों वाला भोजन", "4-dish meal":"चार व्यंजनों वाला भोजन",
    "Rice omitted after six-dish combinations are exhausted.":"छह व्यंजनों वाले भोजन के विकल्प समाप्त होने पर चावल छोड़ दिया गया है।",
    "Rice and curd omitted after longer combinations are exhausted.":"बड़े भोजन के विकल्प समाप्त होने पर चावल और दही छोड़ दिए गए हैं।",
    "complete sets":"पूरे भोजन के सेट", "ready with your pantry":"आपकी उपलब्ध सामग्री से तैयार",
    "need more ingredients":"और सामग्री चाहिए", "Region filter active":"क्षेत्र का फ़िल्टर लागू है",
    "No complete six-dish meals match these filters.":"इन फ़िल्टर के अनुसार छह व्यंजनों का कोई पूरा भोजन नहीं मिला।",
    "No complete meals match these filters.":"इन फ़िल्टर के अनुसार कोई पूरा भोजन नहीं मिला।",
    "Full catalog search; Veg/Hostel Mode still applies":"पूरी व्यंजन सूची में खोज; शाकाहारी/हॉस्टल मोड लागू है",
    "All catalog dishes in your current Veg/Hostel Mode. Time, region and occasion filters are paused.":"मौजूदा शाकाहारी/हॉस्टल मोड में सभी व्यंजन। समय, क्षेत्र और अवसर के फ़िल्टर अभी लागू नहीं हैं।",
    "Cook chicken to 74°C (165°F) in the thickest part, away from bone.":"चिकन के सबसे मोटे हिस्से में, हड्डी से दूर, अंदरूनी तापमान 74°C (165°F) तक पकाएँ।",
    "Cook fish to 63°C (145°F) in the thickest part.":"मछली के सबसे मोटे हिस्से का अंदरूनी तापमान 63°C (145°F) तक पकाएँ।",
    "Cook prawns until the flesh is pearly and opaque throughout.":"झींगे तब तक पकाएँ जब तक उनका गूदा पूरी तरह अपारदर्शी और मोती जैसा न हो जाए।",
    "Cook ground goat or lamb to 71°C (160°F) in the centre.":"कीमा किए बकरे या मेमने के मांस को बीच में 71°C (160°F) तक पकाएँ।",
    "Cook eggs until whites and yolks are firm. For mixed egg dishes, check for 71°C (160°F) in the centre.":"अंडे की सफेदी और जर्दी जमने तक पकाएँ। अंडे वाले मिश्रित व्यंजन के बीच में 71°C (160°F) तापमान जाँचें।"
  })) offline.set(source, hindi);
  const recipeTerms = Object.assign(Object.create(null), {
    aloo:"आलू",gobi:"गोभी",dal:"दाल",paneer:"पनीर",masala:"मसाला",matar:"मटर",palak:"पालक",
    bhindi:"भिंडी",methi:"मेथी",gajar:"गाजर",halwa:"हलवा",chawal:"चावल",kheer:"खीर",roti:"रोटी",
    paratha:"पराठा",puri:"पूरी",poori:"पूरी",sabzi:"सब्ज़ी",sabji:"सब्ज़ी",curry:"करी",rice:"चावल",
    chicken:"चिकन",mutton:"मटन",fish:"मछली",egg:"अंडा",eggs:"अंडे",soup:"सूप",salad:"सलाद",
    chutney:"चटनी",raita:"रायता",lassi:"लस्सी",chaas:"छाछ",milk:"दूध",bread:"ब्रेड",butter:"मक्खन",
    cheese:"चीज़",tomato:"टमाटर",potato:"आलू",onion:"प्याज़",garlic:"लहसुन",ginger:"अदरक",
    mint:"पुदीना",coconut:"नारियल",mushroom:"मशरूम",sweet:"मीठा",corn:"मक्का",green:"हरा",
    fried:"तला हुआ",roasted:"भुना हुआ",stuffed:"भरवाँ",mixed:"मिक्स",vegetable:"सब्ज़ी",vegetables:"सब्ज़ियाँ",
    north:"उत्तर",south:"दक्षिण",indian:"भारतीय",rajasthani:"राजस्थानी",punjabi:"पंजाबी",
    bengali:"बंगाली",gujarati:"गुजराती",kashmiri:"कश्मीरी",pahadi:"पहाड़ी",andhra:"आंध्र",
    with:"के साथ",and:"और",without:"बिना",lemon:"नींबू",beetroot:"चुकंदर",carrot:"गाजर",
    pumpkin:"कद्दू",spinach:"पालक",riceflour:"चावल का आटा",chilli:"मिर्च",chili:"मिर्च",
    dosa:"डोसा",idli:"इडली",uttapam:"उत्तपम",upma:"उपमा",poha:"पोहा",vada:"वड़ा",
    tikka:"टिक्का",kebab:"कबाब",biryani:"बिरयानी",pulao:"पुलाव",khichdi:"खिचड़ी",
    noodles:"नूडल्स",pasta:"पास्ता",pizza:"पिज़्ज़ा",sandwich:"सैंडविच",roll:"रोल",
    cake:"केक",ladoo:"लड्डू",laddu:"लड्डू",jamun:"जामुन",gulab:"गुलाब",pakora:"पकौड़ा",
    pakoda:"पकौड़ा",dahi:"दही",chaat:"चाट",besan:"बेसन",mawa:"मावा",atta:"आटा"
  });
  const recipeTitles = new Set();
  // Dish category filters use the same labels offline.
  for (const [name, label] of Object.entries({
    "Air fryer": "एयर फ्रायर",
    "Baati & litti": "बाटी और लिट्टी",
    "Baked sweets": "बेक की हुई मिठाइयाँ",
    "Bakery breads": "बेकरी ब्रेड",
    "Beverages": "पेय",
    "Bhel": "भेल",
    "Biryani": "बिरयानी",
    "Bread meals": "रोटी के साथ भोजन",
    "Breads": "ब्रेड",
    "Breads & puffs": "ब्रेड और पफ",
    "Breakfast": "नाश्ता",
    "Buns & rolls": "बन और रोल",
    "Cakes & muffins": "केक और मफिन",
    "Chaat": "चाट",
    "Chicken": "चिकन",
    "Chikki & gajak": "चिक्की और गजक",
    "Chocolate": "चॉकलेट",
    "Chutney": "चटनी",
    "Tea / coffee": "चाय / कॉफ़ी",
    "Coffee": "कॉफ़ी",
    "Cold coffee": "कोल्ड कॉफ़ी",
    "Cookies": "कुकीज़",
    "Coolers": "ठंडे पेय",
    "Corn & nuts": "मक्का और मेवे",
    "Crunchy bakes": "कुरकुरे बेक्ड व्यंजन",
    "Crunchy chaat": "कुरकुरी चाट",
    "Crunchy snacks": "कुरकुरे नाश्ते",
    "Curd based": "दही आधारित",
    "Curd drinks": "दही के पेय",
    "Curd sweets": "दही की मिठाइयाँ",
    "Curry": "करी",
    "Dahi chaat": "दही चाट",
    "Dahi dishes": "दही के व्यंजन",
    "Dal": "दाल",
    "Desserts": "मिठाइयाँ",
    "Dips": "डिप",
    "Dips & raita": "डिप और रायता",
    "Dry": "सूखी सब्ज़ी",
    "Fresh bowls": "ताज़े बाउल",
    "Fried chaat": "तली हुई चाट",
    "Fried rice": "फ्राइड राइस",
    "Fried sweets": "तली हुई मिठाइयाँ",
    "Frozen desserts": "ठंडी मिठाइयाँ",
    "Fruit & oats": "फल और ओट्स",
    "Fruit chaat": "फ्रूट चाट",
    "Fruit sweets": "फलों की मिठाइयाँ",
    "Grain bowls": "अनाज के बाउल",
    "Grain drinks": "अनाज के पेय",
    "Griddle pancakes": "चीले और पैनकेक",
    "Halwa & churma": "हलवा और चूरमा",
    "Hot coffee": "गर्म कॉफ़ी",
    "Jaggery sweets": "गुड़ की मिठाइयाँ",
    "Jams": "जैम",
    "Juices": "रस",
    "Kadhi": "कढ़ी",
    "Kashmiri breads": "कश्मीरी रोटियाँ",
    "Kebabs & tikka": "कबाब और टिक्का",
    "Kheer & payasam": "खीर और पायसम",
    "Khichdi": "खिचड़ी",
    "Ladoo & barfi": "लड्डू और बर्फ़ी",
    "Lassi & chaas": "लस्सी और छाछ",
    "Launji": "लौंजी",
    "Milk drinks": "दूध के पेय",
    "Milk sweets": "दूध की मिठाइयाँ",
    "Mocktails": "मॉकटेल",
    "Murabba": "मुरब्बा",
    "Naan & kulcha": "नान और कुलचा",
    "Noodle soup": "नूडल सूप",
    "Pachadi & thayir": "पचड़ी और दही",
    "Paneer": "पनीर",
    "Paratha": "पराठा",
    "Pasta & noodles": "पास्ता और नूडल्स",
    "Pickles": "अचार",
    "Pies & pastry": "पाई और पेस्ट्री",
    "Pizza & pasta": "पिज़्ज़ा और पास्ता",
    "Plain rice": "सादा चावल",
    "Pudding & custard": "पुडिंग और कस्टर्ड",
    "Pulao": "पुलाव",
    "Pulses & grains": "दालें और अनाज",
    "Pulses & sprouts": "दालें और अंकुरित अनाज",
    "Puri & bhatura": "पूरी और भटूरा",
    "Puri & papdi": "पूरी और पापड़ी",
    "Raita": "रायता",
    "Rasam": "रसम",
    "Regional chaat": "क्षेत्रीय चाट",
    "Regional flatbreads": "क्षेत्रीय रोटियाँ",
    "Regional meals": "क्षेत्रीय भोजन",
    "Regional mithai": "क्षेत्रीय मिठाइयाँ",
    "Regional snacks": "क्षेत्रीय नाश्ते",
    "Rice meals": "चावल के व्यंजन",
    "Risotto": "रिज़ोटो",
    "Root vegetables": "कंद-मूल",
    "Roti": "रोटी",
    "Salads": "सलाद",
    "Sandwiches & rolls": "सैंडविच और रोल",
    "Savoury bakes": "नमकीन बेक्ड व्यंजन",
    "Savoury bites": "नमकीन नाश्ते",
    "Seasoned rice": "मसाला चावल",
    "Shakes & smoothies": "शेक और स्मूदी",
    "Steamed breads": "भाप में पकी ब्रेड",
    "Steamed snacks": "भाप में पके नाश्ते",
    "Street food": "स्ट्रीट फ़ूड",
    "Street snacks": "चटपटे नाश्ते",
    "Stuffed sweets & pancakes": "भरवाँ मिठाइयाँ और पैनकेक",
    "Sweet bakes": "मीठे बेक्ड व्यंजन",
    "Sweet drinks": "मीठे पेय",
    "Syrup sweets": "चाशनी की मिठाइयाँ",
    "Tea & infusions": "चाय और काढ़े",
    "Thepla & thalipeeth": "थेपला और थालीपीठ",
    "Tikki": "टिक्की",
    "Tofu": "टोफू",
    "Traditional drinks": "पारंपरिक पेय",
    "Vegetable bowls": "सब्ज़ियों के बाउल",
    "Vegetable soup": "सब्ज़ियों का सूप",
    "Vegetables & pulses": "सब्ज़ियाँ और दालें",
    "With Gravy": "रसेदार सब्ज़ी",
    "Yogurt curries": "दही वाली करी",
    "Soup": "सूप"
})) if (!offline.has(name)) offline.set(name, label);

  function builtIn(source) {
    if (offline.has(source)) return offline.get(source);
    if (packaged.has(source)) return packaged.get(source);
    // Dynamic Table phrases preserve recipe identity and numeric values.
    const tableMissing = /^(\d+) ingredients still missing$/.exec(source);
    if (tableMissing) return tableMissing[1] + ' ज़रूरी सामग्री अभी कम है';
    const tableMealSize = /^(?:(.+) · )?([456])-dish meal$/.exec(source);
    if (tableMealSize) {
      const theme = tableMealSize[1];
      const size = tableMealSize[2] + ' व्यंजनों का भोजन';
      return theme ? (builtIn(theme) || theme) + ' · ' + size : size;
    }
    const tableStart = /^Start cooking (.+)$/.exec(source);
    if (tableStart) return (builtIn(tableStart[1]) || tableStart[1]) + ' बनाना शुरू करें';
    const serves = /^Serves (\d+)$/.exec(source);
    if (serves) return `${serves[1]} लोगों के लिए`;
    const regions = /^Regions \((\d+) of (\d+) on\)$/.exec(source);
    if (regions) return `क्षेत्र (${regions[2]} में से ${regions[1]} चुने हुए)`;
    const duration = /^(\d+(?:\.\d+)?) (min|hr)$/.exec(source);
    if (duration) return `${duration[1]} ${duration[2] === 'min' ? 'मिनट' : 'घंटे'}`;
    const itemCount = /^(\d+) (?:dishes|dish)$/.exec(source);
    if (itemCount) return `${itemCount[1]} व्यंजन`;
    const shownCount = /^(\d+) of (\d+) dishes(?: shown)?$/.exec(source);
    if (shownCount) return `${shownCount[2]} में से ${shownCount[1]} व्यंजन दिखाए गए`;
    const progressivelyShown = /^(\d+) of (\d+) dishes · more load as you scroll$/.exec(source);
    if (progressivelyShown) return `${progressivelyShown[2]} में से ${progressivelyShown[1]} व्यंजन · नीचे स्क्रॉल करने पर और दिखेंगे`;
    const suggestionCount = /^(\d+) dishes · (\d+) shown$/.exec(source);
    if (suggestionCount) return `${suggestionCount[1]} व्यंजन · ${suggestionCount[2]} दिखाए गए`;
    const showAll = /^Show all (\d+) remaining dishes$/.exec(source);
    if (showAll) return `बाकी सभी ${showAll[1]} व्यंजन दिखाएँ`;
    const moreCount = /^Show (\d+) more dishes$/.exec(source);
    if (moreCount) return `${moreCount[1]} और व्यंजन दिखाएँ`;
    const foundCount = /^(\d+) found$/.exec(source);
    if (foundCount) return `${foundCount[1]} व्यंजन मिले`;
    const buy = /^\+(\d+) to buy$/.exec(source);
    if (buy) return `खरीदने के लिए ${buy[1]} चीज़ें`;
    const needed = /^Need (.+)$/.exec(source);
    if (needed) {
      const items = needed[1].split(/,\s*/);
      const names = items.map(item => offline.get(item) || packaged.get(item));
      if (names.every(Boolean)) return `चाहिए: ${names.join(', ')}`;
    }
    const withTime = /^(?:⏱\s*)?(\d+) min$/.exec(source);
    if (withTime) return `⏱ ${withTime[1]} मिनट`;
    if (source.includes(' · ')) {
      const parts = source.split(' · ');
      const translations = parts.map(part => part === source ? null : builtIn(part));
      if (translations.every(Boolean)) return translations.join(' · ');
    }
    if (!recipeTitles.has(source)) return null;
    // For romanized dish titles, a partial native-language name is preferable
    // to a completely English label. Never apply this to cooking directions.
    let found = false;
    const parts = source.split(/(\s+|[-(),/&])/).map(part => {
      const value = recipeTerms[part.toLowerCase()];
      if (value) found = true;
      return value || part;
    });
    return found ? parts.join("").replace(/\s+/g, " ").trim() : null;
  }
  const cache = new Map();
  const records = new WeakMap();
  const pending = new Map();
  const failed = new Map();
  const urgent = new Set(), background = new Set();
  const roots = new Set();
  const attributes = ["aria-label", "aria-description", "title", "placeholder", "alt"];
  const ignored = "script,style,noscript,template,[translate=no]";
  let language = "en", active = 0, frame, flush, save, retry, scroll, cooldownUntil = 0;

  function read(node, attribute) {
    return attribute ? node.getAttribute(attribute) : node.data;
  }

  function record(node, attribute) {
    let fields = records.get(node);
    if (!fields) records.set(node, fields = new Map());
    const value = read(node, attribute);
    let entry = fields.get(attribute);
    if (!entry || (value !== entry.source && value !== entry.output)) {
      entry = { source: value, output: null, waiting: false };
      fields.set(attribute, entry);
    }
    return entry;
  }

  function write(node, attribute, value) {
    if (read(node, attribute) === value) return;
    if (attribute) node.setAttribute(attribute, value);
    else node.data = value;
  }

  function target(node, attribute) {
    const element = attribute ? node : node.parentElement;
    return element?.closest(ignored) ? "en" : language;
  }

  function apply(node, attribute, entry, translated) {
    if (record(node, attribute) !== entry || entry.source == null) return;
    if (translated == null) {
      write(node, attribute, entry.source);
    } else {
      entry.output = entry.source.replace(entry.source.trim(), () => translated);
      write(node, attribute, entry.output);
    }
    if (!attribute && node.parentElement?.tagName === "LI") {
      const list = node.parentElement.closest("[data-localized]");
      if (!list) return;
      node.parentElement.lang = language === "hi" && translated !== entry.source.trim() &&
        /\p{Script=Devanagari}/u.test(translated || "") ? "hi" : "en";
      const complete = language === "hi" && [...list.querySelectorAll("li")].every(item => item.lang === "hi");
      list.lang = complete ? "hi" : "en";
      const fallback = list.querySelector("[data-translation-fallback]");
      if (fallback) {
        const hidden = language !== "hi" || complete;
        if (fallback.hidden !== hidden) fallback.hidden = hidden;
      }
    }
  }

  function persist() {
    clearTimeout(save);
    save = null;
    try { localStorage.setItem(cacheKey, JSON.stringify([...cache].slice(-3000))); } catch {}
  }

  async function fetchGroup(sources) {
    const query = sources.map((text, i) => i ? `[${String(i).padStart(4, "0")}]\n${text}` : text).join("\n");
    const url = new URL(endpoint);
    url.search = new URLSearchParams({ client: "gtx", sl: "en", tl: "hi", dt: "t", q: query });
    const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw Error("Google Translate returned an error");
    const data = await response.json();
    const result = data[0]?.filter(part => typeof part?.[0] === "string").map(part => part[0]).join("") || "";
    if (sources.length === 1 && result.trim()) return [result.trim()];
    const parts = result.split(/\s*\[(\d{4})\]\s*/);
    if (parts.length === sources.length * 2 - 1 &&
        sources.every((_, i) => parts[i * 2].trim() && (!i || Number(parts[i * 2 - 1]) === i))) {
      return sources.map((_, i) => parts[i * 2].trim());
    }
    if (sources.length === 1) throw Error("Google Translate returned empty text");
    // A marker can be changed by the service. Split the request instead of applying mismatched text.
    const middle = Math.ceil(sources.length / 2);
    const first = await fetchGroup(sources.slice(0, middle));
    return first.concat(await fetchGroup(sources.slice(middle)));
  }

  function finish(sources, values) {
    sources.forEach((source, i) => {
      const value = values?.[i] || null;
      if (value) {
        cache.set(source, value);
        failed.delete(source);
      } else {
        failed.set(source, Date.now());
      }
      pending.get(source)?.resolve(value);
      pending.delete(source);
    });
    if (values) {
      if (!save) save = setTimeout(persist, 400);
    } else {
      // If Google presents a CAPTCHA or rejects the request, hammering the
      // service every five seconds keeps Hindi broken and can prolong a block.
      cooldownUntil = Date.now() + 5 * 60 * 1000;
      if (!retry && language === "hi") retry = setTimeout(() => {
        retry = null;
        cooldownUntil = 0;
        failed.clear();
        queue(document.body);
        const title = document.querySelector("title");
        if (title) queue(title);
      }, 5 * 60 * 1000);
    }
  }

  function drain() {
    flush = null;
    while (active < 3 && (urgent.size || background.size)) {
      const sources = [];
      let size = 0;
      for (const source of [...urgent, ...background]) {
        const length = encodeURIComponent(source).length + 24;
        if (sources.length && (size + length > 3800 || sources.length >= 24)) break;
        sources.push(source);
        size += length;
        urgent.delete(source); background.delete(source);
      }
      active++;
      if (Date.now() < cooldownUntil) {
        finish(sources);
        active--;
        continue;
      }
      fetchGroup(sources).then(values => finish(sources, values), () => finish(sources))
        .finally(() => { active--; schedule(); });
    }
  }

  function schedule() {
    if (!flush && active < 3 && (urgent.size || background.size)) flush = setTimeout(drain, 35);
  }

  function request(source, priority = true) {
    const ready = cache.get(source) || builtIn(source);
    if (ready) return Promise.resolve(ready);
    if (Date.now() < cooldownUntil) return Promise.resolve(null);
    if (Date.now() - (failed.get(source) || 0) < 5000) return Promise.resolve(null);
    let entry = pending.get(source);
    if (!entry) {
      entry = {};
      entry.promise = new Promise(resolve => { entry.resolve = resolve; });
      pending.set(source, entry);
      (priority ? urgent : background).add(source);
      schedule();
    } else {
      if (priority && background.delete(source)) urgent.add(source);
    }
    return entry.promise;
  }

  function nearViewport(element) {
    if (element.tagName === "TITLE") return true;
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0 && rect.bottom > -100 &&
      rect.top < innerHeight + 180 && rect.right > -100 && rect.left < innerWidth + 100;
  }

  function translate(node, attribute = "") {
    const entry = record(node, attribute);
    if (target(node, attribute) === "en") return apply(node, attribute, entry, null);
    const source = entry.source?.trim();
    if (!source || !/\p{Script=Latin}/u.test(source) || /^(?:https?:\/\/|@\S+$|\S+@\S+$)/i.test(source)) return;
    const catalogLine = !attribute && node.parentElement?.matches("[data-localized] li");
    const ready = catalogLine ? packaged.get(source) : cache.get(source) || builtIn(source);
    if (ready) return apply(node, attribute, entry, ready);
    // If an older Hindi pack is installed, keep missing recipe lines in English.
    if (catalogLine) return apply(node, attribute, entry, null);
    const priority = nearViewport(attribute ? node : node.parentElement);
    if (entry.waiting) {
      if (priority && background.delete(source)) urgent.add(source);
      return;
    }
    entry.waiting = true;
    request(source, priority).then(value => {
      entry.waiting = false;
      if (value && node.isConnected && target(node, attribute) === "hi") apply(node, attribute, entry, value);
    });
  }

  function scan(node, restore = false) {
    if (node.nodeType === Node.TEXT_NODE) return translate(node);
    if (!(node instanceof Element) || node.matches(ignored) || (!restore && node.closest(ignored))) return;
    if (!restore && node.tagName !== "TITLE" &&
        (node.hidden || (node.matches("dialog") && !node.open) || getComputedStyle(node).display === "none")) return;
    for (const attribute of attributes) if (node.hasAttribute(attribute)) translate(node, attribute);
    if (!restore && node.matches("details:not([open])")) {
      const summary = node.querySelector(":scope > summary");
      if (summary) scan(summary);
      return;
    }
    for (const child of node.childNodes) scan(child, restore);
  }

  function update() {
    frame = null;
    const batch = [...roots];
    roots.clear();
    for (const node of batch) if (node.isConnected) scan(node);
  }

  function queue(root) {
    if (language !== "hi") return;
    roots.add(root);
    if (!frame) frame = requestAnimationFrame(update);
  }

  const observer = new MutationObserver(changes => {
    for (const change of changes) {
      if (change.type === "childList") {
        for (const node of change.addedNodes) queue(node);
      } else if (change.type === "characterData") {
        queue(change.target);
      } else if (attributes.includes(change.attributeName)) {
        translate(change.target, change.attributeName);
      } else {
        queue(change.target);
      }
    }
  });

  function setLanguage(value) {
    if (value === language) return;
    language = value;
    observer.disconnect();
    if (value === "en") {
      clearTimeout(retry);
      clearTimeout(flush);
      retry = null;
      flush = null;
      cooldownUntil = 0;
      roots.clear();
      for (const source of [...urgent, ...background]) {
        pending.get(source)?.resolve(null);
        pending.delete(source);
      }
      urgent.clear();
      background.clear();
      scan(document.body, true);
      if (document.querySelector("title")) scan(document.querySelector("title"), true);
      return;
    }
    try {
      for (const [source, translated] of JSON.parse(localStorage.getItem(cacheKey) || "[]")) {
        if (!cache.has(source)) cache.set(source, translated);
      }
    } catch {}
    observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true,
      attributes: true, attributeFilter: [...attributes, "open", "hidden", "translate", "data-v", "data-collection"] });
    observer.observe(document.body, { attributes: true, attributeFilter: ["class"] });
    queue(document.body);
    if (document.querySelector("title")) queue(document.querySelector("title"));
  }

  addEventListener("online", () => {
    clearTimeout(retry); retry = null;
    cooldownUntil = 0;
    failed.clear(); queue(document.body);
  });
  addEventListener("pagehide", () => { if (save) persist(); });
  document.addEventListener("scroll", event => {
    if (language !== "hi") return;
    clearTimeout(scroll);
    scroll = setTimeout(() => queue(event.target instanceof Element ? event.target : document.body), 120);
  }, { capture: true, passive: true });
  document.addEventListener("hatri:view-change", () => queue(document.body));

  return {
    setLanguage,
    addRecipeText(source, hindi) {
      if(source&&hindi&&/\p{Script=Devanagari}/u.test(hindi))packaged.set(source,hindi);
    },
    addRecipeIngredientTranslations(rows, hindiLine) {
      const translated = hindiLine.split(/[,;]\s*|\s+और\s+/);
      if (translated.length !== rows.length) return;
      rows.forEach((source, index) => {
        const hindi = translated[index].trim();
        if (source && hindi && /\p{Script=Devanagari}/u.test(hindi) && !packaged.has(source))
          packaged.set(source, hindi);
      });
    },
    source(node, attribute = "") {
      const entry = records.get(node)?.get(attribute);
      const value = read(node, attribute);
      return entry && value === entry.output ? entry.source : value;
    },
    lookup(text) { return cache.get(text) || builtIn(text); },
    seedCatalog(recipes) {
      for (const recipe of recipes) if (typeof recipe?.[0] === "string") recipeTitles.add(recipe[0]);
    },
    warm(texts, onProgress, onSettled) {
      for (const text of texts) {
        if (!/\p{Script=Latin}/u.test(text)) { onSettled(text); continue; }
        request(text, false).then(value => { if (value) onProgress(); })
          .finally(() => onSettled(text));
      }
    },
  };
})();
