// Strip ANSI escape sequences and non-printable ASCII control chars for readable logs.
const ANSI_CSI_PATTERN = /(?:\u001B\[|\u009B)[0-?]*[ -/]*[@-~]/g;
const ANSI_OSC_PATTERN = /(?:\u001B\]|\u009D)[^\u0007]*(?:\u0007|\u001B\\)/g;
const ANSI_TWO_CHAR_PATTERN = /\u001B[@-_]/g;
const CONTROL_CHAR_PATTERN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g;

export const sanitizeTerminalOutput = (value: string): string =>
  value
    .replace(ANSI_OSC_PATTERN, '')
    .replace(ANSI_CSI_PATTERN, '')
    .replace(ANSI_TWO_CHAR_PATTERN, '')
    .replace(CONTROL_CHAR_PATTERN, '');
