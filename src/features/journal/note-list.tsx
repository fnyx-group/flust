import { Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { groupNotes, type NoteGroupKey, type NoteSummary } from '@/domain/journal';
import { dateOfDay, localDayNumber, type Weekday } from '@/domain/local-time';
import { useClock } from '@/features/clock/clock-context';
import {
  noteGroupTitle,
  noteListDay,
  noteListExcerpt,
  noteRowLabel,
} from '@/features/journal/labels';
import { deviceOffsetAt } from '@/features/shared/device-time';
import { Pressable } from '@/ui/pressable';
import { SectionList } from '@/ui/scroll-view';
import { SectionLabel } from '@/ui/section-label';
import { maxFontScale, pressedOpacity, sizes, spacing, typography } from '@/ui/theme';
import { makeStyles } from '@/ui/theme-context';
import { useLargeText } from '@/ui/use-large-text';
import { useTextScale } from '@/ui/use-text-scale';

type NoteListProps = {
  notes: readonly NoteSummary[];
  firstWeekday: Weekday;
  onOpen: (note: NoteSummary) => void;
};

type Section = {
  key: string;
  title: string;
  data: readonly NoteSummary[];
};

function sectionKey(key: NoteGroupKey): string {
  return key.kind === 'month' ? `${key.year}-${key.month}` : key.kind;
}

// Groups are relative to today, read from the clock, so they move at local midnight.
export function NoteList({ notes, firstWeekday, onOpen }: NoteListProps) {
  const styles = useStyles();
  const { t, i18n } = useTranslation();
  const today = useClock((now) => localDayNumber(now, deviceOffsetAt));
  const currentYear = dateOfDay(today).year;
  const sections: Section[] = groupNotes(notes, today, firstWeekday).map((group) => ({
    key: sectionKey(group.key),
    title: noteGroupTitle(t, i18n.language, group.key, currentYear),
    data: group.notes,
  }));

  return (
    <SectionList<NoteSummary, Section>
      style={styles.list}
      sections={sections}
      keyExtractor={(note) => String(note.id)}
      stickySectionHeadersEnabled={false}
      renderSectionHeader={({ section }) => (
        <View style={styles.header}>
          <SectionLabel>{section.title}</SectionLabel>
        </View>
      )}
      ItemSeparatorComponent={Separator}
      renderItem={({ item }) => <NoteRow note={item} onOpen={onOpen} />}
    />
  );
}

// A title fits one line at the usual text sizes. With large text, one line would hold a word or
// two, so the title gets up to three. The excerpt keeps its three lines: the note opens in full.
const TITLE_LINES = 1;
const TITLE_LINES_LARGE_TEXT = 3;

type NoteRowProps = { note: NoteSummary; onOpen: (note: NoteSummary) => void };

// The date is beside the text, and goes over it with large text, which needs the whole width.
function NoteRow({ note, onOpen }: NoteRowProps) {
  const styles = useStyles();
  const { i18n } = useTranslation();
  const largeText = useLargeText();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={noteRowLabel(i18n.language, note)}
      onPress={() => onOpen(note)}
      style={({ pressed }) => [styles.row, largeText && styles.stacked, pressed && styles.pressed]}
    >
      <NoteDate day={note.day} beside={!largeText} />
      <View style={!largeText && styles.content}>
        {note.title !== null && (
          <Text
            numberOfLines={largeText ? TITLE_LINES_LARGE_TEXT : TITLE_LINES}
            style={styles.title}
          >
            {note.title}
          </Text>
        )}
        <Text numberOfLines={3} style={[styles.excerpt, note.title === null && styles.untitled]}>
          {noteListExcerpt(note.excerpt)}
        </Text>
      </View>
    </Pressable>
  );
}

// Hidden from screen readers with the rest of the row, whose label says the date in words.
function NoteDate({ day, beside }: { day: number; beside: boolean }) {
  const styles = useStyles();
  const { i18n } = useTranslation();
  const scale = useTextScale();
  const date = noteListDay(i18n.language, day);
  return (
    <View style={beside ? { width: sizes.entryDate * scale } : styles.dateOver}>
      <Text
        maxFontSizeMultiplier={maxFontScale.entryDay}
        style={[styles.day, beside && styles.centered]}
      >
        {date.day}
      </Text>
      <Text style={[styles.month, beside && styles.centered]}>{date.month}</Text>
    </View>
  );
}

function Separator() {
  return <View style={useStyles().separator} />;
}

const useStyles = makeStyles(({ colors }) => ({
  list: {
    flex: 1,
  },
  header: {
    paddingTop: spacing.xl,
  },
  row: {
    minHeight: sizes.entry,
    flexDirection: 'row',
    gap: spacing.l,
    paddingVertical: spacing.entryVertical,
  },
  stacked: {
    flexDirection: 'column',
    gap: spacing.s,
  },
  separator: {
    height: 1,
    backgroundColor: colors.separator,
  },
  pressed: {
    opacity: pressedOpacity,
  },
  dateOver: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.m,
  },
  day: {
    ...typography.entryDay,
    color: colors.text,
  },
  centered: {
    textAlign: 'center',
  },
  month: {
    ...typography.caption,
    color: colors.textSecondary,
  },
  content: {
    flex: 1,
  },
  title: {
    ...typography.cardTitle,
    paddingBottom: spacing.xs,
    color: colors.text,
  },
  excerpt: {
    ...typography.paragraphSmall,
    color: colors.textSecondary,
  },
  // Nothing above it names the note.
  untitled: {
    color: colors.text,
  },
}));
