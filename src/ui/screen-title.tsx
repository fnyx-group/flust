import { Title } from '@/ui/title';

type ScreenTitleProps = {
  children: string;
  // The width that a control takes on the same line, its gap included.
  beside?: number;
};

export function ScreenTitle({ children, beside }: ScreenTitleProps) {
  return (
    <Title type="screenTitle" beside={beside}>
      {children}
    </Title>
  );
}
