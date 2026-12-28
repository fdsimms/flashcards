import { plainSentences as m } from '../contrastBuild';
import type { SortMeanings } from '../contrastSort';

/** The meanings Greek's Which word fits sets are sorted by (src/tools/contrastSort.ts says how to write one). Hand-written; a Greek speaker's check is worth more than the tests. */
export const GREEK_SORTS: SortMeanings = {
  'el-see': m([
    ['Ο παππούς δεν _ καλά.', 0, "Grandpa doesn't see well.", 'βλέπει'],
    ['Το βράδυ _ σειρές.', 0, 'In the evening we watch series.', 'βλέπουμε'],
    ['Από το μπαλκόνι _ το βουνό.', 0, 'From the balcony you can see the mountain.', 'βλέπεις'],
    ['Χθες _ τη Μαρία στον δρόμο.', 0, 'I saw Maria on the street yesterday.', 'είδα'],
    ['_ με όταν σου μιλάω!', 1, "Look at me when I'm talking to you!", 'Κοίτα'],
    ['Η γάτα _ το πουλί.', 1, 'The cat is staring at the bird.', 'κοιτάζει'],
    ['_ αυτή τη φωτογραφία.', 1, 'Look at this photo.', 'Κοίτα'],
    ['Όλοι μας _.', 1, 'Everyone is looking at us.', 'κοιτάζουν'],
  ]),
  'el-aspect': m([
    ['Θα _ κάθε εβδομάδα.', 0, "I'll write every week.", 'γράφω'],
    ['Θέλω να _ ελληνικά κάθε μέρα.', 0, 'I want to speak Greek every day.', 'μιλάω'],
    ['Μου αρέσει να _.', 0, 'I like to cook.', 'μαγειρεύω'],
    ['Θα _ όλη μέρα.', 0, "I'll be working all day.", 'δουλεύω'],
    ['Θα _ το γράμμα απόψε.', 1, "I'll write the letter tonight.", 'γράψω'],
    ['Θέλω να _ ένα αυτοκίνητο.', 1, 'I want to buy a car.', 'αγοράσω'],
    ['Πρέπει να _ την πόρτα.', 1, 'You have to close the door.', 'κλείσεις'],
    ['Θα σε _ στις πέντε.', 1, "I'll see you at five.", 'δω'],
  ]),
};
