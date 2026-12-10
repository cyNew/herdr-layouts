# Herdr layouts

两套 [Herdr](https://herdr.dev) 桌面应用的布局。每个文件夹的结构和 Herdr 的配置目录一致：

| 文件夹 | 布局 | 说明 |
|---|---|---|
| `Dune/` | Dune | 仿 Rex 的外观：圆角面板、自由排布的标签、左侧空间与 agent 列表。浅色用 Serendipity Morning（暖色 chrome），深色用 Atom One Dark，跟随系统切换。 |
| `Roster/` | Roster | 侧栏是一棵「机器 › 空间 › agent」的树；侧栏和终端区是两张对齐的圆角卡片。配色 One Dark / One Light，跟随系统切换。 |

| Dune | Roster |
|---|---|
| ![Dune](Dune/preview.png) | ![Roster](Roster/preview.png) |

每个布局文件夹里的 `RECIPE.md` 是给代理看的构建说明（英文）：从空目录照着它也能重建这个布局。

## 安装

把某个布局文件夹里的 `layouts/`、`mods/`、`themes/` 复制进 Herdr 配置目录下的同名目录，然后在 Herdr 的 Settings › Look 里选择这个布局（或 `ctrl-shift-l` 切换）。

- 已有同名文件时先备份，或改名后再放进去（同时改布局文件里引用的 `mod` 名）。
- `Roster/keys.json` 里的 `cmd-j`（跳到下一个需要你的 agent）要合并进你自己配置目录里 `keys.json` 的 `global` 一节。
- 两个布局都不设置字体，沿用你在 Herdr 设置里选的字体。

可以用 `herdr-app check <模组文件夹>` 检查每个模组能否加载。

## 用到的 Herdr 自带模组

两个布局还会用到 Herdr 自带的模组（`pane`、`menu`、`files`、`changes`、`workspace-chrome`、`machine-add` 等），它们随 Herdr 一起安装，不在这里。Dune 的预览图用的是自带的 `mods/sheet-tabs/preview.svg`。

## 许可

[MIT](LICENSE)
