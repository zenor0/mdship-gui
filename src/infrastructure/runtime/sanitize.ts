// Strip ANSI escape sequences and non-printable ASCII control chars for readable logs.
const ANSI_CSI_PATTERN = new RegExp(String.raw`(?:\x1B\[|\x9B)[0-?]*[ -/]*[@-~]`, 'g');
const ANSI_OSC_PATTERN = new RegExp(String.raw`(?:\x1B\]|\x9D)[^\x07]*(?:\x07|\x1B\\)`, 'g');
const ANSI_TWO_CHAR_PATTERN = new RegExp(String.raw`\x1B[@-_]`, 'g');
const CONTROL_CHAR_PATTERN = new RegExp(String.raw`[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F]`, 'g');

export const sanitizeTerminalOutput = (value: string): string =>
  value
    .replace(ANSI_OSC_PATTERN, '')
    .replace(ANSI_CSI_PATTERN, '')
    .replace(ANSI_TWO_CHAR_PATTERN, '')
    .replace(CONTROL_CHAR_PATTERN, '');
