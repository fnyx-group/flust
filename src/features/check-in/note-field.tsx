import { useTranslation } from 'react-i18next';

import { CHECK_IN_NOTE_MAX_LENGTH } from '@/domain/check-in';
import { TextField } from '@/ui/text-field';

type NoteFieldProps = { value: string; onChangeText: (text: string) => void };

// maxLength counts UTF-16 units, never more than code points, so the domain limit always holds.
export function NoteField({ value, onChangeText }: NoteFieldProps) {
  const { t } = useTranslation();
  return (
    <TextField
      tall
      multiline
      label={t('checkIn.note')}
      accessibilityLabel={t('checkIn.noteSpoken')}
      placeholder={t('checkIn.notePlaceholder')}
      value={value}
      maxLength={CHECK_IN_NOTE_MAX_LENGTH}
      onChangeText={onChangeText}
    />
  );
}
