type NamedFile = Pick<File, 'name'>;

export const isMarkdownFile = (file: NamedFile): boolean => /\.(md|markdown)$/i.test(file.name);

export const findMarkdownFile = <T extends NamedFile>(files: Iterable<T>): T | undefined =>
  Array.from(files).find((file) => isMarkdownFile(file));

export const getDraggedFiles = (dataTransfer: DataTransfer | null | undefined): File[] =>
  Array.from(dataTransfer?.files ?? []);

export const hasDraggedFiles = (dataTransfer: DataTransfer | null | undefined): boolean =>
  Array.from(dataTransfer?.types ?? []).includes('Files');
