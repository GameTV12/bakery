/**
 * What each demo Product looks like, in English, for the image model (scripts/generate-photos.mts).
 * Image models do not know Czech names, so each subject describes the shape, the crust and the
 * toppings. The shared style is appended by the script. Keyed by Product slug; a test keeps the
 * keys equal to the demo slugs.
 */
export const PHOTO_SUBJECTS: Record<string, string> = {
  // Chleby
  "zitny-chleb":
    "A whole round rye sourdough loaf with caraway seeds, a dark crunchy cracked crust dusted with flour, and next to it two thick slices showing the moist, dense grey-brown crumb",
  "psenicno-zitny-chleb":
    "A whole long oval wheat-rye loaf with a thin golden-brown crust and shallow diagonal scores, with three even slices cut from one end showing the soft light-brown crumb",
  "spaldovy-bochnik":
    "A small whole round wholegrain spelt loaf with a rustic brown crust covered in sunflower seeds, with one slice cut from it showing the dense crumb speckled with seeds",
  "selsky-chleb":
    "A large whole round country bread with a thick, dark, deeply baked floury crust and a cross-shaped score, with one thick slice cut off showing the open chewy crumb",
  "bramborovy-chleb":
    "A whole long oval potato bread with a golden-brown crust dusted with flour and caraway seeds, with two slices cut from one end showing the soft, moist, pale crumb",
  "slunecnicovy-chleb":
    "A whole long dark rye loaf thickly covered with roasted sunflower seeds on the crust, with two slices showing a dark crumb packed with sunflower seeds",
  "vicezrnny-chleb":
    "A whole long multigrain loaf with a crust coated in flax, sesame, sunflower and pumpkin seeds, with two slices showing a dense dark crumb full of mixed seeds",
  "orechovy-chleb":
    "A small whole round bread with a brown crust and visible walnut pieces, with one slice cut from it showing a crumb studded with walnuts and raisins",

  // Pečivo
  rohlik:
    "A single Czech rohlik: a long thin white wheat bread roll, rolled from a triangle of dough and gently curved into a crescent, with a glossy golden-brown crust and visible spiral seams",
  houska:
    "A single Czech houska: a round white bread roll with a deep cross-shaped split on top, a golden crust sprinkled with coarse salt and caraway seeds",
  kaiserka:
    "A single kaiser roll: a round white bread roll with a pressed five-pointed star pattern on top, a crisp golden-brown crust lightly dusted with flour",
  zemle:
    "A single Czech zemle: an oval white bread roll with one deep lengthwise split down the middle, a pale golden crust dusted with flour",
  "bramborova-bulka":
    "A single soft round potato bun with a smooth, pale golden glossy crust and a light dusting of flour on top, in the style of a hamburger bun",
  "celozrnny-rohlik":
    "A single curved wholemeal crescent-shaped roll with a brown crust thickly covered in sesame and flax seeds",
  "vicezrnna-bulka":
    "A single round multigrain bun with a crisp golden-brown crust topped with a mix of sunflower, flax and sesame seeds",
  bageta:
    "A single long French-style baguette with a thin crisp golden crust, diagonal scores with ridged ears, and a short piece cut from the end showing the airy, open crumb",
  "banh-mi-bageta":
    "A single small light Vietnamese-style baguette about twenty centimetres long with a very thin, crackly, pale golden crust and a few shallow scores",

  // Sladké pečivo
  "maslovy-croissant":
    "A single butter croissant in a crescent shape with a glossy golden-brown laminated crust and clearly visible flaky layers",
  "cokoladovy-croissant":
    "A single rectangular chocolate croissant (pain au chocolat) with a glossy golden-brown laminated crust, cut in half to show two bars of dark chocolate inside",
  "tvarohovy-kolac":
    "A single round yeast pastry (Czech kolac) about ten centimetres wide, with a puffed golden rim, a centre of sweet white quark cheese with raisins, and a sprinkle of crumble streusel on top",
  "makovy-kolac":
    "A single round yeast pastry (Czech kolac) about ten centimetres wide, with a puffed golden rim, a centre of dark blue-black ground poppy seed filling, and a sprinkle of crumble streusel on top",
  "povidlovy-kolac":
    "A single round yeast pastry (Czech kolac) about ten centimetres wide, with a puffed golden rim, a centre of dark glossy plum jam, and crumble streusel and a dusting of cinnamon on top",
  "jablecny-zavin":
    "A long apple strudel with a thin golden flaky pastry, dusted with icing sugar, with two slices cut from one end showing the filling of apple pieces, raisins and cinnamon",
  vanocka:
    "A whole Czech vanocka: a braided sweet yeast bread of several plaited strands with a glossy golden-brown crust, studded with raisins and covered in sliced almonds",
  "skoricovy-snek":
    "A single cinnamon roll: a soft yeast dough rolled in a spiral with a visible swirl of brown cinnamon sugar, topped with a white sugar glaze",
  babovka:
    "A small whole marbled bundt cake in a ring shape with deep fluted ridges, swirls of cocoa and vanilla crumb visible on a cut slice, dusted with icing sugar",
  vetrnik:
    "A single choux pastry cake: a large round profiterole with a glossy caramel glaze on top, cut open to show a filling of caramel cream and whipped cream",

  // Slané pečivo
  ecpocmak:
    "A single triangular baked yeast pastry with three folded-in corners and a small round hole in the middle where steam escapes, filled with minced beef and potato, with a golden egg-washed crust",
  "pirozky-brambory":
    "Three small oval baked yeast pirozhki with a glossy golden egg-washed crust, one cut open to show a filling of mashed potato with fried onion",
  "pirozky-maso":
    "Three small oval baked yeast pirozhki with a glossy golden egg-washed crust, one cut open to show a filling of minced meat and onion",
  klobasnik:
    "A single long baked yeast bun wrapped around a whole smoked sausage, with the ends of the sausage peeking out, a golden egg-washed crust and a few diagonal cuts on top",
  "sunkovy-zavijak":
    "A single rolled puff pastry spiral with a golden flaky crust, cut in half to show swirled layers of ham and melted cheese",
  "syrovy-rohlik":
    "A single curved crescent-shaped bread roll baked with melted, lightly browned grated hard cheese on top and a golden crust",
  "spenatova-tasticka":
    "A single square puff pastry turnover with folded corners and a golden flaky crust, cut open to show a green filling of spinach with white sheep cheese",
  "pizza-snek":
    "A single savoury yeast spiral roll with a golden crust, with a red tomato sauce, ham, melted cheese and oregano showing in the swirl",
  "kminova-tycinka":
    "Three thin crisp golden puff pastry sticks about twenty centimetres long, sprinkled with caraway seeds and coarse salt",

  // Dorty
  "dort-cokoladovy":
    "A whole round chocolate cake with a smooth dark chocolate glaze and chocolate shavings on top, with one slice removed to show layers of cocoa sponge and chocolate cream",
  "dort-medovnik":
    "A whole round honey layer cake with many thin honey-coloured layers separated by pale cream, the sides and top covered in fine golden crumbs and chopped walnuts, with one slice removed",
  "dort-ovocny":
    "A whole round sponge cake covered in whipped cream and decorated on top with fresh strawberries, blueberries and glossy fruit glaze, with one slice removed showing sponge and cream layers",
  "dort-mrkvovy":
    "A whole round carrot cake with thick white cream cheese frosting, a few chopped walnuts and a small decorative orange carrot piece on top, with one slice removed showing the orange-brown sponge layers",
  "dort-orechovy":
    "A whole round hazelnut cake with a caramel-coloured glaze and roasted whole hazelnuts around the top edge, with one slice removed showing nutty sponge and caramel cream layers",
  "dort-tvarohovy":
    "A whole round quark cream cake on a sponge base, topped with a layer of clear glossy fruit jelly with berries, with one slice removed showing the white creamy filling",
};
