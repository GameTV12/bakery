/**
 * The search descriptors of the demo Products, in the five languages, by Product slug. They are the words a
 * Customer who does not know the name would use: the shape, the filling, the taste, when it is eaten, a
 * similar product of that language's cuisine. The assistant reads them from the database.
 *
 * They were generated once, by the coding agent that built the assistant, because the Vercel AI Gateway could
 * not be called from there, and committed, so that the seed does not lose them. Products that the owner adds in
 * the editor get theirs from the model on save (src/catalog/texts.ts). The limits of that file apply (at most 80
 * characters, no duplicates). This file has a rule of its own: nothing that the Czech description does not say,
 * because Customers with allergies rely on the catalog.
 */

import type { Locale } from "@/i18n/locale";

type DemoDescriptors = Record<Locale, string[]>;

/** One Product: the phrases in cs (with common Slovak words), en, vi, uk and ru. */
const words = (cs: string[], en: string[], vi: string[], uk: string[], ru: string[]): DemoDescriptors => ({ cs, en, vi, uk, ru });

export const DEMO_DESCRIPTORS: Record<string, DemoDescriptors> = {
  // Chleby
  "zitny-chleb": words(
    ["ražný chlieb", "tmavý chléb s kmínem", "kulatý kváskový chléb", "chléb na kvásku", "bochník s tmavou křupavou kůrkou", "chlieb s rascou", "klasický kmínový chleba"],
    ["rye bread", "sourdough loaf", "round dark bread with caraway", "dark crusty rye loaf", "caraway sourdough bread", "everyday round loaf"],
    ["bánh mì lúa mạch đen", "bánh mì men chua", "ổ bánh mì tròn tối màu", "bánh mì có hạt caraway", "ổ bánh mì vỏ giòn sẫm màu", "bánh mì đen kiểu Séc"],
    ["житній хліб", "хліб на заквасці", "круглий темний хліб з кмином", "буханець з хрусткою скоринкою", "кмин у хлібі", "темний круглий хліб"],
    ["ржаной хлеб", "хлеб на закваске", "круглый тёмный хлеб с тмином", "каравай с хрустящей корочкой", "тмин в хлебе", "тёмный круглый хлеб"],
  ),
  "psenicno-zitny-chleb": words(
    ["pšenično-ražný chlieb", "podlouhlý chléb na krájení", "světlejší chléb se žitnou moukou", "chléb s tenkou kůrkou", "jemný chléb ke svačině", "krájený chléb", "chlieb na krájanie"],
    ["wheat and rye bread", "mixed flour bread", "sliced bread loaf", "long soft bread with a thin crust", "sandwich bread", "mild everyday bread"],
    ["bánh mì lúa mì và lúa mạch đen", "ổ bánh mì dài để cắt lát", "bánh mì vỏ mỏng", "bánh mì mềm làm sandwich", "bánh mì làm từ hai loại bột", "bánh mì nhẹ ăn hằng ngày"],
    ["пшенично-житній хліб", "довгий хліб для нарізки", "хліб з тонкою скоринкою", "хліб для бутербродів", "м’який хліб із двох видів борошна", "буханець для нарізки"],
    ["пшенично-ржаной хлеб", "длинный хлеб для нарезки", "хлеб с тонкой корочкой", "хлеб для бутербродов", "мягкий хлеб из двух видов муки", "нарезной батон"],
  ),
  "spaldovy-bochnik": words(
    ["špaldový chléb", "špaldový chlieb", "celozrnný špaldový bochník", "chléb ze špaldové mouky", "malý kulatý chléb se slunečnicí", "zdravý celozrnný chléb", "chléb se slunečnicovými semínky"],
    ["spelt bread", "wholegrain spelt loaf", "small round wholemeal loaf", "bread with sunflower seeds on top", "healthy whole grain bread", "wholemeal spelt bread"],
    ["bánh mì lúa mì spelt", "bánh mì nguyên cám spelt", "ổ bánh mì tròn nhỏ", "bánh mì rắc hạt hướng dương", "bánh mì nguyên hạt tốt cho sức khỏe", "bánh mì bột spelt"],
    ["спельтовий хліб", "цільнозерновий хліб зі спельти", "невеликий круглий буханець", "хліб з насінням соняшнику зверху", "корисний цільнозерновий хліб", "хліб із спельтового борошна"],
    ["спельтовый хлеб", "цельнозерновой хлеб из спельты", "небольшой круглый каравай", "хлеб с семечками подсолнуха сверху", "полезный цельнозерновой хлеб", "хлеб из спельтовой муки"],
  ),
  "selsky-chleb": words(
    ["selský chléb", "sedliacky chlieb", "velký kulatý chléb", "chléb s tmavou silnou kůrkou", "chléb na žitném kvásku", "vesnický chleba", "velký bochník"],
    ["farmhouse bread", "country loaf", "big round bread", "bread with a thick dark crust", "rye sourdough loaf", "rustic rye bread"],
    ["bánh mì kiểu nông thôn", "ổ bánh mì tròn lớn", "bánh mì vỏ dày sẫm màu", "bánh mì men chua lúa mạch đen", "bánh mì mộc mạc", "ổ bánh mì to"],
    ["селянський хліб", "великий круглий хліб", "хліб з товстою темною скоринкою", "хліб на житній заквасці", "сільський буханець", "великий хліб"],
    ["деревенский хлеб", "большой круглый хлеб", "хлеб с толстой тёмной корочкой", "хлеб на ржаной закваске", "крестьянский каравай", "большой каравай"],
  ),
  "bramborovy-chleb": words(
    ["bramborový chleba s kmínem", "chléb s bramborami", "vláčný chléb s kmínem", "podlouhlý bochník s bramborami", "chléb, který dlouho vydrží čerstvý", "měkký chléb z brambor", "zemiakový chlieb"],
    ["potato bread", "soft bread with potatoes", "long loaf with caraway", "bread that stays fresh for long", "moist potato loaf", "caraway potato bread"],
    ["bánh mì khoai tây", "bánh mì mềm có khoai tây", "ổ bánh mì dài có hạt caraway", "bánh mì giữ được lâu tươi", "bánh mì ẩm mềm", "bánh mì khoai tây luộc"],
    ["картопляний хліб", "м’який хліб з картоплею", "довгий буханець з кмином", "хліб, що довго лишається свіжим", "вологий хліб з вареної картоплі", "картопляний буханець"],
    ["картофельный хлеб", "мягкий хлеб с картофелем", "длинный каравай с тмином", "хлеб, который долго остаётся свежим", "влажный хлеб из варёного картофеля", "картофельный каравай"],
  ),
  "slunecnicovy-chleb": words(
    ["slnečnicový chlieb", "tmavý žitný chléb se semínky", "chléb s praženou slunečnicí", "podlouhlý tmavý chléb", "chléb plný slunečnicových semínek", "žitný chléb se slunečnicí", "semienkový chlieb"],
    ["sunflower seed bread", "dark rye bread with seeds", "long dark loaf with roasted sunflower seeds", "seeded rye bread", "bread full of sunflower seeds", "dark seeded loaf"],
    ["bánh mì hạt hướng dương", "bánh mì lúa mạch đen có hạt", "ổ bánh mì dài sẫm màu", "bánh mì nhiều hạt hướng dương rang", "bánh mì đen rắc hạt", "bánh mì tối màu có hạt"],
    ["соняшниковий хліб", "темний житній хліб з насінням", "довгий темний буханець", "хліб з обсмаженим насінням соняшнику", "житній хліб з насінням", "хліб, повний соняшникового насіння"],
    ["подсолнечный хлеб", "тёмный ржаной хлеб с семечками", "длинный тёмный каравай", "хлеб с жареными семечками подсолнуха", "ржаной хлеб с семенами", "хлеб, полный семечек подсолнуха"],
  ),
  "vicezrnny-chleb": words(
    ["viaczrnný chlieb", "chléb se semínky", "chléb se lnem a sezamem", "sytý chléb s dýňovými semínky", "podlouhlý chléb se semeny", "zdravý chléb s mnoha semínky", "multigrain chleba"],
    ["multigrain bread", "seeded bread", "bread with flax, sesame and pumpkin seeds", "long hearty seeded loaf", "bread with many seeds", "filling bread with sunflower seeds"],
    ["bánh mì nhiều loại hạt", "bánh mì hạt lanh và mè", "bánh mì có hạt bí ngô", "ổ bánh mì dài nhiều hạt", "bánh mì no lâu", "bánh mì rắc nhiều loại hạt"],
    ["багатозерновий хліб", "хліб з насінням", "хліб з льоном і кунжутом", "довгий хліб з гарбузовим насінням", "ситний хліб із соняшником", "хліб з багатьма видами насіння"],
    ["многозерновой хлеб", "хлеб с семенами", "хлеб с льном и кунжутом", "длинный хлеб с тыквенными семечками", "сытный хлеб с подсолнечником", "хлеб со многими видами семян"],
  ),
  "orechovy-chleb": words(
    ["ořechový chleba", "chléb s vlašskými ořechy", "chléb s rozinkami", "sladší chléb k sýrům", "malý kulatý chléb s ořechy", "chléb na snídani s rozinkami", "orechový chlieb s hrozienkami"],
    ["walnut bread", "bread with raisins and walnuts", "fruit and nut loaf", "small round bread for cheese", "bread with nuts for breakfast", "raisin walnut loaf"],
    ["bánh mì óc chó", "bánh mì nho khô và óc chó", "ổ bánh mì tròn nhỏ có quả hạch", "bánh mì ăn kèm phô mai", "bánh mì ăn sáng có nho khô", "bánh mì quả hạch và nho khô"],
    ["хліб з волоськими горіхами", "хліб з родзинками", "горіховий хліб", "невеликий круглий хліб до сиру", "хліб з горіхами на сніданок", "хліб з горіхами та родзинками"],
    ["хлеб с грецкими орехами", "хлеб с изюмом", "ореховый хлеб", "небольшой круглый хлеб к сыру", "хлеб с орехами на завтрак", "хлеб с орехами и изюмом"],
  ),

  // Pečivo
  rohlik: words(
    ["rohlík", "rožok", "podlouhlé pečivo do půlměsíce", "klasický rohlík ke snídani", "křupavé pečivo s měkkou střídou", "kipferl", "ohnutý rohlíček"],
    ["roll", "crescent-shaped roll", "classic Czech bread roll", "kipferl", "crispy roll with a soft inside", "breakfast roll"],
    ["bánh mì cuộn hình lưỡi liềm", "bánh mì nhỏ vỏ giòn ruột mềm", "bánh sừng bò kiểu Séc", "bánh mì ăn sáng", "bánh mì dài cong như trăng khuyết", "bánh mì kiểu kipferl"],
    ["рогалик", "кіфлик", "булочка у формі півмісяця", "класична чеська булочка до сніданку", "хрустка булочка з м’яким м’якушем", "довга зігнута булочка"],
    ["рогалик", "кифлик", "булочка в форме полумесяца", "классическая чешская булочка к завтраку", "хрустящая булочка с мягким мякишем", "длинная изогнутая булочка"],
  ),
  houska: words(
    ["houska", "žemľa", "kulatá housečka s rýhou", "bulka s kmínem a solí", "křupavá voňavá houska", "okrúhla žemľa s rascou", "rohlík, ale kulatý"],
    ["round roll with a score", "bread roll with caraway and salt", "crusty round bun", "Czech houska roll", "fragrant crispy roll", "salted caraway bun"],
    ["bánh mì tròn có đường rạch", "bánh mì nhỏ rắc muối và hạt caraway", "bánh mì tròn vỏ giòn", "bánh mì thơm giòn", "bánh mì tròn kiểu Séc", "bánh mì nhỏ rắc muối"],
    ["кругла булочка з надрізом", "булочка з кмином і сіллю", "хрустка кругла булочка", "чеська булочка гоуска", "запашна хрустка булочка", "кругла булочка до сніданку"],
    ["круглая булочка с надрезом", "булочка с тмином и солью", "хрустящая круглая булочка", "чешская булочка хоуска", "ароматная хрустящая булочка", "круглая булочка к завтраку"],
  ),
  kaiserka: words(
    ["kaiserka", "kajzerka", "kulatá žemle s hvězdou", "žemle s pěticípým vzorem", "kaiser žemľa", "měkká bulka s křupavou kůrkou", "bulka na obložení"],
    ["kaiser roll", "round roll with a star pattern", "five-point pattern bun", "crusty round roll", "crispy outside soft inside roll", "Vienna-style kaiser bun"],
    ["bánh mì kaiser", "bánh mì tròn có hình ngôi sao", "bánh mì vỏ giòn ruột mềm", "bánh mì làm sandwich", "bánh mì tròn có hoa văn năm cánh", "bánh mì nhỏ kiểu Áo"],
    ["кайзерка", "кругла булочка із зіркою", "булочка з п’ятипроменевим візерунком", "булочка для бутербродів", "булочка з хрусткою скоринкою й м’яким м’якушем", "кайзер булочка"],
    ["кайзерка", "круглая булочка со звездой", "булочка с пятиконечным узором", "булочка для бутербродов", "булочка с хрустящей корочкой и мягким мякишем", "кайзер булочка"],
  ),
  zemle: words(
    ["žemle", "žemľa", "bílá žemle s rýhou", "podlouhlá žemle na obložení", "měkká bílá bulka", "žemle k obloženým houskám", "bílé pečivo se zářezem"],
    ["white bread roll", "long soft roll with a deep score", "sandwich roll", "plain white roll", "soft Czech žemle", "roll for filled sandwiches"],
    ["bánh mì trắng dài có đường rạch sâu", "bánh mì mềm làm sandwich", "bánh mì trắng thường", "bánh mì cuộn trắng mềm", "bánh mì kiểu Séc", "bánh mì kẹp nhân"],
    ["біла булочка з глибоким надрізом", "довга м’яка булочка", "булочка для бутербродів", "проста біла булочка", "чеська булочка жемле", "булочка до начинених бутербродів"],
    ["белая булочка с глубоким надрезом", "длинная мягкая булочка", "булочка для бутербродов", "простая белая булочка", "чешская булочка жемле", "булочка для бутербродов с начинкой"],
  ),
  "bramborova-bulka": words(
    ["bramborová bulka", "zemiaková žemľa", "bulka na hamburger", "měkká bulka z brambor", "kulatá bulka s pomoučeným vrškem", "bulka s hladkou kůrkou", "pečivo na burger"],
    ["potato bun", "burger bun", "soft round bun with a floury top", "bun for sandwiches", "smooth round potato roll", "soft potato roll"],
    ["bánh mì khoai tây", "bánh mì kẹp burger", "bánh mì tròn mềm phủ bột mì", "bánh mì kẹp nhân", "bánh mì tròn vỏ mịn", "bánh bao nướng khoai tây"],
    ["картопляна булочка", "булочка для гамбургера", "м’яка кругла булочка з борошном зверху", "булочка для бутербродів", "кругла булочка з гладкою скоринкою", "булочка з картоплею"],
    ["картофельная булочка", "булочка для гамбургера", "мягкая круглая булочка с мукой сверху", "булочка для бутербродов", "круглая булочка с гладкой корочкой", "булочка с картофелем"],
  ),
  "celozrnny-rohlik": words(
    ["celozrnný rohlík", "celozrnný rožok", "rohlík se sezamem a lnem", "zdravé pečivo z celozrnné mouky", "sytý křupavý rohlík", "tmavší rohlík se semínky", "celozrnné pečivo"],
    ["wholegrain roll", "wholemeal crescent roll", "roll with sesame and flax", "healthy whole grain roll", "filling crispy roll", "darker seeded roll"],
    ["bánh mì cuộn nguyên cám", "bánh mì nhỏ rắc mè và hạt lanh", "bánh mì nguyên hạt tốt cho sức khỏe", "bánh mì giòn no lâu", "bánh mì nâu có hạt", "bánh mì nguyên cám hình lưỡi liềm"],
    ["цільнозерновий рогалик", "булочка з кунжутом і льоном", "корисна булочка з цільнозернового борошна", "ситна хрустка булочка", "темніша булочка з насінням", "цільнозернова випічка"],
    ["цельнозерновой рогалик", "булочка с кунжутом и льном", "полезная булочка из цельнозерновой муки", "сытная хрустящая булочка", "тёмная булочка с семенами", "цельнозерновая выпечка"],
  ),
  "vicezrnna-bulka": words(
    ["vícezrnná bulka", "viaczrnná žemľa", "bulka se semínky na vršku", "kulatá bulka se slunečnicí a sezamem", "bulka s lnem", "křupavá bulka se směsí semínek", "zdravá bulka"],
    ["multigrain bun", "round bun with seeds on top", "bun with sunflower, flax and sesame", "crusty seeded roll", "seeded bun", "healthy seeded roll"],
    ["bánh mì tròn nhiều loại hạt", "bánh mì rắc hạt trên mặt", "bánh mì hạt hướng dương, hạt lanh và mè", "bánh mì vỏ giòn có hạt", "bánh mì nhỏ nhiều hạt", "bánh mì tròn tốt cho sức khỏe"],
    ["багатозернова булочка", "булочка з насінням зверху", "булочка з соняшником, льоном і кунжутом", "хрустка булочка з насінням", "кругла булочка із сумішшю насіння", "корисна булочка"],
    ["многозерновая булочка", "булочка с семенами сверху", "булочка с подсолнечником, льном и кунжутом", "хрустящая булочка с семенами", "круглая булочка со смесью семян", "полезная булочка"],
  ),
  bageta: words(
    ["bageta", "francouzská bageta", "dlouhé křupavé pečivo", "bageta na obložení", "bageta k polévce", "baguette", "dlhá chrumkavá bageta"],
    ["baguette", "French baguette", "long crusty bread", "baguette for sandwiches", "bread to go with soup", "crispy long loaf"],
    ["bánh mì baguette", "bánh mì Pháp", "bánh mì dài vỏ giòn", "bánh mì làm sandwich", "bánh mì ăn với súp", "ổ bánh mì dài ruột xốp"],
    ["багет", "французький багет", "довгий хрустий хліб", "багет для бутербродів", "багет до супу", "довга хрустка булка"],
    ["багет", "французский багет", "длинный хрустящий хлеб", "багет для бутербродов", "багет к супу", "длинная хрустящая булка"],
  ),
  "banh-mi-bageta": words(
    ["bánh mì bageta", "malá bageta na bánh mì", "vietnamská bageta", "bageta na vietnamské sendviče", "lehká bageta s tenkou kůrkou", "bánh mì", "bagetka na sendvič"],
    ["banh mi baguette", "Vietnamese baguette", "small light baguette for banh mi", "baguette for Vietnamese sandwiches", "thin crispy crust baguette", "airy sandwich baguette"],
    ["bánh mì", "ổ bánh mì Việt Nam", "bánh mì nhỏ nhẹ vỏ mỏng giòn", "bánh mì không nhân", "ổ bánh mì để kẹp thịt", "bánh mì ruột xốp"],
    ["багет бань мі", "в’єтнамський багет", "невеликий легкий багет для бань мі", "багет для в’єтнамських сендвічів", "багет з тонкою хрусткою скоринкою", "повітряний багет для сендвіча"],
    ["багет бань ми", "вьетнамский багет", "небольшой лёгкий багет для бань ми", "багет для вьетнамских сэндвичей", "багет с тонкой хрустящей корочкой", "воздушный багет для сэндвича"],
  ),

  // Sladké pečivo
  "maslovy-croissant": words(
    ["máslový croissant", "croissant s máslem", "máslový rohlíček z listového těsta", "francouzský croissant", "půlměsíčkové pečivo na snídani", "kruasan", "listové pečivo ve tvaru půlměsíce"],
    ["butter croissant", "classic croissant", "crescent-shaped puff pastry", "flaky buttery croissant", "French breakfast pastry", "golden croissant"],
    ["bánh sừng bò bơ", "bánh croissant", "bánh ngàn lớp hình lưỡi liềm", "bánh sừng bò ăn sáng", "bánh sừng bò giòn xốp", "bánh sừng bò kiểu Pháp"],
    ["круасан з маслом", "вершковий круасан", "листкове тісто у формі півмісяця", "французький круасан", "хрусткий круасан на сніданок", "золотистий круасан"],
    ["круассан с маслом", "сливочный круассан", "слоёное тесто в форме полумесяца", "французский круассан", "хрустящий круассан на завтрак", "золотистый круассан"],
  ),
  "cokoladovy-croissant": words(
    ["čokoládový croissant", "croissant s čokoládou", "pain au chocolat", "listové těsto s čokoládou", "obdélníkový croissant s čokoládou", "sladká snídaně z listového těsta", "čokoládový rohlíček"],
    ["chocolate croissant", "pain au chocolat", "croissant with dark chocolate", "rectangular puff pastry with chocolate", "sweet breakfast pastry", "chocolate pastry"],
    ["bánh sừng bò sô cô la", "bánh pain au chocolat", "bánh ngàn lớp nhân sô cô la đen", "bánh sừng bò hình chữ nhật", "bánh ngọt ăn sáng", "bánh ngàn lớp sô cô la"],
    ["круасан із шоколадом", "пен-о-шоколя", "листкове тісто з чорним шоколадом", "прямокутний круасан із шоколадом", "солодка випічка на сніданок", "шоколадний круасан"],
    ["круассан с шоколадом", "пен-о-шоколя", "слоёное тесто с горьким шоколадом", "прямоугольный круассан с шоколадом", "сладкая выпечка на завтрак", "шоколадный круассан"],
  ),
  "tvarohovy-kolac": words(
    ["tvarohový koláč", "tvarohový koláčik", "koláč s tvarohem a rozinkami", "kulatý koláč s drobenkou", "koláč s tvarohovou náplní", "sladký koláč k čaji", "koláč s tvarohom"],
    ["curd cheese tart", "sweet cheese pastry", "round tart with cheese filling and raisins", "tart with crumble topping", "quark pastry", "cheese kolache"],
    ["bánh kolache phô mai tươi", "bánh ngọt nhân phô mai và nho khô", "bánh tròn có lớp vụn trên mặt", "bánh nhân sữa đông ngọt", "bánh ngọt ăn với trà", "bánh ngọt nhân phô mai quark"],
    ["сирний колач", "солодкий пиріг з сиром і родзинками", "круглий пиріг з крихтою зверху", "пиріг з сирною начинкою", "солодка випічка до чаю", "колач із сиром"],
    ["творожный колач", "сладкий пирог с творогом и изюмом", "круглый пирог с крошкой сверху", "пирог с творожной начинкой", "сладкая выпечка к чаю", "ватрушка с творогом"],
  ),
  "makovy-kolac": words(
    ["koláč s mákem", "makový koláč", "makovník", "kulatý koláč s mletým mákem", "sladký koláč s mákem a skořicí", "koláč s drobenkou a mákem", "koláč s makovou náplní"],
    ["poppy seed cake", "poppy seed tart", "round pastry with ground poppy seeds", "sweet poppy seed kolache", "poppy seed pastry with cinnamon", "pastry with crumble topping"],
    ["bánh nhân hạt anh túc", "bánh kolache nhân hạt anh túc xay", "bánh ngọt tròn có hạt anh túc", "bánh hạt anh túc quế", "bánh có lớp vụn trên mặt", "bánh ngọt hạt anh túc"],
    ["пиріг з маком", "макова випічка", "круглий пиріг з меленим маком", "солодкий пиріг з маком і корицею", "пиріг із крихтою зверху", "колач з маком"],
    ["пирог с маком", "маковая выпечка", "круглый пирог с молотым маком", "сладкий пирог с маком и корицей", "пирог с крошкой сверху", "колач с маком"],
  ),
  "povidlovy-kolac": words(
    ["povidlový koláč", "koláč se švestkami", "koláč s povidly", "kulatý koláč se švestkovou náplní", "sladký koláč s drobenkou a skořicí", "koláč s lekvárom", "švestkový koláč"],
    ["plum jam tart", "plum butter pastry", "round pastry with plum filling", "sweet tart with crumble and cinnamon", "plum kolache", "prune jam pastry"],
    ["bánh nhân mứt mận", "bánh kolache mận", "bánh tròn nhân mận", "bánh ngọt có lớp vụn và quế", "bánh ngọt nhân mứt mận", "bánh kolache povidla"],
    ["пиріг зі сливовим повидлом", "сливовий пиріг", "круглий пиріг зі сливовою начинкою", "солодкий пиріг з крихтою та корицею", "колач зі сливами", "випічка з повидлом"],
    ["пирог со сливовым повидлом", "сливовый пирог", "круглый пирог со сливовой начинкой", "сладкий пирог с крошкой и корицей", "колач со сливами", "выпечка с повидлом"],
  ),
  "jablecny-zavin": words(
    ["jablečný závin", "jablková štrúdľa", "závin s jablky a skořicí", "dlouhý závin s rozinkami", "štrúdl", "jablkový závin", "tenké těsto plněné jablky"],
    ["apple strudel", "strudel with apples and cinnamon", "long strudel with raisins", "pastry with thin dough and apples", "apple roll with icing sugar", "Czech apple strudel"],
    ["bánh strudel táo", "bánh cuộn táo và quế", "bánh strudel dài nhân nho khô", "bánh có vỏ mỏng nhân táo", "bánh táo rắc đường bột", "bánh táo kiểu Séc"],
    ["яблучний штрудель", "штрудель з яблуками та корицею", "довгий рулет з яблуками та родзинками", "тонке тісто з яблуками", "яблучний рулет з цукровою пудрою", "чеський яблучний штрудель"],
    ["яблочный штрудель", "штрудель с яблоками и корицей", "длинный рулет с яблоками и изюмом", "тонкое тесто с яблоками", "яблочный рулет с сахарной пудрой", "чешский яблочный штрудель"],
  ),
  vanocka: words(
    ["vánočka", "vianočka", "pletené sladké pečivo", "sladké pečivo s rozinkami a mandlemi", "vánoční pečivo", "pletenec s mandlovými lupínky", "kynutý pletenec"],
    ["braided sweet bread", "Christmas braid", "sweet yeast bread with raisins and almonds", "plaited loaf with almond flakes", "Czech Christmas bread", "festive sweet loaf"],
    ["bánh mì ngọt bện", "bánh Giáng sinh bện", "bánh mì ngọt nho khô và hạnh nhân", "ổ bánh bện rắc hạnh nhân lát", "bánh mì Giáng sinh kiểu Séc", "bánh ngọt dịp lễ"],
    ["різдвяна плетінка", "солодкий плетений хліб", "солодка випічка з родзинками та мигдалем", "плетений буханець з мигдальними пластівцями", "чеський різдвяний хліб", "святкова солодка булка"],
    ["рождественская плетёнка", "сладкий плетёный хлеб", "сладкая выпечка с изюмом и миндалём", "плетёный каравай с миндальными лепестками", "чешский рождественский хлеб", "праздничная сладкая булка"],
  ),
  "skoricovy-snek": words(
    ["skořicový šnek", "škoricový slimák", "šnek se skořicí", "stočený kynutý šnek", "sladké pečivo se skořicí a polevou", "skořicová spirála", "cinnamon roll"],
    ["cinnamon roll", "cinnamon swirl", "cinnamon bun with icing", "sweet rolled yeast pastry", "spiral pastry with cinnamon filling", "cinnamon snail"],
    ["bánh cuộn quế", "bánh xoắn ốc quế", "bánh ngọt cuộn men nở phủ đường", "bánh nhân quế", "bánh cuộn hình ốc sên", "bánh quế có lớp đường phủ"],
    ["булочка з корицею", "спіральна булочка з корицею", "солодка згорнута випічка з цукровою поливою", "булочка равлик", "дріжджова булочка з коричною начинкою", "синабон"],
    ["булочка с корицей", "спиральная булочка с корицей", "сладкая закрученная выпечка с сахарной глазурью", "булочка улитка", "дрожжевая булочка с коричной начинкой", "синнабон"],
  ),
  babovka: words(
    ["bábovka", "mramorová bábovka", "bábovka s kakaem", "věnec s vanilkou a moučkovým cukrem", "kakaová bábovka", "sladký dortík k čaji", "malá bábovka ve tvaru věnce"],
    ["Bundt-style cake", "marble cake", "ring cake with cocoa and vanilla", "cake dusted with icing sugar", "bundt cake", "sweet cake for tea"],
    ["bánh bábovka", "bánh cẩm thạch", "bánh hình vòng ca cao và vani", "bánh rắc đường bột", "bánh bundt", "bánh ngọt ăn với trà"],
    ["бабовка", "мармуровий кекс", "кекс-вінок з какао та ванілью", "кекс із цукровою пудрою", "кекс у формі кільця", "солодкий кекс до чаю"],
    ["бабовка", "мраморный кекс", "кекс-венок с какао и ванилью", "кекс с сахарной пудрой", "кекс в форме кольца", "сладкий кекс к чаю"],
  ),
  vetrnik: words(
    ["větrník", "veterník", "odpalované těsto s krémem", "dortík s karamelem a šlehačkou", "kulatý dezert s karamelovou polevou", "kulatý odpalovaný dortík", "choux s karamelovým krémem"],
    ["choux pastry cake", "cream puff with caramel", "round dessert with caramel glaze", "profiterole with whipped cream", "caramel cream puff", "choux bun with caramel cream"],
    ["bánh su kem", "bánh su phủ caramel", "bánh tròn nhân kem caramel và kem tươi", "món tráng miệng nhân kem", "bánh su kem caramel", "bánh su tròn nhân kem"],
    ["заварне тістечко", "профітроль з карамеллю", "кругле тістечко з карамельною глазур'ю", "заварний десерт зі збитими вершками", "заварне тістечко з карамельним кремом", "еклер, але круглий"],
    ["заварное пирожное", "профитроль с карамелью", "круглое пирожное с карамельной глазурью", "заварной десерт со взбитыми сливками", "заварное пирожное с карамельным кремом", "эклер, но круглый"],
  ),

  // Slané pečivo
  ecpocmak: words(
    ["ečpočmak", "trojúhelníková buchta s masem", "trojuholníkový koláč s mäsom", "kynutá buchta s dírou uprostřed", "pečivo s mletým masem, bramborami a cibulí", "plněný trojúhelník z kynutého těsta", "slaná buchta s dírou"],
    ["echpochmak", "triangle pastry with meat", "triangular yeast bun with beef and potatoes", "savoury pie with a hole in the middle", "meat pasty with onion", "filled triangle with a steam hole"],
    ["bánh echpochmak", "bánh tam giác nhân thịt bò", "bánh bao nướng tam giác có lỗ ở giữa", "bánh nướng nhân thịt khoai tây và hành", "bánh mặn nhân thịt", "bánh nhân thịt có lỗ thoát hơi"],
    ["ечпочмак", "трикутна булочка з м’ясом", "трикутний пиріг з яловичиною та картоплею", "дріжджовий пиріжок з дірочкою зверху", "випічка з м’ясом, картоплею та цибулею", "пиріг з отвором для пари"],
    ["эчпочмак", "треугольная булочка с мясом", "треугольный пирожок с говядиной и картофелем", "дрожжевой пирожок с дыркой", "выпечка с мясом, картофелем и луком", "пирог с отверстием для пара"],
  ),
  "pirozky-brambory": words(
    ["pirožky s bramborami", "malé pečené taštičky s bramborami", "malé pirožky s bramborovou kaší", "pečené pirožky s cibulkou", "pirožky z kynutého těsta", "slané pečivo s bramborami", "pirôžky so zemiakmi"],
    ["potato pirozhki", "baked buns filled with mashed potato", "small yeast pies with potato and fried onion", "savoury potato pastry", "pirozhki with potatoes", "potato pies"],
    ["bánh pirozhki khoai tây", "bánh nướng nhỏ nhân khoai tây nghiền", "bánh men nở nhân khoai tây và hành phi", "bánh mặn nhân khoai tây", "bánh nướng nhân khoai", "bánh nhỏ nhân khoai tây"],
    ["пиріжки з картоплею", "печені пиріжки з картопляним пюре", "маленькі дріжджові пиріжки з картоплею та цибулею", "солона випічка з картоплею", "пиріжки з картоплею та смаженою цибулею", "картопляні пиріжки"],
    ["пирожки с картошкой", "печёные пирожки с картофельным пюре", "маленькие дрожжевые пирожки с картошкой и луком", "солёная выпечка с картофелем", "пирожки с картошкой и жареным луком", "картофельные пирожки"],
  ),
  "pirozky-maso": words(
    ["pirožky s masem", "malé pečené taštičky s mäsom", "malé pirožky s mletým masem", "pečené pirožky s cibulkou", "pirožky z kynutého těsta s masem", "slané pečivo s masem", "masové pirožky"],
    ["meat pirozhki", "baked buns filled with minced meat", "small yeast pies with meat and onion", "savoury meat pastry", "pirozhki with meat", "meat pies"],
    ["bánh pirozhki nhân thịt", "bánh nướng nhỏ nhân thịt xay", "bánh men nở nhân thịt và hành", "bánh mặn nhân thịt", "bánh nướng nhân thịt", "bánh nhỏ nhân thịt"],
    ["пиріжки з м’ясом", "печені пиріжки з фаршем", "маленькі дріжджові пиріжки з м’ясом і цибулею", "солона випічка з м’ясом", "м’ясні пиріжки", "пиріжки з м’ясною начинкою"],
    ["пирожки с мясом", "печёные пирожки с фаршем", "маленькие дрожжевые пирожки с мясом и луком", "солёная выпечка с мясом", "мясные пирожки", "пирожки с мясной начинкой"],
  ),
  klobasnik: words(
    ["klobásník", "klobásnik", "buchta s klobásou", "kynuté těsto s celou uzenou klobásou", "klobása v těstě", "podlouhlá slaná buchta", "buchta s uzenou klobásou"],
    ["sausage roll", "smoked sausage in bread dough", "long savoury bun with a whole sausage", "sausage baked in yeast dough", "sausage bun brushed with egg", "klobasnik"],
    ["bánh mì xúc xích", "xúc xích hun khói trong bột bánh", "bánh mặn dài nhân xúc xích nguyên cây", "xúc xích nướng trong bột men nở", "bánh xúc xích phết trứng", "bánh mì kẹp xúc xích"],
    ["ковбаска в тісті", "булочка з копченою ковбасою", "довга солона булочка з цілою ковбаскою", "ковбаса, запечена в дріжджовому тісті", "булочка з ковбаскою, змащена яйцем", "клобасник"],
    ["колбаска в тесте", "булочка с копчёной колбасой", "длинная солёная булочка с цельной колбаской", "колбаса, запечённая в дрожжевом тесте", "булочка с колбаской, смазанная яйцом", "клобасник"],
  ),
  "sunkovy-zavijak": words(
    ["šunkový záviják", "šunkový závin", "záviják se šunkou a sýrem", "listové těsto se šunkou", "stočené slané pečivo s taveným sýrem", "slaný šnek se šunkou", "šunkový závin z lístkového cesta"],
    ["ham roll", "ham and cheese puff pastry roll", "rolled savoury pastry with processed cheese", "flaky ham swirl", "ham and cheese swirl", "puff pastry with ham"],
    ["bánh cuộn giăm bông", "bánh ngàn lớp giăm bông và phô mai", "bánh mặn cuộn nhân phô mai chế biến", "bánh xoắn giăm bông", "bánh ngàn lớp nhân thịt nguội", "bánh cuộn phô mai"],
    ["рулетик з шинкою", "листкове тісто з шинкою та сиром", "закручена солона випічка з плавленим сиром", "слойка з шинкою", "булочка-равлик з шинкою і сиром", "слойка з шинкою та плавленим сиром"],
    ["рулетик с ветчиной", "слоёное тесто с ветчиной и сыром", "закрученная солёная выпечка с плавленым сыром", "слойка с ветчиной", "булочка-улитка с ветчиной и сыром", "слойка с ветчиной и плавленым сыром"],
  ),
  "syrovy-rohlik": words(
    ["sýrový rohlík", "syrový rožok", "rohlík se sýrem", "rohlík zapečený se sýrem", "pečivo se sýrovou kůrkou", "slané pečivo se sýrem", "sýrové pečivo"],
    ["cheese roll", "roll baked with hard cheese", "cheese-crusted roll", "savoury cheese pastry", "cheesy bread roll", "roll with melted cheese on top"],
    ["bánh mì phô mai", "bánh mì nướng phô mai cứng", "bánh mì phủ lớp phô mai giòn", "bánh mặn phô mai", "bánh mì cuộn phô mai", "bánh mì có phô mai tan chảy"],
    ["булочка з сиром", "рогалик, запечений з твердим сиром", "булочка із сирною скоринкою", "солона випічка з сиром", "сирна булочка", "булочка з розплавленим сиром зверху"],
    ["булочка с сыром", "рогалик, запечённый с твёрдым сыром", "булочка с сырной корочкой", "солёная выпечка с сыром", "сырная булочка", "булочка с расплавленным сыром сверху"],
  ),
  "spenatova-tasticka": words(
    ["špenátová taštička", "špenátová taštička z listového těsta", "taštička se špenátem a sýrem", "čtvercová taštička s česnekem", "slané pečivo s ovčím sýrem", "taštička s ovčím sýrem a česnekem", "špenátový koláčik"],
    ["spinach pastry", "puff pastry pocket with spinach and cheese", "square turnover with garlic", "savoury pastry with sheep cheese", "pastry with sheep cheese and garlic", "spinach and sheep cheese pocket"],
    ["bánh ngàn lớp rau bina", "bánh vuông nhân rau bina và phô mai cừu", "bánh mặn nhân tỏi", "bánh ngàn lớp nhân phô mai cừu", "bánh nhân rau bina và phô mai", "bánh gối nhân rau bina"],
    ["слойка зі шпинатом", "листковий пиріжок зі шпинатом і сиром", "квадратна слойка з часником", "солона випічка з овечим сиром", "випічка з овечим сиром і часником", "слойка зі шпинатом і бринзою"],
    ["слойка со шпинатом", "слоёный пирожок со шпинатом и сыром", "квадратная слойка с чесноком", "солёная выпечка с овечьим сыром", "выпечка с овечьим сыром и чесноком", "слойка со шпинатом и брынзой"],
  ),
  "pizza-snek": words(
    ["pizza šnek", "pizza šnek s rajčaty", "kynutý šnek se šunkou a sýrem", "pizza ve tvaru šneka", "stočené pečivo s oreganem", "šnek s rajčatovou omáčkou", "pizzový šnek"],
    ["pizza swirl", "pizza roll", "yeast swirl with tomato sauce, ham and cheese", "pizza snail", "rolled pastry with oregano", "pizza bun"],
    ["bánh cuộn pizza", "bánh pizza hình xoắn ốc", "bánh men nở nhân sốt cà chua, giăm bông và phô mai", "bánh cuộn rắc oregano", "pizza cuộn", "bánh xoắn nhân pizza"],
    ["піца-равлик", "піца рулет", "дріжджова булочка з томатним соусом, шинкою та сиром", "закручена випічка з орегано", "піца у вигляді равлика", "булочка з піцою"],
    ["пицца-улитка", "пицца-рулет", "дрожжевая булочка с томатным соусом, ветчиной и сыром", "закрученная выпечка с орегано", "пицца в виде улитки", "булочка с пиццей"],
  ),
  "kminova-tycinka": words(
    ["kmínová tyčinka", "kmínová tyčinka z listového těsta", "tenká křupavá tyčinka", "slaná tyčinka s hrubou solí", "pochutina k pivu nebo vínu", "slaná tyčinka s kmínem", "slané tyčky"],
    ["caraway stick", "thin crispy puff pastry stick", "salty stick with caraway", "snack stick with coarse salt", "savoury snack for beer or wine", "crunchy salted stick"],
    ["que bánh hạt caraway", "que bánh ngàn lớp mỏng giòn", "que bánh mặn rắc muối hạt", "bánh que ăn vặt", "món nhắm với bia hoặc rượu vang", "que bánh giòn mặn"],
    ["паличка з кмином", "тонка хрустка паличка з листкового тіста", "солона паличка з крупною сіллю", "закуска до пива або вина", "хрустка солона паличка", "солоні палички"],
    ["палочка с тмином", "тонкая хрустящая палочка из слоёного теста", "солёная палочка с крупной солью", "закуска к пиву или вину", "хрустящая солёная палочка", "солёные палочки"],
  ),

  // Dorty
  "dort-cokoladovy": words(
    ["čokoládový dort", "čokoládová torta", "dort s čokoládovým krémem", "kakaový dort pro osm osob", "dort s hořkou polevou a hoblinami", "narozeninový čokoládový dort", "kulatý dort na oslavu"],
    ["chocolate cake", "chocolate cream cake for eight", "birthday chocolate cake", "cocoa layer cake", "cake with dark glaze and chocolate shavings", "round celebration cake"],
    ["bánh kem sô cô la", "bánh sô cô la tám người ăn", "bánh sinh nhật sô cô la", "bánh nhiều lớp ca cao", "bánh phủ sô cô la đen và vụn sô cô la", "bánh kem tròn cho buổi tiệc"],
    ["шоколадний торт", "торт із шоколадним кремом на вісім осіб", "шоколадний торт на день народження", "какао-торт із шарами", "торт з гіркою глазур'ю та шоколадною стружкою", "круглий святковий торт"],
    ["шоколадный торт", "торт с шоколадным кремом на восемь персон", "шоколадный торт на день рождения", "какао-торт с коржами", "торт с горькой глазурью и шоколадной стружкой", "круглый праздничный торт"],
  ),
  "dort-medovnik": words(
    ["medovník", "medový dort", "medovník s krémem ze zakysané smetany", "vrstvený dort s ořechy", "medová torta", "dort z tenkých medových korpusů", "kulatý dort pro osm osob"],
    ["honey cake", "medovik", "layered cake with sour cream filling and nuts", "cake of thin honey layers", "round honey cake for eight", "thin-layered honey cake"],
    ["bánh mật ong nhiều lớp", "bánh medovik", "bánh kem mật ong nhân kem chua và quả hạch", "bánh lớp mỏng mật ong", "bánh mật ong tròn cho tám người", "bánh mật ong có quả hạch"],
    ["медівник", "медовий торт", "шаруватий торт з кремом зі сметани та горіхами", "торт з тонких медових коржів", "круглий медовий торт на вісім осіб", "медовий торт зі сметанним кремом"],
    ["медовик", "медовый торт", "слоёный торт со сметанным кремом и орехами", "торт из тонких медовых коржей", "круглый медовый торт на восемь персон", "торт медовик со сметаной"],
  ),
  "dort-ovocny": words(
    ["ovocný dort", "ovocná torta", "dort se šlehačkou a jahodami", "piškotový dort s ovocem", "dort s borůvkami a želé", "letní dort s jahodami a borůvkami", "kulatý dort pro osm osob"],
    ["cream cake with fruit", "sponge cake with whipped cream and strawberries", "cake with blueberries and fruit jelly", "summer fruit cake", "round cream cake for eight", "fruit gateau"],
    ["bánh kem trái cây", "bánh bông lan kem tươi và dâu tây", "bánh có việt quất và thạch trái cây", "bánh kem trái cây mùa hè", "bánh kem tròn cho tám người", "bánh bông lan phủ trái cây"],
    ["фруктовий торт", "бісквітний торт зі збитими вершками та полуницею", "торт з чорницею та фруктовим желе", "літній фруктовий торт", "круглий кремовий торт на вісім осіб", "легкий торт з ягодами"],
    ["фруктовый торт", "бисквитный торт со взбитыми сливками и клубникой", "торт с черникой и фруктовым желе", "летний фруктовый торт", "круглый кремовый торт на восемь персон", "лёгкий торт с ягодами"],
  ),
  "dort-mrkvovy": words(
    ["mrkvový dort", "mrkvová torta", "carrot cake", "dort s ořechy a smetanovým sýrem", "mrkvový dort s krémem", "kulatý dort pro osm osob", "dort z mrkve"],
    ["carrot cake", "cake with cream cheese frosting", "round carrot cake for eight", "cake with carrots and nuts", "carrot cake with cream cheese"],
    ["bánh cà rốt", "bánh kem cà rốt và quả hạch", "bánh phủ kem phô mai", "bánh cà rốt tròn cho tám người", "bánh có cà rốt và quả hạch", "carrot cake kem phô mai"],
    ["морквяний торт", "торт з морквою та горіхами", "торт із кремом з вершкового сиру", "круглий морквяний торт на вісім осіб", "морквяний торт з вершковим сиром", "торт із моркви з кремом"],
    ["морковный торт", "торт с морковью и орехами", "торт с кремом из сливочного сыра", "круглый морковный торт на восемь персон", "морковный торт со сливочным сыром", "торт из моркови с кремом"],
  ),
  "dort-orechovy": words(
    ["ořechový dort", "orechová torta", "dort s lískovými ořechy", "dort s karamelovým krémem", "ořechový dort s karamelem", "kulatý dort pro osm osob", "dort z ořechových korpusů"],
    ["hazelnut cake", "nut cake with caramel cream", "cake with roasted hazelnuts", "caramel nut layer cake", "round nut cake for eight", "cake with nut layers"],
    ["bánh kem hạt phỉ", "bánh quả hạch nhân kem caramel", "bánh có hạt phỉ rang", "bánh nhiều lớp quả hạch và caramel", "bánh quả hạch tròn cho tám người", "bánh kem quả hạch"],
    ["горіховий торт", "торт з фундуком", "торт з карамельним кремом", "горіховий торт з карамеллю", "круглий горіховий торт на вісім осіб", "торт з горіховими коржами"],
    ["ореховый торт", "торт с фундуком", "торт с карамельным кремом", "ореховый торт с карамелью", "круглый ореховый торт на восемь персон", "торт с ореховыми коржами"],
  ),
  "dort-tvarohovy": words(
    ["tvarohový dort", "tvarohová torta", "dort s tvarohovým krémem", "piškotový dort s tvarohem", "tvarohový dort s ovocným želé", "kulatý dort pro osm osob", "jemný tvarohový dort"],
    ["cheesecake", "curd cheese cake", "cake with quark cream", "sponge cake with cheese cream", "cheese cake with fruit jelly", "round cheesecake for eight"],
    ["bánh phô mai", "bánh kem phô mai tươi", "bánh bông lan nhân kem phô mai", "bánh phô mai phủ thạch trái cây", "bánh phô mai tròn cho tám người", "bánh phô mai nhẹ"],
    ["сирник-торт", "сирний торт", "торт з сирним кремом", "бісквітний торт з сиром", "сирний торт з фруктовим желе", "круглий сирний торт на вісім осіб"],
    ["творожный торт", "чизкейк", "торт с творожным кремом", "бисквитный торт с творогом", "творожный торт с фруктовым желе", "круглый творожный торт на восемь персон"],
  ),
};
