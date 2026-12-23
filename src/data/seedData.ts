import { Category, Song, SongbookState } from "../types";
import { parseChordsAndLyrics } from "../utils/chordParser";

export const SEED_CATEGORIES: Category[] = [
  {
    id: "christmas-songs",
    name: "Christmas Songs",
    description: "All Christmas Bhajans & Carols (Nepali & English)",
    pinned: true,
    order: 0,
  },
];

interface RawSeedSong {
  id: string;
  number?: string;
  type?: "Bhajan" | "Carol" | "Song";
  title: string;
  shortLabel?: string;
  artist?: string;
  composer?: string;
  scale: string | null;
  beat: string | null;
  language: string;
  chordsAndLyrics: string;
  pendingLyrics?: boolean;
  notepadMode?: boolean;
}

const RAW_SONGS: RawSeedSong[] = [
  {
    id: "bhajan-40",
    number: "40",
    type: "Bhajan",
    title: "Arddha Nishama Li Susandesha",
    shortLabel: "भजन 40 — aarda nishama",
    scale: "D",
    beat: "6/8",
    language: "Nepali",
    notepadMode: true,
    chordsAndLyrics: `[Intro:]
D G A (Chord 1 1 only)

[Chorus]
D         G  D       A7
(अर्द्ध निशामा लिई सुसन्देश,
                        D
दीन बनी आयौं हामी, तिम्रो द्वारमा) २

D               A
(दुर्दशा यो सब देखी संसारको
G           A      D
पापको भारले मानव मिचेको) २
D           G   A7     D
(जिन्दगीको हाल सुधार्न भनी) २
        A7                  D
ईश्वर पुत्र जगमा आए संकोच नमानी।

(ईश्वर र मानव बीचको पर्दा
पापी मानवको पापले गर्दा) २
(तोड़ी मानवलाई लान ईश्वरकहाँ) २
आउनुभयो महान् ईश्वर दुष्ट संसारमा।

(शहर येरुशलेम, गावैँ बेथलेहेम
जन्मे गोठैमा बालक एक नरम) २
(ख्रीष्ट जीवनधार, येशू तारणहार) २
बिश्वास ल्याई आउने जति हुन्छन् मृत्युपार।`,
  },
  {
    id: "bhajan-480",
    number: "480",
    type: "Bhajan",
    title: "Haskhela Gardai Bhanideu",
    shortLabel: "भजन 480 — hashkheyla gardai",
    scale: "C",
    beat: null,
    language: "Nepali",
    chordsAndLyrics: `
को:
  C           Am       C         F
को: हाँस-खेल गर्दै भनिदेऊ, संसार सबैलाई
Am            G         D           C
धरतीको बोझ उठाइलाने, जन्मिए मुक्तिदाता
  C             Dm   G       C
(मानिसको चोला लिएर, गरीब गोठैमा)२
C            Am
हाँस-खेल गर्दै भनिदेऊ

१:
    C             G     Am           C
१: (गोठालाहरूलाई पहिले, दर्शन पठाए पिताले)२
Am           G         D         C
दूतगण आई भन्नलागे, साँझको बेलामा
   C             G               C
(तारणहार प्रभु जन्मिए आज, दाऊदको शहरमा)×2
     Am   D           C
(गई हेर तिम्रो प्रभुलाई, पहिले नजरमा)×2

२:
२: (पूर्वका ज्ञानी ज्योतिषी, आकाश हेरेर बात गर्थे)२
साँझको नौलो तारा देखी, हर्षले रमाए
(राजाहरूका राजा, जन्मेको पत्ता लगाए)×2
(परमपितालाई मन खोली, धन्यवाद चढाए)×2
`,
  },
  {
    id: "bhajan-35",
    number: "35",
    type: "Bhajan",
    title: "Herana Akashma Tarako Ujyalo",
    shortLabel: "भजन 35 — herana aakasaima",
    scale: "G",
    beat: "6/8",
    language: "Nepali",
    chordsAndLyrics: `
G     D  G         D  G
हेरन आकाशमा ताराको उज्यालो
D           G            D7  G
(नवजात प्रभुको दर्शन गर्न, नगर बियाँलो) २

१:
    G               D7  G     D7            G
१: (ईश्वरको वचन पूरा गर्नलाई, आए प्रभु जगमा) २
G            C        G      D7         G
मानवको सबै दुःख, बुझ्नलाई पसिए ढूँड़ैमा
G      C   G      C          D7          G
(गोठालाहरू छक्क परे जब) २, देखे स्वर्गदूतलाई
D7          G            D7  G
(ढाड़स पाई रमाई गए, खबर दिनलाई) २

२:
२: (तारालाई आफ्नो लक्ष बनाई, बढे ज्योतिषीगण) २
(भेटी चढ़ाए दर्शन पाई, गराए आनन्दित मन) २
(पापी जनको तारणहार) , मानिसको रूपमा
(ख्याल नराखी डाँड़ा-काँड़ा, बढौं सबै प्रभुमा) २
`,
  },
  {
    id: "bhajan-49",
    number: "49",
    type: "Bhajan",
    title: "Aho Kati Ramailo Khushiko Din Ayo",
    shortLabel: "भजन 49 — aaho kati",
    scale: "G",
    beat: "2/4",
    language: "Nepali",
    chordsAndLyrics: `
को:
  G                                D7
को: अहो कति रमाइलो, खुशीको दिन आयो
                G
मुक्तिदाता प्रभुको, वेथलेहेममा जन्म भो
    D7                    G
(छन् जो मेरो हृदयमा, ख्रीष्ट राजा बसेका)२
  C                D              G
(जय जय बालक राजाको, जय जय जय होस सदा)२

१:
  G              C         D           G
१: (ईश्वरको प्रिय पुत्र प्रभु ख्रीष्ट, स्वर्गमा महिमित)२
  C         Am   D          D7            G
(बालकको रूपमा पसिए ढूँडमा, विश्वमा अबहेलित।)२

२:
  G              C              D           G
२: (सुनचाँदी छैन, धूप पनि होइन, सम्पूर्ण जीवन लेऊ)२
  C           Am   D          D7            G
(गोठरूपी हृदय धोएर आजै, प्रभुजी राज गरिदेऊ।)२
`,
  },
  {
    id: "bhajan-530",
    number: "530",
    type: "Bhajan",
    title: "गोठ गाइको (भजन 530)",
    shortLabel: "भजन 530 — गोठ गाइको",
    scale: null,
    beat: null,
    language: "Nepali",
    chordsAndLyrics: "Lyrics pending screenshot extraction.",
    pendingLyrics: true,
  },
  {
    id: "bhajan-531",
    number: "531",
    type: "Bhajan",
    title: "Premko Din Yo Khushiko Din Yo",
    shortLabel: "भजन 531 — प्रेम को दिन यो",
    scale: "D",
    beat: null,
    composer: "Kiran Kumar Pradhan",
    language: "Nepali",
    chordsAndLyrics: `
को:
  D
को: प्रेमको दिन यो,
  A
खुशीको दिन यो,
    G             A
रमाउने, गाउने दिन यो
  G     A   D
येशूको जन्म दिन यो,

१:
  D             F#m
१: (अशान्तिमा बाँच्नेलाई पनि,
  B            Em
शान्ति अँगाल्ने दिन यो,
     G          Em
बिछोडिएकालाई पनि,
  G     A7     D
प्रेममा बाँध्ने दिन यो) २

२:
  D             F#m
२: (निराशामा बाँच्नेलाई पनि,
  B            Em
आशाको नयाँ दिन यो,
    G          Em
लडाइँ लड्नेलाई पनि,
  G     A7     D
प्रेम, मिलापको दिन यो) २
`,
  },
  {
    id: "siririri-hawa",
    type: "Carol",
    artist: "Deepak Solomon Rai",
    title: "Siririri Hawa Chalyo Aaja Himalako",
    scale: "G",
    beat: "4/4",
    language: "Nepali",
    chordsAndLyrics: `
(Refrain)
  G        C D      G
(लै लै लैबरी लै लै लैबरी) २

१:
  G         C            D          D
१. (सिरिरिरि हावा चल्यो, आज हिमालको
  G            C          D            D
सान्नानिले भन आज, कस्तो खबर ल्याको) २
  Am
(आकासैको तिरमिरे तारा) २
  C       D       G
(आज जन्मे तारणहार) २
  G
हो के ? हो नि --
  G        C D      G
(लै लै लैबरी लै लै लैबरी) २

२:
  G        C            D          G
२. (आ छुछुछु कस्तो जाडो मुटु पनि काम्छ
  C          D        G
तारणहार प्रभु आज जन्मे भन्छ) २
  Am
(अन्धकार, संकष्ट जीवन) २
  C        D          G
(ज्योति बनि आउनुभो हामीमा) २
  G
हो के ? हो नि --
  G        C D      G
(लै लै लैबरी लै लै लैबरी) २

३:
  G       C          D         G
३. (वरि परि सेरो फेरो अब सबै मेरो
  C          D        G
बाकी सबै खबर दिने काम रह्यो तिम्रो) २
  Am
(घिनताङ घिनताङ घन्काईदेउ) २
  C         D           G
(मादल हटाई देउन अँध्यारो बादल) २
  G
हो के ? हो नि --
  G        C D      G
(लै लै लैबरी लै लै लैबरी) २
`,
  },
  {
    id: "christmas-bada-din",
    type: "Carol",
    artist: "Adrian Dewan",
    title: "Christmas Bada Din",
    scale: "E",
    beat: null,
    language: "Nepali",
    chordsAndLyrics: `
  E                       B
हिउँदको घाम झललल सगरमाथा टललल
 A                  E
चिसो हावा बनमा सररर,
  E                        B
चियाबारी झिलिलिलि रेलगाडी फिलिलिलि
 A               E
लालुपाते बनमा झररर

 E                     B
आम्मममम चारैतिर कति, झिलिलिलि रातो पहेलो बत्ती
 A
आछुछुछु कति सारो जाडो,
         E                 B
लौन आगो ताप्न आउ है सब एता चाडो...
 A             E        B      A         E
(आफ्नो आंगन आएछ है बडादिन ख्रीष्टमस फर्केर) २

हामी सबै रमाउँदै, खुसीयाली मनाउँदै
मुक्तिदाता जन्म्यो भनेर,
सम्झनामा रम्दैछौं कति भव्य पल थ्यो जब
ईश्वर आए मानिस बनेर...

आम्मममम चारैतिर कति...

न बलले न बुद्धिले, न धनले न शक्तिले
मानिसको पापलाई पखाल्छ,
येशू ख्रीष्ट आउनुभो, मानिसलाई बचाउनलाई
उनमा मात्र पापको क्षमा छ...

आम्मममम चारैतिर कति...
`,
  },
  {
    id: "sarara",
    type: "Carol",
    artist: "Adrian Dewan",
    title: "Sarara",
    scale: "A#",
    beat: "6/8",
    language: "Nepali",
    chordsAndLyrics: `
सरर सरर सरर  येशूको प्रेम सररर
सरर सरर सरर  शीतल अनुग्रह सरर

(मलाई ख्रीष्टको प्रेमले हेर तानी ल्यायो
मलाई ख्रीष्टको प्रेमले हेर लौ बचायो) २
म त अन्धकार तर्फ अनि विनाश तर्फ
लम्कीरहेको मान्छे थिए
अन्योलतामा परेर बिना अर्थको जीवन
बाँचिरहेको मान्छे
तर ख्रीष्टको मायालु हातले
मलाई तानेर निकाल्यो है
आज नयाँ म भएको छु ...

सरर सरर सरर  येशूको क्षमा करूणा बग्यो मभित्र सरर
फरर फरर फरर  स्वतन्त्र भई आत्मामा म त उड्दैछु फरर
हो हो

ममा ख्रीष्टको वचनले हेर ज्योति ल्यायो
उनको महिमा देख्नलाई दिलले दृष्टि पायो
म त यस पृथ्वीको आधारभुत शिक्षाहरूमा
अल्झी बसेको मान्छे थिए
सृष्टिकर्ता पितालाई नचिन्दा आत्मामा
म त मरेको मान्छे
तर ख्रीष्टको पवित्र आत्माले
नयाँ जन्म मलाई दिए है
अब जिवीत म भएको छु

सरर सरर सरर
येशूको क्षमा करूणा बग्यो मभित्र सरर
फरर फरर फरर स्वतन्त्र भई आत्मामा म त उड्दैछु फरर
हो हो
`,
  },
  {
    id: "ramaune-karan",
    type: "Carol",
    artist: "Adrian Dewan",
    title: "Ramaune Karan",
    scale: "C",
    beat: null,
    language: "Nepali",
    chordsAndLyrics: `
रमाउने कारण येशूको नाम येशूको नाम येशूको नाम
उहाँ आउनुभो मानिस भएर
बचाउनुभो क्रूशैमा चढेर
डाँडाहरु खुशी भई गीत गाए र रमाए
रुखहरू ताली बजाई तालमा ताल मिलाए
सललल खोला बग्यो चिरी बिरी चरी गायो
परमेश्वरको काम देखी सारा प्रकृती रमायो
सिरिरिरि बतास बग्यो मनको पिर उडाई लग्यो
निलो आकाशैमा आज मलाई उडु उडु लाग्यो
उहाँ आउनुभो मानिस भएर
बचाउनुभो क्रूशैमा चढेर

मृत्यु अनि पुनरुत्थान द्वारा आफ्नो ख्रीष्ट येशूले
सबै थोकहरु माथि अधिकार प्राप्त गरे
समुन्द्रका गहिरा गहिरा स्थानहरु वहाँकै हुन
पृथ्वीका अग्ला अग्ला हिमालहरु वहाँकै हुन
आकाशका ताराहरु वहाँकै गुनगान गाउँँछन
खोला नाला जंगल झरना सबै वहाँमा रमाउँछन
उहाँ आउनुभो मानिस भएर बचाउनुभो क्रूशैमा चढेर

रमाउने कारण येशूको नाम, येशूको नाम, येशूको नाम,
उहाँ मर्नुभो पापलाई लिएर
बौरी उठ्नुभो विजय भएर
`,
  },
  {
    id: "sisir-yaam-ko-jaado-ma",
    type: "Carol",
    artist: "Unknown Artist",
    title: "Sisir Yaam ko Jaado ma",
    scale: "Am",
    beat: null,
    language: "Nepali",
    chordsAndLyrics: `
सिसिर यामको जाडोमा डिसेम्बरको महिनामा
बेथलेहेम गाउँँको गोठैमा मुक्तिदाता प्रभु येशू)२ .... ....
(जन्मनुभयो लौ सुन सबैले ....
डम्फुको तालमा गाउ है सबैले ....)२
(च्याक दुम धुम... च्याक दुम धुम...)२
च्याक दुम धुम...

१: (लौ है आस्यङ् मले ज्यु लौ है नाना फुफा ज्यु) ४
(हजुरहरुलाई यो राम्रो खबर छ)२
(जन्मनुभयो लौ सुन सबैले ....
डम्फुको तालमा गाउ है सबैले ....)×2
(च्याक दुम धुम... च्याक दुम धुम...)२
च्याक दुम धुम...

२: (आगो त ताप्नु चुलाको खबर दिनु वुलाको)४
(स्तुति र महिमा दिनलाइ उठन)२
(जन्मनुभयो लौ सुन सबैले ....
डम्फुको तालमा गाउ है सबैले ....)×2
(च्याक दुम धुम... च्याक दुम धुम...)२
च्याक दुम धुम...

३: (क्या राम्रो हाम्रो बडा दिन छैन हामीलाई ठ्याम्मै ऋण)४
(महिमामा प्रभु, येशू आउनुभो)२
(जन्मनुभयो लौ सुन सबैले ....
डम्फुको तालमा गाउ है सबैले ....)×2
(च्याक दुम धुम... च्याक दुम धुम...)२
च्याक दुम धुम...
`,
  },
  {
    id: "we-wish-you-a-merry-christmas",
    type: "Carol",
    artist: "Traditional",
    title: "We Wish You a Merry Christmas",
    scale: null,
    beat: null,
    language: "English",
    chordsAndLyrics: `
We wish you a merry Christmas
We wish you a merry Christmas
We wish you a merry Christmas
And a happy new year

We wish you a merry Christmas (very merry Christmas)
We wish you a merry Christmas (bright and happy days)
Wish you a merry Christmas
And a happy new year

Soon the snow will come (wish you a merry Christmas)
We stand in the silence
Holding hand in hand (wish you so many bright days)
We're laughing, singing
Praying for you

Good tidings, we bring
To you and your kin
Good tidings for a Christmas
And a happy new year

We wish you a merry Christmas (many happy days)
Wish you a merry Christmas
Wish you a merry Christmas
We're wishing, hoping
Praying for you
A merry, happy Christmas for you
`,
  },
  {
    id: "bethlehem-nagar-ma",
    type: "Carol",
    artist: "Unknown Artist",
    title: "Bethlehem nagar ma daud ko sahar ma",
    scale: "F",
    beat: null,
    language: "Nepali",
    chordsAndLyrics: `
(बेथलेहेम नगरमा, दाउद्को शहरमा) 2
(सुन सुन दिदिबहिनी, येशु आए शान्ति दिनलाइ
सुन सुन दाजुभाइ, येशु आए मुक्ति दिनलाइ) 2

(गोठाला गौशला छोडेर, ज्योतिषी गाउँ शहर छोडेर) 2
(खोला नाला पहाड काटेर, आ हा हा... यो मिठो भाका बोकेर) 2

(बेथलेहेम नगरमा, दाउद्को शहरमा) 2
(सुन सुन दिदिबहिनी, येशु आए शान्ति दिनलाइ
सुन सुन दाजुभाइ, येशु आए मुक्ति दिनलाइ) 2

(लालुपाते फुलै फुलेर, सन्सारलाई के भन्छ?) 2
(त्यो नौलो तारा आकाशमा, आ हा हा... यो चिसो हावाले के भन्छ?) 2

(बेथलेहेम नगरमा, दाउद्को शहरमा) 2
(सुन सुन दिदिबहिनी, येशु आए शान्ति दिनलाइ
सुन सुन दाजुभाइ, येशु आए मुक्ति दिनलाइ) 2

(हामी पनि गाउँ शहर छोडेर, आइपुग्यौ हजुरको घरैमा) 2
(खुशी र आनन्द मनाउदै, आ हा हा ...यो मिठो शुसन्देस सुनाउदै) 2

(बेथलेहेम नगरमा, दाउद्को शहरमा) 2
(सुन सुन दिदिबहिनी, येशु आए शान्ति दिनलाइ
सुन सुन दाजुभाइ, येशु आए मुक्ति दिनलाइ) 2
`,
  },
];

