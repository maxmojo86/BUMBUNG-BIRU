// Normalise legacy "sif"/"shif"/"Benih" spellings in previously saved display strings
// without mutating financial amounts or invalidating saved games.
export function normalizeMalayDisplayText(text: string): string {
  return text
    .replace(/\bShif\b/g, 'Syif')
    .replace(/\bshif\b/g, 'syif')
    .replace(/\bSif\b/g, 'Syif')
    .replace(/\bsif\b/g, 'syif')
    .replace(/\bBenih Simulasi\b/g, 'Kod Simulasi')
    .replace(/\bBenih\b/g, 'Kod Simulasi')
    .replace(/Klinik Kesihatan Pekan Pauh/g, 'Klinik Kesihatan Bandar Kangar')
    .replace(/Pekan Pauh/g, 'Bandar Kangar')
    .replace(/Klinik Kesihatan Kangar(?!\w)/g, 'Klinik Kesihatan Bandar Kangar');
}
