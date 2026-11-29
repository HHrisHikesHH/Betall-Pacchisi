// Interface text for the Hindi edition. An English edition adds a sibling file with the same keys.
export const ui = {
  storyNumber: (n: number) => `कथा ${n.toLocaleString('hi-IN-u-nu-deva')}`,
  frameLabel: 'कथामुख',
  placeholderBadge: 'नमूना — कथा नहीं',
  draftBadge: 'मसौदा',
  emptyTitle: 'अभी कोई कथा उपलब्ध नहीं है',
  emptyBody: 'कथाएँ जोड़ी जाने पर वे यहाँ दिखेंगी।',
  loading: 'पृष्ठ खुल रहा है…',
  notFoundTitle: 'यह पृष्ठ नहीं मिला',
  storyNotFoundTitle: 'यह कथा नहीं मिली',
  notFoundBody: 'हो सकता है पता गलत हो, या यह कथा अब संग्रह में न हो।',
  backToCollection: 'सभी कथाओं पर लौटें',
  sound: (on: boolean) => (on ? 'ध्वनि: चालू' : 'ध्वनि: बंद'),
  soundVolume: 'आवाज़',
  soundVolumeLevels: ['धीमी', 'मध्यम', 'ऊँची'],
  continueReading: 'पढ़ना जारी रखें',
  readingTime: (minutes: number) => `लगभग ${minutes.toLocaleString('hi-IN-u-nu-deva')} मिनट`,
  stateNew: 'नई',
  stateInProgress: 'अधूरी',
  stateFinished: 'पढ़ ली',
  startHere: 'यहीं से शुरू करें',
};

const hiNumber = (n: number) => n.toLocaleString('hi-IN-u-nu-deva');

// Sharing: the sheet, and the messages that go with a link.
export const shareUi = {
  title: 'साझा करें',
  close: 'बंद करें',
  share: 'साझा करें',
  shareStory: (title: string) => `«${title}» साझा करें`,
  shareCollection: 'पोथी साझा करें',
  native: 'फ़ोन से भेजें…',
  copy: 'लिंक कॉपी करें',
  copied: 'लिंक कॉपी हो गया',
  email: 'ईमेल',
  // at the end of a tale: pass the riddle on
  askSomeone: 'यह पहेली किसी से पूछिए',
  sendSomeone: 'यह कथा किसी को भेजिए',
  collectionText: (title: string) =>
    `${title}: विक्रम और बेताल की कथाएँ, हिंदी में, एक सचित्र पोथी की तरह।\nहर कथा के अंत में बेताल की एक पहेली। आप कितनी सुलझा पाएँगे?`,
  taleText: (collection: string, title: string, number: number, summary: string) =>
    `${collection}, कथा ${hiNumber(number)}: «${title}»\n${summary}\nकथा के अंत में बेताल एक पहेली पूछता है। आपका जवाब क्या होगा?`,
  frameText: (collection: string, title: string, summary: string) =>
    `${collection}, कथामुख: «${title}»\n${summary}\nयहीं से विक्रम और बेताल की कहानी शुरू होती है।`,
};

// The opening page: what the pothi holds.
export const coverUi = {
  insideLabel: 'इस पोथी में',
  insideCount: (frame: boolean, tales: number) =>
    `${frame ? 'कथामुख और ' : ''}${hiNumber(tales)} ${tales === 1 ? 'कथा' : 'कथाएँ'}`,
  insideMinutes: (low: number, high: number) =>
    low === high ? `हर कथा लगभग ${hiNumber(low)} मिनट` : `हर कथा ${hiNumber(low)}–${hiNumber(high)} मिनट`,
  insideRiddle: 'हर कथा के अंत में एक पहेली',
};

// Interface text for the pothi reader.
export const pothiUi = {
  open: 'पोथी खोलें',
  aiCredit: 'चित्र: AI से निर्मित',
  nextTale: (title: string) => `अगली कथा: ${title}`,
  readingRegion: 'पोथी का पाठ',
  previousLeaf: 'पिछला पन्ना',
  nextLeaf: 'अगला पन्ना',
  leafStatus: (leaf: string, total: string) => `पन्ना ${leaf}, कुल ${total}`,
  scrollShort: 'स्क्रोल',
  scrollLabel: 'स्क्रोल करके पढ़ें',
  pagesShort: 'पन्ने',
  pagesLabel: 'पन्ने पलटकर पढ़ें',
  enterFullscreen: 'पूरी स्क्रीन',
  leaveFullscreen: 'पूरी स्क्रीन से बाहर आएँ',
  close: 'पोथी बंद करें',
  rotateTitle: 'फ़ोन घुमाइए',
  rotateBody: 'फ़ोन आड़ा करने पर पोथी पूरी खुलती है।',
  readAnyway: 'ऐसे ही पढ़ें',
  pause: 'रुकिए, आप क्या कहेंगे?',
};

// Reading comfort: the "Aa" panel.
export const readingUi = {
  button: 'Aa',
  buttonLabel: 'पढ़ने की सेटिंग',
  title: 'पढ़ने की सेटिंग',
  close: 'बंद करें',
  sizeLabel: 'अक्षर का आकार',
  smaller: 'अक्षर छोटे करें',
  larger: 'अक्षर बड़े करें',
  fontLabel: 'अक्षर शैली',
  fonts: { tiro: 'पोथी', eczar: 'दमदार', kalam: 'हस्तलिखित', mukta: 'सादा' },
  leadingLabel: 'पंक्तियों की दूरी',
  leadings: { compact: 'पास', normal: 'सामान्य', airy: 'खुली' },
  themeLabel: 'पन्ना',
  themes: { paper: 'कागज़', night: 'रात' },
  sample: 'राजा विक्रम ने फिर पेड़ से शव उतारा और चुपचाप श्मशान की ओर चल पड़ा।',
};
