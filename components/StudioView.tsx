import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { FileAsset, ProjectFile, ViewMode, ResourceItem } from '../types';
import { UploadZone } from './UploadZone';
import { Button } from './Button';
import { MOCK_PROJECT_STRUCTURE } from '../constants';
import { renderOutput } from '../services/cliService';
import { RefreshCw, GripVertical, Search, FileCode, Image as ImageIcon } from 'lucide-react';
import { DebugPanel } from './studio/DebugPanel';
import { ConfigurationPanel } from './studio/ConfigurationPanel';
import { ArtifactsPanel } from './studio/ArtifactsPanel';
import { Toolbar } from './studio/Toolbar';

interface StudioViewProps {
  onShip: () => void;
}

export const StudioView: React.FC<StudioViewProps> = () => {
  const [mainFile, setMainFile] = useState<File | null>(null);
  const [mdContent, setMdContent] = useState<string>('');
  const [assets, setAssets] = useState<FileAsset[]>([]);
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [selectedResourcePath, setSelectedResourcePath] = useState<string | null>(null);
  
  // Layout State
  const [leftPanelWidth, setLeftPanelWidth] = useState(30); // Default 30%
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  
  // Project State
  const [viewMode, setViewMode] = useState<ViewMode>('edit');
  const [projectName, setProjectName] = useState<string>('Untitled Project');
  const [isEditingName, setIsEditingName] = useState(false);
  const [isPacking, setIsPacking] = useState(false);
  const [isConverting, setIsConverting] = useState(false);
  const [isTransitioning, setIsTransitioning] = useState(false);
  const [projectFiles, setProjectFiles] = useState<ProjectFile[]>([]);
  const [selectedResultFile, setSelectedResultFile] = useState<ProjectFile | null>(null);
  
  // New Config State
  const [bibFile, setBibFile] = useState<File | null>(null);
  const [selectedProfile, setSelectedProfile] = useState<string>('standard');
  const [isDebugOpen, setIsDebugOpen] = useState(false);
  const [isConvertMenuOpen, setIsConvertMenuOpen] = useState(false);
  const [simulateSlow, setSimulateSlow] = useState(false);
  const [showLoading, setShowLoading] = useState(false);
  const bibInputRef = useRef<HTMLInputElement>(null);

  const mdPreviewRef = useRef<HTMLDivElement>(null);

  const [replacingPath, setReplacingPath] = useState<string | null>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  // Resizing Logic
  const startResizing = useCallback((mouseDownEvent: React.MouseEvent) => {
    mouseDownEvent.preventDefault();
    setIsDragging(true);
    
    const startX = mouseDownEvent.clientX;
    const startWidth = leftPanelWidth;
    const containerWidth = containerRef.current?.getBoundingClientRect().width || 0;

    const doDrag = (mouseMoveEvent: MouseEvent) => {
      if (!containerWidth) return;
      const deltaX = mouseMoveEvent.clientX - startX;
      const deltaPercent = (deltaX / containerWidth) * 100;
      const newWidth = Math.min(60, Math.max(20, startWidth + deltaPercent));
      setLeftPanelWidth(newWidth);
    };

    const stopDrag = () => {
      setIsDragging(false);
      document.removeEventListener('mousemove', doDrag);
      document.removeEventListener('mouseup', stopDrag);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    document.addEventListener('mousemove', doDrag);
    document.addEventListener('mouseup', stopDrag);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }, [leftPanelWidth]);

  // Parse markdown for resources
  useEffect(() => {
    if (!mainFile) {
      setMdContent('');
      setResources([]);
      setProjectName('Untitled Project');
      return;
    }

    // Set project name from filename
    const name = mainFile.name.replace(/\.[^/.]+$/, "");
    setProjectName(name.charAt(0).toUpperCase() + name.slice(1));

    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target?.result as string;
      setMdContent(content);
      parseResources(content);
    };
    reader.readAsText(mainFile);
  }, [mainFile]);

  const parseResources = (content: string) => {
    // Simple regex to find markdown images ![alt](path) or <img src="path">
    const mdImageRegex = /!\[.*?\]\((.*?)\)/g;
    const htmlImageRegex = /<img.*?src=["'](.*?)["']/g;
    
    const lines = content.split('\n');
    const foundResources: ResourceItem[] = [];
    const seenPaths = new Set<string>();

    lines.forEach((line, index) => {
      let match;
      
      // Reset regex state
      mdImageRegex.lastIndex = 0;
      while ((match = mdImageRegex.exec(line)) !== null) {
        const path = match[1];
        if (!seenPaths.has(path) && !path.startsWith('http')) {
          seenPaths.add(path);
          foundResources.push({
            path,
            isMissing: true, // Will be updated below
            ignored: false,
            lineIndex: index,
            matchText: match[0]
          });
        }
      }

      htmlImageRegex.lastIndex = 0;
      while ((match = htmlImageRegex.exec(line)) !== null) {
        const path = match[1];
        if (!seenPaths.has(path) && !path.startsWith('http')) {
          seenPaths.add(path);
          foundResources.push({
            path,
            isMissing: true,
            ignored: false,
            lineIndex: index,
            matchText: match[0]
          });
        }
      }
    });

    setResources(foundResources);
  };

  // Preflight: check which resources are missing
  useEffect(() => {
    setResources(prev => prev.map(res => {
      // If user manually replaced it, it's not missing
      if (res.replacementAssetId) {
        return { ...res, isMissing: false };
      }
      
      // Check if any uploaded asset matches the path (simple filename match)
      const fileName = res.path.split('/').pop() || res.path;
      const isFound = assets.some(a => a.name === fileName);
      
      return { ...res, isMissing: !isFound };
    }).sort((a, b) => {
      // Missing first
      if (a.isMissing && !b.isMissing) return -1;
      if (!a.isMissing && b.isMissing) return 1;
      return 0;
    }));
  }, [assets, mdContent]);

  const handleAssetSelect = (files: File[]) => {
    const newAssets = files.map(f => ({ 
        id: Math.random().toString(36).substr(2, 9),
        name: f.name, 
        size: f.size, 
        type: f.type, 
        file: f 
    }));
    setAssets(prev => [...prev, ...newAssets]);
  };

  const handleAssetRemove = (id: string) => {
    setAssets(prev => prev.filter(a => a.id !== id));
  };

  const handleReplaceResource = (resourcePath: string, assetId: string) => {
    setResources(prev => prev.map(r => 
      r.path === resourcePath ? { ...r, replacementAssetId: assetId, isMissing: false } : r
    ));
  };

  const handleIgnoreResource = (resourcePath: string, ignored: boolean) => {
    setResources(prev => prev.map(r => 
      r.path === resourcePath ? { ...r, ignored } : r
    ));
  };

  const triggerReplace = (path: string) => {
    setReplacingPath(path);
    if (replaceInputRef.current) {
      replaceInputRef.current.value = '';
      replaceInputRef.current.click();
    }
  };

  const handleFileReplace = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && replacingPath) {
      // Add to assets
      const newAsset = { 
        id: Math.random().toString(36).substr(2, 9),
        name: file.name, 
        size: file.size, 
        type: file.type, 
        file: file 
      };
      setAssets(prev => [...prev, newAsset]);
      
      // Link as replacement
      handleReplaceResource(replacingPath, newAsset.id);
      setReplacingPath(null);
    }
  };

  const handleSelectResource = (resource: ResourceItem) => {
    setSelectedResourcePath(resource.path);
    
    // Scroll to line in preview
    if (mdPreviewRef.current) {
      const lineElements = mdPreviewRef.current.querySelectorAll('.md-line');
      const targetLine = lineElements[resource.lineIndex] as HTMLElement;
      if (targetLine) {
        targetLine.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  };

  const handlePack = async () => {
    setIsPacking(true);
    
    // Simulate processing time (longer for "breathing" effect)
    await new Promise(r => setTimeout(r, 2500));
    await renderOutput('pdf');
    
    setProjectFiles(MOCK_PROJECT_STRUCTURE);
    setViewMode('preview');
    setIsPacking(false);
    
    // Select the first PDF by default
    const pdfFile = MOCK_PROJECT_STRUCTURE[0]?.children?.find(f => f.extension === 'pdf');
    if (pdfFile) setSelectedResultFile(pdfFile);
  };

  const handleConvert = async () => {
    setIsConverting(true);
    await new Promise(r => setTimeout(r, 1500));
    
    // Simulate adding a converted file based on profile
    const fileName = `${projectName.toLowerCase().replace(/\s+/g, '-')}-${selectedProfile}.pdf`;
    const newFile: ProjectFile = {
      id: Math.random().toString(36).substr(2, 9),
      name: fileName,
      type: 'file',
      extension: 'pdf',
      size: 1024 * 1024 * 2.5, // 2.5MB
      path: `dist/${fileName}`
    };
    
    setProjectFiles(prev => {
      const newFiles = [...prev];
      // Find dist folder or root
      const distFolder = newFiles.find(f => f.name === 'dist' && f.type === 'folder');
      if (distFolder && distFolder.children) {
        distFolder.children.push(newFile);
      } else {
        newFiles.push(newFile);
      }
      return newFiles;
    });
    
    setSelectedResultFile(newFile);
    setIsConverting(false);
  };

  const handleViewSwitch = async (targetMode: ViewMode) => {
    if (viewMode === targetMode || isPacking) return;

    // 1. Start Sink
    setIsPacking(true);
    setShowLoading(false);
    
    // Timer: If task takes > 400ms, show loading UI (blur + spinner)
    const loadingTimer = setTimeout(() => {
      setShowLoading(true);
    }, 400);

    try {
      // 2. Perform Logic (Simulate CLI)
      if (targetMode === 'preview') {
         // Wait at least 300ms for the "sink" animation to be perceivable
         const minWait = new Promise(r => setTimeout(r, 300));
         
         // Simulate work (fast or slow)
         const work = (async () => {
            if (simulateSlow) {
              await new Promise(r => setTimeout(r, 2500));
            }
            await renderOutput('pdf');
         })();
         
         await Promise.all([minWait, work]);
         
         if (projectFiles.length === 0) {
           setProjectFiles(MOCK_PROJECT_STRUCTURE);
           const pdfFile = MOCK_PROJECT_STRUCTURE[0]?.children?.find(f => f.extension === 'pdf');
           if (pdfFile) setSelectedResultFile(pdfFile);
         }
      } else {
         // Switching back to edit - FASTER SINK
         await new Promise(r => setTimeout(r, 150));
      }
    } finally {
      clearTimeout(loadingTimer);
    }

    // 3. Trigger Flip & Float simultaneously
    setViewMode(targetMode);
    setIsPacking(false);
    setShowLoading(false);
  };

  const handleReset = () => {
    setViewMode('edit');
    setMainFile(null);
    setBibFile(null);
    setAssets([]);
    setProjectFiles([]);
    setResources([]);
    setMdContent('');
    setProjectName('Untitled Project');
  };

  const handleBibSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) setBibFile(file);
  };

  return (
    <div className="h-full w-full bg-zinc-50 dark:bg-black font-sans text-zinc-900 dark:text-zinc-100 overflow-hidden flex flex-col">
      <DebugPanel 
        isDebugOpen={isDebugOpen}
        setIsDebugOpen={setIsDebugOpen}
        viewMode={viewMode}
        setViewMode={setViewMode}
        isPacking={isPacking}
        setIsPacking={setIsPacking}
        simulateSlow={simulateSlow}
        setSimulateSlow={setSimulateSlow}
        setResources={setResources}
        setMainFile={setMainFile}
      />
      
      {/* Hidden File Input for Replacements */}
      <input 
        type="file" 
        ref={replaceInputRef}
        className="hidden"
        onChange={handleFileReplace}
      />
      
      {/* Hidden File Input for Bibliography */}
      <input 
        type="file" 
        ref={bibInputRef}
        className="hidden"
        accept=".bib"
        onChange={handleBibSelect}
      />
      
      {/* Main Content Area */}
      <div className="flex-1 relative overflow-hidden flex flex-col">
        
        {/* Initial Upload State */}
        <AnimatePresence mode="wait">
          {!mainFile ? (
            <motion.div 
              key="upload"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95, filter: "blur(10px)" }}
              transition={{ duration: 0.3 }}
              className="flex-1 flex flex-col items-center justify-center p-8"
            >
              <div className="w-full max-w-md space-y-8">
                <div className="text-center space-y-2">
                  <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                    Import Project
                  </h1>
                  <p className="text-sm text-zinc-500 dark:text-zinc-400">
                    Upload your markdown entry file to begin.
                  </p>
                </div>
                
                <UploadZone 
                  mainFile={null}
                  onMainFileSelect={setMainFile}
                  assets={[]}
                  onAssetsSelect={() => {}}
                  onAssetRemove={() => {}}
                  hideAssets={true}
                />
              </div>
            </motion.div>
          ) : (
            <motion.div 
              key="workspace"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.4, delay: 0.1 }}
              className="flex-1 flex flex-col h-full"
            >
              {/* Toolbar */}
              <Toolbar 
                projectName={projectName}
                setProjectName={setProjectName}
                isEditingName={isEditingName}
                setIsEditingName={setIsEditingName}
                viewMode={viewMode}
                handleReset={handleReset}
                handleViewSwitch={handleViewSwitch}
                isPacking={isPacking}
                mainFile={mainFile}
                resources={resources}
                isConverting={isConverting}
                handleConvert={handleConvert}
                isConvertMenuOpen={isConvertMenuOpen}
                setIsConvertMenuOpen={setIsConvertMenuOpen}
              />

              {/* Split Pane Layout */}
              <div className="flex-1 overflow-hidden flex" ref={containerRef}>
                
                {/* Left Panel Container with 3D Flip & Sink Animation */}
                <div 
                  style={{ width: `${leftPanelWidth}%`, perspective: '1200px' }}
                  className="bg-zinc-50/50 dark:bg-zinc-900/50 flex flex-col min-w-[250px] relative z-20"
                >
                  {/* Content Container - Flips and Sinks */}
                  <motion.div
                    className="w-full h-full relative"
                    animate={{ 
                      scale: isPacking ? 0.85 : 1,
                      borderRadius: isPacking ? 16 : 0,
                      rotateY: viewMode === 'preview' ? 180 : 0,
                      borderWidth: isPacking ? 1 : 0,
                      borderColor: isPacking ? 'rgba(0,0,0,0.1)' : 'rgba(0,0,0,0)',
                      boxShadow: isPacking ? '0 25px 50px -12px rgba(0, 0, 0, 0.25)' : 'none',
                    }}
                    transition={{ 
                      rotateY: { duration: 0.6, ease: [0.16, 1, 0.3, 1] }, 
                      scale: { duration: 0.7, ease: [0.16, 1, 0.3, 1] },
                      borderRadius: { duration: 0.4 },
                      borderWidth: { duration: 0.4 },
                      borderColor: { duration: 0.4 },
                      boxShadow: { duration: 0.4 }
                    }}
                    style={{ transformStyle: 'preserve-3d' }}
                  >
                    {/* FRONT FACE: Edit Mode */}
                    <ConfigurationPanel 
                      mainFile={mainFile!}
                      setMainFile={setMainFile}
                      bibFile={bibFile}
                      setBibFile={setBibFile}
                      bibInputRef={bibInputRef}
                      resources={resources}
                      selectedResourcePath={selectedResourcePath}
                      handleSelectResource={handleSelectResource}
                      assets={assets}
                      handleAssetSelect={handleAssetSelect}
                      handleAssetRemove={handleAssetRemove}
                      setAssets={setAssets}
                      triggerReplace={triggerReplace}
                      handleIgnoreResource={handleIgnoreResource}
                      showLoading={showLoading}
                    />

                    {/* BACK FACE: Preview Mode (File Explorer) */}
                    <ArtifactsPanel 
                      projectFiles={projectFiles}
                      selectedResultFile={selectedResultFile}
                      setSelectedResultFile={setSelectedResultFile}
                      showLoading={showLoading}
                    />
                  </motion.div>

                  {/* Loading Overlay (Outside blurred container, so it stays sharp) */}
                  <AnimatePresence>
                    {showLoading && (
                      <motion.div 
                        initial={{ opacity: 0, scale: 0.9 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        transition={{ duration: 0.3 }}
                        className="absolute inset-0 z-50 flex items-center justify-center pointer-events-none"
                      >
                        <div className="bg-white/10 dark:bg-black/40 backdrop-blur-md rounded-2xl p-6 shadow-2xl border border-white/20 dark:border-white/10 flex flex-col items-center gap-4 min-w-[160px]">
                           <div className="relative">
                             <div className="absolute inset-0 bg-indigo-500 blur-xl opacity-20 animate-pulse" />
                             <RefreshCw className="w-8 h-8 text-indigo-500 dark:text-indigo-400 animate-spin relative z-10" />
                           </div>
                           <div className="text-center">
                             <span className="text-sm font-semibold text-zinc-900 dark:text-white block">Packing Project</span>
                             <span className="text-[10px] text-zinc-500 dark:text-zinc-400 block mt-1">Resolving assets...</span>
                           </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
                
                {/* Resize Handle */}
                <div 
                  className="w-px relative bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-400 dark:hover:bg-zinc-600 transition-colors cursor-col-resize z-10 flex items-center justify-center group"
                  onMouseDown={startResizing}
                >
                   <div className="absolute inset-y-0 -left-2 -right-2 bg-transparent z-20" />
                   <div className="absolute w-4 h-8 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 shadow-sm pointer-events-none">
                      <GripVertical className="w-3 h-3 text-zinc-400" />
                   </div>
                </div>
                
                {/* Right Panel - Static Container */}
                <div className="flex-1 bg-white dark:bg-zinc-950 flex flex-col min-w-0">
                  <div className="h-10 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between px-4 bg-zinc-50/30 dark:bg-zinc-900/30">
                    <div className="flex items-center gap-2">
                       {viewMode === 'edit' ? (
                         <>
                           <Search className="w-3.5 h-3.5 text-zinc-400" />
                           <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">Source Preview</span>
                         </>
                       ) : (
                         <>
                           <FileCode className="w-3.5 h-3.5 text-zinc-400" />
                           <span className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
                             {selectedResultFile ? selectedResultFile.name : 'Output Preview'}
                           </span>
                         </>
                       )}
                    </div>
                    {viewMode === 'edit' && selectedResourcePath && (
                      <span className="text-[10px] text-indigo-500 flex items-center gap-1 bg-indigo-50 dark:bg-indigo-900/20 px-2 py-0.5 rounded-full">
                        <ImageIcon className="w-3 h-3" />
                        Highlighting selection
                      </span>
                    )}
                  </div>
                  
                  <div className="flex-1 overflow-hidden relative">
                    {viewMode === 'edit' ? (
                      // EDIT MODE: Source Preview
                      <div 
                        ref={mdPreviewRef}
                        className="w-full h-full overflow-y-auto p-8 font-mono text-sm leading-relaxed text-zinc-800 dark:text-zinc-300 selection:bg-indigo-100 dark:selection:bg-indigo-900/30"
                      >
                        {mdContent.split('\n').map((line, i) => {
                          const isSelected = selectedResourcePath && resources.some(r => r.path === selectedResourcePath && r.lineIndex === i);
                          return (
                            <div 
                              key={i} 
                              className={`md-line px-4 py-0.5 -mx-4 rounded flex group transition-colors duration-200 ${
                                isSelected 
                                  ? 'bg-indigo-50 dark:bg-indigo-500/10 text-indigo-900 dark:text-indigo-100 ring-1 ring-indigo-200 dark:ring-indigo-500/20' 
                                  : 'hover:bg-zinc-50 dark:hover:bg-zinc-900'
                              }`}
                            >
                              <span className="w-8 shrink-0 text-zinc-300 dark:text-zinc-700 select-none text-right pr-4 text-xs pt-0.5 font-mono opacity-50">
                                {i + 1}
                              </span>
                              <span className="whitespace-pre-wrap break-words flex-1">{line || ' '}</span>
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      // PREVIEW MODE: Result Preview
                      <div className="w-full h-full flex flex-col items-center justify-center text-zinc-400 bg-zinc-50/50 dark:bg-zinc-950">
                        {selectedResultFile?.extension === 'pdf' ? (
                           <div className="text-center space-y-4">
                              <div className="w-20 h-24 border border-zinc-700 rounded bg-zinc-800 mx-auto flex items-center justify-center shadow-2xl">
                                  <span className="font-bold text-xs text-zinc-500">PDF</span>
                              </div>
                              <div>
                                  <p className="text-sm font-medium text-zinc-900 dark:text-zinc-200">{selectedResultFile.name}</p>
                                  <p className="text-xs text-zinc-500 mt-1">Ready for download</p>
                              </div>
                              <Button variant="outline" size="sm" className="border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300">
                                Download PDF
                              </Button>
                           </div>
                        ) : (
                           <div className="text-center text-zinc-600">
                              <FileCode className="w-12 h-12 mx-auto mb-4 opacity-20" />
                              <p className="text-sm">Select a file to preview</p>
                           </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};

