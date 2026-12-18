import { useDefaultLayout } from "react-resizable-panels";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";

// Left pane | draggable sash | main pane. The width is remembered per id.
export default function SplitPane({ id, disabled, ...props }) {
  if (disabled) return <>{props.left}{props.children}</>;
  return <Split id={id} {...props} />;
}

function Split({ id, left, children, defaultSize, minSize, maxSize, collapsedSize, panelRef, onCollapsedChange }) {
  const layout = useDefaultLayout({ id: `tb-split-${id}`, storage: localStorage });
  return (
    <ResizablePanelGroup {...layout}>
      <ResizablePanel
        id="side"
        defaultSize={defaultSize}
        minSize={minSize}
        maxSize={maxSize}
        collapsible={collapsedSize != null}
        collapsedSize={collapsedSize}
        panelRef={panelRef}
        onResize={(size) => onCollapsedChange?.(size.inPixels <= collapsedSize + 1)}
      >
        {left}
      </ResizablePanel>
      <ResizableHandle />
      <ResizablePanel id="main">
        <div className="flex h-full min-w-0 flex-col overflow-hidden">{children}</div>
      </ResizablePanel>
    </ResizablePanelGroup>
  );
}
