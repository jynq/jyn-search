/** Stored without diacritics, the same way the index stores terms. */
export const STOPWORDS = new Set(
  `a aby albo ale az bez bo by byc cala cale caly calym cos czy dla do gdy gdzie i ich ile im ja jak jaki jakis jest
  juz ktora ktore ktory lub ma mi mnie moj moze na nad nie niz o od oraz po pod przed przez przy sie sa ta tak
  tam te ten to tu ty u w we wiec z za ze zeby
  a an and any are as at be by can do for from how i in into is it its my of on or so some something that the this to
  with without`.split(/\s+/).filter(Boolean),
);