const now = Date.now();

export const SEED_SONGS: Song[] = RAW_SONGS.map((item, idx) => {
  const parsed =
    item.pendingLyrics || item.notepadMode
      ? { lyrics: item.chordsAndLyrics, chords: {} }
      : parseChordsAndLyrics(item.chordsAndLyrics);

  const artistLabel =
    item.composer ||
    item.artist ||
    (item.type === "Bhajan" ? `Bhajan ${item.number || ""}`.trim() : "");

  return {
    id: item.id,
    sn: idx + 1,
    categoryId: "christmas-songs",
    number: item.number,
    type: item.type,
    shortLabel: item.shortLabel,
    title: item.title,
    artist: artistLabel,
    composer: item.composer,
    key: item.scale || "",
    capo: "None",
    tempo: "",
    beat: item.beat || "",
    language: item.language,
    lyrics: parsed.lyrics,
    chordNotes: [
      item.scale ? `Scale: ${item.scale}` : "",
      item.beat ? `Beat: ${item.beat}` : "",
      item.composer ? `Composer: ${item.composer}` : "",
      item.language ? `Language: ${item.language}` : "",
    ]
      .filter(Boolean)
      .join(" • "),
    chords: parsed.chords,
    pendingLyrics: item.pendingLyrics,
    createdAt: now + idx,
  };
});

export function createInitialState(): SongbookState {
  return {
    version: 6,
    categories: SEED_CATEGORIES.map((c) => ({ ...c })),
    songs: SEED_SONGS.map((s) => ({ ...s, chords: { ...s.chords } })),
  };
}
