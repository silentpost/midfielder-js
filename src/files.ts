/** The largest file Midfielder stores. */
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
/** The most files one submission may have. */
export const MAX_FILES = 10;

/** The files among `data`, without the empty ones of inputs left empty. */
export function filesIn(data: FormData): [string, File][] {
  return Array.from(data.entries()).filter(
    (entry): entry is [string, File] => typeof entry[1] !== 'string' && entry[1].name !== '',
  );
}

/**
 * Checks files against Midfielder's limits, so a sender doesn't wait for
 * an upload that will be refused. Returns a message for each field with a
 * problem, in the words the server uses.
 */
export function checkFiles(files: [string, File][]): Record<string, string> {
  const errors: Record<string, string> = {};

  for (const [field, file] of files) {
    if (file.size > MAX_FILE_BYTES)
      errors[field] ??= `${file.name} is ${megabytes(file.size)}; files can be up to 10 MB each`;
  }

  const tooMany = files[MAX_FILES];
  if (tooMany)
    errors[tooMany[0]] = `${files.length} files were attached; a form can take up to ${MAX_FILES}`;

  return errors;
}

// Rounded up, so a file just over the limit doesn't read as "10 MB".
const megabytes = (bytes: number) => `${Math.ceil((bytes / 1024 / 1024) * 10) / 10} MB`;
