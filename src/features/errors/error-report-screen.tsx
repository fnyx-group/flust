import { ErrorReportView } from '@/features/errors/error-report-view';
import { useLock } from '@/features/lock/lock-context';
import { useGoBack } from '@/features/navigation/use-go-back';

export function ErrorReportScreen() {
  const goBack = useGoBack('/about');
  const { withSystemScreen } = useLock();
  return <ErrorReportView onBack={goBack} systemScreen={withSystemScreen} />;
}
