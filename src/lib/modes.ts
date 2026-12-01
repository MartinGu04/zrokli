import type { FreeModeId } from "./storage";

export const FREE_MODE_INFO: Record<FreeModeId, { name: string; tolerance: number; pool: string; blurb: string }> = {
  free: { name: "זרוק חופשי", tolerance: 10, pool: "all", blurb: "כל עוד הניחוש בטווח פי 10 – ממשיכים." },
  hardcore: { name: "ללא רחמים", tolerance: 2, pool: "all", blurb: "טווח של פי 2 בלבד. בלי הנחות." },
  absurd: { name: "זרוק הזוי", tolerance: 10, pool: "absurd", blurb: "רק השאלות ההזויות." },
  israel: { name: "זרוק ישראלי", tolerance: 10, pool: "israel", blurb: "רק שאלות על ישראל." },
};
