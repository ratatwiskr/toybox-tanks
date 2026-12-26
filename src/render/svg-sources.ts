/// <reference types="vite/client" />

export const SVG_DIR = '/src/assets/svg/';

// Eager raw imports keep every checked-in SVG inside the hosted and single-file
// bundles; there is no runtime fetch and no external resource.
export const RAW_SVG_SOURCES = import.meta.glob<string>('/src/assets/svg/**/*.svg', {
  query: '?raw',
  import: 'default',
  eager: true,
});

export type SvgSourceMap = Readonly<Record<string, string>>;

export function defaultSvgSource(file: string): string | undefined {
  const normalized = file.replace(/^\/+/, '');
  return RAW_SVG_SOURCES[`${SVG_DIR}${normalized}`] ?? RAW_SVG_SOURCES[file];
}

/** Default SVG sources keyed by bare filename for theme validation. */
export function defaultSvgSources(): Readonly<Record<string, string>> {
  const sources: Record<string, string> = {};
  for (const [path, source] of Object.entries(RAW_SVG_SOURCES)) {
    const file = path.slice(path.lastIndexOf('/') + 1);
    if (file !== '') {
      sources[file] = source;
    }
  }
  return sources;
}
