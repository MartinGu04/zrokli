/**
 * Recurring comparison objects ("anchors"). A question that leans on one of these should not
 * be followed closely by another question leaning on the same one: the second Kinneret in
 * three questions stops being funny.
 */
const ANCHORS: [string, RegExp][] = [
  ["moon", /ירח/],
  ["kinneret", /כנרת/],
  ["dead-sea", /ים המלח/],
  ["eiffel", /אייפל/],
  ["azrieli", /עזריאלי/],
  ["route90", /כביש 90/],
  ["pool", /בריכ(?:ה|ות) אולימפי/],
  ["all-israel", /כל (?:תושבי ישראל|הישראלים)/],
  ["all-humans", /כל בני האדם/],
  ["football-pitch", /מגרש(?:י)? כדורגל/],
  ["elephant", /(?:^|[\s״"])פיל(?:ים)?(?=[\s,?.״"]|$)/],
  ["blue-whale", /לווייתן כחול|לווייתנים כחולים/],
  ["big-mac", /ביג.?מק/],
  ["snickers", /סניקרס/],
  ["bulb", /נור(?:ת|ות) (?:LED|להט)/],
  ["vatican", /וותיקן/],
  ["pyramid", /פירמיד/],
  ["burj", /בורג.? ח.?ליפה/],
  ["space-station", /תחנת החלל/],
  ["earth-around", /להקיף|תקיף|יקיפו/],
  ["basketball-scale", /בגודל של כדור כדורסל/],
  ["bamba", /במבה/],
];

export function anchorsOf(question: string): string[] {
  return ANCHORS.filter(([, re]) => re.test(question)).map(([k]) => k);
}
