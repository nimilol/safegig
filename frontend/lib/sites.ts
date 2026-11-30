// Sites that block automated access (shared by the verifier and the delivery form).
const WALLED: [RegExp, string][] = [
  [/(^|\.)(x|twitter)\.com$/i, "X (Twitter)"],
  [/(^|\.)instagram\.com$/i, "Instagram"],
  [/(^|\.)tiktok\.com$/i, "TikTok"],
  [/(^|\.)(facebook|fb)\.com$|(^|\.)fb\.watch$/i, "Facebook"],
  [/(^|\.)threads\.net$/i, "Threads"],
  [/(^|\.)linkedin\.com$/i, "LinkedIn"],
  [/(^|\.)snapchat\.com$/i, "Snapchat"],
  [/(^|\.)(youtube\.com|youtu\.be)$/i, "YouTube"],
];
export function walledSite(host: string): string | null {
  for (const [re, name] of WALLED) if (re.test(host)) return name;
  return null;
}
