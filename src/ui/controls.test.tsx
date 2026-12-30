import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import {
  Dimensions,
  Platform,
  StyleSheet,
  TextInput,
  type TextInputInstance,
  type ViewStyle,
} from 'react-native';
import { createRef } from 'react';

import { BackHeader } from '@/ui/back-header';
import { Button } from '@/ui/button';
import { ChipList } from '@/ui/chip-list';
import { ChoiceField } from '@/ui/choice';
import { HintCard } from '@/ui/hint-card';
import { IconButton } from '@/ui/icon-button';
import { CheckIcon, CloseIcon, FilterIcon, WarningIcon } from '@/ui/icons';
import { RadioGroup } from '@/ui/radio-group';
import { SegmentedControl } from '@/ui/segmented-control';
import { Stepper } from '@/ui/stepper';
import { SwitchRow } from '@/ui/switch-row';
import { TagButton } from '@/ui/tag';
import { TextField } from '@/ui/text-field';
import { disabledOpacity, sizes, spacing } from '@/ui/theme';
import { ThemeProvider, useTheme } from '@/ui/theme-context';

const nothing = () => undefined;

const initial = { window: Dimensions.get('window'), screen: Dimensions.get('screen') };
function textScale(fontScale: number) {
  const window = { width: 360, height: 640, scale: 2, fontScale };
  Dimensions.set({ window, screen: window });
}
let colors: ReturnType<typeof useTheme>['colors'];
beforeEach(async () => {
  textScale(1);
  colors = (await renderHook(useTheme)).result.current.colors;
});
afterEach(() => {
  jest.restoreAllMocks();
  Dimensions.set(initial);
});

type Styled = { props: { style?: unknown; hitSlop?: unknown } };
const styleOf = (element: Styled): ViewStyle =>
  StyleSheet.flatten(element.props.style as ViewStyle | undefined) ?? {};
const parentOf = (element: { parent: unknown }) => element.parent as Styled;
const drawings = () => JSON.stringify(screen.toJSON()).split('"RNSVGSvgView').length - 1;

