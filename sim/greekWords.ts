import { wordFactsOf, type WordFacts } from './words';

/** What the learner simulation has to know of the Greek course's words, a line a word as words.ts writes Polish's. */
const TABLE = `
γεια σου: x - greetings
γεια σας: x - greetings
καλημέρα: x - greetings
καλησπέρα: x - greetings
καληνύχτα: x - greetings
αντίο: x - greetings
τα λέμε: x - greetings
παρακαλώ: x - -
ευχαριστώ: x - -
συγγνώμη: x - -
δεν καταλαβαίνω: x - -
μπορείτε να το ξαναπείτε;: x - -
χάρηκα: x - greetings
τι κάνεις;: x - greetings
ναι: x - -
όχι: x - -
με λένε: x - -
από πού είστε;: x question -
είμαι: v- - be
από: x - preposition
εγώ: x - pronouns
εσύ: x - pronouns
εσείς: x - pronouns
μιλάω: v- action say
διαβάζω: v- action hobbies
γράφω: v- action hobbies
ακούω: v- action hobbies
μαθαίνω: v- action hobbies
τραγουδάω: v- action hobbies
ελληνικά: pu - -
αγγλικά: pu - - +
καλά: x - -
πολύ: x - -
και: x - link
επίσης: x - -
τώρα: x - whenwords
φοιτητής: mc person -
Ελλάδα: fa place -
Αθήνα: fa place - +
Αμερική: fa place - +
Καναδάς: ma place - +
Αγγλία: fa place - +
Αυστραλία: fa place - +
οικογένεια: fg person family
μαμά: fc person family +
μπαμπάς: mc person family +
γονείς: pp person family
αδελφή: fc person family
αδελφός: mc person family
γιαγιά: fc person family
παππούς: mc person family +
κόρη: fc person family
γιος: mc person family
γυναίκα: fc person family
άντρας: mc person family
παιδί: nc person people
κορίτσι: nc person people
αγόρι: nc person people
μωρό: nc person people
θεία: fc person family
θείος: mc person family
ξάδελφος: mc person family
έχω: v-t - -
αγαπάω: v-t - -
μου: x - possessive
σου: x - possessive
του: x - possessive
της: x - possessive
μας: x - possessive
αυτός: x - pronouns
αυτή: x - pronouns
αυτό: x - -
όνομα: nc thing - +
φωτογραφία: fc thing - +
βιβλίο: nc thing - +
τηλέφωνο: nc thing - +
σπίτι: nc place rooms
σκύλος: mc thing pets
γάτα: fc thing pets +
ποιος: x - question
τι: x - question
αλλά: x - link
μαζί: x - -
πόσων χρονών είσαι;: x - -
καφετέρια: fc place town +
καφές: mu food drinks +
τσάι: nu food drinks +
νερό: nu food drinks
γάλα: nu food drinks
χυμός: mu food drinks
μπίρα: fu food drinks +
κρασί: nu food drinks
αναψυκτικό: nu food drinks
κέικ: nc food - +
μπισκότο: nc food - +
τυρόπιτα: fc food -
σουβλάκι: nc food - +
σάντουιτς: nc food - +
σαλάτα: fc food - +
παγωτό: nu food -
ζάχαρη: fu food - +
εστιατόριο: nc place -
σερβιτόρος: mc person -
μου αρέσει: x - -
τρώω: v- task eat
πίνω: v- task eat
θέλω: v-t - -
παραγγέλνω: v-t task -
πληρώνω: v- task -
λογαριασμός: mc thing -
κάρτα: fc thing - +
μετρητά: pu thing -
κατάλογος: mc thing - +
κάτι: x - -
τίποτα άλλο: x - -
πακέτο: x - - +
καλή όρεξη: x - -
με: x - preposition
χωρίς: x - preposition
θα ήθελα: x - -
μαγαζί: nc place shops
αγορά: fc place shops
σούπερ μάρκετ: nc place shops +
φούρνος: mc place shops
ψωμί: nu food foods
τυρί: nu food foods
βούτυρο: nu food foods +
αυγό: nc food foods
κρέας: nu food foods
κοτόπουλο: nu food foods
ψάρι: nu food foods
ρύζι: nu food foods +
φασόλι: nc food foods
ελιά: fc food foods
πατάτα: fc food foods +
ντομάτα: fc food foods +
αγγούρι: nc food foods
μήλο: nc food foods
πορτοκάλι: nc food foods
μπανάνα: fc food foods +
λεμόνι: nc food foods +
φρούτο: nu food foods +
λαχανικό: nc food foods
αγοράζω: v-t task buy
πουλάω: v-t task buy
ψάχνω: v- - -
χρειάζομαι: v-t - -
πόσο: x - question
κοστίζω: v- - - +
ευρώ: nc - - +
κιλό: nc - - +
σακούλα: fc thing -
μπουκάλι: nc thing - +
υπάρχει: x - -
εδώ: x - where
ένα: x - numbers
δύο: x - numbers +
τρία: x - numbers +
τέσσερα: x - numbers
πέντε: x - numbers
δέκα: x - numbers
εκατό: x - numbers
λεφτά: pu thing -
διαμέρισμα: nc place rooms
δωμάτιο: nc place rooms
κουζίνα: fc place rooms +
μπάνιο: nc place rooms
υπνοδωμάτιο: nc place rooms
σαλόνι: nc place rooms +
μπαλκόνι: nc place rooms +
τραπέζι: nc thing furniture
καρέκλα: fc thing furniture
κρεβάτι: nc thing furniture
καναπές: mc thing furniture +
ντουλάπα: fc thing furniture
συρτάρι: nc thing furniture
ψυγείο: nc thing furniture
λάμπα: fc thing furniture +
παράθυρο: nc thing furniture
πόρτα: fc thing furniture +
τοίχος: mc thing furniture
πάτωμα: nc place -
τηλεόραση: fc thing furniture +
κλειδί: nc thing -
μένω: v- - -
σε: x - preposition
κάτω από: x - where
πάνω: x - where
μέσα: x - where
εκεί: x - where
πού: x - question
καινούργιος: a quality -
παλιός: a quality -
μεγάλος: a quality size +
μικρός: a quality size +
καθαρός: a quality -
Δευτέρα: fa time weekdays
Τρίτη: fa time weekdays
Τετάρτη: fa time weekdays
Πέμπτη: fa time weekdays
Παρασκευή: fa time weekdays
Σάββατο: na time weekdays
Κυριακή: fa time weekdays
μέρα: fc time spans
εβδομάδα: fc time spans
κάθε μέρα: x - frequency
μήνας: mc time spans
χρόνος: mc time spans +
Σαββατοκύριακο: nc time spans
σήμερα: x - whenwords
αύριο: x - whenwords
χθες: x - whenwords
ήδη: x - -
πρωί: nc time dayparts
απόγευμα: nc time dayparts
βράδυ: nc time dayparts
νύχτα: fc time dayparts
πότε: x - question
κάνω: v-t action -
φτάνω: v- action coming
βγαίνω: v- action coming
φεύγω: v- action coming
δουλεύω: v- activity -
μαγειρεύω: v- activity cooking
περασμένος: a - -
μετά: x - whenwords
αυτοί: x - pronouns
εμείς: x - pronouns
πόλη: fc place town +
δρόμος: mc place town
πλατεία: fc place town +
κέντρο: nc place town +
πάρκο: nc place town +
σχολείο: nc place town +
μουσείο: nc place town +
νοσοκομείο: nc place town
τράπεζα: fc place town
ταχυδρομείο: nc place town
εκκλησία: fc place town
σταθμός: mc place town +
φαρμακείο: nc place town +
περίπτερο: nc place town
τουαλέτα: fc place town +
μετρό: nc thing vehicles +
αυτοκίνητο: nc thing vehicles +
μπορώ: v- - modal
πάω: v- action going
περπατάω: v- action going
στρίβω: v- action -
ευθεία: x - directions
δεξιά: x - directions
αριστερά: x - directions
γωνία: fc place -
μακριά: x - directions
κοντά: x - directions
δίπλα: x - directions
είσοδος: fc place inout
έξοδος: fc place inout +
ωθήσατε: x - pushpull
έλξατε: x - pushpull
δουλειά: fu activity -
δάσκαλος: mc person jobs
γιατρός: mc person jobs
μηχανικός: mc person jobs +
δικηγόρος: mc person jobs
αφεντικό: nc person jobs
συνάδελφος: mc person friends
πελάτης: mc person jobs
γραφείο: nc place -
εργοστάσιο: nc place -
εταιρεία: fc place -
υπολογιστής: mc thing -
σύσκεψη: fc activity -
εργασία: fc thing -
μέιλ: nc thing - +
κερδίζω: v- action -
βοηθάω: v- task -
περιμένω: v- action -
τελειώνω: v-t task startstop
αρχίζω: v- task startstop
πρέπει: x - -
απασχολημένος: a feeling -
ακόμα: x - -
δύσκολος: a quality opinions
εύκολος: a quality opinions
συνήθως: x - frequency
μουσική: fu thing - +
συναυλία: fc activity -
σινεμά: nc place town +
θέατρο: nc place town +
ταινία: fc thing -
βλέπω: v-t activity hobbies
παιχνίδι: nc activity -
παίζω: v- action hobbies
άθλημα: nc activity -
ποδόσφαιρο: nu activity -
μπάσκετ: nu activity - +
πισίνα: fc place -
κολυμπάω: v- activity hobbies
χορεύω: v- activity hobbies
τρέχω: v- activity hobbies
βόλτα: fc activity -
τραγούδι: nc thing -
κιθάρα: fc thing - +
πάρτι: nc activity - +
ιδέα: fc thing - +
νομίζω: v- - thinking
ξέρω: v- - -
ότι: x - link
βαρετός: a quality opinions
διασκεδαστικός: a quality opinions
ωραίος: a quality looks
ελεύθερος: a - -
φίλος: mc person friends
φίλη: fc person friends
κοπέλα: fc person friends
γείτονας: mc person friends
γειτονιά: fc place -
άνθρωπος: mc person people +
κόσμος: mu person people +
κύριος: mc person people
κυρία: fc person people
παρέα: fc - -
ευγενικός: a quality opinions
συμπαθητικός: a quality opinions +
γνωρίζω: v-t - -
τηλεφωνώ: v- task - +
μου λείπει: x - -
επισκέπτομαι: v-t activity -
καλώ: v-t task -
δίνω: v-t - giving
δείχνω: v-t - giving
μήνυμα: nc thing -
κάποιος: x - -
κανένας: x - -
δεν πειράζει: x - -
ρούχα: pp thing clothes
πουκάμισο: nc thing clothes
μπλουζάκι: nc thing clothes +
πουλόβερ: nc thing clothes +
παντελόνι: np thing clothes +
φόρεμα: nc thing clothes
φούστα: fc thing clothes
μπουφάν: nc thing clothes
παλτό: nc thing clothes
παπούτσι: nc thing clothes
καπέλο: nc thing clothes +
μέγεθος: nc thing -
χρώμα: nc thing -
μαύρος: a quality colors
άσπρος: a quality colors
κόκκινος: a quality colors
μπλε: a quality colors +
πράσινος: a quality colors
ακριβός: a quality price
φτηνός: a quality price
αγαπημένος: a - -
εκείνος: x - -
παίρνω: v-t action -
φοράω: v-t action -
δοκιμάζω: v-t task -
υπερβολικά: x - -
όμορφος: a quality looks
άσχημος: a quality looks
καιρός: mu thing weather
δελτίο καιρού: nc thing weather
ήλιος: mc thing weather
βροχή: fu thing weather
βρέχει: x - -
χιόνι: nu thing weather
χιονίζει: x - -
αέρας: mu thing weather
σύννεφο: nc thing weather
ομπρέλα: fc thing - +
κρύο: nu - temperature
ζέστη: fu - temperature
κρυώνω: v- - body
ζεσταίνομαι: v- - body
πεινάω: v- - body
διψάω: v- - body
νυστάζω: v- - body
θερμοκρασία: fu thing weather +
βαθμός: mc - -
άνοιξη: fc time seasons
καλοκαίρι: nc time seasons
φθινόπωρο: nc time seasons
χειμώνας: mc time seasons
καλός: a quality opinions
κακός: a quality opinions
τόσο: x - -
ξυπνάω: v- action routine
σηκώνομαι: v- action routine
πλένομαι: v- action routine
κάνω μπάνιο: v- action routine
ντύνομαι: v- action routine
ετοιμάζομαι: v- action routine
ξαπλώνω: v- action routine
κοιμάμαι: v- action routine
ξεκουράζομαι: v- action routine
έρχομαι: v- action coming
γυρίζω: v- action coming
καθαρίζω: v-t task -
χρειάζεται: x - -
πρωινό: nu food meals
μεσημεριανό: nu food meals
βραδινό: nu food meals
ώρα: fc time spans +
λεπτό: nc time spans
νωρίς: x - -
αργά: x - -
πρώτα: x - -
πάντα: x - frequency
συχνά: x - frequency
μερικές φορές: x - frequency
ποτέ: x - frequency
έτοιμος: a feeling states
συνταγή: fc thing -
σούπα: fc food foods +
κρεμμύδι: nc food foods
σκόρδο: nu food foods
αλάτι: nu food foods
πιπέρι: nu food foods +
ρίγανη: fu food foods +
λάδι: nu food foods
μακαρόνια: pu food foods +
καρύδι: nc food foods
γαρίδα: fc food foods
κατσαρόλα: fc thing kitchen +
τηγάνι: nc thing kitchen
μαχαίρι: nc thing kitchen
πιρούνι: nc thing kitchen
κουτάλι: nc thing kitchen
πιάτο: nc thing kitchen +
ποτήρι: nc thing kitchen
κόβω: v-t task cooking
βάζω: v-t task cooking
ανακατεύω: v-t task cooking
ψήνω: v- task cooking
ανοίγω: v-t action openclose
κλείνω: v-t action openclose
προσέχω: v- action -
καπνίζω: v- action -
νόστιμος: a quality -
καυτερός: a quality -
όρεξη: fu - -
αλλεργία: fc thing - +
τρένο: nc thing vehicles +
λεωφορείο: nc thing vehicles
ποδήλατο: nc thing vehicles
μηχανή: fc thing vehicles
αεροπλάνο: nc thing vehicles +
ταξί: nc thing vehicles +
πλοίο: nc thing vehicles
εισιτήριο: nc thing -
στάση: fc place stations +
αποβάθρα: fc place stations
αεροδρόμιο: nc place stations +
λιμάνι: nc place stations
όλη μέρα: x - frequency
ταξιδεύω: v- activity -
ανεβαίνω: v- action onoff
κατεβαίνω: v- action onoff
οδηγώ: v- action going
ξεχνάω: v-t action -
χάρτης: mc thing -
θέση: fc thing -
βοήθεια: fu thing -
για: x - preposition
μέχρι: x - preposition
γρήγορος: a quality -
αργός: a quality -
προσοχή: x - -
εκτός λειτουργίας: x - -
απαγορεύεται το κάπνισμα: x - -
διακοπές: pp activity -
ξενοδοχείο: nc place -
κράτηση: fc thing -
βαλίτσα: fc thing - +
διαβατήριο: nc thing -
θάλασσα: fc place nature
παραλία: fc place nature
νησί: nc place nature
βουνό: nc place nature
λίμνη: fc place nature
αρχαία: pp - -
θέα: fc thing -
τουρίστας: mc person - +
ξένος: mc person -
ταξίδι: nc activity -
διάσημος: a quality -
ήσυχος: a quality -
υπέροχος: a quality -
φορά: fc - -
πιο: x - compare
καλύτερος: a - compare
Κρήτη: fa place - +
Σαντορίνη: fa place - +
Θεσσαλονίκη: fa place - +
Κύπρος: fa place - +
σώμα: nc thing body
κεφάλι: nc thing body
χέρι: nc thing body
πόδι: nc thing body
δάχτυλο: nc thing body
γόνατο: nc thing body
μάτι: nc thing body
αυτί: nc thing body
στομάχι: nc thing body +
πλάτη: fc thing body
δόντι: nc thing body
λαιμός: mc thing body
πονάω: v- - -
άρρωστος: a feeling states
πυρετός: mu thing illness
γρίπη: fu thing illness
βήχας: mu thing illness
φάρμακο: nu thing - +
χάπι: nc thing - +
οδοντίατρος: mc person jobs
ραντεβού: nc thing - +
νιώθω: v- - -
χειρότερος: a - compare
περαστικά: x - -
ζώο: nc thing animals +
πουλί: nc thing animals
άλογο: nc thing animals
αγελάδα: fc thing animals
πρόβατο: nc thing animals
κατσίκα: fc thing animals
χελώνα: fc thing animals
φίδι: nc thing animals
αράχνη: fc thing animals +
κουνούπι: nc thing animals
μέλισσα: fc thing animals
ποντίκι: nc thing animals
δάσος: nc place nature
δέντρο: nc thing nature +
λουλούδι: nc thing nature
φυτό: nc thing nature +
ποτάμι: nc place nature
χωριό: nc place -
κήπος: mc place -
γη: fu thing nature +
ουρανός: mc thing nature +
άγριος: a quality -
φοβάμαι: v- - - +
μισώ: v-t - -
που: x - link
χαρούμενος: a feeling states
λυπημένος: a feeling states
θυμωμένος: a feeling states
ήρεμος: a feeling states
κουρασμένος: a feeling states
αγχωμένος: a feeling states +
ενθουσιασμένος: a feeling states +
περήφανος: a feeling states
μόνος: a - - +
ανησυχώ: v- - -
κλαίω: v- action -
γελάω: v- action -
χαμογελάω: v- action -
ελπίζω: v- - -
συναίσθημα: nc thing -
διάθεση: fc thing -
χαρά: fu thing -
πρόβλημα: nc thing - +
λυπάμαι: x - -
γιατί: x - question
επειδή: x - link
ψηλός: a quality looks
κοντός: a quality looks
νέος: a quality looks +
ηλικιωμένος: a quality looks
χοντρός: a quality looks
αδύνατος: a quality looks
μαλλιά: pu thing body
πρόσωπο: nc thing body
γένια: pc thing body
μουστάκι: nc thing body +
γυαλιά: pp thing -
έξυπνος: a quality opinions
σοβαρός: a quality opinions
ντροπαλός: a quality opinions
δυνατός: a quality - +
αστείος: a quality opinions
εργατικός: a quality opinions
μοιάζω: v- - -
εμπιστεύομαι: v- - -
χαρακτήρας: mu thing - +
ηλικία: fu thing -
λιγότερο: x - compare
μεγαλύτερος: a - compare
μικρότερος: a - compare
ιστορία: fc thing - +
πριν: x - whenwords
παλιά: x - whenwords
ενώ: x - link
τότε: x - whenwords
μόλις: x - -
ξαφνικά: x - -
στην αρχή: x - -
τελικά: x - -
δυστυχώς: x - -
ευτυχώς: x - -
χάνω: v-t action losefind
βρίσκω: v-t action losefind
λέω: v-t action say
ρωτάω: v- task say
σπάω: v-t action -
πέφτω: v- action -
γίνομαι: v- - -
τελευταίος: a - -
σχεδόν: x - -
νέα: pu thing -
κλέφτης: mc person - +
αστυνομία: fg person -
γενέθλια: pc time -
γιορτή: fc activity -
Χριστούγεννα: pa time - +
Πρωτοχρονιά: fa time -
Πάσχα: na time -
γάμος: mc activity -
δώρο: nc thing -
καλεσμένος: mc person -
γιορτάζω: v- activity -
εύχομαι: v-t - -
διασκεδάζω: v- action -
κερί: nc thing -
μπαλόνι: nc thing - +
υγεία: fu thing - +
ευτυχία: fu thing -
τύχη: fu thing -
αγάπη: fu thing -
επιτυχία: fu thing -
ειρήνη: fu thing -
συγχαρητήρια: x - -
χρόνια πολλά: x - -
καλά Χριστούγεννα: x - -
καλό Πάσχα: x - -
γεια μας: x - -
σχέδιο: nc thing -
μέλλον: nu thing -
όνειρο: nc thing -
επόμενος: a - -
ίσως: x - -
σίγουρος: a - -
αν: x - link
ονειρεύομαι: v- - -
σκέφτομαι: v- action thinking
καταλαβαίνω: v- action thinking
σκοπεύω: v- - -
αποφασίζω: v- task -
προτιμάω: v-t - -
αλλάζω: v-t task -
μετακομίζω: v- action -
παντρεύομαι: v- action -
προσπαθώ: v- task -
καταφέρνω: v-t task -
μαζεύω: v-t task -
ζωή: fc thing - +
εξωτερικό: nu - -
σύντομα: x - whenwords
μια μέρα: x - whenwords
γλώσσα: fc thing - +
στα ελληνικά: x - -
μάθημα: nc activity - +
λέξη: fc thing -
πρόταση: fc thing -
γράμμα: nc thing - +
ερώτηση: fc thing -
απάντηση: fc thing -
λάθος: nc thing -
παράδειγμα: nc thing - +
λεξικό: nc thing - +
θυμάμαι: v-t action thinking
επαναλαμβάνω: v-t task -
εξηγώ: v-t task -
μεταφράζω: v-t task -
διδάσκω: v- task -
απαντάω: v- task say
σημαίνω: v- - -
σιγά σιγά: x - -
ξανά: x - -
σωστός: a quality -
`;

/** Each course word's facts, by its entry. */
export const GREEK_WORD_FACTS: ReadonlyMap<string, WordFacts> = wordFactsOf(TABLE);
