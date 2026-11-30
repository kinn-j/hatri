// Editorially reviewed recipe methods: [English, offline Hindi] for each step.
const HATRI_REVIEWED_METHODS = {
  'Mushroom Ravioli in Butter Sauce': [
    ['Knead maida with olive oil, a pinch of salt and 85 ml of the measured water for 8–10 minutes, adding the rest only if dry. Cover and rest for 20 minutes.', 'मैदा में जैतून का तेल, चुटकी भर नमक और 85 मिली पानी मिलाकर 8–10 मिनट गूँथें। सूखा हो तो बचा पानी थोड़ा डालें। ढककर 20 मिनट रखें।'],
    ['Chop mushrooms finely. Sauté in half the butter until their moisture evaporates; add minced garlic for 30 seconds. Cool completely, then stir in ricotta.', 'मशरूम बारीक काटकर आधे मक्खन में उनका पानी सूखने तक भूनें। लहसुन डालकर 30 सेकंड पकाएँ। पूरी तरह ठंडा करके रिकोटा मिलाएँ।'],
    ['Roll the rested dough into thin sheets. Space small spoonfuls of filling apart, moisten the edges, press out air and seal each ravioli firmly.', 'आटे की पतली चादर बेलें। थोड़ी-थोड़ी भरावन दूरी पर रखें, किनारे गीले करें, हवा निकालें और हर रवियोली अच्छी तरह बंद करें।'],
    ['Boil gently in salted water in batches for about 3–5 minutes, until the pasta is tender. Cut one open to check the dough has cooked through; reserve some cooking water.', 'नमक वाले पानी में थोड़ा-थोड़ा डालकर लगभग 3–5 मिनट नरम होने तक उबालें। एक खोलकर जाँचें कि आटा पक गया है। थोड़ा उबला पानी बचाएँ।'],
    ['Melt the remaining butter with optional sage and gently toss the drained ravioli. Add a spoon of pasta water if needed and serve immediately.', 'बचे मक्खन में चाहें तो सेज की पत्तियाँ डालें। छानी रवियोली धीरे से मिलाएँ, ज़रूरत पर थोड़ा पास्ता का पानी डालें और तुरंत परोसें।']
  ],
  'Eggplant Caponata': [
    ['Cut brinjal into even 2 cm cubes. Chop onion, celery and tomato; drain olives and capers.', 'बैंगन को समान 2 सेमी के टुकड़ों में काटें। प्याज़, सेलरी और टमाटर काटें; ऑलिव और केपर्स छानें।'],
    ['Heat half the oil in a wide pan. Brown brinjal in batches over medium-high heat, turning until softened without becoming mushy; set aside.', 'चौड़े पैन में आधा तेल गरम करें। बैंगन थोड़ी-थोड़ी मात्रा में मध्यम-तेज़ आँच पर नरम और सुनहरा होने तक भूनें, लेकिन गलने न दें। अलग रखें।'],
    ['Add the remaining oil and cook onion and celery for 4–5 minutes. Add tomatoes and cook another 5 minutes until they begin to break down.', 'बचे तेल में प्याज़ और सेलरी 4–5 मिनट पकाएँ। टमाटर डालकर 5 मिनट और पकाएँ ताकि वे नरम होकर सॉस बनने लगें।'],
    ['Add olives, capers, vinegar and sugar. Return brinjal and simmer for 8–10 minutes until tender and coated in a sweet-sour sauce. Taste before adding salt.', 'ऑलिव, केपर्स, सिरका और चीनी डालें। बैंगन मिलाकर 8–10 मिनट धीमी आँच पर पकाएँ। खट्टी-मीठी चटनी सब्ज़ी पर चढ़ जाए तो नमक डालने से पहले चखें।'],
    ['Rest for 10 minutes to let flavours develop. Serve warm or at room temperature, and refrigerate leftovers promptly.', 'स्वाद मिलने के लिए 10 मिनट रखें। गुनगुना या कमरे के तापमान पर परोसें; बची डिश तुरंत फ्रिज में रखें।']
  ],
  'Panzanella Bread Salad': [
    ['Tear stale bread into bite-sized pieces. If still soft, toast briefly in a dry pan until its outside firms up; let cool.', 'बासी ब्रेड छोटे टुकड़ों में तोड़ें। नरम हो तो सूखे पैन में थोड़ा सेंकें ताकि बाहर से सख्त हो जाए, फिर ठंडा करें।'],
    ['Chop tomato and cucumber evenly; thinly slice red onion. Keep the tomato juice in the bowl for flavour.', 'टमाटर और खीरे के समान टुकड़े और लाल प्याज़ के पतले स्लाइस करें। स्वाद के लिए टमाटर का रस कटोरे में रखें।'],
    ['Whisk olive oil, red wine vinegar and salt. Toss with vegetables and torn basil, then fold in the bread gently.', 'जैतून का तेल, रेड वाइन सिरका और नमक फेंटें। सब्ज़ियों और तुलसी के साथ मिलाकर ब्रेड धीरे से मिलाएँ।'],
    ['Rest 10–15 minutes, tossing once halfway, so bread absorbs dressing but retains its shape. Serve the same day; keep chilled if not serving promptly.', '10–15 मिनट रखें और बीच में एक बार मिलाएँ, ताकि ब्रेड ड्रेसिंग सोखे लेकिन गले नहीं। उसी दिन परोसें; देर हो तो फ्रिज में रखें।']
  ]
};
