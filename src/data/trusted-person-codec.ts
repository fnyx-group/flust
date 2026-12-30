import { isRecord, parseJson } from '@/data/json-codec';
import {
  parsePersonMessage,
  parseTrustedPerson,
  type TrustedPerson,
} from '@/domain/trusted-person';

// Null when nothing is stored. 'unreadable' when something is, that cannot be anyone: the person has
// to be told, to be able to remove it.
export type StoredPerson = TrustedPerson | 'unreadable' | null;

export function encodeTrustedPerson({ name, number, message }: TrustedPerson): string {
  return JSON.stringify({ name, number: number.written, message });
}

// What is stored may come from the backup of someone else: the number goes through the rules of the
// field again, so that no code for the phone can hide in it. Without a name and a number that can be
// read there is nobody to reach, but a message that cannot be read only gives way to flust's own.
export function decodeTrustedPerson(text: string | null): StoredPerson {
  if (text === null) return null;
  const value = parseJson(text);
  if (!isRecord(value)) return 'unreadable';
  const { name, number, message } = value;
  if (typeof name !== 'string' || typeof number !== 'string') return 'unreadable';
  const own = typeof message === 'string' ? parsePersonMessage(message) : null;
  const person = parseTrustedPerson({ name, number, message: own?.ok ? (own.value ?? '') : '' });
  return person.ok ? person.value : 'unreadable';
}
