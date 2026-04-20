# MDShip GUI 用户目录与持久化契约

状态：draft

本文档约束 MDShip GUI 在用户空间中的写入行为。目标是把当前已经实现的行为说明清楚，并把后续实现继续限制在一个简单、可维护的范围里。

## 1. 设计边界

当前契约只覆盖 5 类内容：

- 持久化设置
- 托管运行时工具
- 可清理缓存工作区
- 应用日志
- 用户主动保留的导出产物

当前明确不做的事情：

- 不为历史记录单独维护数据库、索引文件或 entries 目录
- 不为尚未发布的旧版本设计迁移兼容层
- 不把外部模板、参考文献、用户自选导出目录复制进应用私有目录

## 2. 默认根路径

下表描述默认情况下各类数据的根位置。具体路径由 Tauri 标准目录 API 决定，应用标识为 `com.mdship.gui`。

| 用途           | API / 语义                                                                      | Linux                                                                     | macOS                                          | Windows                                       |
| -------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ---------------------------------------------- | --------------------------------------------- |
| 配置目录       | `appConfigDir()`                                                                | `$XDG_CONFIG_HOME/com.mdship.gui` 或 `~/.config/com.mdship.gui`           | `~/Library/Application Support/com.mdship.gui` | `%AppData%\\com.mdship.gui`                   |
| 应用数据目录   | `appDataDir()`                                                                  | `$XDG_DATA_HOME/com.mdship.gui` 或 `~/.local/share/com.mdship.gui`        | `~/Library/Application Support/com.mdship.gui` | `%AppData%\\com.mdship.gui`                   |
| 缓存目录       | `appCacheDir()`                                                                 | `$XDG_CACHE_HOME/com.mdship.gui` 或 `~/.cache/com.mdship.gui`             | `~/Library/Caches/com.mdship.gui`              | `%LocalAppData%\\com.mdship.gui`              |
| 日志目录       | `appLogDir()`                                                                   | `$XDG_CONFIG_HOME/com.mdship.gui/logs` 或 `~/.config/com.mdship.gui/logs` | `~/Library/Logs/com.mdship.gui`                | `%AppData%\\com.mdship.gui\\logs`             |
| 默认用户工作区 | `documentDir()/MDShip/Workspace`，不可用时回退到 `~/Documents/MDShip/Workspace` | `XDG_DOCUMENTS_DIR/MDShip/Workspace` 或 `~/Documents/MDShip/Workspace`    | `~/Documents/MDShip/Workspace`                 | `%USERPROFILE%\\Documents\\MDShip\\Workspace` |

说明：

- 如果用户在设置中填写了自定义 `workspacePath` 或托管工具根目录，则对应写入位置以用户设置为准。
- macOS / Windows 下 `appConfigDir` 和 `appDataDir` 可能落在同一个系统基目录，这不影响逻辑分层。

## 3. 当前目录契约

### 3.1 配置目录：`appConfigDir`

```text
appConfigDir/
  settings.json
```

用途：

- 保存桌面端 `DesktopSettings`
- 保存的是设置值和外部路径引用，不复制外部文件内容

当前已落地的设置包括但不限于：

- 主题、语言、调试开关
- `workspacePath`
- `keepHistory`
- `historyRetentionCount`
- `storageLimitGB`
- `mdshipPath` / `pandocPath` / `typstPath`
- `toolInstallLocation` / `toolInstallCustomRoot`
- `cliConfigPath`
- `defaultBibliographyPath`
- `defaultTemplatePath`

补充：

- 桌面端不再把 `localStorage` 作为正式契约的一部分。
- Web 模式下仍可退回 `localStorage`，但那不属于桌面端用户目录契约。

### 3.2 应用数据目录：`appDataDir`

```text
appDataDir/
  tools/
    mdship/
    pandoc/
    typst/
```

用途：

- 保存托管运行时工具及其安装元数据
- 仅在用户选择 `appData` 作为托管工具位置时使用这里

说明：

- 如果用户把托管工具位置设置为 `userHome` 或自定义目录，则工具文件不写入 `appDataDir/tools`。
- 工具目录内部细节可以演进，但外层语义保持为“托管工具存放区”。

### 3.3 缓存目录：`appCacheDir`

```text
appCacheDir/
  workspaces/
    <workspace-id>/
      input/
      assets/
      ...运行过程产物...
      pack-preflight-report.json
```

