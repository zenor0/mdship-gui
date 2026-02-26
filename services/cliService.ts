import { CliResponse, MissingAssetError, FileAsset } from '../types';

// Simulate network/CLI delay
const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export const analyzeMarkdown = async (
  mainFile: File | null,
  assets: FileAsset[]
): Promise<CliResponse> => {
  await delay(1500); // Fake processing time

  if (!mainFile) {
    return {
      success: false,
      missingAssets: [],
      logs: ['Error: No markdown file provided.']
    };
  }

  // Mock logic: randomly decide if assets are missing based on asset count
  // If user uploaded 0 assets, we simulate missing files found in the MD
  const missingAssets: MissingAssetError[] = [];
  
  // Just a simulation logic for the demo
  const assetNames = assets.map(a => a.name);
  
  if (!assetNames.includes('architecture.png')) {
    missingAssets.push({
      path: './images/architecture.png',
      reason: 'not_found',
      contextLine: 8
    });
  }

  if (!assetNames.includes('flow-v2.png')) {
    missingAssets.push({
      path: './charts/flow-v2.png',
      reason: 'not_found',
      contextLine: 15
    });
  }

  const success = missingAssets.length === 0;

  return {
    success,
    missingAssets,
    logs: success 
      ? ['Parsing AST...', 'Resolving paths...', 'All assets verified.', 'Ready to render.']
      : ['Parsing AST...', 'Resolving paths...', 'Error: Referenced assets not found in package.']
  };
};

export const renderOutput = async (mode: 'pdf' | 'html'): Promise<string> => {
  await delay(2000);
  // Return a dummy URL
  return mode === 'pdf' ? '#pdf-view' : '#html-view';
};