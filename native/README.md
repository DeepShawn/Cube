# Cube 原生客户端

Android、iOS 与 Windows 共用编译为机器码的 Qt 6 C++ 客户端。导航、触摸、画板、点色、计时、回放和本地成绩由 Qt Widgets、QPainter、QElapsedTimer 与 QSettings 提供。算法和课程作为 Qt 资源嵌入安装包，计算在设备本地的 Qt V4（QJSEngine）中运行。求解使用后台线程，渲染不经过 HTML 或 WebView。

Web 直接导入两个上游的 Web 组件。原生客户端直接编译 `vendor/liquid-ui/native` 的光栅库，用 `liquidui::Paint::glass` 绘制画板和操作按钮。按钮移植 liquid-glass 的 1.04 倍悬浮、1.08 倍按压、总膨胀 6 px 上限、0.5° 光向量化与 250 ms 快速过渡。页签、输入框、选择器、勾选开关、滚动条与面板均由本机 LiquidUI 绘制，交互和无障碍语义由 Qt 平台控件提供。WebGL 着色器、DOM 捕捉与 React 组件仅在 Web 中运行。

## 使用

1. 在顶部选择型号。可按转层键、点展开图，或使用页面上的专用机构控件。用 **＋** 放大后拖动查看局部，再点要编辑的面片。
2. 顶部 **收藏资料** 可离线检索实物名称与类别。可操作的对应型号可直接进入练习。需要原站介绍或照片时，调用系统浏览器打开。
3. 在 **教学** 选择章节，播放或逐步回放，按 **从此步跟练** 接手当前局面。
4. 在 **点色求解** 切换 A、B，并选择色块、整点、楔块或对应的状态值。B 默认为复原态。可把已有练习局面带入输入器。计算时仍可查看其他页面，编辑局面会使旧结果失效。
5. **计时与榜单** 保留当前本机、玩家和型号的成绩。可筛选实物或虚拟记录，选择全部本地玩家，查看个人单次、Mo3 与 Ao5。支持观察时间、+2、DNF、删除选中记录，以及和 Web 的 v1 JSON 互相导入导出。虚拟计时由打乱后第一次动作启动，到达完成态自动保存。

三阶、二阶、金字塔、魔表、Square-1、镜面、双联块捆绑二阶、变速齿轮与图案三阶各自具有配套课程与求解。特殊输入包括前后表针与联动、上下层扇区和腰层、可校准的七项厚度、连块禁转、八个角的齿位、六个图案中心的箭头朝向与棱角面片的方向推导。所有扩展型号与 Web 共用按机构、转轴和本例状态生成的识别、设置和局部换位教程。几何求解依具体型号使用稳定子链、高阶求解、已知轨迹或带时间上限的搜索。通用搜索可调整为 6、20、60 秒。各类计算均可从界面取消；搜索时间耗尽会返回提示。

## 本地构建

首先检出子模块。除 Qt 6.8+ Widgets / Qml / Concurrent 与 C++20 工具链外，需要 Node 22、Python 3 以及生成 LiquidUI 光栅素材的三个 Python 包。

```sh
git submodule update --init --recursive
npm ci
npm ci --prefix native
python -m pip install pillow fonttools brotli
node native/prepare.mjs
qt-cmake -S native -B build-native -G Ninja -DCMAKE_BUILD_TYPE=Release
cmake --build build-native
```

Linux 桌面可运行 `QT_QPA_PLATFORM=offscreen build-native/Cube --self-test`。该测试在本机 Qt 引擎内逐型号执行动作、验证状态、回放求解、读取课程，并构造真实界面。生成脚本会同步打包注册的几何数据、课程、求解器及预生成的三阶搜索表。

Android 使用 Android Qt 套件构建可安装的测试 APK。Windows 构建通过 windeployqt 携带所需 DLL 和平台插件。iOS 同时生成 x86_64 模拟器 .app 和 arm64 设备用未签名 IPA，设备包需用安装者自己的 Apple 签名安装。另在 x86_64 Android 模拟器安装 APK、启用飞行模式、核对存活进程和截图。iOS 模拟器同样安装、启动并截图。各端完整命令见仓库的 Native clients 工作流。

## 三方依赖

LiquidUI、liquid-glass 和 cubejs 的来源及固定版本见仓库子模块与 npm 锁文件。Qt 随对应的 Qt 发布条款分发，应用的构建源码与动态部署步骤保留在本目录。几何构建数据来自 cubing.js 的 PuzzleGeometry，Web 与原生共用版本化型号生成脚本和同一份几何数据。
