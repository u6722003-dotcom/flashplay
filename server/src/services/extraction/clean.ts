// Turns raw extracted text into clean plain text:
// - removes invisible control characters (keeps line breaks and tabs)
// - joins words split by a hyphen at the end of a line ("informa-\ntion" -> "information")
// - collapses runs of spaces and more than one empty line
export function cleanText(raw: string): string {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F­﻿]/g, "")
    .replace(/(\p{L})-\n(\p{Ll})/gu, "$1$2")
    .replace(/[ \t ]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
