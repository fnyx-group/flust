import { HelpView } from '@/features/help/help-view';
import { useGoBack } from '@/features/navigation/use-go-back';

export function HelpScreen() {
  return <HelpView onBack={useGoBack('/settings')} />;
}
