# Cube

Cube 帮你把手中的魔方拧到指定局面。选定型号后，可以学公式、播放示例、接手练习、记录实物或虚拟成绩，也可以分别录入起点 A 和目标 B，让设备计算每一步。

[打开 Web 版](https://deepshawn.github.io/Cube/) · [浏览魔方目录](https://deepshawn.github.io/Cube/#catalog) · [下载离线网页](https://deepshawn.github.io/Cube/Cube.html) · [原生审查包](https://github.com/DeepShawn/Cube/releases)

## 手机审查入口

| 想试什么 | 从这里开始 |
| --- | --- |
| 从口诀学到实际转动 | [三阶分层教程](https://deepshawn.github.io/Cube/#learn/333)，选择一段公式，播放或单步回放，再从当前步骤接手练习 |
| 给实物找解法 | [三阶点色](https://deepshawn.github.io/Cube/#solve/333)，选起点 A，按固定握法输入六面。目标 B 默认复原，也可独立改色 |
| 在单色魔方上复原形状 | [镜面三阶](https://deepshawn.github.io/Cube/#solve/mirror)，测量六个中心厚度和中层宽度，然后按厚度录入可见块面 |
| 复原有方向的贴图 | [图案三阶](https://deepshawn.github.io/Cube/#solve/picture)，录入贴纸颜色和六个中心方向，得到同时对齐色块与箭头的解法 |
| 操作不同的真实机构 | [魔表](https://deepshawn.github.io/Cube/#play/clock)、[Square-1](https://deepshawn.github.io/Cube/#play/sq1)、[双联块捆绑二阶](https://deepshawn.github.io/Cube/#play/band222)、[Gear Shift](https://deepshawn.github.io/Cube/#play/gearshift) |
| 从一个高阶局面转到另一个 | [四阶求解](https://deepshawn.github.io/Cube/#solve/pg-4x4x4)，轮流编辑 A、B，可按面放大。解答提供回放和直接跳到末步 |
| 看同一型号的本地成绩 | 在该型号进入“计时与成绩”，选择实物或虚拟、玩家，查看单次和 Ao5，支持 JSON 导出与恢复 |

## 型号与求解范围

当前有 **111 款可交互型号**。其中 9 款有专用界面，其余 102 款使用各自的真实转轴、切层和贴纸置换。标准正阶覆盖二阶到四十阶的每个整数阶数。目录同时维护有出处的收藏资料和别名，同一魔方的不同地区名称可对应同一个模型。资料索引合并 Jaap 的机制文章与实物收藏，保留 658 条可区分的记录，其中包含 599 个实物名称、845 张原站照片链接。125 条资料已核对到可练习型号，其余直接指向实物或机制资料。

| 用户独立录入 A、B 后怎样计算 | 型号数 | 范围与限制 |
| --- | ---: | --- |
| 专用或构造式算法 | 49 | 九款专用界面、四至四十阶、斜转、五魔方、面转八面体。解答在本机逐步复核。高阶路径可达数万步 |
| 预计算轨道表 | 28 | 包含九款长方体及恐龙、直升机、钻石斜转等。以该模型支持的转动生成路径。部分相同颜色的块需要回溯，计算可能超时 |
| 逐层搜索 | 34 | 包含高阶五魔方和部分复合切割型号。可选限时或在 Web Worker 中持续搜索并随时取消。越深的手录局面越难计算。由练习页载入的局面保留动作历史，可直接构造路径 |

各几何型号各有三段可逐步回放的例题，内容依该型号的转轴、相交层及实际受影响的贴片生成。直升机类展示整步定位转，长方体展示保持长方体外形的转法。实物的部分错切、随意变形分支、仅有收藏资料的型号，以及每一款异形的完整人工复原课程，仍有待扩展。

型号定义见 [生成脚本](scripts/models.mjs)、[几何目录](src/catalog/registry.json)与[参考资料原始索引](src/catalog/references.json)。

## Web 与原生端

Web 使用 Google 官方的 **Material Web 2.5.0**（`@material/web`），以 Material 3 Expressive 的色彩、形状和排印组织练习、教学、求解、计时与目录。按钮、图标按钮、卡片、开关、单选与分段选择直接使用库内组件，页签、输入框、选择器与对话框也来自同一库。主题与控件随网站和单文件离线版打包。魔方贴纸、轮廓与刻度按对应机构绘制。

Android 和 Windows 使用 Qt 6 与 **qt-md3** 的 Material 3 Expressive 控件。iOS 版使用 **SwiftUI 和 iOS 26 Liquid Glass** 系统导航、标签栏和按钮，由 SwiftUI Canvas 绘制魔方。三端共用规则、课程、模型和求解表，安装后可离线使用。GitHub Release 提供 Android ARM64 测试 APK、Windows x64 便携包、iOS 26 模拟器包和需签名的设备 IPA。[原生构建与使用说明](native/README.md)

111 款型号的练习、教学、求解录入和回放都使用透视 3D 模型。拖动可查看各面，录入时也可选面放大。转层和打乱会连续展示部件如何移动及切面如何露出。魔表可以翻转整机并转动联动表针，Square-1 会转动上下层并翻切半体，Gear Shift 会拉开半体、反向拨动大小齿轮，再合拢。

在线站首次加载并完成离线缓存后，可以断网重新打开。单文件 Cube.html 内含全部模型和求解 Worker，首次打开即可离线使用。网页版的成绩保存在当前浏览器和站点下；迁移浏览器、文件或设备时，可先导出 JSON。

## 本地运行

Web 使用 Node.js 24。

```sh
npm ci
npm test
npm run dev
```

开发入口使用终端显示地址的 `/Cube/`。执行 `npm run build` 得到 `dist/` 静态网站和 `portable/Cube.html` 单文件版。型号生成器读取锁定的 cubing.js 几何数据和已提交的轨道表，构建后在设备本地独立工作。

[开发计划与验收场景](docs/plan/roadmap.md) · [自动化构建、测试与发布记录](https://github.com/DeepShawn/Cube/actions)
