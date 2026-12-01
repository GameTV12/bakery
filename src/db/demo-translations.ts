/**
 * The names and descriptions of the demo categories and Products in English, Vietnamese, Ukrainian and Russian,
 * by slug. The Czech texts in demo-data.ts are the source.
 *
 * They were generated once, by the coding agent that built the five languages, because the Vercel AI Gateway
 * could not be called from there, and committed, so that the seed does not lose them. Products that the owner
 * adds in the editor get theirs from the model on save (src/catalog/texts.ts), and its rules apply here too: a
 * name is short, the way it stands on a menu; a Czech name with no equivalent (rohlík, vánočka) stays (in
 * Ukrainian and Russian transliterated), with a short explanation in brackets; a description is one or two plain
 * sentences. This file has a rule of its own: nothing that the Czech does not say, and nothing left out of it,
 * because Customers with allergies rely on the catalog.
 */

import type { TranslatedLocale } from "@/i18n/locale";

export type DemoText = { name: string; description: string };

/** A missing language is a compile error. */
export type DemoProductTranslation = Record<TranslatedLocale, DemoText>;
export type DemoCategoryTranslation = Record<TranslatedLocale, string>;

const text = (name: string, description: string): DemoText => ({ name, description });

export const DEMO_CATEGORY_TRANSLATIONS: Record<string, DemoCategoryTranslation> = {
  chleby: { en: "Bread loaves", vi: "Bánh mì ổ", uk: "Хліб", ru: "Хлеб" },
  pecivo: { en: "Rolls and buns", vi: "Bánh mì nhỏ", uk: "Булочки", ru: "Булочки" },
  sladke: { en: "Sweet pastries", vi: "Bánh ngọt", uk: "Солодка випічка", ru: "Сладкая выпечка" },
  slane: { en: "Savoury pastries", vi: "Bánh mặn", uk: "Солона випічка", ru: "Солёная выпечка" },
  dorty: { en: "Cakes", vi: "Bánh kem", uk: "Торти", ru: "Торты" },
};

