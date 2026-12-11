cmake_minimum_required(VERSION 3.22)
project(CubeNative VERSION 0.3.0 LANGUAGES CXX)
set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
if(MSVC)
  add_compile_options(/utf-8 /bigobj)
endif()
find_package(Qt6 6.8 REQUIRED COMPONENTS Widgets Qml Concurrent Svg)
qt_standard_project_setup()
# Compile the pinned Material 3 Expressive components into the Qt desktop and Android binaries.
set(BUILD_SHARED_LIBS OFF)
set(QT_MD3_BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
set(QT_MD3_BUILD_TESTS OFF CACHE BOOL "" FORCE)
add_subdirectory(../vendor/qt-md3 qt-md3 EXCLUDE_FROM_ALL)
qt_add_executable(Cube WIN32 MACOSX_BUNDLE main.cpp engine.cpp board.cpp)
target_link_libraries(Cube PRIVATE Qt6::Widgets Qt6::Qml Qt6::Concurrent qt-md3::qt-md3)
set_target_properties(Cube PROPERTIES
  MACOSX_BUNDLE_GUI_IDENTIFIER io.github.deepshawn.cube
  MACOSX_BUNDLE_BUNDLE_NAME Cube
  MACOSX_BUNDLE_SHORT_VERSION_STRING ${PROJECT_VERSION}
  MACOSX_BUNDLE_BUNDLE_VERSION 2
  QT_ANDROID_PACKAGE_NAME io.github.deepshawn.cube
  QT_ANDROID_APP_NAME Cube
  QT_ANDROID_VERSION_CODE 2
  QT_ANDROID_VERSION_NAME ${PROJECT_VERSION}
  QT_ANDROID_MIN_SDK_VERSION 28
)
if(NOT EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/generated/rules.js")
  message(FATAL_ERROR "Run npm ci then node native/prepare.mjs in the repository root before configuring.")
endif()
file(GLOB rules CONFIGURE_DEPENDS "${CMAKE_CURRENT_SOURCE_DIR}/generated/*.json" "${CMAKE_CURRENT_SOURCE_DIR}/generated/*.js" "${CMAKE_CURRENT_SOURCE_DIR}/generated/*.txt")
qt_add_resources(Cube "fonts" PREFIX "/cube" FILES fonts/CubeHan-Regular.otf)
qt_add_resources(Cube "rules" PREFIX "/cube" BASE "${CMAKE_CURRENT_SOURCE_DIR}/generated" FILES ${rules})
# These additional Google icons are used by MD3 selects, number fields and
# file pickers when the platform has no Material Symbols font installed.
file(GLOB material_icons CONFIGURE_DEPENDS "${CMAKE_CURRENT_SOURCE_DIR}/icons/*.svg")
qt_add_resources(Cube "cube_material_icons" PREFIX "/qt-md3/icons/classic/24px"
  BASE "${CMAKE_CURRENT_SOURCE_DIR}/icons" FILES ${material_icons})
