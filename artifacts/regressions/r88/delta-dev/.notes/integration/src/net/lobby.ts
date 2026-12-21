/** The two seats, in the order the simulation lists its aircraft. */
export const SEATS = ["blue-1", "red-1"] as const;
export type Seat = (typeof SEATS)[number];

export const NAME_MAX = 20;

export function cleanName(name: string, fallback: string): string {
  const trimmed = name.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, NAME_MAX);
  return trimmed || fallback;
}

/** Keep room codes short and omit easily confused letters. */
const CODE_LETTERS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const CODE_LENGTH = 5;

export function newRoomCode(random: () => number = Math.random): string {
  let code = "";
  for (let index = 0; index < CODE_LENGTH; index += 1) code += CODE_LETTERS[Math.floor(random() * CODE_LETTERS.length)];
  return code;
}

export function isRoomCode(value: string): boolean {
  return new RegExp(`^[${CODE_LETTERS}]{${CODE_LENGTH}}$`).test(value);
}
