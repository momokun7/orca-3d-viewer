/** A loader failed on a file its check let through: the file is malformed in a way the check does not read. */
export class UnreadableModelError extends Error {
  readonly format: string
  readonly failure: unknown
  constructor(format: string, reason: string, failure: unknown) {
    super(reason)
    this.name = 'UnreadableModelError'
    this.format = format
    this.failure = failure
  }
}