describe('Button', () => {
  it('is read by its label alone, with an icon too', async () => {
    await render(<Button label="Enregistrer" icon={CheckIcon} onPress={nothing} />);
    expect(screen.getByRole('button')).toHaveAccessibleName('Enregistrer');
    expect(drawings()).toBe(1);
  });

  it('gives the room of its icon to the label with large text', async () => {
    textScale(2);
    await render(<Button label="Enregistrer" icon={CheckIcon} onPress={nothing} />);
    expect(drawings()).toBe(0);
  });

  it.each(['primary', 'secondary', 'danger'] as const)(
    'can grow past its height as %s',
    async (variant) => {
      await render(<Button variant={variant} label="Continuer" onPress={nothing} />);
      const style = styleOf(screen.getByRole('button'));
      expect(style.minHeight).toBe(56);
      expect(style.height).toBeUndefined();
    },
  );

  it.each(['plain', 'destructive', 'compact'] as const)(
    'keeps a touch target of 44 points as %s',
    async (variant) => {
      await render(<Button variant={variant} label="Annuler" onPress={nothing} />);
      expect(styleOf(screen.getByRole('button')).minHeight).toBeGreaterThanOrEqual(44);
    },
  );

  it('is dimmed, announced as disabled and out of reach when disabled', async () => {
    const onPress = jest.fn();
    await render(<Button label="Enregistrer" icon={CheckIcon} disabled onPress={onPress} />);
    const button = screen.getByRole('button');
    expect(button).toBeDisabled();
    expect(styleOf(button).opacity).toBe(disabledOpacity);
    await fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it('is dimmed less on the violet, where it would be lost', async () => {
    await render(
      <ThemeProvider name="violet">
        <Button variant="plain" label="Entrer le code" disabled onPress={nothing} />
      </ThemeProvider>,
    );
    expect(styleOf(screen.getByRole('button')).opacity).toBeGreaterThan(disabledOpacity);
  });
});

describe('the touch target of a small button', () => {
  // A hit slop would not count: a scroll refuses the touches outside its bounds.
  it.each(['start', 'end', 'main', 'bare'] as const)(
    'is 48 points for an icon, in the button itself: %s',
    async (variant) => {
      await render(
        <IconButton
          variant={variant}
          accessibilityLabel="Fermer"
          icon={CloseIcon}
          onPress={nothing}
        />,
      );
      const button = screen.getByRole('button', { name: 'Fermer' });
      expect(styleOf(button)).toMatchObject({ width: 48, height: 48 });
      expect(button.props.hitSlop).toBeUndefined();
    },
  );

  it('is 48 points for a tag', async () => {
    await render(
      <TagButton
        icon={FilterIcon}
        label="Filtre inactif"
        accessibilityHint="Ouvre le filtre"
        onPress={nothing}
      />,
    );
    const button = screen.getByRole('button', { name: 'Filtre inactif' });
    const tag = styleOf(parentOf(screen.getByText('Filtre inactif')));
    expect(Number(tag.minHeight) + 2 * (button.props.hitSlop as number)).toBe(48);
  });
});

describe('what is chosen', () => {
  const items = [
    { key: 'stress', label: 'Le stress', selected: true },
    { key: 'boredom', label: "L'ennui", selected: false },
  ];

  it('shows a check on a chip, not only a color', async () => {
    await render(<ChipList items={items} onToggle={nothing} />);
    expect(screen.getByRole('checkbox', { name: 'Le stress' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: "L'ennui" })).not.toBeChecked();
    expect(drawings()).toBe(1);
  });

  const options = [
    { key: 'dark', label: 'Sombre' },
    { key: 'light', label: 'Clair' },
  ] as const;

  it('shows a check on a choice of a list', async () => {
    const onSelect = jest.fn();
    await render(
      <RadioGroup
        accessibilityLabel="Apparence"
        options={options}
        selected="dark"
        onSelect={onSelect}
      />,
    );
    expect(screen.getByRole('radio', { name: 'Sombre' })).toBeChecked();
    expect(drawings()).toBe(1);
    await fireEvent.press(screen.getByRole('radio', { name: 'Clair' }));
    expect(onSelect).toHaveBeenCalledWith('light');
  });

  it('shows an outline on a segment', async () => {
    await render(
      <SegmentedControl
        accessibilityLabel="Quand"
        options={options}
        selected="dark"
        onSelect={nothing}
      />,
    );
    const outline = (name: string) => styleOf(screen.getByRole('radio', { name })).borderColor;
    expect(outline('Sombre')).toBe(colors.outline);
    expect(outline('Clair')).toBe('transparent');
  });

  it('moves the knob of a switch', async () => {
    const row = (value: boolean) => <SwitchRow title="Filtre" value={value} onChange={nothing} />;
    const shift = `"marginLeft":${sizes.switchWidth - sizes.switchHeight}`;
    await render(row(true));
    expect(screen.getByRole('switch', { name: 'Filtre' })).toBeChecked();
    expect(JSON.stringify(screen.toJSON())).toContain(shift);
    await screen.rerender(row(false));
    expect(screen.getByRole('switch', { name: 'Filtre' })).not.toBeChecked();
    expect(JSON.stringify(screen.toJSON())).not.toContain(shift);
  });
});

describe('a field', () => {
  const box = (label: string) => {
    const { borderWidth, borderColor, margin } = styleOf(parentOf(screen.getByLabelText(label)));
    return { borderWidth: Number(borderWidth), borderColor, margin: Number(margin) };
  };

  it('gets a wider outline of another color with the focus, and nothing moves', async () => {
    await render(<TextField label="Note" accessibilityLabel="Note du jour" />);
    const input = screen.getByLabelText('Note du jour');
    const idle = box('Note du jour');
    expect(idle.borderColor).toBe(colors.outline);
    await fireEvent(input, 'focus', { nativeEvent: {} });
    const focused = box('Note du jour');
    expect(focused.borderColor).toBe(colors.accentText);
    expect(focused.borderWidth).toBeGreaterThan(idle.borderWidth);
    expect(focused.borderWidth + focused.margin).toBeCloseTo(idle.borderWidth + idle.margin);
    await fireEvent(input, 'blur', { nativeEvent: {} });
    expect(box('Note du jour').borderColor).toBe(colors.outline);
  });

  it('is at least 55 points high and grows with its text', async () => {
    await render(<TextField accessibilityLabel="Note du jour" />);
    const { minHeight, height } = styleOf(screen.getByLabelText('Note du jour'));
    const { borderWidth, margin } = box('Note du jour');
    expect(Number(minHeight) + 2 * (borderWidth + margin)).toBeCloseTo(sizes.field);
    expect(height).toBeUndefined();
  });

  it('is read once: the label over it is for the eyes only', async () => {
    await render(<TextField label="Note" accessibilityLabel="Note du jour" />);
    expect(screen.queryByText('Note')).toBeNull();
    expect(screen.getByText('Note', { includeHiddenElements: true })).toBeTruthy();
  });

  // Every input shares this function in tests, so the calls of the tests before are cleared.
  const spyOnFocus = () =>
    jest.spyOn(TextInput.prototype as { focus: () => void }, 'focus').mockClear();

  // The mark of a choice, beside its input.
  const beside = (label: string) => {
    const input = screen.getByLabelText(label);
    const part = input.parent?.children.find((child) => child !== input);
    if (part === undefined || typeof part === 'string') throw new Error('Nothing beside the input');
    return part;
  };

  it('opens the keyboard with a tap on the mark of a choice, which screen readers skip', async () => {
    const focus = spyOnFocus();
    await render(
      <ChoiceField
        label="Le mien"
        value=""
        maxLength={80}
        checked={false}
        onChangeText={nothing}
      />,
    );
    expect(beside('Le mien')).not.toBeVisible();
    await fireEvent.press(beside('Le mien'));
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it('gives its input to the ref it gets', async () => {
    const ref = createRef<TextInputInstance>();
    await render(<TextField ref={ref} accessibilityLabel="Le mien" />);
    const focus = spyOnFocus();
    ref.current?.focus();
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it('inside a list of choices centers one line on iOS, and keeps its padding on Android', async () => {
    const paddingOn = async (os: typeof Platform.OS) => {
      jest.replaceProperty(Platform, 'OS', os);
      const field = (
        <ChoiceField label="Le mien" value="" maxLength={80} checked onChangeText={nothing} />
      );
      await render(field);
      return styleOf(screen.getByLabelText('Le mien')).paddingVertical;
    };
    expect(await paddingOn('ios')).toBe(18);
    expect(await paddingOn('android')).toBe(spacing.rowVertical);
  });

  it('inside a list of choices says whether it is the one chosen, and shows its focus', async () => {
    await render(
      <ChoiceField label="Le mien" value="" maxLength={80} checked onChangeText={nothing} />,
    );
    const input = screen.getByLabelText('Le mien');
    expect(input).toBeSelected();
    await act(async () => {
      await fireEvent(input, 'focus', { nativeEvent: {} });
    });
    expect(box('Le mien').borderColor).toBe(colors.accentText);
  });
});

it.each(['caution', 'danger'] as const)('a %s card is read as its text', async (tone) => {
  await render(
    <HintCard tone={tone} icon={WarningIcon}>
      Aucune copie ailleurs.
    </HintCard>,
  );
  expect(screen.getByText('Aucune copie ailleurs.')).toBeOnTheScreen();
});

describe('Stepper', () => {
  it('has its value over its two buttons, which share a line', async () => {
    await render(
      <Stepper
        label="Heure"
        value="21 h"
        decrementLabel="Heure précédente"
        incrementLabel="Heure suivante"
        canDecrement
        canIncrement
        onDecrement={nothing}
        onIncrement={nothing}
      />,
    );
    const hidden = { includeHiddenElements: true };
    const [minus, plus] = screen.getAllByRole('button', hidden);
    expect(minus?.parent).toBe(plus?.parent);
    expect(minus?.parent?.children).toHaveLength(2);
    expect(screen.getByText('21 h')).toBeOnTheScreen();
    expect(screen.getByRole('adjustable', { name: 'Heure' })).toHaveAccessibilityValue({
      text: '21 h',
    });
  });
});

describe('BackHeader', () => {
  it('leaves less room under its title for the line of text that goes with it', async () => {
    const under = async (intro: boolean) => {
      await render(<BackHeader backLabel="Back" title="Licences" intro={intro} onBack={nothing} />);
      const header = screen.getByRole('header', { name: 'Licences' }).parent;
      return Number(header === null ? undefined : styleOf(header).marginBottom);
    };
    expect(await under(true)).toBe(spacing.s);
    expect(await under(false)).toBe(spacing.xl);
  });
});
