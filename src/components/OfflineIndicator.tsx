import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus.ts';

export function OfflineIndicator() {
  const online = useOnlineStatus();
  if (online) return null;

  return (
    <div className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/70 dark:text-amber-200">
      <div className="mx-auto flex max-w-7xl items-center justify-center gap-2">
        <WifiOff className="h-3.5 w-3.5 shrink-0" />
        <span>
          Ligação offline detetada — interface e cache local ativos. As alterações serão sincronizadas quando a rede regressar.
        </span>
      </div>
    </div>
  );
}
