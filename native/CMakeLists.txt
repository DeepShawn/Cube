cmake_minimum_required(VERSION 3.22)
project(CubeNative VERSION 0.2.0 LANGUAGES CXX)
set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
if(MSVC)
  add_compile_options(/utf-8 /bigobj)
endif()
find_package(Qt6 6.8 REQUIRED COMPONENTS Widgets Qml Concurrent)
qt_standard_project_setup()
set(LIQUIDUI_BUILD_APP OFF CACHE BOOL "" FORCE)
set(LIQUIDUI_BUILD_TESTS OFF CACHE BOOL "" FORCE)
if(DEFINED ENV{CUBE_ASSET_PYTHON})
  set(Python3_EXECUTABLE "$ENV{CUBE_ASSET_PYTHON}" CACHE FILEPATH "Host Python with fontTools and Pillow" FORCE)
endif()
add_subdirectory(../vendor/liquid-ui/native upstream-liquid EXCLUDE_FROM_ALL)
qt_add_executable(Cube WIN32 MACOSX_BUNDLE main.cpp engine.cpp board.cpp)
target_link_libraries(Cube PRIVATE Qt6::Widgets Qt6::Qml Qt6::Concurrent liquidui_core)
set_target_properties(Cube PROPERTIES
  MACOSX_BUNDLE_GUI_IDENTIFIER io.github.deepshawn.cube
  MACOSX_BUNDLE_BUNDLE_NAME Cube
  MACOSX_BUNDLE_SHORT_VERSION_STRING ${PROJECT_VERSION}
  MACOSX_BUNDLE_BUNDLE_VERSION 1
  QT_ANDROID_PACKAGE_NAME io.github.deepshawn.cube
  QT_ANDROID_APP_NAME Cube
  QT_ANDROID_VERSION_CODE 1
  QT_ANDROID_VERSION_NAME ${PROJECT_VERSION}
  QT_ANDROID_MIN_SDK_VERSION 28
)
if(NOT EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/generated/rules.js")
  message(FATAL_ERROR "Run npm ci then node native/prepare.mjs in the repository root before configuring.")
endif()
file(GLOB rules CONFIGURE_DEPENDS "${CMAKE_CURRENT_SOURCE_DIR}/generated/*.json" "${CMAKE_CURRENT_SOURCE_DIR}/generated/*.js" "${CMAKE_CURRENT_SOURCE_DIR}/generated/*.txt")
qt_add_resources(Cube "rules" PREFIX "/cube" BASE "${CMAKE_CURRENT_SOURCE_DIR}/generated" FILES ${rules})
if(MSVC)
  # Match the static CRT selected by the upstream native renderer.
  set_property(TARGET Cube PROPERTY MSVC_RUNTIME_LIBRARY "MultiThreaded$<$<CONFIG:Debug>:Debug>")
endif()
