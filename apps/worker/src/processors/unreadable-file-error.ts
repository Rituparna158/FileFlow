/** The file's content is damaged, so trying again will not help. Its message is shown to the user. */
export class UnreadableFileError extends Error {
  override readonly name = 'UnreadableFileError';
}
