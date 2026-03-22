import { ManagedToolName } from '../../shared/types';
import { ManagedRuntimeTool } from '../../infrastructure/runtime';

export interface OrderedManagedTool extends ManagedRuntimeTool {
  toolName: ManagedToolName;
}

export const toManagedToolName = (value: string): ManagedToolName | null => {
  const normalized = value.trim().toLowerCase();

  if (normalized === 'mdship') return 'mdship';
  if (normalized === 'pandoc') return 'pandoc';
  if (normalized === 'typst') return 'typst';

  return null;
};

const getFallbackRepo = (name: ManagedToolName): string => {
  if (name === 'mdship') return 'zenor0/mdship';
  if (name === 'pandoc') return 'jgm/pandoc';
  return 'typst/typst';
};

export const buildOrderedManagedTools = (
  managedTools: ManagedRuntimeTool[],
): OrderedManagedTool[] => {
  const managedToolByName = new Map<string, ManagedRuntimeTool>(
    managedTools.map((item) => [item.name, item]),
  );

  return (['mdship', 'pandoc', 'typst'] as ManagedToolName[]).map((toolName) => {
    const tool = managedToolByName.get(toolName);

    if (tool) {
      return {
        ...tool,
        toolName,
      };
    }

    return {
      toolName,
      name: toolName,
      label: '',
      installed: false,
      version: null,
      binaryPath: null,
      installDir: null,
      managedRoot: null,
      installLocation: null,
      source: 'managed',
      repo: getFallbackRepo(toolName),
    };
  });
};
