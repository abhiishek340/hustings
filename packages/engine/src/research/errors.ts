export type ResearchErrorKind =
  | 'invalid-url'
  /** Refused by policy: private address, port, credentials or host allowlist. */
  | 'blocked'
  | 'dns'
  | 'network'
  | 'http-status'
  | 'timeout'
  | 'cancelled'
  | 'too-large'
  | 'unsupported-type'
  | 'parse'
  /** Retrieved, but there was no text in it. */
  | 'empty';

export class ResearchError extends Error {
  readonly kind: ResearchErrorKind;
  readonly status: number | null;
  constructor(kind: ResearchErrorKind, message: string, status: number | null = null) {
    super(message);
    this.name = 'ResearchError';
    this.kind = kind;
    this.status = status;
  }
}