用途：

- 保存 pack / convert 过程中生成的缓存工作区
- 保存历史记录实际依赖的工作区快照
- 保存预检报告和中间产物

约束：

- 这里的内容属于缓存，可以被清理
- 当前历史记录不再单独维护 `history/index.json`
- “历史记录”就是仍然保留下来的缓存工作区本身

实现约定：

- 历史列表直接从 `appCacheDir/workspaces` 枚举
- 最近使用时间通过工作区内部的隐藏使用标记维护
- 隐藏标记文件属于内部实现细节，不纳入稳定契约，也不会出现在 UI 文件列表或用户导出目录中

### 3.4 日志目录：`appLogDir`

```text
appLogDir/
  mdship-gui*.log
```

用途：

- 应用启动日志
- 运行时工具安装日志
- mdship 命令执行摘要和调试信息

说明：

- 日志仅用于排障，不作为业务状态来源。

### 3.5 用户工作区：`workspacePath` 或默认工作区

用户工作区不是应用私有目录，而是用户可见、可备份、可自行管理的导出目录。

当前行为：

- 当“导出时询问路径”开启时，最终导出位置由用户在系统文件对话框中决定
- 当“导出时询问路径”关闭时，最终导出文件或打包目录会自动写入 `workspacePath`
- 如果 `workspacePath` 为空，则回退到默认工作区 `Documents/MDShip/Workspace`

这里当前保存的是：

- 导出的单个文件，例如 `pdf` / `docx` / `html` / `epub`
- 导出的整个打包目录

这里当前不会自动保存的是：

- 一套额外的 job 索引
- 一套额外的 manifest 数据库

## 4. 历史记录契约

当前历史记录采取最小实现：

- 不单独建历史数据库
- 不单独建历史条目元数据目录
- 直接把保留中的缓存工作区视为历史记录

因此历史记录的来源就是：

```text
appCacheDir/workspaces/
```

当前清理策略受以下设置控制：

- `keepHistory`
- `historyRetentionCount`
- `storageLimitGB`

当前策略要求：

- 历史工作区按最近使用时间做 LRU 保留
- 同时受“最多保留条数”和“最大总容量”双重限制
- 当前正在使用的工作区在清理时必须被保留
- 当 `keepHistory = false` 时，缓存工作区可被整体清空，但仍保留当前活动工作区

这意味着：

- 历史记录天然是“可清理的缓存”，不是永久档案
- 过旧记录允许被自动淘汰
- 真正需要长期保留的结果，应依赖用户工作区中的导出产物，而不是缓存工作区

## 5. 外部文件引用

以下路径只作为设置中的“引用”存在，不会被复制进应用私有目录：

- `defaultBibliographyPath`
- `defaultTemplatePath`
- `cliConfigPath`
- 用户手工填写的外部运行时路径

当前行为：

- `defaultBibliographyPath` 会在项目未单独选择 bibliography 时，作为 pack 的默认参考文献路径
- `defaultTemplatePath` 会在 convert 阶段作为默认模板路径参与运行时参数构造
  - 当路径以 `.docx` 结尾时，按 `reference-doc` 语义使用
  - 其他情况按通用 `template` 语义使用

这些外部文件本身仍由用户负责管理，应用只保存路径引用。

## 6. 明确不纳入稳定契约的内容

以下内容明确不作为稳定契约承诺：

1. WebView 私有存储实现细节
2. 缓存工作区内部隐藏标记文件名和内部辅助文件
3. 用户通过文件对话框临时选择的导出目录
4. 托管工具目录内部更细粒度的版本组织方式

这些内容可以为实现需要而调整，但不能改变第 3 节定义的外层目录语义。

## 7. 当前最小结论

当前版本可以认为已经稳定下来的用户目录契约是：

1. `appConfigDir/settings.json`
2. `appDataDir/tools/`（仅当托管工具位置选择为 appData）
3. `appCacheDir/workspaces/`
4. `appLogDir/mdship-gui*.log`
5. `workspacePath` 或默认 `Documents/MDShip/Workspace`

这 5 类目录已经足以覆盖：

- 设置持久化
- 托管运行时工具
- 历史记录与缓存
- 应用日志
- 用户长期保留的导出产物

后续实现如果继续扩展，应优先复用这套分层，不再额外引入新的历史数据库或过重的目录设计。
