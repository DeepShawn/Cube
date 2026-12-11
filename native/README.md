# Cube 原生客户端

Android 和 Windows 使用 Qt 6 C++ 客户端。导航、触摸、画板、点色、计时、回放和本地成绩由 Qt Widgets、QPainter、QElapsedTimer 与 QSettings 提供，算法在 Qt 的本地 QJSEngine 中计算。界面采用 qt-md3 的 Material 3 Expressive 控件，Roboto 和中文所需的 Noto Sans CJK SC 字形随包分发。[qt-md3 项目与设计依据](https://github.com/sorrowfeng/qt-md3)

**iOS 26** 客户端使用 SwiftUI 和系统 Liquid Glass 标签栏、导航栏与按钮，Canvas 绘制魔方，由 JavaScriptCore 在设备上运行同一套模型、教学和解算规则。各端用实际转轴、切层或联动关系播放练习和回放，可离线使用。

## 使用

1. 在顶部选择型号。可拖动立体魔方查看各面，点可见面片、转层按钮或专用机构控件操作。求解时也可旋转立体模型或选面放大，直接点可见的部件录入。
2. 顶部 **收藏资料** 可离线检索实物名称与类别。可操作的对应型号可直接进入练习。需要原站介绍或照片时，调用系统浏览器打开。
3. 在 **教学** 选择章节，播放或逐步回放，按 **从此步跟练** 接手当前局面。
4. 在 **点色求解** 切换 A、B，并选择色块、整点、楔块或对应的状态值。B 默认为复原态。可把已有练习局面带入输入器。计算时仍可查看其他页面，编辑局面会使旧结果失效。
5. **计时与榜单** 保留当前本机、玩家和型号的成绩。可筛选实物或虚拟记录，选择全部本地玩家，查看个人单次、Mo3 与 Ao5。支持观察时间、+2、DNF、删除选中记录，以及和 Web 的 v1 JSON 互相导入导出。虚拟计时由打乱后第一次动作启动，到达完成态自动保存。

三阶、二阶、金字塔、魔表、Square-1、镜面、双联块捆绑二阶、变速齿轮与图案三阶各自具有配套课程与求解。特殊输入包括前后表针与联动、上下层扇区和腰层、可校准的七项厚度、连块禁转、八个角的齿位、六个图案中心的箭头朝向与棱角面片的方向推导。所有扩展型号与 Web 共用按机构、转轴和本例状态生成的识别、设置和局部换位教程。几何求解依具体型号使用稳定子链、高阶求解、已知轨迹或带时间上限的搜索。通用搜索可调整为 6、20、60 秒。各类计算均可从界面取消；搜索时间耗尽会返回提示。

## Android、Windows 与 Linux 构建

检出固定版本的 qt-md3 子模块。构建需要 Qt 6.8 或更高版本的 Widgets、Svg、Qml、Concurrent，以及 C++20 工具链、CMake、Ninja 和 Node.js 22 或 24。

```sh
git submodule update --init --recursive
npm ci
npm ci --prefix native
node native/prepare.mjs
qt-cmake -S native -B build-native -G Ninja -DCMAKE_BUILD_TYPE=Release
cmake --build build-native
```

Linux 桌面可运行 `QT_QPA_PLATFORM=offscreen build-native/Cube --self-test`。该测试在本机 Qt 引擎内逐型号执行动作、验证状态、回放求解、读取课程，并构造真实界面。生成脚本会同步打包注册的几何数据、课程、求解器及预生成的三阶搜索表。

Android 使用 Android Qt 套件构建 ARM64 测试 APK。Windows 构建通过 windeployqt 携带所需 DLL 和平台插件。GitHub Actions 在 Android 模拟器安装 APK，开启飞行模式后启动并保存截图。

## iOS 26 构建

使用 Xcode 26 打开 `native/ios/Cube.xcodeproj`。首次运行前在仓库根目录检出子模块，安装两个 npm 依赖集，并执行 `node native/prepare.mjs`。选择 iOS 26 模拟器即可运行。真机安装需在 Xcode 配置 Apple 开发团队和签名。GitHub Actions 使用 iOS 26 SDK 构建 arm64 设备 IPA，并在 iOS 26 iPhone 模拟器里启动应用、验证 111 款型号的转动规则。GitHub Release 提供模拟器压缩包及未签名 IPA。

## 三方依赖

qt-md3 的版本由 `vendor/qt-md3` 子模块锁定，cubejs 的版本由 npm 锁文件固定。qt-md3 源码采用 MIT 许可，其上游 Material 资源和字体归属列在随应用提供的第三方声明中。Qt 随对应的 Qt 发布条款分发，应用的构建源码与动态部署步骤保留在本目录。几何构建数据来自 cubing.js 的 PuzzleGeometry，Web 与原生共用版本化型号生成脚本和同一份几何数据。
