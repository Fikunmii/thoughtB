import { Button } from "@/components/ui/button";

/**
 * Plain, honest state for a screen with nothing to show: "no data yet" or "couldn't load".
 * Never stand in sample data for real data (see LAWS/TRUST.md).
 */
export default function DataState({ title, children, onRetry }) {
  return (
    <div className="flex h-full min-h-[50vh] flex-col items-center justify-center gap-3 p-8 text-center">
      <div className="font-editorial text-xl italic text-primary">{title}</div>
      {children && <p className="max-w-sm text-sm text-muted-foreground">{children}</p>}
      {onRetry && (
        <Button type="button" variant="outline" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}