export const DEMO_PRODUCT_TRANSLATIONS: Record<string, DemoProductTranslation> = {
  // Chleby
  "zitny-chleb": {
    en: text("Rye bread", "Round risen sourdough loaf with caraway, a dark crispy crust and a soft crumb."),
    vi: text("Bánh mì lúa mạch đen", "Ổ bánh mì tròn lên men bằng men chua, có hạt caraway, vỏ sẫm màu giòn và ruột mềm."),
    uk: text("Житній хліб", "Круглий буханець на заквасці з кмином, темною хрусткою скоринкою та м’яким м’якушем."),
    ru: text("Ржаной хлеб", "Круглый каравай на закваске с тмином, тёмной хрустящей корочкой и мягким мякишем."),
  },
  "psenicno-zitny-chleb": {
    en: text("Wheat-rye bread", "Long loaf of wheat and rye flour with a thin crust, mild and good for slicing."),
    vi: text("Bánh mì lúa mì và lúa mạch đen", "Ổ bánh mì dài làm từ bột lúa mì và lúa mạch đen, vỏ mỏng, vị dịu và dễ cắt lát."),
    uk: text("Пшенично-житній хліб", "Довгий буханець із пшеничного та житнього борошна з тонкою скоринкою, ніжний і зручний для нарізання."),
    ru: text("Пшенично-ржаной хлеб", "Продолговатая буханка из пшеничной и ржаной муки с тонкой корочкой, нежная и удобная для нарезки."),
  },
  "spaldovy-bochnik": {
    en: text("Spelt loaf", "Small round loaf of wholegrain spelt flour, topped with sunflower seeds."),
    vi: text("Ổ bánh mì spelt", "Ổ bánh mì tròn nhỏ làm từ bột spelt nguyên cám, rắc hạt hướng dương lên trên."),
    uk: text("Спельтовий буханець", "Невеликий круглий буханець із цільнозернового спельтового борошна, посипаний насінням соняшнику."),
    ru: text("Спельтовый каравай", "Небольшой круглый каравай из цельнозерновой спельтовой муки, посыпанный семечками подсолнуха."),
  },
  "selsky-chleb": {
    en: text("Farmhouse bread", "Large round bread with a dark, thicker crust, baked with rye sourdough."),
    vi: text("Bánh mì nông thôn", "Ổ bánh mì tròn lớn, vỏ dày và sẫm màu hơn, nướng bằng men chua lúa mạch đen."),
    uk: text("Селянський хліб", "Великий круглий хліб з темною, товстішою скоринкою, випечений на житній заквасці."),
    ru: text("Деревенский хлеб", "Большой круглый хлеб с тёмной, более толстой корочкой, испечённый на ржаной закваске."),
  },
  "bramborovy-chleb": {
    en: text("Potato bread", "Soft long loaf with boiled potatoes and caraway that stays fresh for a long time."),
    vi: text("Bánh mì khoai tây", "Ổ bánh mì dài mềm có khoai tây luộc và hạt caraway, giữ được độ tươi lâu."),
    uk: text("Картопляний хліб", "М’який довгий буханець з вареною картоплею та кмином, який довго залишається свіжим."),
    ru: text("Картофельный хлеб", "Мягкая продолговатая буханка с варёным картофелем и тмином, которая долго остаётся свежей."),
  },
  "slunecnicovy-chleb": {
    en: text("Sunflower seed bread", "Dark long rye bread full of roasted sunflower seeds."),
    vi: text("Bánh mì hạt hướng dương", "Bánh mì lúa mạch đen sẫm màu hình dài, đầy hạt hướng dương rang."),
    uk: text("Соняшниковий хліб", "Темний житній хліб довгої форми, повний смаженого насіння соняшнику."),
    ru: text("Подсолнечный хлеб", "Тёмный ржаной хлеб длинной формы, полный жареных семечек подсолнуха."),
  },
  "vicezrnny-chleb": {
    en: text("Multigrain bread", "Long bread with flax, sesame, sunflower and pumpkin seeds, hearty and tasty."),
    vi: text("Bánh mì nhiều loại hạt", "Ổ bánh mì dài với hạt lanh, mè, hạt hướng dương và hạt bí ngô, no lâu và ngon."),
    uk: text("Багатозерновий хліб", "Довгий хліб з льоном, кунжутом, насінням соняшнику та гарбуза, ситний і смачний."),
    ru: text("Многозерновой хлеб", "Длинный хлеб с льном, кунжутом, семечками подсолнуха и тыквенными семечками, сытный и вкусный."),
  },
  "orechovy-chleb": {
    en: text("Nut bread with raisins", "Small round bread with walnuts and raisins, good with cheese and for breakfast."),
    vi: text("Bánh mì óc chó với nho khô", "Ổ bánh mì tròn nhỏ với óc chó và nho khô, hợp ăn với phô mai và cho bữa sáng."),
    uk: text("Горіховий хліб з родзинками", "Невеликий круглий хліб з волоськими горіхами та родзинками, до сирів і на сніданок."),
    ru: text("Ореховый хлеб с изюмом", "Небольшой круглый хлеб с грецкими орехами и изюмом, к сырам и на завтрак."),
  },

  // Pečivo
  rohlik: {
    en: text("Rohlík (crescent roll)", "Classic long roll bent into a crescent, with a crispy crust and a soft crumb."),
    vi: text("Rohlík (bánh mì cuộn hình trăng khuyết)", "Bánh mì dài cổ điển uốn cong thành hình trăng khuyết, vỏ giòn và ruột mềm."),
    uk: text("Роглік (чеська булочка-півмісяць)", "Класична довга булочка, зігнута в півмісяць, з хрусткою скоринкою та м’яким м’якушем."),
    ru: text("Роглик (чешская булочка-полумесяц)", "Классическая длинная булочка, изогнутая полумесяцем, с хрустящей корочкой и мягким мякишем."),
  },
  houska: {
    en: text("Houska (Czech round roll)", "Round roll with a score, with salt and caraway on top, crispy and fragrant."),
    vi: text("Houska (bánh mì tròn kiểu Séc)", "Bánh mì tròn có đường rạch, rắc muối và hạt caraway lên trên, giòn và thơm."),
    uk: text("Гоуска (чеська кругла булочка)", "Кругла булочка з надрізом, з сіллю та кмином зверху, хрустка й запашна."),
    ru: text("Хоуска (чешская круглая булочка)", "Круглая булочка с надрезом, с солью и тмином сверху, хрустящая и ароматная."),
  },
  kaiserka: {
    en: text("Kaiserka (Kaiser roll)", "Round roll with a five-pointed pattern on top, crispy outside and soft inside."),
    vi: text("Kaiserka (bánh mì tròn kiểu Kaiser)", "Bánh mì tròn có hoa văn năm cánh trên mặt, giòn bên ngoài và mềm bên trong."),
    uk: text("Кайзерка (булочка «Кайзер»)", "Кругла булочка з п’ятипроменевим візерунком зверху, хрустка зовні та м’яка всередині."),
    ru: text("Кайзерка (булочка «Кайзер»)", "Круглая булочка с пятиконечным узором сверху, хрустящая снаружи и мягкая внутри."),
  },
  zemle: {
    en: text("Žemle (long white roll)", "Long white roll with a deep score down the middle, soft and good for sandwiches."),
    vi: text("Žemle (bánh mì trắng dài)", "Bánh mì trắng dài có đường rạch sâu ở giữa, mềm và thích hợp để kẹp nhân."),
    uk: text("Жемле (довга біла булочка)", "Довга біла булочка з глибоким надрізом посередині, м’яка й зручна для бутербродів."),
    ru: text("Жемле (длинная белая булочка)", "Длинная белая булочка с глубоким надрезом посередине, мягкая и удобная для бутербродов."),
  },
  "bramborova-bulka": {
    en: text("Potato bun", "Soft round bun made of potato dough with a smooth crust and a floured top, for burgers and sandwiches."),
    vi: text("Bánh mì tròn khoai tây", "Bánh mì tròn mềm làm từ bột nhào khoai tây, vỏ mịn và mặt trên phủ bột mì, dùng cho burger và bánh mì kẹp."),
    uk: text("Картопляна булочка", "М’яка кругла булочка з картопляного тіста з гладкою скоринкою та обсипаним борошном верхом, для гамбургерів і бутербродів."),
    ru: text("Картофельная булочка", "Мягкая круглая булочка из картофельного теста с гладкой корочкой и обсыпанным мукой верхом, для гамбургеров и бутербродов."),
  },
  "celozrnny-rohlik": {
    en: text("Wholegrain rohlík", "Rohlík of wholegrain flour sprinkled with sesame and flax, hearty and crispy."),
    vi: text("Rohlík nguyên cám", "Rohlík làm từ bột nguyên cám rắc mè và hạt lanh, no lâu và giòn."),
    uk: text("Цільнозерновий роглік", "Роглік із цільнозернового борошна, посипаний кунжутом і льоном, ситний і хрусткий."),
    ru: text("Цельнозерновой роглик", "Роглик из цельнозерновой муки, посыпанный кунжутом и льном, сытный и хрустящий."),
  },
  "vicezrnna-bulka": {
    en: text("Multigrain bun", "Round bun with a mix of sunflower, flax and sesame on top and a crispy crust."),
    vi: text("Bánh mì tròn nhiều loại hạt", "Bánh mì tròn rắc hỗn hợp hạt hướng dương, hạt lanh và mè lên trên, vỏ giòn."),
    uk: text("Багатозернова булочка", "Кругла булочка із сумішшю соняшнику, льону та кунжуту зверху й хрусткою скоринкою."),
    ru: text("Многозерновая булочка", "Круглая булочка со смесью подсолнечника, льна и кунжута сверху и хрустящей корочкой."),
  },
  bageta: {
    en: text("Baguette", "Long crispy baguette with a thin crust and an airy crumb, for sandwiches or with soup."),
    vi: text("Bánh mì baguette", "Ổ baguette dài giòn, vỏ mỏng và ruột xốp, dùng để kẹp nhân hoặc ăn với súp."),
    uk: text("Багет", "Довгий хрусткий багет з тонкою скоринкою та повітряним м’якушем, для бутербродів або до супу."),
    ru: text("Багет", "Длинный хрустящий багет с тонкой корочкой и воздушным мякишем, для бутербродов или к супу."),
  },
  "banh-mi-bageta": {
    en: text("Bánh mì baguette", "Small light baguette with a thin crispy crust and an airy crumb, made for Vietnamese bánh mì sandwiches."),
    vi: text("Bánh mì (ổ nhỏ)", "Ổ bánh mì nhỏ nhẹ, vỏ mỏng giòn và ruột xốp, dành cho món bánh mì kẹp kiểu Việt Nam."),
    uk: text("Багет бань мі", "Невеликий легкий багет з тонкою хрусткою скоринкою та повітряним м’якушем, призначений для в’єтнамських сендвічів бань мі."),
    ru: text("Багет бань ми", "Небольшой лёгкий багет с тонкой хрустящей корочкой и воздушным мякишем, предназначенный для вьетнамских сэндвичей бань ми."),
  },

  // Sladké pečivo
  "maslovy-croissant": {
    en: text("Butter croissant", "Crescent-shaped croissant of butter puff pastry, golden, soft and crispy."),
    vi: text("Bánh sừng bò bơ", "Bánh sừng bò hình trăng khuyết làm từ bột ngàn lớp với bơ, vàng ươm, mềm và giòn."),
    uk: text("Круасан з маслом", "Круасан у формі півмісяця з листкового тіста з маслом, золотистий, м’який і хрусткий."),
    ru: text("Круассан с маслом", "Круассан в форме полумесяца из слоёного теста с маслом, золотистый, мягкий и хрустящий."),
  },
  "cokoladovy-croissant": {
    en: text("Chocolate croissant", "Rectangular croissant of puff pastry with two sticks of dark chocolate inside."),
    vi: text("Bánh sừng bò sô cô la", "Bánh sừng bò hình chữ nhật làm từ bột ngàn lớp, bên trong có hai thanh sô cô la đen."),
    uk: text("Круасан із шоколадом", "Прямокутний круасан з листкового тіста з двома батончиками гіркого шоколаду всередині."),
    ru: text("Круассан с шоколадом", "Прямоугольный круассан из слоёного теста с двумя палочками горького шоколада внутри."),
  },
  "tvarohovy-kolac": {
    en: text("Quark kolache", "Round yeast-dough kolache with a filling of sweet quark with raisins and crumble on top."),
    vi: text("Bánh kolache nhân quark", "Bánh kolache tròn làm từ bột men nở, nhân phô mai quark ngọt với nho khô, phủ lớp vụn bánh ở trên."),
    uk: text("Колач із сиром", "Круглий дріжджовий колач з начинкою із солодкого сиру з родзинками та крихтою зверху."),
    ru: text("Колач с творогом", "Круглый дрожжевой колач с начинкой из сладкого творога с изюмом и крошкой сверху."),
  },
  "makovy-kolac": {
    en: text("Poppy seed kolache", "Round yeast-dough kolache filled with ground poppy seeds and a pinch of cinnamon, with crumble on top."),
    vi: text("Bánh kolache nhân hạt anh túc", "Bánh kolache tròn làm từ bột men nở, nhân hạt anh túc xay với chút quế, phủ lớp vụn bánh ở trên."),
    uk: text("Колач із маком", "Круглий дріжджовий колач з начинкою з меленого маку з дрібкою кориці та крихтою зверху."),
    ru: text("Колач с маком", "Круглый дрожжевой колач с начинкой из молотого мака с щепоткой корицы и крошкой сверху."),
  },
  "povidlovy-kolac": {
    en: text("Plum butter kolache", "Round yeast-dough kolache filled with plum butter, sprinkled with crumble and cinnamon."),
    vi: text("Bánh kolache nhân mứt mận", "Bánh kolache tròn làm từ bột men nở, nhân mứt mận, rắc lớp vụn bánh và quế."),
    uk: text("Колач зі сливовим повидлом", "Круглий дріжджовий колач зі сливовим повидлом, посипаний крихтою та корицею."),
    ru: text("Колач со сливовым повидлом", "Круглый дрожжевой колач со сливовым повидлом, посыпанный крошкой и корицей."),
  },
  "jablecny-zavin": {
    en: text("Apple strudel", "Long strudel of thin dough filled with apples, cinnamon and raisins, dusted with icing sugar."),
    vi: text("Bánh strudel táo", "Bánh strudel dài làm từ lớp bột mỏng, nhân táo, quế và nho khô, rắc đường bột."),
    uk: text("Яблучний штрудель", "Довгий штрудель із тонкого тіста з яблуками, корицею та родзинками, посипаний цукровою пудрою."),
    ru: text("Яблочный штрудель", "Длинный штрудель из тонкого теста с яблоками, корицей и изюмом, посыпанный сахарной пудрой."),
  },
  vanocka: {
    en: text("Vánočka (Czech Christmas braid)", "Braided sweet yeast pastry with raisins and almonds, sprinkled with sliced almonds."),
    vi: text("Vánočka (bánh ngọt bện kiểu Séc)", "Bánh ngọt men nở bện với nho khô và hạnh nhân, rắc hạnh nhân lát."),
    uk: text("Ваночка (різдвяна плетена випічка)", "Плетена солодка дріжджова випічка з родзинками та мигдалем, посипана мигдалевими пластівцями."),
    ru: text("Ваночка (рождественская плетёная выпечка)", "Плетёная сладкая дрожжевая выпечка с изюмом и миндалём, посыпанная миндальными лепестками."),
  },
  "skoricovy-snek": {
    en: text("Cinnamon swirl", "Spiral-rolled yeast-dough swirl with a cinnamon filling and sugar icing."),
    vi: text("Bánh cuộn quế", "Bánh cuộn xoắn ốc làm từ bột men nở, nhân quế và phủ lớp đường."),
    uk: text("Равлик з корицею", "Спірально закручена булочка-равлик з дріжджового тіста з корицею та цукровою глазур'ю."),
    ru: text("Улитка с корицей", "Спирально закрученная булочка-улитка из дрожжевого теста с корицей и сахарной глазурью."),
  },
  babovka: {
    en: text("Bábovka (Czech bundt cake)", "Small marble ring-shaped cake with cocoa and vanilla, dusted with icing sugar."),
    vi: text("Bábovka (bánh bundt kiểu Séc)", "Bánh bábovka cẩm thạch nhỏ hình vòng với ca cao và vani, rắc đường bột."),
    uk: text("Бабовка (чеський кекс-вінок)", "Невеликий мармуровий кекс у формі вінка з какао та ваніллю, посипаний цукровою пудрою."),
    ru: text("Бабовка (чешский кекс-венок)", "Небольшой мраморный кекс в форме венка с какао и ванилью, посыпанный сахарной пудрой."),
  },
  vetrnik: {
    en: text("Větrník (choux cream puff)", "Round choux pastry cake filled with caramel cream and whipped cream, with a caramel glaze."),
    vi: text("Větrník (bánh su kem caramel)", "Bánh su tròn nhân kem caramel và kem tươi, phủ lớp caramel."),
    uk: text("Вєтрнік (заварне тістечко)", "Круглий заварний тортик з карамельним кремом і збитими вершками, з карамельною глазур'ю."),
    ru: text("Ветрник (заварное пирожное)", "Круглое заварное пирожное с карамельным кремом и взбитыми сливками, с карамельной глазурью."),
  },

  // Slané pečivo
  ecpocmak: {
    en: text("Ečpočmak (triangular meat pie)", "Triangular yeast bun filled with minced beef, potatoes and onion, with a hole in the middle that lets the steam out."),
    vi: text("Ečpočmak (bánh tam giác nhân thịt)", "Bánh men nở hình tam giác nhân thịt bò xay, khoai tây và hành, có một lỗ ở giữa để hơi nước thoát ra."),
    uk: text("Ечпочмак (трикутний пиріг з м’ясом)", "Трикутна дріжджова булка з начинкою з яловичого фаршу, картоплі та цибулі, з діркою посередині, через яку виходить пара."),
    ru: text("Эчпочмак (треугольный пирог с мясом)", "Треугольная дрожжевая булка с начинкой из говяжьего фарша, картофеля и лука, с дыркой посередине, через которую выходит пар."),
  },
  "pirozky-brambory": {
    en: text("Potato pirozhki", "Small baked yeast-dough pirozhki filled with mashed potato and fried onion."),
    vi: text("Pirozhki khoai tây", "Bánh pirozhki nhỏ nướng từ bột men nở, nhân khoai tây nghiền và hành phi."),
    uk: text("Пиріжки з картоплею", "Маленькі печені пиріжки з дріжджового тіста з картопляним пюре та смаженою цибулею."),
    ru: text("Пирожки с картошкой", "Маленькие печёные пирожки из дрожжевого теста с картофельным пюре и жареным луком."),
  },
  "pirozky-maso": {
    en: text("Meat pirozhki", "Small baked yeast-dough pirozhki filled with minced meat and onion."),
    vi: text("Pirozhki nhân thịt", "Bánh pirozhki nhỏ nướng từ bột men nở, nhân thịt xay và hành."),
    uk: text("Пиріжки з м’ясом", "Маленькі печені пиріжки з дріжджового тіста з м’ясним фаршем і цибулею."),
    ru: text("Пирожки с мясом", "Маленькие печёные пирожки из дрожжевого теста с мясным фаршем и луком."),
  },
  klobasnik: {
    en: text("Klobásník (sausage bun)", "Long yeast-dough bun with a whole smoked sausage inside, brushed with egg."),
    vi: text("Klobásník (bánh mì xúc xích)", "Bánh men nở dài với nguyên một cây xúc xích hun khói bên trong, phết trứng."),
    uk: text("Клобасник (булочка з ковбаскою)", "Довга булка з дріжджового тіста з цілою копченою ковбаскою всередині, змащена яйцем."),
    ru: text("Клобасник (булочка с колбаской)", "Длинная булка из дрожжевого теста с цельной копчёной колбаской внутри, смазанная яйцом."),
  },
  "sunkovy-zavijak": {
    en: text("Ham pastry roll", "Rolled puff pastry with ham and processed cheese."),
    vi: text("Bánh cuộn giăm bông", "Bánh ngàn lớp cuộn với giăm bông và phô mai chế biến."),
    uk: text("Рулет із шинкою", "Закручена слойка з листкового тіста з шинкою та плавленим сиром."),
    ru: text("Рулет с ветчиной", "Закрученная слойка из слоёного теста с ветчиной и плавленым сыром."),
  },
  "syrovy-rohlik": {
    en: text("Cheese rohlík", "Rohlík baked with hard cheese, with a cheese crust on top."),
    vi: text("Rohlík phô mai", "Rohlík nướng cùng phô mai cứng, có lớp vỏ phô mai trên bề mặt."),
    uk: text("Сирний роглік", "Роглік, запечений з твердим сиром, із сирною скоринкою на поверхні."),
    ru: text("Сырный роглик", "Роглик, запечённый с твёрдым сыром, с сырной корочкой на поверхности."),
  },
  "spenatova-tasticka": {
    en: text("Spinach pastry pocket", "Square puff pastry pocket filled with spinach, sheep's cheese and garlic."),
    vi: text("Bánh ngàn lớp rau bina", "Bánh ngàn lớp hình vuông nhân rau bina, phô mai cừu và tỏi."),
    uk: text("Слойка зі шпинатом", "Квадратний пиріжок з листкового тіста зі шпинатом, овечим сиром і часником."),
    ru: text("Слойка со шпинатом", "Квадратный пирожок из слоёного теста со шпинатом, овечьим сыром и чесноком."),
  },
  "pizza-snek": {
    en: text("Pizza swirl", "Yeast-dough swirl filled with tomato sauce, ham, cheese and oregano."),
    vi: text("Bánh cuộn pizza", "Bánh cuộn bột men nở nhân sốt cà chua, giăm bông, phô mai và oregano."),
    uk: text("Піца-равлик", "Булочка-равлик з дріжджового тіста з томатним соусом, шинкою, сиром та орегано."),
    ru: text("Пицца-улитка", "Булочка-улитка из дрожжевого теста с томатным соусом, ветчиной, сыром и орегано."),
  },
  "kminova-tycinka": {
    en: text("Caraway stick", "Thin crispy puff pastry stick sprinkled with caraway and coarse salt."),
    vi: text("Que bánh hạt caraway", "Que bánh ngàn lớp mỏng giòn rắc hạt caraway và muối hạt."),
    uk: text("Паличка з кмином", "Тонка хрустка паличка з листкового тіста, посипана кмином і крупною сіллю."),
    ru: text("Палочка с тмином", "Тонкая хрустящая палочка из слоёного теста, посыпанная тмином и крупной солью."),
  },

  // Dorty
  "dort-cokoladovy": {
    en: text("Chocolate cake", "Round cake for eight people made of cocoa layers, chocolate cream and a dark glaze, decorated with chocolate shavings."),
    vi: text("Bánh kem sô cô la", "Bánh tròn cho tám người gồm các lớp bánh ca cao, kem sô cô la và lớp phủ đắng, trang trí bằng vụn sô cô la."),
    uk: text("Шоколадний торт", "Круглий торт на вісім осіб з какао-коржів, шоколадного крему та гіркої глазурі, прикрашений шоколадною стружкою."),
    ru: text("Шоколадный торт", "Круглый торт на восемь персон из какао-коржей, шоколадного крема и горькой глазури, украшенный шоколадной стружкой."),
  },
  "dort-medovnik": {
    en: text("Medovník (honey cake)", "Round layered cake for eight people of thin honey layers, filled with a cream of sour cream and nuts."),
    vi: text("Medovník (bánh mật ong)", "Bánh tròn nhiều lớp cho tám người từ những lớp bánh mật ong mỏng, nhân kem làm từ kem chua và quả hạch."),
    uk: text("Медівник (медовий торт)", "Круглий шаруватий торт на вісім осіб з тонких медових коржів, з кремом із сметани та горіхів."),
    ru: text("Медовик (медовый торт)", "Круглый слоёный торт на восемь персон из тонких медовых коржей, с кремом из сметаны и орехов."),
  },
  "dort-ovocny": {
    en: text("Fruit and whipped cream cake", "Round sponge cake for eight people with whipped cream, strawberries, blueberries and fruit jelly on top."),
    vi: text("Bánh kem trái cây với kem tươi", "Bánh bông lan tròn cho tám người với kem tươi, dâu tây, việt quất và thạch trái cây ở trên."),
    uk: text("Фруктовий торт зі збитими вершками", "Круглий бісквітний торт на вісім осіб зі збитими вершками, полуницею, чорницею та фруктовим желе зверху."),
    ru: text("Фруктовый торт со взбитыми сливками", "Круглый бисквитный торт на восемь персон со взбитыми сливками, клубникой, черникой и фруктовым желе сверху."),
  },
  "dort-mrkvovy": {
    en: text("Carrot cake", "Round cake for eight people of carrot layers with nuts and cream cheese cream."),
    vi: text("Bánh cà rốt", "Bánh tròn cho tám người từ các lớp bánh cà rốt với quả hạch và kem phô mai."),
    uk: text("Морквяний торт", "Круглий торт на вісім осіб з морквяних коржів з горіхами та кремом із вершкового сиру."),
    ru: text("Морковный торт", "Круглый торт на восемь персон из морковных коржей с орехами и кремом из сливочного сыра."),
  },
  "dort-orechovy": {
    en: text("Nut cake", "Round cake for eight people of nut layers, filled with caramel cream and decorated with roasted hazelnuts."),
    vi: text("Bánh kem quả hạch", "Bánh tròn cho tám người từ các lớp bánh quả hạch, nhân kem caramel và trang trí bằng hạt phỉ rang."),
    uk: text("Горіховий торт", "Круглий торт на вісім осіб з горіхових коржів, з карамельним кремом, прикрашений смаженим фундуком."),
    ru: text("Ореховый торт", "Круглый торт на восемь персон из ореховых коржей, с карамельным кремом, украшенный жареным фундуком."),
  },
  "dort-tvarohovy": {
    en: text("Quark cake", "Round cake for eight people with quark cream on a sponge layer, decorated with fruit jelly."),
    vi: text("Bánh kem quark", "Bánh tròn cho tám người với kem quark trên lớp bánh bông lan, trang trí bằng thạch trái cây."),
    uk: text("Сирний торт", "Круглий торт на вісім осіб із сирним кремом на бісквітному коржі, прикрашений фруктовим желе."),
    ru: text("Творожный торт", "Круглый торт на восемь персон с творожным кремом на бисквитном корже, украшенный фруктовым желе."),
  },
};
