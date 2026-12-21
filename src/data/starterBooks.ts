import { Book } from '../types/folio';

/**
 * Curated offline Starter Shelf bundled directly inside FOLIO-01 so the hardware
 * boots instantaneously into readable multi-chapter classics even with zero network.
 * Full unabridged Project Gutenberg editions can also be streamed or downloaded via
 * LIB > CATALOG using each title's catalog ID.
 */
export const STARTER_BOOKS: Book[] = [
  {
    id: 'starter-moby-dick',
    title: 'Moby-Dick (Folio Edition)',
    author: 'Herman Melville',
    source: 'starter',
    gutenbergId: 2701,
    language: 'EN',
    year: '1851',
    subjects: ['Whaling', 'Maritime Fiction', 'Classics'],
    addedAt: 1700000001000,
    chapters: [
      {
        title: 'Chapter I · Loomings at the Harbor',
        paragraphs: [
          'Call me Ishmael. Whenever the winter damp settles into the marrow of my bones, and the grey cobblestones of Manhattan begin to feel narrower than a shipwright’s berth, I know it is time to take to the sea once more. A landlocked soul grows brittle in the counting-houses; only the salt wind and the long heave of Atlantic swell can set the compass true again.',
          'Walk down to the Battery on any quiet Sunday afternoon and watch how the crowds drift instinctively toward the water’s edge. Clerks lean against timber pilings, apprentices perch on coiled hawsers, and old merchants stare past the ferries as though the horizon held an unpaid ledger. Water draws the restless mind the way a lantern draws night moths over a marsh.',
          'I never ship as a passenger. Paying for a cabin turns a voyage into an errand, and a passenger is forever at the mercy of other men’s weather. Nor do I hunger for the quarter-deck, where a captain bears the weight of every spar and every reckoning. Give me a plain berth before the mast: a canvas seabag, honest tar on my palms, and a share in the lay when the try-works smoke.',
          'Above all else, a single image had lodged behind my eyes for months—the pale, monumental silhouette of a great whale rising through fog-grey latitudes. Whether providence or stubborn curiosity steered me toward New Bedford, I packed two woollen shirts under my arm and took the packet boat south through the cold December dusk.',
        ],
      },
      {
        title: 'Chapter II · The Spouter-Inn',
        paragraphs: [
          'New Bedford in winter smells of pine smoke, cold brine, and the faint amber sweetness of lamp oil stored in stone cellars. The streets climb steeply from the wharves, lined with clapboard houses whose widows’ walks look out over Buzzards Bay. Somewhere down near the fish-houses hung a creaking timber sign blackened by salt spray: The Spouter-Inn.',
          'Inside, the low-raftered common room looked like the inverted hull of an old merchant brig. Heavy oak knees supported the ceiling, and a vast oil painting dominated the entryway—so smoked by decades of peat fires and whale-oil lamps that a traveler had to squint through layers of umber before discerning a vessel heeling in a gale beneath an arching leviathan.',
          'The landlord, a wiry fellow with a ledger perpetually tucked beneath his elbow, informed me that every private room was already filled by outward-bound harpooners. If I wished a dry roof before dawn, I would have to share a wide pine bed upstairs with a South Seas harpooner currently out peddling curiosities along the waterfront.',
          'At midnight the latch clicked softly. My roommate entered carrying a broad ebony harpoon and a small wooden idol carved from dark ironwood. Though his face and arms bore intricate geometric inkwork like the pages of an ancient atlas, his manner proved quieter and more courteous than half the magistrates in Boston. Before the candle burned down to the tallow dish, Queequeg and I had shared a pipe of tobacco and sworn the quiet fellowship of two strangers bound for the same horizon.',
        ],
      },
      {
        title: 'Chapter III · The Pequod Clears the Bar',
        paragraphs: [
          'By Christmas week we signed our names to the articles of the Pequod, a weathered Nantucket whaler whose bulwarks were inlaid with polished whalebone teeth and whose masts bore the pale silver patina of three oceans. She was no trim merchant clipper built for parlor admiration; she was an instrument of ironwood and hemp forged for the hardest seas on earth.',
          'Her master, Captain Ahab, remained unseen in his cabin through the bustling days of provisioning. Only Starbuck the chief mate—a spare, level-headed Nantucketer—and Stubb with his ever-present clay pipe supervised the stowing of casks, spare cedar boats, and coils of Manila line. Yet even in Ahab’s absence, a strange stillness hung over the quarter-deck.',
          'On a razor-sharp morning with rime glittering along the shrouds, the anchor rose dripping from the mud and the topsails cracked full in a northwesterly gale. The pilots dropped astern in their skiff, the low sand-spits of Nantucket thinned to a penciled line, and the Pequod leaned her dark bow into the open Atlantic.',
          'Days later, when the latitudes softened and the trade winds steadied, Ahab finally stepped onto the deck. A pale livid seam traced down from his hair across his weathered cheek, and where one leg had been lost to the sea stood a shaft turned from polished ivory, socketed into an auger hole drilled directly into the quarter-deck planks.',
        ],
      },
      {
        title: 'Chapter IV · The Quarter-Deck Oath',
        paragraphs: [
          'One bright afternoon when the sea rolled like hammered pewter, Ahab summoned every watch aft. From his waistcoat he drew a heavy Spanish gold ounce and drove it with the back of a marlinespike straight into the mainmast, where it caught the slant sun like a small burning target.',
          'Whosoever raises a white-headed whale with a wrinkled brow and a crooked jaw, Ahab declared, his voice carrying cleanly over the slatting canvas, shall claim that doubloon. From the cross-trees to the waist, the crew murmured in recognition: the white whale of the Pacific, rumored to splinter oak boats like kindling and vanish beneath the kelp currents whenever pursued.',
          'Starbuck stepped forward, his face set in quiet protest. He had signed on to hunt oil for the Nantucket market, not to chase vengeance across ten thousand miles of salt water. Yet Ahab answered with a cold, unyielding logic that turned the deck silent: every visible object is only a pasteboard mask, and if a man means to strike through the wall of fate, he must strike at what confronts him.',
          'The men shouted back in a fierce chorus as the wind freshened in the rigging. Overhead, the gilded coin glinted against the dark spruce spar, and the Pequod pointed her figurehead toward the long southern cape and the sunlit, treacherous expanse of the Pacific.',
        ],
      },
      {
        title: 'Chapter V · The Line and the Horizon',
        paragraphs: [
          'Life aboard a cruising whaler alternates between stretches of monastic stillness and moments of blinding haste. For weeks a watchman perched in the iron hoops of the masthead sees nothing save indigo swells, flying fish skittering like silver needles, and the slow wheel of constellations across the rigging at night.',
          'In the waist, men sit cross-legged on the deck plaiting sennit, honing lance blades on wet sandstone, or coiling two hundred fathoms of tarred hemp neatly into oak tubs. Every turn of that line must lie without a single kink; when a harpoon strikes home, the rope races out over the loggerhead fast enough to scorch dry wood unless doused continuously with seawater.',
          'At dusk the lookout scans the amber glare along the western rim of the sea. Out there, beneath miles of cold blue pressure, great creatures move along currents older than any chart. And here on deck, illuminated only by the brass binnacle lamp, the helmsman holds the spokes steady while the ship’s wake trails white and fading into the dark.',
        ],
      },
    ],
  },
  {
    id: 'starter-frankenstein',
    title: 'Frankenstein (Folio Edition)',
    author: 'Mary Shelley',
    source: 'starter',
    gutenbergId: 84,
    language: 'EN',
    year: '1818',
    subjects: ['Gothic Fiction', 'Science Fiction', 'Classics'],
    addedAt: 1700000002000,
    chapters: [
      {
        title: 'Letter I · From the Northern Sea',
        paragraphs: [
          'To Mrs. Saville, England. Writing from the quiet timber cabin of a hired brig moored at Archangel, I feel the keen northern breeze already bracing my nerves for the voyage ahead. Six years of preparation—hardening myself against frost, studying navigation by winter candlelight, and serving aboard Greenland whalers—have brought me to the threshold of an uncharted passage.',
          'Men speak of the pole as a desolate kingdom of endless ice and silence, yet my imagination pictures a tranquil sea warmed by a sun that never fully descends below the horizon. What wonder might wait at the earth’s crown: the secret of the magnetic needle, or a navigable route connecting the oceans of the world?',
          'Tomorrow we cast off from the quay while the spring thaw cracks the river floes. If I succeed, months or years may pass before we meet again beside your hearth; if the ice claims our hull, remember that I departed with steady purpose and an unclouded heart.',
        ],
      },
      {
        title: 'Letter II · A Stranger on the Ice',
        paragraphs: [
          'Two weeks north of the last timber port, the pack ice closed around our hull with a low, grinding thunder that shook the lantern gimbals. Thick sea-mist wrapped the masts until midday looked like twilight. Then, as the fog briefly parted to the north, the watch shouted from the bowsprit.',
          'Half a mile across the jagged hummocks moved a low sledge drawn by dogs, guided by a figure of extraordinary stature that vanished rapidly behind a ridge of blue ice. We had scarcely debated how any traveler could survive so far from land when the next morning revealed a second sledge drifted close alongside our vessel upon a broken floe.',
          'Upon it crouched a gaunt European gentleman nearly extinguished by cold and exhaustion. Once lifted aboard and wrapped in woollen blankets beside the cabin stove, he spoke with an urgent, fevered refinement. When I confessed my own ambition to press beyond every known boundary of discovery, his dark eyes filled with sudden sorrow. Tonight he has promised to recount his history, lest my own thirst for knowledge lead me down the same ruinous path.',
        ],
      },
      {
        title: 'Chapter I · Geneva and Ingolstadt',
        paragraphs: [
          'My childhood beside the blue waters of Lake Geneva was sheltered by quiet affection and the steady alpine light of the Jura mountains. From an early age, while other boys contented themselves with games in the orchard, I longed to inspect the hidden engines of nature—the spark hidden inside summer thunderclouds and the silent chemistry that raises spring foliage from frozen soil.',
          'At seventeen I traveled north to the university town of Ingolstadt, where stone lecture halls echoed with debates on modern chemistry and natural philosophy. Under the guidance of Professor Waldman, the dusty alchemical dreams of my youth transformed into disciplined laboratory craft. I grew consumed by a single question: from what principle does the spark of living breath arise?',
          'Months blurred into a single unbroken vigil inside my garret workshop. Autumn leaves blew past the dormer glass and vanished under winter sleet while I bent over glass retorts, galvanic batteries, and anatomical sketches. I forgot to answer letters from Geneva; I forgot the color of daylight; I existed only for the hour when inanimate matter might stir beneath my instruments.',
        ],
      },
      {
        title: 'Chapter II · A Dreary Night in November',
        paragraphs: [
          'Rain drummed relentlessly against the lead-framed panes on that November midnight when the final wire closed the circuit. My candle had guttered nearly to its brass saucer, throwing long unsteady shadows across the workbench. Then, with a sudden convulsive shudder, the dull yellow eyes opened and a ragged breath filled the silent room.',
          'No words can render the abrupt collapse of two years of fevered triumph into cold dread. What had seemed harmonious in theory appeared terrifying once animated by motion and gaze. Unable to endure the room a moment longer, I fled down the narrow stairs and paced the rain-slick courtyard until pale dawn broke over the steeples of Ingolstadt.',
          'When I at last gathered courage to climb back to the garret, the workbench stood empty and the tall shutters swung loose in the morning wind. For a brief, foolish season I hoped the figure had vanished forever into the countryside. Only later, among the glaciers of Chamonix, would I learn that a creator cannot simply step away from what he has brought into a cold world.',
        ],
      },
      {
        title: 'Chapter III · Across the Mer de Glace',
        paragraphs: [
          'Above the valley of Chamonix, the Mer de Glace descends between granite spires like a frozen river arrested in mid-torrent. I climbed onto the ice alone beneath drifting clouds, seeking the stern calm of the high peaks to steady my mind. There, striding across crevasses with effortless speed, the figure I had abandoned came to meet me.',
          'Expecting fury, I found instead a voice measured and aching with eloquence. He asked not for triumph, nor for revenge, but merely to be heard—to recount the winter spent shivering in a wooden hovel beside a cottage wall, learning human language from whispered lessons through a chink in the boards, and discovering that gentleness of spirit meant nothing to eyes startled by an unfamiliar face.',
          'Sitting beside a small pine fire inside a shepherd’s hut while snow began to sift across the glacier outside, I listened as my creation placed before me the heaviest moral reckoning of my life: whether duty belongs to the maker when the work itself suffers.',
        ],
      },
    ],
  },
  {
    id: 'starter-odyssey',
    title: 'The Odyssey (Folio Edition)',
    author: 'Homer',
    source: 'starter',
    gutenbergId: 1727,
    language: 'EN',
    year: '8th c. BCE',
    subjects: ['Epic Poetry', 'Mythology', 'Classics'],
    addedAt: 1700000003000,
    chapters: [
      {
        title: 'Book I · The Man of Many Turns',
        paragraphs: [
          'Sing to me, Muse, of the resourceful wanderer who drifted long across the wine-dark sea after the high towers of Troy fell into ash. Many cities of men he saw and many minds he learned to read, enduring storm, shipwreck, and bitter longing as he fought to bring himself and his companions safely home to rocky Ithaca.',
          'Ten years after the war ended, every other surviving captain sat beside his own hearth—all save Odysseus, kept far off upon a cedar-scented island by the sea-nymph Calypso. Though immortal groves surrounded her cavern and four clear springs wound through violet meadows, Odysseus spent his afternoons seated on the coastal boulders, weeping as he watched the barren horizon for a single curl of smoke rising from his native shore.',
          'Meanwhile, in the stone hall of Ithaca, arrogant suitors feasted daily upon his flocks and pressed his steadfast queen Penelope to choose a new husband. His son Telemachus, now coming of age, sat quietly among the noise until a bright-eyed stranger arrived at the courtyard gate—Athena in disguise—urging the young prince to launch a black-prowed ship and seek news of his father across the Peloponnese.',
        ],
      },
      {
        title: 'Book V · The Raft of Calypso',
        paragraphs: [
          'At the council of the gods on Olympus, Zeus sent fleet-footed Hermes skimming above the wave-crests like a cormorant to Calypso’s wooded cove. Reluctantly obeying the decree of heaven, the nymph handed Odysseus a bronze axe with an olive-wood handle and led him to the farthest fringe of the island where tall alders, poplars, and seasoned pines stood dry against the sea breeze.',
          'In four days of steady carpentry, Odysseus felled twenty trunks, trimmed them straight to the chalk line, bored dowel holes with an auger, and bound hull, ribs, deck-planks, and mast into a sturdy sea-going raft. Calypso wove him a broad linen sail and stowed skins of dark wine, fresh water, and roasted grain beneath the thwarts.',
          'For seventeen bright days he sailed eastward, keeping the Great Bear on his left hand and watching the Pleiades sink toward the rim of the sea. On the eighteenth day, when the shadowy hills of Phaeacia rose like a shield resting on the misty water, Poseidon spotted the solitary sailor and drove all four winds together into a wall of black surf that snapped the mast and hurled Odysseus into the roaring foam.',
        ],
      },
      {
        title: 'Book IX · The Cave of the Cyclops',
        paragraphs: [
          'Safe at last in the torchlit banquet hall of King Alcinous, Odysseus lifted his cup and began the tale of his wanderings from the burning shore of Ilium. Driven past Cape Malea by nine days of north gale, his twelve ships reached the misty coast of the Cyclopes—giant shepherds who neither ploughed fields nor held assemblies, each ruling his own mountain cavern.',
          'Curious to learn whether the island’s inhabitants honored the laws of hospitality, Odysseus climbed to a vast laurel-shaded cave stacked with wicker racks of ripening cheese and pails of fresh whey. When dusk fell, the one-eyed giant Polyphemus drove his shaggy ewes inside and rolled a boulder across the entrance so immense that twenty-two four-wheeled wagons could not have budged it.',
          'Trapped in the dark, Odysseus met brute strength with patient craft. Naming himself "Nobody" as he offered the giant bowls of potent Maroneian wine, he waited until heavy sleep fell across the cave floor. At dawn, bound beneath the thick bellies of the departing rams, Odysseus and his surviving crew slipped past the giant’s groping hands and pulled furiously back toward the open sea.',
        ],
      },
      {
        title: 'Book XII · The Sirens and the Strait',
        paragraphs: [
          'Before sailing from Aeaea, Circe warned Odysseus of the meadow where the Sirens sit singing beside a sunlit shore, drawing passing crews onto hidden reefs with harmonies sweeter than honey. Following her counsel, Odysseus kneaded a great cake of golden beeswax in the warm sun and pressed plugs firmly into the ears of every oarsman.',
          'For himself, he ordered the men to lash him upright against the mast-step with double turns of stout rope, swearing them to pull harder and tighten the knots if he signaled to be freed. As the ship glided close under the cliffs, clear voices drifted across the glassy swell—promising not mere pleasure, but complete knowledge of all that ever passed on the wide earth.',
          'Straining against the hemp until his shoulders ached, Odysseus begged with frantic glances, yet Perimedes and Eurylochus only bound him tighter while the rowers churned the water white until the song faded into the steady hiss of the wake.',
        ],
      },
    ],
  },
  {
    id: 'starter-meditations',
    title: 'Meditations (Folio Edition)',
    author: 'Marcus Aurelius',
    source: 'starter',
    gutenbergId: 2680,
    language: 'EN',
    year: '170–180 CE',
    subjects: ['Stoic Philosophy', 'Ethics', 'Classics'],
    addedAt: 1700000004000,
    chapters: [
      {
        title: 'Book I · Debts of Character',
        paragraphs: [
          'From my grandfather Verus I learned steadiness of temper and the quiet dignity of restraint. From the memory of my father I took modesty without weakness, and the resolve to perform necessary work without seeking applause from the crowd.',
          'From my mother I learned reverence, generosity of hand, and the discipline to abstain not only from wrongful deeds, but even from entertaining petty thoughts. She taught me to prefer a plain table and a quiet house over the theatrical luxuries of the palace.',
          'From Rusticus I received the conviction that character requires daily tending, not decorative speeches. He warned me away from sophistry and flashy rhetoric, showed me how to read carefully without skimming for clever quotations, and placed the discourses of Epictetus directly into my hands.',
          'From my adoptive father Antoninus I watched how a ruler can remain unhurried in counsel, patient in hearing every grievance, indifferent to flattery, and thoroughly attentive to small details of the public treasury without growing narrow-minded. He treated each morning’s obligations with the calm precision of a craftsman.',
        ],
      },
      {
        title: 'Book II · Notes by the River Gran',
        paragraphs: [
          'Say to yourself upon waking: today I shall meet the meddlesome, the ungrateful, the boastful, and the suspicious. They behave as they do out of confusion about what is truly good and what is harmful. Yet none of them can injure my own integrity unless I consent to mirror their haste or anger.',
          'Remember how brief a span is allotted to you. Stop drifting through distractions as though you possessed ten thousand years in reserve. While breath remains and while the morning light still lies upon the page, become steady, candid, and useful.',
          'Perform every single action as though it were your last—not with grim panic, but freed from theatrical pretension, vanity, and complaint. Notice how few things are actually required for a composed and honorable day: clear attention to the task immediately before your hands, and goodwill toward those who share the road.',
          'The soul degrades itself whenever it recoils from events that belong to the natural order of the world, whenever it turns away from another human being in spite, or whenever it surrenders to either appetite or dread. Keep the inner citadel uncluttered.',
        ],
      },
      {
        title: 'Book IV · The Inner Retreat',
        paragraphs: [
          'Men search for quiet retreats in the countryside, beside the coast, or among mountain pines, and you too often yearn for such escape. Yet nowhere can a person find a quieter, less troubled sanctuary than within his own ordered mind—especially when it holds clear principles that restore calm the instant he turns to them.',
          'Grant yourself that retreat continually and renew your strength. Let your guiding rules be brief and foundational: nothing happens to any creature that nature has not equipped it to endure; remove the anxious judgment "I have been harmed," and the harm itself dissolves.',
          'The universe is continuous transformation; life itself is shaped by the quality of our perceptions. Look closely at the things men spend decades chasing—applause from tongues that will soon fall silent, monuments that weather back into dust—and ask how cleanly you can act right now, in this single present hour.',
          'Be like the coastal headland against which the surf breaks without pause: it stands firm, and around its base the restless water gradually falls still.',
        ],
      },
      {
        title: 'Book V · Rising at Dawn',
        paragraphs: [
          'At daybreak, when you feel reluctant to leave the warmth of the blankets, hold this thought ready: I am rising to perform the work of a human being. Why should I grumble at doing what I was made to do? Look at the sparrows, the ants, the bees—each keeps its small post in the order of the morning without hesitation.',
          'A straight line needs no ornament, and an honest act needs no audience. When you have offered genuine help to another person, do not stand waiting for a receipt or a compliment, any more than a grapevine expects praise for bearing fruit in autumn; move quietly on to the next helpful work.',
          'What stands in the way of a planned route becomes part of the route itself. An obstacle tested by patience turns into raw material for judgment, just as a steady hearth fire converts whatever dry brush falls into it into fresh warmth and illumination.',
        ],
      },
    ],
  },
];
