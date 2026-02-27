import React, { useState } from 'react';
import { DesktopSettings, ThemeOption, LanguageOption } from '../types';
import { Button } from './Button';
import { X, Monitor, HardDrive, Cpu, Palette, Globe, FolderOpen, RefreshCcw, Info, Github, ExternalLink, Trash2, RotateCcw, Sun, Moon, Laptop, Terminal } from 'lucide-react';
import { DEFAULT_DESKTOP_SETTINGS } from '../constants';
import { isTauri, runMdshipJsonCommand } from '../services/mdshipTauri';
import { useDialog } from './DialogProvider';

interface SettingsPanelProps {
  isOpen: boolean;
  onClose: () => void;
  settings: DesktopSettings;
  onSave: (s: DesktopSettings) => void;
}

type SettingsTab = 'general' | 'storage' | 'runtime' | 'cli' | 'about';

interface MdshipCheckDependency {
  name: string;
  foundPath?: string;
  status: string;
}

interface MdshipCheckResponse {
  success?: boolean;
  dependencies?: MdshipCheckDependency[];
}

export const SettingsPanel: React.FC<SettingsPanelProps> = ({
  isOpen,
  onClose,
  settings,
  onSave
}) => {
  const { showAlert, showConfirm } = useDialog();
  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [localSettings, setLocalSettings] = useState<DesktopSettings>(settings);
  const [isScanning, setIsScanning] = useState<string | null>(null); 
  const [isScanningAll, setIsScanningAll] = useState(false);
  const [isClearingCache, setIsClearingCache] = useState(false);

  if (!isOpen) return null;

  const handleChange = (key: keyof DesktopSettings, value: any) => {
    setLocalSettings(prev => ({ ...prev, [key]: value }));
  };

  const handleSave = () => {
    onSave(localSettings);
    onClose();
  };

  const handleRestoreDefaults = async () => {
    const confirmed = await showConfirm({
      title: 'Restore default settings?',
      message: 'This will reset all local configuration and cannot be undone.',
      confirmText: 'Restore',
      cancelText: 'Keep Current',
    });
    if (confirmed) {
      setLocalSettings(DEFAULT_DESKTOP_SETTINGS);
    }
  };

  const applyDependencyPaths = (dependencies: MdshipCheckDependency[]) => {
    setLocalSettings((previous) => {
      const next = { ...previous };
      for (const dependency of dependencies) {
        if (dependency.status !== 'ok' || !dependency.foundPath) continue;
        switch (dependency.name) {
          case 'pandoc':
            next.pandocPath = dependency.foundPath;
            break;
          case 'mmdc':
            next.mermaidPath = dependency.foundPath;
            break;
          case 'typst':
            next.typstPath = dependency.foundPath;
            break;
          default:
            break;
        }
      }
      return next;
    });
  };

  const runCheck = async (): Promise<MdshipCheckResponse | null> => {
    if (!isTauri()) {
      await showAlert({
        title: 'Runtime unavailable',
        message: 'Web mode cannot call the mdship binary. Please run with `pnpm tauri:dev`.',
      });
      return null;
    }

    const { output, data } = await runMdshipJsonCommand<MdshipCheckResponse>({
      mdshipPath: localSettings.mdshipPath,
      args: ['check', '--format', 'json'],
    });

    if (output.binaryPath) {
      setLocalSettings((previous) => ({ ...previous, mdshipPath: output.binaryPath }));
    }

    if (!output.ok) {
      throw new Error(output.stderr || output.stdout || 'mdship check failed');
    }

    return data;
  };

  const handleScanPath = async (key: keyof DesktopSettings) => {
    setIsScanning(key as string);
    try {
      const report = await runCheck();
      if (!report?.dependencies) return;

      const dependencyMap = new Map(report.dependencies.map((item) => [item.name, item]));
      const dependencyName =
        key === 'pandocPath'
          ? 'pandoc'
          : key === 'mermaidPath'
            ? 'mmdc'
            : key === 'typstPath'
              ? 'typst'
              : null;
      if (!dependencyName) return;

      const dependency = dependencyMap.get(dependencyName);
      if (dependency?.status === 'ok' && dependency.foundPath) {
        setLocalSettings((previous) => ({ ...previous, [key]: dependency.foundPath }));
      } else {
        await showAlert({
          title: 'Dependency not found',
          message: `${dependencyName} was not found from mdship check.`,
        });
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'scan failed';
      await showAlert({
        title: 'Scan failed',
        message,
      });
    } finally {
      setIsScanning(null);
    }
  };

  const handleScanAll = async () => {
    setIsScanningAll(true);
    try {
      const report = await runCheck();
      if (!report?.dependencies) return;
      applyDependencyPaths(report.dependencies);
      await showAlert({
        title: report.success ? 'Scan complete' : 'Scan complete with issues',
        message: report.success ? 'Runtime dependencies verified.' : 'Some dependencies are missing.',
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'scan failed';
      await showAlert({
        title: 'Scan failed',
        message,
      });
    } finally {
      setIsScanningAll(false);
    }
  };

  const handleClearCache = () => {
      setIsClearingCache(true);
      setTimeout(() => {
          setIsClearingCache(false);
          setLocalSettings(prev => ({ ...prev, maxCacheSizeMB: 0 }));
      }, 1000);
  };

  const TabButton = ({ id, icon: Icon, label }: { id: SettingsTab, icon: any, label: string }) => (
    <button
      onClick={() => setActiveTab(id)}
      className={`
        w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-all
        ${activeTab === id 
          ? 'bg-zinc-900 text-zinc-50 dark:bg-zinc-100 dark:text-zinc-900 shadow-sm' 
          : 'text-zinc-500 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/50 hover:text-zinc-900 dark:hover:text-zinc-200'}
      `}
    >
      <Icon className="w-4 h-4" /> {label}
    </button>
  );

  const renderTabContent = () => {
    switch (activeTab) {
      case 'general':
        return (
          <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
            <div>
              <h3 className="text-lg font-medium text-zinc-900 dark:text-zinc-100 mb-4 flex items-center gap-2">
                <Palette className="w-5 h-5" /> Appearance
              </h3>
              <div className="grid grid-cols-3 gap-4">
                {[
                    { id: 'light', label: 'Light', icon: Sun },
                    { id: 'dark', label: 'Dark', icon: Moon },
                    { id: 'system', label: 'System', icon: Laptop }
                ].map((item) => {
                    const isSelected = localSettings.theme === item.id;
                    const Icon = item.icon;
                    return (
                        <button
                            key={item.id}
                            onClick={() => handleChange('theme', item.id)}
                            className={`
                            flex flex-col items-center justify-center gap-3 py-4 rounded-xl border-2 transition-all
                            ${isSelected 
                                ? 'border-zinc-900 bg-zinc-50 dark:border-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100' 
                                : 'border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-500 dark:text-zinc-400 hover:border-zinc-300 dark:hover:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800/50'}
                            `}
                        >
                            <Icon className={`w-6 h-6 ${isSelected ? 'fill-current' : ''}`} />
                            <span className="text-sm font-medium">{item.label}</span>
                        </button>
                    )
                })}
              </div>
            </div>

            <div className="pt-6 border-t border-zinc-100 dark:border-zinc-800">
               <h3 className="text-lg font-medium text-zinc-900 dark:text-zinc-100 mb-4 flex items-center gap-2">
                <Globe className="w-5 h-5" /> Language
              </h3>
              <select 
                value={localSettings.language}
                onChange={(e) => handleChange('language', e.target.value)}
                className="w-full px-4 py-2.5 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg text-sm text-zinc-900 dark:text-zinc-100 focus:ring-2 focus:ring-zinc-900 dark:focus:ring-zinc-100 focus:outline-none"
              >
                <option value="en">English (US)</option>
                <option value="zh">简体中文</option>
                <option value="jp">日本語</option>
              </select>
            </div>

            <div className="pt-6 border-t border-zinc-100 dark:border-zinc-800">
              <h3 className="text-lg font-medium text-zinc-900 dark:text-zinc-100 mb-2">Developer Options</h3>
              <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-4">
                Enable internal tooling for diagnostics.
              </p>
              <div className="flex items-center justify-between rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-4 py-3">
                <div>
                  <p className="text-sm font-medium text-zinc-900 dark:text-zinc-100">Debug Panel</p>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">Show debug entry and controls in studio view.</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={localSettings.enableDebugPanel}
                    onChange={(e) => handleChange('enableDebugPanel', e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-zinc-200 dark:bg-zinc-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-zinc-900 dark:peer-checked:bg-zinc-100"></div>
                </label>
              </div>
            </div>

            <div className="pt-8 border-t border-zinc-100 dark:border-zinc-800">
                <div className="bg-red-50 dark:bg-red-900/10 border border-red-100 dark:border-red-900/30 rounded-xl p-6">
                    <h4 className="text-sm font-semibold text-red-700 dark:text-red-400 mb-1">Danger Zone</h4>
                    <p className="text-xs text-red-600/70 dark:text-red-400/70 mb-4">Resetting will revert all local configurations to their original state.</p>
                    <Button 
                        variant="destructive" 
                        onClick={handleRestoreDefaults} 
                        className="w-full justify-center"
                    >
                        <RotateCcw className="w-4 h-4 mr-2" /> Restore Default Settings
                    </Button>
                </div>
            </div>
          </div>
        );

      case 'storage':
        const cacheUsed = localSettings.maxCacheSizeMB;
        const cacheLimit = localSettings.storageLimitGB * 1024; // GB to MB
        const cachePercent = Math.min((cacheUsed / cacheLimit) * 100, 100);

        return (
           <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-300">
             <div>
               <h3 className="text-lg font-medium text-zinc-900 dark:text-zinc-100 mb-1">Workspace</h3>
               <p className="text-sm text-zinc-500 dark:text-zinc-400 mb-4">Location for generated artifacts.</p>
               
               <div className="flex gap-2">
                 <input 
                   type="text" 
                   value={localSettings.workspacePath}
                   onChange={(e) => handleChange('workspacePath', e.target.value)}
                   className="flex-1 px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-md text-sm font-mono text-zinc-600 dark:text-zinc-300 focus:ring-1 focus:ring-zinc-400 outline-none"
                 />
                 <Button variant="secondary" size="sm" className="shrink-0">
                    <FolderOpen className="w-4 h-4 mr-2" /> Browse
                 </Button>
               </div>
             </div>

             <div className="pt-6 border-t border-zinc-100 dark:border-zinc-800 space-y-6">
                <div>
                   <div className="flex items-center justify-between mb-2">
                      <h4 className="text-sm font-medium text-zinc-900 dark:text-zinc-100">History Retention</h4>
                      <label className="relative inline-flex items-center cursor-pointer">
                        <input 
                        type="checkbox" 
                        checked={localSettings.keepHistory}
                        onChange={(e) => handleChange('keepHistory', e.target.checked)}
                        className="sr-only peer" 
                        />
                        <div className="w-9 h-5 bg-zinc-200 dark:bg-zinc-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-zinc-900 dark:peer-checked:bg-zinc-100"></div>
                      </label>
                   </div>
                   <select 
                        disabled={!localSettings.keepHistory}
                        value={localSettings.historyRetentionCount}
                        onChange={(e) => handleChange('historyRetentionCount', parseInt(e.target.value))}
                        className="w-full px-3 py-2 bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-md text-sm disabled:opacity-50"
                   >
                       <option value={5}>Last 5 builds</option>
                       <option value={10}>Last 10 builds</option>
                       <option value={20}>Last 20 builds</option>
                       <option value={50}>Last 50 builds</option>
                   </select>
                </div>

                <div className="space-y-4">
                   <div className="flex justify-between items-end">
                      <div>
                        <span className="text-sm font-medium text-zinc-900 dark:text-zinc-100">Storage Limit</span>
                        <p className="text-xs text-zinc-500">Max space for cache directory.</p>
                      </div>
                      <span className="text-sm font-mono font-bold text-zinc-900 dark:text-zinc-100">{localSettings.storageLimitGB} GB</span>
                   </div>
                   <input 
                     type="range" 
                     min="1" 
                     max="20" 
                     step="1"
                     value={localSettings.storageLimitGB}
                     onChange={(e) => handleChange('storageLimitGB', parseInt(e.target.value))}
                     className="w-full h-2 bg-zinc-200 dark:bg-zinc-700 rounded-lg appearance-none cursor-pointer accent-zinc-900 dark:accent-zinc-100"
                   />

                   <div className="bg-zinc-50 dark:bg-zinc-800/50 p-4 rounded-lg border border-zinc-100 dark:border-zinc-800">
                        <div className="flex justify-between text-xs mb-2">
                            <span className="text-zinc-500">Current Usage</span>
                            <span className="text-zinc-700 dark:text-zinc-300 font-mono">{cacheUsed} MB / {cacheLimit} MB</span>
                        </div>
                        <div className="h-2 w-full bg-zinc-200 dark:bg-zinc-700 rounded-full overflow-hidden mb-4">
                            <div className="h-full bg-zinc-900 dark:bg-zinc-100 transition-all duration-500" style={{ width: `${cachePercent}%`}}></div>
                        </div>
                        <Button 
                            variant="destructive" 
                            size="sm" 
                            onClick={handleClearCache}
                            isLoading={isClearingCache}
                            className="w-full bg-red-50 text-red-600 hover:bg-red-100 border border-red-200 dark:bg-red-900/20 dark:text-red-400 dark:border-red-900/50 dark:hover:bg-red-900/40"
                        >
                            <Trash2 className="w-3 h-3 mr-2" />
                            Clear Cache (Last 30 days)
                        </Button>
                   </div>
                </div>
             </div>
           </div>
        );

      case 'runtime':
        const PathConfig = ({ label, valueKey }: { label: string, valueKey: keyof DesktopSettings }) => (
            <div className="space-y-2">
                <label className="text-xs text-zinc-500 dark:text-zinc-400 font-bold uppercase tracking-wider">{label}</label>
                <div className="flex gap-2">
                    <input 
                        type="text" 
                        value={localSettings[valueKey] as string}
                        onChange={(e) => handleChange(valueKey, e.target.value)}
                        className="flex-1 px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-md text-sm font-mono text-zinc-900 dark:text-zinc-100 outline-none focus:border-zinc-400 transition-colors"
                    />
                    <Button variant="secondary" size="sm" className="px-3" title="Browse">
                        <FolderOpen className="w-4 h-4" />
                    </Button>
                    <Button 
                        variant="outline" 
                        size="sm" 
                        className="px-3" 
                        title="Auto-detect"
                        onClick={() => handleScanPath(valueKey)}
                        isLoading={isScanning === valueKey}
                    >
                        <RefreshCcw className="w-4 h-4" />
                    </Button>
                </div>
            </div>
        );

        return (
          <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300 pb-6">
             <div className="flex items-center justify-between">
                 <h3 className="text-lg font-medium text-zinc-900 dark:text-zinc-100">Environment</h3>
                 <Button size="sm" onClick={handleScanAll} isLoading={isScanningAll}>
                    <RefreshCcw className="w-3 h-3 mr-2" /> Auto-detect All
                 </Button>
             </div>

             <div className="space-y-4">
               <PathConfig label="MDShip Core Runtime (Required)" valueKey="mdshipPath" />
               <div className="h-px bg-zinc-100 dark:bg-zinc-800 my-4"></div>
               <PathConfig label="LaTeX Distribution" valueKey="latexPath" />
               <PathConfig label="Typst Binary" valueKey="typstPath" />
               <PathConfig label="Pandoc Binary" valueKey="pandocPath" />
               <PathConfig label="Mermaid CLI" valueKey="mermaidPath" />
             </div>
          </div>
        );
      
      case 'cli':
        return (
          <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300 pb-6">
             <div className="flex items-center justify-between">
                 <h3 className="text-lg font-medium text-zinc-900 dark:text-zinc-100">CLI Preferences</h3>
             </div>

             <div className="space-y-4">
                <div className="space-y-2">
                    <label className="text-xs text-zinc-500 dark:text-zinc-400 font-bold uppercase tracking-wider">Default Bibliography</label>
                    <div className="flex gap-2">
                        <input 
                            type="text" 
                            placeholder="e.g. references.bib"
                            value={localSettings.defaultBibliographyPath}
                            onChange={(e) => handleChange('defaultBibliographyPath', e.target.value)}
                            className="flex-1 px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-md text-sm font-mono text-zinc-900 dark:text-zinc-100 outline-none focus:border-zinc-400 transition-colors"
                        />
                        <Button variant="secondary" size="sm" className="px-3" title="Browse">
                            <FolderOpen className="w-4 h-4" />
                        </Button>
                    </div>
                </div>
                <div className="h-px bg-zinc-100 dark:bg-zinc-800 my-4"></div>
                <div className="space-y-2">
                    <label className="text-xs text-zinc-500 dark:text-zinc-400 font-bold uppercase tracking-wider">Default Template</label>
                    <div className="flex gap-2">
                        <input 
                            type="text" 
                            placeholder="e.g. template.tex"
                            value={localSettings.defaultTemplatePath}
                            onChange={(e) => handleChange('defaultTemplatePath', e.target.value)}
                            className="flex-1 px-3 py-2 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-md text-sm font-mono text-zinc-900 dark:text-zinc-100 outline-none focus:border-zinc-400 transition-colors"
                        />
                        <Button variant="secondary" size="sm" className="px-3" title="Browse">
                            <FolderOpen className="w-4 h-4" />
                        </Button>
                    </div>
                </div>
             </div>
          </div>
        );
      
      case 'about':
        return (
            <div className="flex flex-col items-center justify-center text-center space-y-6 animate-in fade-in slide-in-from-right-4 duration-300 h-full">
                <div className="w-20 h-20 bg-zinc-900 dark:bg-zinc-100 text-white dark:text-zinc-900 rounded-2xl flex items-center justify-center shadow-2xl mb-2">
                    <span className="text-3xl font-bold tracking-tighter">MD</span>
                </div>
                <div>
                    <h2 className="text-2xl font-bold text-zinc-900 dark:text-zinc-100">MDShip Pro</h2>
                    <p className="text-sm text-zinc-500 dark:text-zinc-400">Version 1.2.0 (Stable)</p>
                </div>

                <div className="flex gap-4">
                    <Button variant="outline" size="sm">
                        Check for Updates
                    </Button>
                    <Button variant="secondary" size="sm">
                        <Github className="w-4 h-4 mr-2" /> GitHub
                    </Button>
                </div>

                <div className="w-full border-t border-zinc-100 dark:border-zinc-800 my-6"></div>

                <div className="text-xs text-zinc-400 dark:text-zinc-500 space-y-2">
                    <p>Designed for simplicity and performance.</p>
                    <p>© 2024 MDShip Team. All rights reserved.</p>
                    <a href="#" className="flex items-center justify-center gap-1 hover:text-zinc-600 dark:hover:text-zinc-300 transition-colors">
                        License Agreement <ExternalLink className="w-3 h-3" />
                    </a>
                </div>
            </div>
        );
    }
  };

  return (
    <div 
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 dark:bg-black/60 backdrop-blur-sm p-4 transition-all"
        onClick={onClose}
    >
      <div 
        className="bg-white dark:bg-zinc-900 rounded-2xl shadow-2xl w-full max-w-4xl h-[650px] flex overflow-hidden border border-zinc-200 dark:border-zinc-800 animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        
        {/* Left Sidebar */}
        <div className="w-64 bg-zinc-50 dark:bg-zinc-950/50 border-r border-zinc-200 dark:border-zinc-800 flex flex-col">
          <div className="p-6 pb-2">
            <h2 className="text-xl font-bold text-zinc-900 dark:text-zinc-100">Settings</h2>
          </div>
          
          <nav className="flex-1 px-3 py-4 flex flex-col h-full overflow-hidden">
            {/* Top Tabs */}
            <div className="space-y-1">
                <TabButton id="general" icon={Monitor} label="General" />
                <TabButton id="storage" icon={HardDrive} label="Storage" />
                <TabButton id="runtime" icon={Cpu} label="Runtime" />
                <TabButton id="cli" icon={Terminal} label="CLI Preferences" />
            </div>
            
            {/* Spacer to force bottom alignment */}
            <div className="flex-1"></div>
            
            {/* Bottom Tab */}
            <div className="pt-2 border-t border-zinc-200 dark:border-zinc-800 mt-2">
                <TabButton id="about" icon={Info} label="About" />
            </div>
          </nav>
        </div>

        {/* Right Content */}
        <div className="flex-1 flex flex-col min-w-0 bg-white dark:bg-zinc-900">
          <div className="flex items-center justify-between p-6 border-b border-zinc-100 dark:border-zinc-800">
            <h2 className="text-lg font-semibold text-zinc-900 dark:text-zinc-100 capitalize">{activeTab}</h2>
            <button onClick={onClose} className="p-2 text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-full transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
          
          <div className="flex-1 overflow-y-auto p-8">
            {renderTabContent()}
          </div>

          <div className="p-4 bg-zinc-50 dark:bg-zinc-950 border-t border-zinc-100 dark:border-zinc-800 flex justify-end gap-3">
             <Button variant="ghost" onClick={onClose} className="text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200">Discard</Button>
             <Button onClick={handleSave}>Apply & Save</Button>
          </div>
        </div>

      </div>
    </div>
  );
};
