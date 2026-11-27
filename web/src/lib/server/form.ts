/** A FormData value is `string | File | null` — this narrows safely to a trimmed string. */
export function asString(value: FormDataEntryValue | null): string {
	return typeof value === 'string' ? value.trim() : '';
}
