import i18n from 'i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { initReactI18next } from 'react-i18next';
import { LanguageOption } from '../types';

type AppLanguage = 'en' | 'zh' | 'ja';

const resources = {
  en: {
    translation: {
      common: {
        appName: 'MDShip',
        cancel: 'Cancel',
        confirm: 'Confirm',
        ok: 'OK',
        showFullDetails: 'Show full details',
      },
      titleBar: {
        history: 'History',
        settings: 'Settings',
        minimize: 'Minimize',
        maximize: 'Maximize',
        restore: 'Restore',
        close: 'Close',
      },
      layout: {
        recentPackages: 'Recent Packages',
        hoursAgo: '{{count}}h ago',
      },
      dialog: {
        warning: 'Warning',
      },
      settings: {
        title: 'Settings',
        actions: {
          browse: 'Browse',
          autoDetect: 'Auto-detect',
        },
        tabs: {
          general: 'General',
          storage: 'Storage',
          runtime: 'Runtime',
          cli: 'CLI Preferences',
          about: 'About',
        },
        storage: {
          workspaceTitle: 'Workspace',
          workspaceDescription: 'Location for generated artifacts.',
          historyRetention: 'History Retention',
          historyOptions: {
            last5: 'Last 5 builds',
            last10: 'Last 10 builds',
            last20: 'Last 20 builds',
            last50: 'Last 50 builds',
          },
          storageLimit: 'Storage Limit',
          storageLimitDescription: 'Max space for cache directory.',
          currentUsage: 'Current Usage',
          clearCache: 'Clear Cache (Last 30 days)',
        },
        general: {
          appearance: 'Appearance',
          language: 'Language',
          developerOptions: 'Developer Options',
          developerDescription: 'Enable internal tooling for diagnostics.',
          debugPanel: 'Debug Panel',
          debugPanelDescription: 'Show debug entry and controls in studio view.',
          dangerZone: 'Danger Zone',
          dangerZoneDescription: 'Resetting will revert all local configurations to their original state.',
          restoreDefaults: 'Restore Default Settings',
          restoreTitle: 'Restore default settings?',
          restoreMessage: 'This will reset all local configuration and cannot be undone.',
          restoreConfirm: 'Restore',
          restoreCancel: 'Keep Current',
          languageOptions: {
            system: 'Follow System',
            en: 'English (US)',
            zh: 'Simplified Chinese',
            ja: 'Japanese',
          },
          themes: {
            light: 'Light',
            dark: 'Dark',
            system: 'System',
          },
        },
        runtime: {
          environment: 'Environment',
          autoDetectAll: 'Auto-detect All',
          mdship: 'MDShip Core Runtime (Required)',
          latex: 'LaTeX Distribution',
          typst: 'Typst Binary',
          pandoc: 'Pandoc Binary',
          mermaid: 'Mermaid CLI',
          runtimeUnavailableTitle: 'Runtime unavailable',
          runtimeUnavailableMessage: 'Web mode cannot call the mdship binary. Please run with `pnpm tauri:dev`.',
          dependencyMissingTitle: 'Dependency not found',
          dependencyMissingMessage: '{{name}} was not found from mdship check.',
          scanFailedTitle: 'Scan failed',
          scanDoneTitle: 'Scan complete',
          scanDoneIssuesTitle: 'Scan complete with issues',
          runtimeVerified: 'Runtime dependencies verified.',
          runtimeMissing: 'Some dependencies are missing.',
          missingListTitle: 'Missing dependency details',
          configuredPathLabel: 'Configured path',
          requiredByLabel: 'Required by',
        },
        cli: {
          title: 'CLI Preferences',
          defaultBibliography: 'Default Bibliography',
          defaultTemplate: 'Default Template',
          globalOptionsTitle: 'Global Runtime Flags',
          configPath: 'Config File Path',
          configPathHint: 'Maps to `--config`; leave empty to use auto config.',
          logLevel: 'Log Level',
          debugMode: 'Debug Logging',
          debugModeHint: 'Enable `--debug` (overrides log level).',
          packOptionsTitle: 'Pack Defaults',
          packStrict: 'Enable Strict Mode',
          packParentDepth: 'Parent Resource Search Depth',
          packAllowMissing: 'Allow Missing Local Resources',
          convertOptionsTitle: 'Convert Defaults',
          convertPipeline: 'Pipeline Override',
          convertPipelineHint: 'Maps to `--pipeline`, e.g. `mermaid,pandoc:typst,typst-compile`.',
          keepTypstIntermediate: 'Keep Intermediate Typst',
          logLevels: {
            debug: 'debug',
            info: 'info',
            warn: 'warn',
            error: 'error',
            silent: 'silent',
          },
        },
        about: {
          product: 'MDShip Pro',
          version: 'Version 1.2.0 (Stable)',
          checkUpdates: 'Check for Updates',
          github: 'GitHub',
          designedFor: 'Designed for simplicity and performance.',
          copyright: '© 2024 MDShip Team. All rights reserved.',
          license: 'License Agreement',
        },
        footer: {
          discard: 'Discard',
          applySave: 'Apply & Save',
        },
      },
      studio: {
        importProject: 'Import Project',
        uploadPrompt: 'Upload your markdown entry file to begin.',
        sourcePreview: 'Source Preview',
        outputPreview: 'Output Preview',
        highlightingSelection: 'Highlighting selection',
        converting: 'Converting',
        packing: 'Packing',
        runningMdship: 'Running mdship...',
        generatedByTypst: 'Generated by Typst pipeline',
        previewPlaceholder: 'Preview Placeholder',
        selectFilePreview: 'Select a file to preview',
        runtimeWebError: 'Current runtime is web mode. Please run with `pnpm tauri:dev`.',
        runtimeCheckError: 'Runtime check failed: {{message}}',
        packFirstError: 'Please complete Pack first.',
        status: {
          checkingRuntime: 'Checking runtime...',
          runtimePassed: 'Runtime check passed.',
          runtimeMissingDeps: 'Runtime check completed, but some dependencies are missing.',
          runtimeFailed: 'Runtime check failed',
          preparingWorkspace: 'Preparing workspace...',
          runningPack: 'Running mdship pack...',
          packReady: 'Pack complete. Ready to convert.',
          packFailed: 'Pack failed',
          runningConvert: 'Running mdship convert...',
          convertComplete: 'Convert complete: {{name}}',
          convertFailed: 'Convert failed',
        },
      },
      toolbar: {
        edit: 'Edit',
        configuration: 'Configuration',
        buildArtifacts: 'Build Artifacts',
        clickRename: 'Click to rename',
        reset: 'Reset',
        packing: 'Packing...',
        packPreview: 'Pack & Preview',
        backConfigure: 'Back to Configure',
        converting: 'Converting...',
        convert: 'Convert',
        engine: 'Engine',
        format: 'Format',
        profile: 'Profile',
        outputFile: 'Output File',
        typstPipeline: 'Typst Pipeline',
        pdfViaTypst: 'PDF (via Typst)',
        startExport: 'Start Export',
      },
      debug: {
        openPanel: 'Open Debug Panel',
        title: 'Debug Controls',
        viewMode: 'View Mode',
        packingState: 'Packing State',
        simulateSlow: 'Simulate Slow CLI',
        mockResources: 'Mock Resources',
        mockFile: 'Mock File',
        load: 'Load',
        setFile: 'Set File',
      },
      explorer: {
        openPreview: 'Open Preview',
        downloadFile: 'Download File',
        revealFinder: 'Reveal in Finder',
        downloadStartedTitle: 'Download started',
        downloadStartedMessage: 'Downloading {{name}}...',
      },
      errors: {
        recommendationTitle: 'Recommended fixes',
        rawOutputTitle: 'Raw error output',
        context: {
          scan: { title: 'Runtime scan failed' },
          runtime: { title: 'Runtime check failed' },
          profiles: { title: 'Profile loading failed' },
          pack: { title: 'Pack failed' },
          convert: { title: 'Convert failed' },
          generic: { title: 'Command failed' },
        },
        kinds: {
          binaryMissing: {
            description: 'The mdship executable cannot be started from `{{path}}`.',
            fixes: {
              first: 'Verify MDShip path in Settings > Runtime.',
              second: 'Ensure the executable exists and has permission (`chmod +x`).',
              third: 'If installed by package manager, update path and run auto-detect again.',
            },
          },
          dependencyMissing: {
            description: 'Required dependency `{{dependency}}` is missing or not executable.',
            fixes: {
              first: 'Set `{{dependency}}` path in Settings > Runtime.',
              second: 'Install `{{dependency}}` and ensure it is available in PATH.',
              third: 'Re-run Runtime > Auto-detect All after installation.',
            },
          },
          permissionDenied: {
            description: 'Command execution was blocked by permission restrictions.',
            fixes: {
              first: 'Check file execute/read permission for runtime binaries.',
              second: 'Avoid protected directories as workspace/output path.',
              third: 'Re-run application with correct user permissions.',
            },
          },
          configInvalid: {
            description: 'CLI config cannot be read or parsed.',
            fixes: {
              first: 'Verify the config file path in CLI Preferences.',
              second: 'Validate YAML/JSON syntax in the config file.',
              third: 'Clear config path to run with default configuration.',
            },
          },
          profileInvalid: {
            description: 'Selected conversion profile is invalid or unavailable.',
            fixes: {
              first: 'Choose an existing profile from the profile list.',
              second: 'Check custom profile file path and format.',
              third: 'Run `mdship profiles --format json` to verify profile availability.',
            },
          },
          fileMissing: {
            description: 'Required input/resource file is missing.',
            fixes: {
              first: 'Verify all source files exist in workspace.',
              second: 'Check output path and referenced asset paths.',
              third: 'Use pack preflight to identify unresolved resources.',
            },
          },
          flagInvalid: {
            description: 'CLI flags are invalid or unsupported by current mdship version.',
            fixes: {
              first: 'Review CLI Preferences and remove incompatible options.',
              second: 'Confirm mdship version supports configured flags.',
              third: 'Reset CLI Preferences to defaults and try again.',
            },
          },
          resourceMissing: {
            description: 'Pack/convert detected unresolved resources.',
            fixes: {
              first: 'Upload or remap missing assets before conversion.',
              second: 'Add extra resource paths in project configuration.',
              third: 'Disable strict mode if you need warning-only behavior.',
            },
          },
          unknown: {
            description: 'Command failed with an unclassified error.',
            fixes: {
              first: 'Re-run with debug logging enabled in CLI Preferences.',
              second: 'Check command output details and runtime paths.',
              third: 'Collect raw output and report the issue with repro steps.',
            },
          },
        },
      },
    },
  },
  zh: {
    translation: {
      common: {
        appName: 'MDShip',
        cancel: '取消',
        confirm: '确认',
        ok: '确定',
        showFullDetails: '展开完整内容',
      },
      titleBar: {
        history: '历史记录',
        settings: '设置',
        minimize: '最小化',
        maximize: '最大化',
        restore: '还原',
        close: '关闭',
      },
      layout: {
        recentPackages: '最近打包',
        hoursAgo: '{{count}} 小时前',
      },
      dialog: {
        warning: '提示',
      },
      settings: {
        title: '设置',
        actions: {
          browse: '浏览',
          autoDetect: '自动检测',
        },
        tabs: {
          general: '通用',
          storage: '存储',
          runtime: '运行时',
          cli: 'CLI 偏好',
          about: '关于',
        },
        storage: {
          workspaceTitle: '工作区',
          workspaceDescription: '用于存放生成产物的位置。',
          historyRetention: '历史保留',
          historyOptions: {
            last5: '最近 5 次构建',
            last10: '最近 10 次构建',
            last20: '最近 20 次构建',
            last50: '最近 50 次构建',
          },
          storageLimit: '存储上限',
          storageLimitDescription: '缓存目录可使用的最大空间。',
          currentUsage: '当前使用量',
          clearCache: '清理缓存（近 30 天）',
        },
        general: {
          appearance: '外观',
          language: '语言',
          developerOptions: '开发者选项',
          developerDescription: '启用内部诊断工具。',
          debugPanel: '调试面板',
          debugPanelDescription: '在工作区中显示调试入口和控制项。',
          dangerZone: '危险区域',
          dangerZoneDescription: '重置会将本地配置恢复为默认值。',
          restoreDefaults: '恢复默认设置',
          restoreTitle: '恢复默认设置？',
          restoreMessage: '这将重置所有本地配置，且无法撤销。',
          restoreConfirm: '恢复',
          restoreCancel: '保留当前配置',
          languageOptions: {
            system: '跟随系统',
            en: 'English (US)',
            zh: '简体中文',
            ja: '日本語',
          },
          themes: {
            light: '浅色',
            dark: '深色',
            system: '跟随系统',
          },
        },
        runtime: {
          environment: '环境',
          autoDetectAll: '全部自动检测',
          mdship: 'MDShip 核心运行时（必填）',
          latex: 'LaTeX 发行版',
          typst: 'Typst 可执行文件',
          pandoc: 'Pandoc 可执行文件',
          mermaid: 'Mermaid CLI',
          runtimeUnavailableTitle: '运行时不可用',
          runtimeUnavailableMessage: 'Web 模式无法调用 mdship 二进制，请使用 `pnpm tauri:dev`。',
          dependencyMissingTitle: '依赖未找到',
          dependencyMissingMessage: '未通过 mdship check 找到 {{name}}。',
          scanFailedTitle: '扫描失败',
          scanDoneTitle: '扫描完成',
          scanDoneIssuesTitle: '扫描完成，但存在问题',
          runtimeVerified: '运行时依赖已验证。',
          runtimeMissing: '部分依赖缺失。',
          missingListTitle: '缺失依赖详情',
          configuredPathLabel: '配置路径',
          requiredByLabel: '用途',
        },
        cli: {
          title: 'CLI 偏好',
          defaultBibliography: '默认参考文献',
          defaultTemplate: '默认模板',
          globalOptionsTitle: '全局运行参数',
          configPath: '配置文件路径',
          configPathHint: '映射到 `--config`；留空则使用自动配置。',
          logLevel: '日志级别',
          debugMode: '调试日志',
          debugModeHint: '启用 `--debug`（将覆盖日志级别）。',
          packOptionsTitle: 'Pack 默认参数',
          packStrict: '启用 Strict 模式',
          packParentDepth: '父目录资源搜索深度',
          packAllowMissing: '允许缺失本地资源',
          convertOptionsTitle: 'Convert 默认参数',
          convertPipeline: 'Pipeline 覆盖',
          convertPipelineHint: '映射到 `--pipeline`，例如 `mermaid,pandoc:typst,typst-compile`。',
          keepTypstIntermediate: '保留中间 Typst 文件',
          logLevels: {
            debug: 'debug',
            info: 'info',
            warn: 'warn',
            error: 'error',
            silent: 'silent',
          },
        },
        about: {
          product: 'MDShip Pro',
          version: '版本 1.2.0（稳定版）',
          checkUpdates: '检查更新',
          github: 'GitHub',
          designedFor: '为简洁与性能而设计。',
          copyright: '© 2024 MDShip Team. 保留所有权利。',
          license: '许可协议',
        },
        footer: {
          discard: '放弃',
          applySave: '应用并保存',
        },
      },
      studio: {
        importProject: '导入项目',
        uploadPrompt: '上传 Markdown 入口文件开始处理。',
        sourcePreview: '源码预览',
        outputPreview: '输出预览',
        highlightingSelection: '高亮当前选择',
        converting: '转换中',
        packing: '打包中',
        runningMdship: '正在执行 mdship...',
        generatedByTypst: '由 Typst 流水线生成',
        previewPlaceholder: '预览占位',
        selectFilePreview: '请选择文件进行预览',
        runtimeWebError: '当前是 Web 运行模式，请使用 `pnpm tauri:dev`。',
        runtimeCheckError: '运行时检查失败：{{message}}',
        packFirstError: '请先完成 Pack 步骤。',
        status: {
          checkingRuntime: '正在检查运行时...',
          runtimePassed: '运行时检查通过。',
          runtimeMissingDeps: '运行时检查完成，但部分依赖缺失。',
          runtimeFailed: '运行时检查失败',
          preparingWorkspace: '正在准备工作区...',
          runningPack: '正在执行 mdship pack...',
          packReady: 'Pack 完成，可以开始转换。',
          packFailed: 'Pack 失败',
          runningConvert: '正在执行 mdship convert...',
          convertComplete: '转换完成：{{name}}',
          convertFailed: '转换失败',
        },
      },
      toolbar: {
        edit: '编辑',
        configuration: '配置',
        buildArtifacts: '构建产物',
        clickRename: '点击重命名',
        reset: '重置',
        packing: '打包中...',
        packPreview: '打包并预览',
        backConfigure: '返回配置',
        converting: '转换中...',
        convert: '转换',
        engine: '引擎',
        format: '格式',
        profile: '配置',
        outputFile: '输出文件',
        typstPipeline: 'Typst 流水线',
        pdfViaTypst: 'PDF（通过 Typst）',
        startExport: '开始导出',
      },
      debug: {
        openPanel: '打开调试面板',
        title: '调试控制',
        viewMode: '视图模式',
        packingState: '打包状态',
        simulateSlow: '模拟慢速 CLI',
        mockResources: '模拟资源',
        mockFile: '模拟文件',
        load: '加载',
        setFile: '设置文件',
      },
      explorer: {
        openPreview: '打开预览',
        downloadFile: '下载文件',
        revealFinder: '在文件管理器中显示',
        downloadStartedTitle: '开始下载',
        downloadStartedMessage: '正在下载 {{name}}...',
      },
      errors: {
        recommendationTitle: '建议修复方式',
        rawOutputTitle: '原始错误输出',
        context: {
          scan: { title: '运行时扫描失败' },
          runtime: { title: '运行时检查失败' },
          profiles: { title: '配置列表加载失败' },
          pack: { title: 'Pack 失败' },
          convert: { title: 'Convert 失败' },
          generic: { title: '命令执行失败' },
        },
        kinds: {
          binaryMissing: {
            description: '无法从 `{{path}}` 启动 mdship 可执行文件。',
            fixes: {
              first: '请在“设置 > 运行时”中确认 MDShip 路径。',
              second: '确认文件存在且有执行权限（`chmod +x`）。',
              third: '若通过包管理器安装，请更新路径并重新自动检测。',
            },
          },
          dependencyMissing: {
            description: '依赖 `{{dependency}}` 缺失或不可执行。',
            fixes: {
              first: '在“设置 > 运行时”中设置 `{{dependency}}` 路径。',
              second: '安装 `{{dependency}}` 并确保其在 PATH 中可访问。',
              third: '安装后重新执行“运行时 > 全部自动检测”。',
            },
          },
          permissionDenied: {
            description: '命令执行被权限限制阻止。',
            fixes: {
              first: '检查运行时二进制文件的读取和执行权限。',
              second: '避免将工作区或输出目录设置在受保护路径。',
              third: '使用具备正确权限的用户重新运行应用。',
            },
          },
          configInvalid: {
            description: 'CLI 配置文件无法读取或解析。',
            fixes: {
              first: '检查 CLI 偏好中的配置文件路径是否正确。',
              second: '校验配置文件 YAML/JSON 语法是否有效。',
              third: '清空配置路径后使用默认配置重试。',
            },
          },
          profileInvalid: {
            description: '所选转换 profile 无效或不存在。',
            fixes: {
              first: '从可用列表中重新选择 profile。',
              second: '检查自定义 profile 文件路径和格式。',
              third: '运行 `mdship profiles --format json` 验证可用 profile。',
            },
          },
          fileMissing: {
            description: '必要输入文件或资源文件不存在。',
            fixes: {
              first: '确认工作区中所有输入文件都存在。',
              second: '检查输出路径和资源引用路径是否正确。',
              third: '使用 preflight 报告定位未解析资源。',
            },
          },
          flagInvalid: {
            description: '当前 CLI 参数无效，或 mdship 版本不支持。',
            fixes: {
              first: '检查 CLI 偏好，移除不兼容的参数。',
              second: '确认当前 mdship 版本支持所配置参数。',
              third: '先恢复 CLI 偏好默认值后重试。',
            },
          },
          resourceMissing: {
            description: 'Pack/Convert 阶段检测到未解析资源。',
            fixes: {
              first: '先补充或映射缺失资源后再转换。',
              second: '为项目添加额外资源搜索路径。',
              third: '如需仅告警可关闭严格模式。',
            },
          },
          unknown: {
            description: '命令执行失败，错误类型未识别。',
            fixes: {
              first: '在 CLI 偏好中启用调试日志后重试。',
              second: '检查错误输出和运行时路径配置。',
              third: '保留原始输出并附带复现步骤反馈问题。',
            },
          },
        },
      },
    },
  },
  ja: {
    translation: {
      common: {
        appName: 'MDShip',
        cancel: 'キャンセル',
        confirm: '確認',
        ok: 'OK',
        showFullDetails: '詳細を展開',
      },
      titleBar: {
        history: '履歴',
        settings: '設定',
        minimize: '最小化',
        maximize: '最大化',
        restore: '元に戻す',
        close: '閉じる',
      },
      layout: {
        recentPackages: '最近のパッケージ',
        hoursAgo: '{{count}}時間前',
      },
      dialog: {
        warning: '警告',
      },
      settings: {
        title: '設定',
        actions: {
          browse: '参照',
          autoDetect: '自動検出',
        },
        tabs: {
          general: '一般',
          storage: 'ストレージ',
          runtime: 'ランタイム',
          cli: 'CLI 設定',
          about: '情報',
        },
        storage: {
          workspaceTitle: 'ワークスペース',
          workspaceDescription: '生成成果物の保存先です。',
          historyRetention: '履歴保持',
          historyOptions: {
            last5: '直近 5 ビルド',
            last10: '直近 10 ビルド',
            last20: '直近 20 ビルド',
            last50: '直近 50 ビルド',
          },
          storageLimit: 'ストレージ上限',
          storageLimitDescription: 'キャッシュディレクトリの最大容量。',
          currentUsage: '現在の使用量',
          clearCache: 'キャッシュを削除（過去30日）',
        },
        general: {
          appearance: '外観',
          language: '言語',
          developerOptions: '開発者オプション',
          developerDescription: '診断用の内部ツールを有効化します。',
          debugPanel: 'デバッグパネル',
          debugPanelDescription: 'スタジオ画面でデバッグ操作を表示します。',
          dangerZone: '危険領域',
          dangerZoneDescription: 'リセットすると設定は初期値に戻ります。',
          restoreDefaults: 'デフォルトに戻す',
          restoreTitle: 'デフォルト設定に戻しますか？',
          restoreMessage: 'ローカル設定が初期化されます。この操作は取り消せません。',
          restoreConfirm: '復元',
          restoreCancel: '現状を維持',
          languageOptions: {
            system: 'システムに従う',
            en: 'English (US)',
            zh: '簡体字中国語',
            ja: '日本語',
          },
          themes: {
            light: 'ライト',
            dark: 'ダーク',
            system: 'システム',
          },
        },
        runtime: {
          environment: '環境',
          autoDetectAll: 'すべて自動検出',
          mdship: 'MDShip ランタイム（必須）',
          latex: 'LaTeX',
          typst: 'Typst バイナリ',
          pandoc: 'Pandoc バイナリ',
          mermaid: 'Mermaid CLI',
          runtimeUnavailableTitle: 'ランタイムを利用できません',
          runtimeUnavailableMessage: 'Web モードでは mdship を実行できません。`pnpm tauri:dev` を使用してください。',
          dependencyMissingTitle: '依存関係が見つかりません',
          dependencyMissingMessage: 'mdship check で {{name}} が見つかりませんでした。',
          scanFailedTitle: 'スキャン失敗',
          scanDoneTitle: 'スキャン完了',
          scanDoneIssuesTitle: '問題ありで完了',
          runtimeVerified: 'ランタイム依存関係を確認しました。',
          runtimeMissing: '不足している依存関係があります。',
          missingListTitle: '不足依存関係の詳細',
          configuredPathLabel: '設定パス',
          requiredByLabel: '用途',
        },
        cli: {
          title: 'CLI 設定',
          defaultBibliography: '既定の文献ファイル',
          defaultTemplate: '既定のテンプレート',
          globalOptionsTitle: 'グローバル実行オプション',
          configPath: '設定ファイルパス',
          configPathHint: '`--config` に対応。空欄なら自動設定を使用。',
          logLevel: 'ログレベル',
          debugMode: 'デバッグログ',
          debugModeHint: '`--debug` を有効化（ログレベル指定より優先）。',
          packOptionsTitle: 'Pack 既定値',
          packStrict: 'Strict モードを有効化',
          packParentDepth: '親ディレクトリ探索深度',
          packAllowMissing: 'ローカル欠損リソースを許容',
          convertOptionsTitle: 'Convert 既定値',
          convertPipeline: 'パイプライン上書き',
          convertPipelineHint: '`--pipeline` に対応。例: `mermaid,pandoc:typst,typst-compile`。',
          keepTypstIntermediate: '中間 Typst を保持',
          logLevels: {
            debug: 'debug',
            info: 'info',
            warn: 'warn',
            error: 'error',
            silent: 'silent',
          },
        },
        about: {
          product: 'MDShip Pro',
          version: 'バージョン 1.2.0（安定版）',
          checkUpdates: '更新を確認',
          github: 'GitHub',
          designedFor: 'シンプルさとパフォーマンスのために設計。',
          copyright: '© 2024 MDShip Team. All rights reserved.',
          license: 'ライセンス契約',
        },
        footer: {
          discard: '破棄',
          applySave: '適用して保存',
        },
      },
      studio: {
        importProject: 'プロジェクトを読み込む',
        uploadPrompt: '開始するには Markdown のエントリーファイルをアップロードしてください。',
        sourcePreview: 'ソースプレビュー',
        outputPreview: '出力プレビュー',
        highlightingSelection: '選択をハイライト中',
        converting: '変換中',
        packing: 'パック中',
        runningMdship: 'mdship を実行中...',
        generatedByTypst: 'Typst パイプラインで生成',
        previewPlaceholder: 'プレビュー（プレースホルダー）',
        selectFilePreview: 'プレビューするファイルを選択してください',
        runtimeWebError: '現在は Web モードです。`pnpm tauri:dev` を使用してください。',
        runtimeCheckError: 'ランタイムチェック失敗: {{message}}',
        packFirstError: '先に Pack を完了してください。',
        status: {
          checkingRuntime: 'ランタイムを確認中...',
          runtimePassed: 'ランタイムチェック成功。',
          runtimeMissingDeps: 'ランタイムチェック完了。一部依存関係が不足しています。',
          runtimeFailed: 'ランタイムチェック失敗',
          preparingWorkspace: 'ワークスペースを準備中...',
          runningPack: 'mdship pack を実行中...',
          packReady: 'Pack 完了。変換を開始できます。',
          packFailed: 'Pack 失敗',
          runningConvert: 'mdship convert を実行中...',
          convertComplete: '変換完了: {{name}}',
          convertFailed: '変換失敗',
        },
      },
      toolbar: {
        edit: '編集',
        configuration: '設定',
        buildArtifacts: '成果物',
        clickRename: 'クリックして名前変更',
        reset: 'リセット',
        packing: 'パック中...',
        packPreview: 'Pack & Preview',
        backConfigure: '設定に戻る',
        converting: '変換中...',
        convert: '変換',
        engine: 'エンジン',
        format: '形式',
        profile: 'プロファイル',
        outputFile: '出力ファイル',
        typstPipeline: 'Typst パイプライン',
        pdfViaTypst: 'PDF (Typst 経由)',
        startExport: 'エクスポート開始',
      },
      debug: {
        openPanel: 'デバッグパネルを開く',
        title: 'デバッグ操作',
        viewMode: '表示モード',
        packingState: 'Pack 状態',
        simulateSlow: 'CLI 遅延を再現',
        mockResources: 'モックリソース',
        mockFile: 'モックファイル',
        load: '読み込み',
        setFile: 'ファイル設定',
      },
      explorer: {
        openPreview: 'プレビューを開く',
        downloadFile: 'ファイルをダウンロード',
        revealFinder: 'ファイルマネージャーで表示',
        downloadStartedTitle: 'ダウンロード開始',
        downloadStartedMessage: '{{name}} をダウンロード中...',
      },
      errors: {
        recommendationTitle: '推奨される対処',
        rawOutputTitle: '生のエラー出力',
        context: {
          scan: { title: 'ランタイムスキャン失敗' },
          runtime: { title: 'ランタイムチェック失敗' },
          profiles: { title: 'プロファイル読み込み失敗' },
          pack: { title: 'Pack 失敗' },
          convert: { title: 'Convert 失敗' },
          generic: { title: 'コマンド実行失敗' },
        },
        kinds: {
          binaryMissing: {
            description: '`{{path}}` から mdship 実行ファイルを起動できません。',
            fixes: {
              first: '「設定 > ランタイム」で MDShip パスを確認してください。',
              second: '実行ファイルが存在し、実行権限があるか確認してください（`chmod +x`）。',
              third: 'パッケージ管理で導入した場合はパス更新後に再検出してください。',
            },
          },
          dependencyMissing: {
            description: '依存 `{{dependency}}` が不足しているか実行できません。',
            fixes: {
              first: '「設定 > ランタイム」で `{{dependency}}` のパスを設定してください。',
              second: '`{{dependency}}` をインストールし、PATH で参照可能にしてください。',
              third: 'インストール後に「ランタイム > すべて自動検出」を再実行してください。',
            },
          },
          permissionDenied: {
            description: '権限不足によりコマンド実行が拒否されました。',
            fixes: {
              first: 'ランタイム実行ファイルの読み取り/実行権限を確認してください。',
              second: '保護されたディレクトリを出力先/作業先に使わないでください。',
              third: '適切な権限を持つユーザーで再実行してください。',
            },
          },
          configInvalid: {
            description: 'CLI 設定ファイルを読み込めないか、解析に失敗しました。',
            fixes: {
              first: 'CLI 設定の config ファイルパスを確認してください。',
              second: '設定ファイルの YAML/JSON 構文を検証してください。',
              third: 'config パスを空にして既定設定で再実行してください。',
            },
          },
          profileInvalid: {
            description: '指定した変換プロファイルが無効、または存在しません。',
            fixes: {
              first: '利用可能なプロファイルから再選択してください。',
              second: 'カスタムプロファイルのパスと形式を確認してください。',
              third: '`mdship profiles --format json` で利用可能プロファイルを確認してください。',
            },
          },
          fileMissing: {
            description: '必要な入力ファイルまたはリソースが見つかりません。',
            fixes: {
              first: 'ワークスペース内の入力ファイル存在を確認してください。',
              second: '出力パスと参照リソースパスを確認してください。',
              third: 'preflight レポートで未解決リソースを特定してください。',
            },
          },
          flagInvalid: {
            description: 'CLI オプションが無効か、mdship の現バージョンで未対応です。',
            fixes: {
              first: 'CLI 設定を見直し、非互換オプションを外してください。',
              second: '使用中の mdship バージョンが該当フラグをサポートするか確認してください。',
              third: 'CLI 設定を初期値に戻して再試行してください。',
            },
          },
          resourceMissing: {
            description: 'Pack/Convert で未解決リソースが検出されました。',
            fixes: {
              first: '不足リソースを追加またはマッピングしてから再実行してください。',
              second: '追加のリソース検索パスを設定してください。',
              third: '警告のみで進める場合は strict モードを無効化してください。',
            },
          },
          unknown: {
            description: '分類できないエラーでコマンドが失敗しました。',
            fixes: {
              first: 'CLI 設定でデバッグログを有効化して再実行してください。',
              second: '実行ログとランタイムパス設定を確認してください。',
              third: '再現手順と生ログを添えて問題を報告してください。',
            },
          },
        },
      },
    },
  },
};

const normalizeLanguage = (value?: string | null): AppLanguage => {
  const lowered = (value || '').toLowerCase();
  if (lowered.startsWith('zh')) return 'zh';
  if (lowered.startsWith('ja') || lowered === 'jp') return 'ja';
  return 'en';
};

export const detectSystemLanguage = (): AppLanguage => {
  if (typeof window === 'undefined') {
    return 'en';
  }
  const candidates = window.navigator.languages?.length
    ? window.navigator.languages
    : [window.navigator.language];

  for (const candidate of candidates) {
    const normalized = normalizeLanguage(candidate);
    if (normalized) {
      return normalized;
    }
  }

  return 'en';
};

export const resolveLanguagePreference = (value: LanguageOption): AppLanguage => {
  if (value === 'system') {
    return detectSystemLanguage();
  }
  return normalizeLanguage(value);
};

if (!i18n.isInitialized) {
  i18n
    .use(LanguageDetector)
    .use(initReactI18next)
    .init({
      resources,
      fallbackLng: 'en',
      supportedLngs: ['en', 'zh', 'ja'],
      nonExplicitSupportedLngs: true,
      interpolation: {
        escapeValue: false,
      },
      detection: {
        order: ['navigator'],
        caches: [],
      },
    });
}

export default i18n;
