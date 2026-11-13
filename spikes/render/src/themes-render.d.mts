export function parseThemeArgs(args: string[]): { themes: string[]; stillOnly: boolean };
export function buildGallery(themes: string[], fonts: Record<string, string>, hasFile: (file: string) => boolean): string;
