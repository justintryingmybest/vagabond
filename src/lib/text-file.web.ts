/**
 * Lets someone choose an itinerary file (.ics calendar, .txt, .md, .csv) and
 * reads it as text on their device. Files over the size limit are refused.
 */
const MAX_BYTES = 512 * 1024;

export const canPickTextFile = true;

export function pickTextFile(): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.ics,.txt,.md,.csv,.tsv,text/calendar,text/plain,text/markdown,text/csv';
    input.addEventListener('cancel', () => resolve(null));
    input.addEventListener('change', () => {
      const file = input.files?.[0];
      if (!file) return resolve(null);
      if (file.size > MAX_BYTES) return reject(new Error('That file is too big. Try a calendar or text file under 500 KB.'));
      file.text().then(resolve, () => reject(new Error('Couldn’t read that file.')));
    });
    input.click();
  });
}
