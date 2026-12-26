import { bi, peoples } from '../src/shared/lore';
import { Rng } from '../src/shared/rng';
import type { Text } from '../src/shared/catalog';

const cases = [
  [
    bi('Il patto delle tre corone', 'The pact of the three crowns'),
    bi('Chi aprì la porta del guado?', 'Who opened the gate at the ford?'),
    bi('Assedianti|Barcaioli|Guardia dei granai', 'Besiegers|Boatmen|Granary guard'),
    bi(
      'L’inverno in cui finirono le scorte dal tempio uscirono solo due sovrani. Mio padre, custode dei granai, accusò i barcaioli di aver ucciso il terzo.',
      'The winter our stores ran dry only two rulers left the temple. Father, keeper of the granaries, accused the boatmen of killing the third.',
    ),
    bi(
      'Mio padre tornò con l’orlo del mantello bagnato. Mi disse che aveva atteso sulla riva fino a notte, contando i fuochi che si spegnevano dall’altra parte. Ero io a tenergli il lume mentre slacciava i sandali. Nessun reparto della guardia attraversò il fiume quella notte. Lo giuro sulle ossa di mio padre.',
      'Father came home with a wet hem. He said he had waited on the bank until dark, counting the fires going out across the river. I held his lamp as he undid his sandals. No company of guards crossed that night. I swear it on my father’s bones.',
    ),
    bi(
      'L’uomo all’ariete disse «Non battemmo un colpo. Chi alzò la trave ci fece cenno. Al polso portava tre spighe legate».',
      'The ram bearer said “We never struck. The man who raised the bar waved us in. Three bound ears of wheat shone on his wrist.”',
    ),
    bi(
      'I vincitori aprirono i granai. Vuoti. Si contesero le sementi e nell’ultima battaglia bruciò anche il seme.',
      'The victors opened the granaries. Empty. They fought over the seed grain until even the seed burned.',
    ),
    bi(
      'Tre spighe sulle placche dei custodi. Il capo ferma il mantello con tre rondini.',
      'Three ears of wheat on the guards’ cuffs. Their leader pins his cloak with three swallows.',
    ),
    bi(
      'I custodi contano i sacchi. La placca delle tre spighe è al polso di ciascuno.',
      'The guards count sacks. Each wears a three-ear cuff.',
    ),
    bi(
      'Due uomini alzano la trave dall’interno. Sul polso del primo tre spighe, sul mantello del secondo tre rondini.',
      'Two men lift the bar from inside. Three ears on one wrist, three swallows on the other cloak.',
    ),
    bi(
      'Le tre spighe di chi alzò la trave identificano la guardia dei granai. L’identità del mandante dell’omicidio resta incerta.',
      'The three ears on the gate opener’s cuff identify the granary guard. Who ordered the murder remains uncertain.',
    ),
  ],
  [
    bi('La notte vuota', 'The empty night'),
    bi('Quando lasciarono le case?', 'When did they leave their homes?'),
    bi('Prima dell’assedio|Durante l’assalto|Dopo la resa', 'Before the siege|During the assault|After surrender'),
    bi(
      'Giunse una freccia con un filo di lana bianca. Le madri spensero i focolari.',
      'An arrow came bearing white wool. The mothers put out the fires.',
    ),
    bi(
      'Le case erano intatte. Scrissi che i soldati avevano portato via i nostri figli.',
      'The houses were intact. I wrote that soldiers had taken our children.',
    ),
    bi(
      'Una bambina mi restituì una chiave «La persi sulla via dei noccioli. Quel giorno non avevano ancora teso la fune».',
      'A girl returned a key. “I lost it on the hazel trail. They had not stretched the cord that day.”',
    ),
    bi(
      'Tre eserciti si batterono per case senza abitanti. Nessuno trovò chi conoscesse i pozzi.',
      'Three armies fought for empty houses. Nobody found a soul who knew the wells.',
    ),
    bi('La fune tesa chiude le vie il primo giorno d’assedio.', 'The cord closes all roads on the first day of siege.'),
    bi('Il primo atto dell’assedio è tendere la fune fra due pali.', 'Stretching the cord between two posts begins the siege.'),
    bi(
      'Bambini con chiavi al collo lasciano le case. La fune è ancora avvolta sul palo.',
      'Children leave with keys around their necks. The cord is still coiled on the post.',
    ),
    bi(
      'La fune segnava l’inizio dell’assedio. La strada era ancora libera quando le famiglie partirono.',
      'The cord marked the start of the siege. The road was still open when the families left.',
    ),
  ],
  [
    bi('Le nozze interrotte', 'The broken wedding'),
    bi('Quando fu infranto il patto?', 'When was the treaty broken?'),
    bi('Dopo le nozze|Prima delle nozze|Alla morte del re', 'After the wedding|Before the wedding|At the king’s death'),
    bi(
      'La figlia del re sposò il figlio del traghettatore. Il contratto vietava di battere moneta da soli.',
      'The king’s daughter married the ferryman’s son. Their treaty forbade separate coinage.',
    ),
    bi(
      'Ho scritto che fu la morte del re a dividerci. La sposa non volle mai leggere il mio libro.',
      'I wrote that the king’s death divided us. The bride refused to read my book.',
    ),
    bi(
      'L’orafo mi mostrò la sua lista «Per il dono della vigilia, un disco con due impronte sovrapposte».',
      'The smith showed his list. “For the wedding eve gift, a disc with two overlapping impressions.”',
    ),
    bi(
      'Al banchetto furono sguainate le lame. La terza corona dichiarò guerra a entrambe le famiglie.',
      'Blades were drawn at the feast. The third crown declared war on both houses.',
    ),
    bi(
      'Gli arbitri mostrano il patto. Due segni affiancati sono leciti, sovrapporli è un atto di guerra.',
      'The arbiters display the treaty. Side by side is lawful, overstriking means war.',
    ),
    bi('Il registro vieta la ribattitura fin dal giuramento.', 'The register bans overstriking from the day of the oath.'),
    bi(
      'La sposa ancora senza velo riceve una moneta ribattuta la sera prima delle nozze.',
      'The unveiled bride receives an overstruck coin the evening before the wedding.',
    ),
    bi(
      'Il dono della vigilia conteneva già un conio proibito dal patto.',
      'The wedding eve gift already bore a strike forbidden by the treaty.',
    ),
  ],
  [
    bi('I tre eserciti', 'The three armies'),
    bi('Cosa fermò la guerra?', 'What ended the war?'),
    bi('Una resa|Una carestia|Una piena', 'Surrender|Famine|A flood'),
    bi(
      'Mentre i tre eserciti si contendevano il guado, i pali del ponte cominciarono a tremare.',
      'As three armies fought for the ford the bridge piles began to shake.',
    ),
    bi(
      'Il generale volle che incidessi una vittoria. Non rimase vivo nessuno a firmare la resa.',
      'The general asked me to record a victory. Nobody lived to sign a surrender.',
    ),
    bi(
      'Il tamburino udì tre corni lunghi. Gli eserciti deposero le armi insieme e corsero agli argini.',
      'The drummer heard three long horns. All armies laid down arms and raced to the levees.',
    ),
    bi(
      'A sera le tre strade erano una. Non ritrovai più la pietra dove avevo inciso la mia altezza.',
      'By dusk three roads were one. I never found the stone on which I had marked my height.',
    ),
    bi('Tre corni lunghi annunciano l’acqua oltre il segno rosso.', 'Three long horns warn of water above the red mark.'),
    bi('Il codice degli argini riserva tre corni alla piena.', 'The levee code reserves three horns for floods.'),
    bi(
      'Tre corni risuonano mentre soldati nemici sollevano insieme una diga sopra gli scudi.',
      'Three horns sound as enemy soldiers build a dam together above their shields.',
    ),
    bi(
      'Il segnale di piena interruppe lo scontro. I soldati costruirono insieme l’ultimo argine.',
      'The flood signal ended the battle. Soldiers built the last levee together.',
    ),
  ],
  [
    bi('L’ultimo calice', 'The last chalice'),
    bi('Chi salvò il calice del nemico?', 'Who saved the enemy chalice?'),
    bi('Orafi del Monte|Marinai dell’Acqua|Sacerdoti del Bosco', 'Mountain smiths|Water sailors|Forest priests'),
    bi(
      'Il calice cadde sui gradini durante il sacco del tempio. Ne raccolsi l’ansa.',
      'The cup fell on the steps during the sack of the temple. I picked up its handle.',
    ),
    bi(
      'Guardai i nemici saccheggiare le offerte. Ancora oggi li chiamo ladri.',
      'I watched the enemy plunder the offerings. I still call them thieves.',
    ),
    bi(
      'L’ansa tornò al suo posto. Chi riparò la coppa lasciò due martelli incrociati sotto il piede.',
      'The handle went back into place. Whoever repaired the cup left crossed hammers beneath the foot.',
    ),
    bi(
      'I tre eserciti incendiarono il bosco sacro ma il calice era già in viaggio.',
      'Three armies burned the sacred wood but the cup was already on the road.',
    ),
    bi(
      'Un messaggero mostra il marchio degli orafi del Monte, due martelli incrociati.',
      'A herald displays the Mountain smiths’ crossed hammers.',
    ),
    bi(
      'Sul registro delle officine due martelli indicano gli orafi del Monte.',
      'In the workshop ledger two hammers identify the Mountain smiths.',
    ),
    bi(
      'Due martelli sotto il calice riparato. Lo portano in salvo avvolto in lana.',
      'Two hammers beneath the mended cup. It is carried to safety wrapped in wool.',
    ),
    bi('Il marchio sulla riparazione apparteneva agli orafi del Monte.', 'The repair mark belonged to the Mountain smiths.'),
  ],
];
const answers = [2, 0, 1, 2, 0];
export function createStory(index: number, secret: string, first: boolean, previous?: number[]) {
  const r = new Rng(secret),
    plot = first ? 0 : index % 5,
    people = [0, 3, 6].map((base) => base + (first ? 0 : r.int(0, 2)));
  const [mountain, water, forest] = people.map((id) => peoples[id][0]);
  const [title, question, options, cause, lie, witness, end, sign, register, scene, reason] = cases[plot];
  const order = r.shuffle([0, 1, 2]);
  const rows: [Text, Text][] = [
    [
      bi('Fondazione', 'Foundation'),
      bi(
        'Mia madre contava gli anni dalle prime terrazze dei ' + mountain + '. Sotto le pietre alte lasciavano una moneta per ogni figlio.',
        'Mother counted years from the first terraces of the ' + mountain + '. Beneath the high stones they left one coin for each child.',
      ),
    ],
    [
      bi('Le due rive', 'Two banks'),
      bi(
        'I ' +
          water +
          ' vegliavano il passaggio. I ' +
          forest +
          ' venivano dal bosco con sacchi e miele. Le loro strade si incontravano vicino all’acqua.',
        'The ' + water + ' kept the crossing. The ' + forest + ' came out of the trees with grain and honey. Their roads met near water.',
      ),
    ],
    [
      bi('Il pedaggio', 'The toll'),
      bi(
        'Al guado accettavano il metallo delle due corti. Cercate sotto il bordo consumato ciò che la seconda impronta copre.',
        'Two courts paid at the ford. Look beneath the worn rim for what the second strike covers.',
      ),
    ],
    [
      bi('Il giuramento', 'The oath'),
      bi(
        'Tre mantelli sullo stesso chiodo. Al tempio si entrava senza armi. Sulla soglia gli sposi lasciavano gli anelli.',
        'Three cloaks on the same hook. All entered the temple unarmed. Couples left rings on its threshold.',
      ),
    ],
    [
      bi('Settantasette raccolti', 'Seventy-seven harvests'),
      bi(
        'Per settantasette raccolti le due zecche lavorarono insieme. Dove il sentiero piega tra i sassi vendevano i loro dischi.',
        'For seventy-seven harvests two mints worked together. Their discs were traded where the trail bent among stones.',
      ),
    ],
    [bi('Il presagio', 'Omen'), cause],
    [bi('La mia parola', 'My word'), lie],
    [bi('Il testimone', 'Witness'), witness],
    [bi('La battaglia', 'Battle'), end],
    [
      bi('L’esodo', 'Exodus'),
      bi(
        'Partimmo insieme, famiglie di tre popoli. Lasciai i fogli di rame ai crocevia perché la terra ricordasse i nostri nomi. Nessuno tornò.',
        'We left together, families of three peoples. I left copper sheets at crossings so the earth would remember our names. Nobody returned.',
      ),
    ],
    [
      bi(mountain, mountain),
      bi(
        'Creste sopra piastre rettangolari. I soldati marciano verso il passaggio.',
        'Crests above rectangular plates. Soldiers march towards the crossing.',
      ),
    ],
    [
      bi(water, water),
      bi(
        'Elmi alati e scaglie. Sullo scudo tondo il segno dei barcaioli.',
        'Winged helms and scales. The boatmen’s sign on a round shield.',
      ),
    ],
    [bi(forest, forest), sign],
    [bi('Le due zecche', 'Two mints'), bi('Due insegne affiancate nello stesso conio.', 'Two emblems side by side in one die.')],
    [bi('Il guado', 'The ford'), bi('Due rive, una sola bilancia. Un disco passa di mano.', 'Two banks, one scale. A disc changes hands.')],
    [bi('Il registro', 'The register'), register],
    [
      bi('L’assedio', 'The siege'),
      bi('Scudi davanti alla porta. Sul terreno il ferro delle lance.', 'Shields outside the gate. Spear iron litters the ground.'),
    ],
    [bi('La notte', 'The night'), scene],
    [
      bi('La fuga', 'Flight'),
      bi('Dagli argini si allontana una fila di scudi abbandonati.', 'A trail of discarded shields leads away from the riverbanks.'),
    ],
    [
      bi('I superstiti', 'Survivors'),
      bi('Tre popoli sulla stessa strada. Nessuno porta armi.', 'Three peoples on one road. Nobody carries arms.'),
    ],
  ];
  if (previous && index % 3 === 0) {
    const old = peoples[previous[r.int(0, 2)]][0];
    rows[4][1].it += ' Una vecchia moneta dei ' + old + ' serviva ancora da peso.';
    rows[4][1].en += ' An old coin of the ' + old + ' still served as a weight.';
  }
  return {
    people,
    plot,
    title,
    question,
    answers: order.map((i) => bi(options.it.split('|')[i], options.en.split('|')[i])),
    solution: order.indexOf(answers[plot]),
    reason,
    rows,
  };
}
export type Story = ReturnType<typeof createStory>;
export const proven = (ns: Set<number>) => (ns.has(13) && ns.has(18)) || (ns.has(8) && ns.has(16));
