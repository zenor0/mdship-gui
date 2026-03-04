import React, { useState, useRef, useEffect } from 'react';

interface ResizablePanelProps {
  left: React.ReactNode;
  right: React.ReactNode;
  initialLeftWidth?: number;
}

export const ResizablePanel: React.FC<ResizablePanelProps> = ({ left, right, initialLeftWidth = 280 }) => {
  const [leftWidth, setLeftWidth] = useState(initialLeftWidth);
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const startResize = (e: React.MouseEvent) => {
    setIsDragging(true);
    e.preventDefault();
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isDragging || !containerRef.current) return;
      
      const containerRect = containerRef.current.getBoundingClientRect();
      const newWidth = e.clientX - containerRect.left;
      
      // Constraints (min 200px, max 600px)
      if (newWidth > 200 && newWidth < 600) {
        setLeftWidth(newWidth);
      }
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    if (isDragging) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    } else {
      document.body.style.cursor = 'default';
      document.body.style.userSelect = 'auto';
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isDragging]);

  return (
    <div ref={containerRef} className="flex flex-1 h-full overflow-hidden relative">
      <div style={{ width: leftWidth }} className="h-full flex-shrink-0 flex flex-col min-w-0 relative">
        {left}
        
        {/* Resize Handle - Border Line */}
        <div 
            className={`
                absolute top-0 right-0 bottom-0 w-px z-10 
                ${isDragging ? 'bg-blue-500' : 'bg-zinc-200 dark:bg-zinc-800'}
            `}
        ></div>
        
        {/* Resize Handle - Hit Area */}
        <div
            className="absolute top-0 right-[-4px] bottom-0 w-3 z-20 cursor-col-resize hover:bg-blue-500/10 transition-colors"
            onMouseDown={startResize}
        ></div>
      </div>

      <div className="flex-1 h-full min-w-0 overflow-hidden bg-white dark:bg-zinc-900">
        {right}
      </div>
    </div>
  );
};